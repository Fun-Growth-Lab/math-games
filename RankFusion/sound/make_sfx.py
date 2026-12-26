# ランクブレイカーの効果音を作る（48kHz ステレオ）。録音素材は使わず、金属・石・紙・太鼓・金管・合唱を計算で合成する。
#   python make_sfx.py <作業フォルダ> [音の名前,…]  → <作業フォルダ>/*.wav と sfx.mp3・sfx.json（1本にまとめた音と、頭出しの表）
import numpy as np, sys, os, json, wave, subprocess
SR = 48000; OUT = sys.argv[1]
T = lambda d: np.arange(int(d * SR)) / SR
KEY, LOW = -5, .74   # 落ち着いた音にするため、曲・鐘は5半音、金属の鳴りは約5半音下げる（2026-12-26 ユーザー指定）
F = lambda m: 440 * 2 ** ((m + KEY - 69) / 12)
def fast(n):   # 速く計算できる長さ（2・3・5だけの積）
    while True:
        m = n
        for q in (2, 3, 5):
            while m % q == 0: m //= q
        if m == 1: return n
        n += 1
def flt(x, g): n = fast(len(x) + 1024); f = np.fft.rfftfreq(n, 1 / SR) + 1e-6; return np.fft.irfft(np.fft.rfft(x, n) * g(f), n)[:len(x)]
lp = lambda x, c, o=2: flt(x, lambda f: 1 / np.sqrt(1 + (f / c) ** (2 * o)))
hp = lambda x, c, o=2: flt(x, lambda f: 1 / np.sqrt(1 + (c / f) ** (2 * o)))
bp = lambda x, a, b, o=2: lp(hp(x, a, o), b, o)
def conv(a, b): n = len(a) + len(b) - 1; m = 1 << int(np.ceil(np.log2(n))); return np.fft.irfft(np.fft.rfft(a, m) * np.fft.rfft(b, m), m)[:n]
def st(x, p=0.): a = (p + 1) * np.pi / 4; return np.stack([x * np.cos(a), x * np.sin(a)], 1) * 1.2
new = lambda d: np.zeros((int(d * SR), 2))
def put(b, x, at=0., g=1.):
    i = max(0, int(at * SR)); n = min(len(x), len(b) - i)
    if n > 0: b[i:i + n] += x[:n] * g
    return b
R0 = np.random.default_rng(7)
def ir(d, dark, pre, early):   # 部屋の響き：初期反射＋だんだん暗くなる残響
    t = T(d); x = np.zeros((len(t), 2))
    for c in (0, 1):
        n = R0.normal(size=len(t)); a = np.exp(-6.9 * t / d); x[:, c] = lp(n, dark) * a * .6 + lp(n, dark * .35) * np.exp(-4.6 * t / d) * .8
    x *= np.minimum(1, np.maximum(0, t - pre) / .012)[:, None]
    for _ in range(early): i = int(R0.uniform(.004, .055) * SR); x[i, R0.integers(2)] += R0.uniform(6, 14) * np.exp(-i / SR / .03)
    return x / np.sqrt((x ** 2).sum(0))
ROOM, STONE, HALL = ir(.32, 7500, .003, 10), ir(1.1, 4600, .012, 14), ir(2.6, 5200, .022, 12)
def verb(x, r, wet):
    o = np.zeros((len(x) + len(r) - 1, 2)); o[:len(x)] = x
    for c in (0, 1): o[:, c] += wet * conv(x[:, c], r[:, c])
    return o
def swp(a, b, d, k=1.): t = T(d); return 2 * np.pi * np.cumsum(a * (b / a) ** ((t / d) ** k)) / SR
def air(d, f0, f1, g, w=.6):   # 帯域が動く風
    if not callable(f0): f0, f1 = f0 * LOW, f1 * LOW
    n = int(d * SR); x = g.normal(size=n + 4096); o = np.zeros(n + 4096); W = np.hanning(1024); fr = np.fft.rfftfreq(1024, 1 / SR)
    for i in range(0, n, 256):
        c = (f0(i / n) if callable(f0) else f0 * (f1 / f0) ** (i / n)); o[i:i + 1024] += np.fft.irfft(np.fft.rfft(x[i:i + 1024] * W) * np.exp(-(np.log2(np.maximum(fr, 20) / c) / w) ** 2)) * W
    return o[:n] / (np.abs(o[:n]).max() + 1e-9)
def modes(fs, amps, decs, d, g, beat=3., atk=.0008):   # 固い物の鳴り：ずれた倍音がそれぞれの速さで消え、少しうなる
    t = T(d); x = np.zeros(len(t)); fs = np.asarray(fs) * LOW
    for f, a, q in zip(fs, amps, decs):
        if f > 20000: continue
        for s in (-1, 1): x += a * .5 * np.sin(2 * np.pi * (f + s * g.uniform(.2, beat)) * t + g.uniform(0, 6.28)) * np.exp(-t / q)
    return x * np.minimum(1, t / atk)
def blade(g, f=1900., d=1.2, br=1.):   # 剣の刃
    r = np.array([1, 1.52, 2.13, 2.72, 3.4, 4.24, 5.05, 6.3]) * g.uniform(.985, 1.015, 8); return modes(f * r, [.5, .8, 1, .8, .7 * br, .55 * br, .4 * br, .3 * br], d * np.array([.34, .3, .26, .2, .16, .11, .08, .05]), d, g, 6)
def plate(g, f=420., d=.8):   # 盾・よろい
    r = np.array([1, 1.41, 1.83, 2.37, 2.96, 3.71, 4.6, 5.9, 7.4]); return modes(f * r * g.uniform(.98, 1.02, 9), [1, .9, .8, .8, .6, .5, .4, .3, .2], d * np.array([.2, .17, .15, .12, .09, .07, .05, .04, .03]), d, g, 9)
def coin1(g, f=2850., d=.5):   # 金貨
    r = np.array([1, 1.62, 2.27, 2.98, 3.9, 5.1]); return modes(f * r, [.55, 1, .8, .6, .4, .25], d * np.array([.3, .26, .2, .14, .1, .06]), d, g, 14, .0004)
def bell(m, d, br=1., g=R0):   # 鐘
    r = np.array([.5, 1, 1.19, 1.5, 2, 2.52, 3.01, 4.1, 5.4]); return modes(F(m) / LOW * r, [.22, 1, .26, .22, .42, .13 * br, .13 * br, .06 * br, .03 * br], d * np.array([.42, .34, .24, .2, .24, .14, .12, .08, .05]), d, g, 1.6, .002)
def timp(m, d=1.4, g=R0, hard=1.):   # ティンパニ
    t = T(d); f = F(m); p = 1 + .05 * np.exp(-t / .03); x = sum(a * np.sin(2 * np.pi * np.cumsum(f * r * p) / SR) * np.exp(-t / (d * q)) for r, a, q in ((1, 1, .3), (1.5, .6, .22), (1.98, .4, .16), (2.44, .25, .12), (2.9, .15, .08)))
    return x * np.minimum(1, t / .002) + bp(g.normal(size=len(t)), 300, 2600) * np.exp(-t / .012) * .5 * hard
def taiko(g, d=1.1, f=62.): t = T(d); return np.sin(swp(f * 2.6, f, d, .22)) * np.exp(-t / .22) + .45 * np.sin(2.3 * swp(f * 2.6, f, d, .22)) * np.exp(-t / .1) + .3 * np.sin(3.6 * swp(f * 2.6, f, d, .22)) * np.exp(-t / .06) + bp(g.normal(size=len(t)), 150, 1100) * np.exp(-t / .04) * 1.1 + hp(g.normal(size=len(t)), 1800) * np.exp(-t / .006) * .4
def brass(ms, d, g, br=1., rel=.12, sw=0.):   # 金管の合奏：息の強さで倍音がふえる
    b = new(d + .02); t = T(d); e = np.minimum(1, t / .035) * np.minimum(1, (d - t) / rel).clip(0); e *= (.72 + .28 * np.exp(-t / .09)) * (1 - sw + sw * (t / d) ** 1.4)
    for m in ms:
        for v in range(3):
            f = F(m) * 2 ** (g.uniform(-5, 5) / 1200); vib = 1 + .0035 * np.sin(2 * np.pi * g.uniform(4.6, 5.6) * t + g.uniform(0, 6)) * np.minimum(1, t / .3) - .012 * np.exp(-t / .018); ph = 2 * np.pi * np.cumsum(f * vib) / SR + g.uniform(0, 6); x = 0
            for k in range(1, 22):
                if f * k > 12000: break
                x = x + np.sin(k * ph) / k ** .75 * np.exp(-k / (1.5 + 5.2 * br * e))
            put(b, st(x * e * .16, g.uniform(-.7, .7)))
    return b
def choir(ms, d, g, at=.12, rel=.35):   # 合唱「アー」
    b = new(d + .02); t = T(d); e = np.minimum(1, t / at) * np.minimum(1, (d - t) / rel).clip(0); fm = lambda f: sum(a * np.exp(-((f - c) / w) ** 2) for c, w, a in ((680, 130, 1), (1120, 170, .6), (2750, 330, .22), (3500, 450, .1), (300, 200, .4)))
    for m in ms:
        for v in range(5):
            f = F(m) * 2 ** (g.uniform(-14, 14) / 1200); ph = 2 * np.pi * np.cumsum(f * (1 + .006 * np.sin(2 * np.pi * g.uniform(4.5, 6) * t + g.uniform(0, 6)))) / SR; x = 0
            for k in range(1, 40):
                if f * k > 5000: break
                x = x + np.sin(k * ph + g.uniform(0, 6)) * fm(f * k)
            put(b, st(x * e * .1, g.uniform(-.9, .9)))
    return b
def thud(g, f=52., d=.9, q=.16, drv=1.5):
    t = T(d); a = swp(f * 3.4, f, d, .2); e = np.exp(-t / q); y = np.sin(a) * e; return np.tanh(y * drv) + .5 * np.sin(2 * a) * e ** 1.6 + .42 * np.sin(3 * a + .5) * e ** 2.2 + .3 * np.sin(5 * a) * e ** 3 + bp(g.normal(size=len(t)), 150, 700) * np.exp(-t / (q * .35)) * .55   # 腹にくる低音
def crack(g, d=.12): t = T(d); n = g.normal(size=len(t)); return hp(n, 2200) * np.exp(-t / .004) + bp(n, 500, 3500) * np.exp(-t / .014) * .9   # 当たった瞬間
def debris(g, d, n, lo=900, hi=6500, dur=.03, k=1.6):   # くずれた石のかけら
    b = new(d + .1)
    for _ in range(n): u = g.random() ** k * d; e = T(g.uniform(.4, 1.3) * dur); f = g.uniform(lo, hi); put(b, st(bp(g.normal(size=len(e)), f * .7, f * 1.4) * np.exp(-e / (dur * .2)) * g.uniform(.3, 1) * (1 - .8 * u / d), g.uniform(-.8, .8)), u)
    return b
def spark(g, d, n, sc, vol=.12, k=1.):   # きらめき（和音の中の高い音だけ）
    b = new(d + .8)
    for i in range(n): u = (i / n) ** k * d; put(b, st(bell(g.choice(sc), g.uniform(.35, .75), .5, g) * vol * .75 * g.uniform(.4, 1) * (1 - .6 * i / n), g.uniform(-.95, .95)), u)
    return b
def gliss(ms, step, d, amp, g, sp=.7):
    b = new(step * len(ms) + d)
    for i, m in enumerate(ms): put(b, st(bell(m, d, 1, g) * amp * (.8 + .4 * i / len(ms)), sp * (2 * i / max(1, len(ms) - 1) - 1)), i * step)
    return b
PENT = [81, 83, 86, 88, 90, 93]; MINP = [81, 84, 86, 89, 91, 93]
# ---------------------------------------------------------------- 音
S = {}
def snd(name, lv, end=None):   # lv＝いちばん大きいところの音量（dB）
    def w(f): S[name] = (f, lv, end); return f
    return w
rng = np.random.default_rng
def variants(base, n, lv):
    def w(f):
        for i in range(n): S[f'{base}{i + 1}'] = (lambda i=i: f(rng(100 + i * 17)), lv, None)
        return f
    return w
# ---- ボタン：木と金具の小さな音
@variants('tap', 2, -25)
def _(g):
    b = new(.18); t = T(.12); put(b, st(modes(np.array([540, 1180, 2140]) * g.uniform(.97, 1.03), [1, .5, .25], [.016, .009, .005], .12, g) + hp(g.normal(size=len(t)), 3000) * np.exp(-t / .0018) * .25)); put(b, st(plate(g, 1500, .12) * .12)); return verb(b, ROOM, .2)
@snd('sel', -28)
def _(): g = rng(3); b = new(.2); put(b, st(modes([1240, 2510, 4100], [1, .4, .2], [.02, .012, .006], .12, g))); return verb(b, ROOM, .22)
@snd('ok', -22)
def _():
    g = rng(5); b = new(1.); put(b, st(modes([310, 640, 1300], [1, .6, .3], [.03, .016, .008], .15, g))); put(b, st(plate(g, 760, .4) * .25))
    for i, m in enumerate((74, 81)): put(b, st(bell(m, .8, .8, g) * .34, i * .4 - .2), .02 + i * .075)
    return verb(b, STONE, .22)
@snd('back', -25)
def _(): g = rng(6); b = new(.3); put(b, st(modes([460, 930], [1, .4], [.022, .01], .12, g))); put(b, st(modes([310, 640], [1, .4], [.03, .012], .15, g)), .065); return verb(b, ROOM, .22)
@snd('no', -22)
def _():
    g = rng(8); b = new(.4)
    for a in (0, .11): t = T(.18); put(b, st(modes([148, 233, 351, 520], [1, .8, .5, .3], [.05, .04, .03, .015], .18, g) + bp(g.normal(size=len(t)), 200, 1100) * np.exp(-t / .01) * .4), a)
    return verb(b, ROOM, .2)
# ---- カード
def slap(g, w=1.):
    b = new(.4); t = T(.07); put(b, st(air(.07, 2600, 7000, g, .7) * (t / .07) ** 1.6 * .22, -.15)); t = T(.16); n = g.normal(size=len(t))
    put(b, st(bp(n, 1600, 9000) * np.exp(-t / .0045) * .75 + bp(n, 320, 1500) * np.exp(-t / .013) * w + np.sin(swp(230 * g.uniform(.92, 1.08), 108, .16)) * np.exp(-t / .026) * .8 * w), .062); return b
@variants('card', 3, -19)
def _(g): return verb(slap(g), ROOM, .24)
@variants('draw', 3, -24)
def _(g): d = g.uniform(.12, .15); t = T(d); b = new(.3); put(b, st(air(d, 1700, 6200, g, .8) * np.sin(np.pi * (t / d) ** .7) * .5)); e = T(.03); put(b, st(bp(g.normal(size=len(e)), 1200, 6000) * np.exp(-e / .004) * .2, .2), d * .85); return verb(b, ROOM, .2)
@variants('flip', 2, -21)
def _(g): t = T(.2); b = new(.4); put(b, st(air(.2, 900, 5200, g, .7) * np.sin(np.pi * t / .2) ** 2 * .5)); put(b, slap(g, .7), .12, .8); return verb(b, ROOM, .26)
@snd('shuffle', -22)
def _():
    g = rng(12); b = new(.9)
    for i in range(20): e = T(.02); u = .5 * (i / 20) ** .85; put(b, st(bp(g.normal(size=len(e)), 1500, 8000) * np.exp(-e / .003) * g.uniform(.5, 1), g.uniform(-.5, .5)), u)
    put(b, slap(g), .52); return verb(b, ROOM, .22)
@snd('swap', -20)
def _():
    g = rng(13); b = new(.7); t = T(.26)
    for p in (-1, 1): x = air(.26, 700 if p < 0 else 1000, 3800, g, .6) * np.sin(np.pi * t / .26) ** 2 * .45; q = (np.linspace(-.8 * p, .8 * p, len(x)) + 1) * np.pi / 4; put(b, np.stack([x * np.cos(q), x * np.sin(q)], 1), 0 if p < 0 else .05)
    put(b, slap(g), .2); put(b, slap(g, .8), .28, .8); return verb(b, ROOM, .24)
# ---- 召喚：RANKが高いほど重く、長く、豪華に
@snd('sum1', -17)
def _(): g = rng(20); b = new(.7); put(b, slap(g, 1.3)); put(b, st(thud(g, 70, .3, .05) * .45), .06); put(b, st(blade(g, 2300, .5, .7) * .05, .2), .065); return verb(b, STONE, .22)
@snd('sum2', -15)
def _(): g = rng(21); b = new(1.2); put(b, slap(g, 1.4)); put(b, st(thud(g, 58, .5, .09) * .75), .06); put(b, st(plate(g, 390, .7) * .16), .062); put(b, st(blade(g, 1900, .9) * .09, .3), .07); put(b, debris(g, .22, 14), .08, .28); return verb(b, STONE, .28)
@snd('sum3', -12)
def _():
    g = rng(22); b = new(2.); put(b, st(crack(g)), 0, .7); put(b, st(thud(g, 48, .9, .17, 1.8)), .004); put(b, st(plate(g, 260, 1.1) * .24)); put(b, st(blade(g, 1600, 1.3) * .1, .3), .01); put(b, debris(g, .4, 30), .03, .4)
    put(b, brass((50, 57, 62), .7, g, .9, .3), .03, .55); put(b, spark(g, .5, 12, MINP, .1), .08); return verb(b, HALL, .24)
@snd('sum4', -10.5)
def _():
    g = rng(23); b = new(3.); put(b, st(crack(g)), 0, .9); put(b, st(thud(g, 42, 1.2, .24, 2.1)), .004); put(b, st(timp(38, 1.6, g)), .01, .7); put(b, st(plate(g, 190, 1.4) * .26)); put(b, st(blade(g, 1500, 1.8) * .12, -.3), .01); put(b, debris(g, .6, 46), .03, .45)
    put(b, brass((38, 50, 57, 62, 65), 1.1, g, 1.15, .5), .03, .62); put(b, choir((62, 65, 69), 1.5, g, .1, .8), .05, .6); put(b, spark(g, .9, 22, MINP, .11), .1); return verb(b, HALL, .27)
@snd('sum5', -9)
def _():
    g = rng(24); b = new(4.6); put(b, st(crack(g)), 0, 1.); put(b, st(thud(g, 36, 1.8, .36, 2.5)), .004); put(b, st(taiko(g, 1.4, 48)), .01, .7); put(b, st(plate(g, 150, 1.8) * .28)); put(b, st(blade(g, 1300, 2.4) * .13, -.3), .01); put(b, debris(g, .9, 70), .03, .5)
    put(b, brass((38, 45, 50, 57, 62, 66), .62, g, 1.25, .18), .03, .62); put(b, st(timp(38, 1.4, g)), .56, .6); put(b, brass((38, 45, 50, 57, 62, 66, 69, 74), 1.9, g, 1.35, .9), .58, .72); put(b, choir((62, 66, 69, 74), 2.5, g, .16, 1.3), .12, .85)
    put(b, st(bell(62, 2.6, 1, g)), .58, .35); put(b, spark(g, 1.6, 40, PENT, .11), .6); return verb(b, HALL, .3)
@snd('cut', -15)
def _():   # カットイン：帯が走りこむ
    g = rng(25); b = new(1.3); t = T(.5); e = np.where(t < .17, (t / .17) ** 2, np.exp(-(t - .17) / .11)); x = air(.5, 420, 5200, g, .75) * e; q = (np.linspace(-.9, .9, len(x)) + 1) * np.pi / 4; put(b, np.stack([x * np.cos(q), x * np.sin(q)], 1)); put(b, st(thud(g, 52, .6, .1)), .15, .7); put(b, st(blade(g, 2100, .9) * .1), .15); return verb(b, STONE, .3)
@snd('cutbig', -12)
def _():   # RANK9・10：ためてから開く
    g = rng(26); b = new(2.4); t = T(.62); x = air(.62, 180, 5200, g, .8) * (t / .62) ** 2.2; put(b, np.stack([x, np.roll(x, 500)], 1), 0, .7); put(b, brass((38, 45, 50), .62, g, .9, .03, 1.), 0, .45); put(b, st(taiko(g, 1.2, 50)), .62, 1.); put(b, choir((50, 57, 62), 1.2, g, .05, .8), .62, .7); put(b, st(blade(g, 1500, 1.4) * .13), .62); return verb(b, HALL, .28)
@snd('merge', -13)
def _():   # 合体：2つが吸いよせられて、ひとつになる
    g = rng(27); b = new(2.4); t = T(.34)
    for p in (-1, 1): x = air(.34, 500, 6000, g, .6) * (t / .34) ** 2.4 * .5; q = (np.linspace(.95 * p, 0, len(x)) + 1) * np.pi / 4; put(b, np.stack([x * np.cos(q), x * np.sin(q)], 1))
    put(b, gliss((62, 69, 74, 78), .075, .5, .12, g), .04); put(b, st(crack(g)), .34, .5); put(b, st(thud(g, 54, .8, .14)), .345, .9); put(b, st(plate(g, 480, .9) * .15), .345)
    for i, m in enumerate((62, 69, 74, 78, 81)): put(b, st(bell(m, 1.5, 1.1, g) * .2, (i - 2) * .3), .345 + i * .006)
    put(b, spark(g, .6, 18, PENT, .1), .4); return verb(b, HALL, .26)
@snd('rankup', -16)
def _(): g = rng(28); b = new(1.8); put(b, gliss((69, 74, 78, 81, 86), .06, 1.1, .24, g)); t = T(.35); put(b, st(air(.35, 700, 7000, g, .6) * np.sin(np.pi * t / .35) ** 1.5 * .16)); put(b, st(blade(g, 2400, .9) * .05), .24); put(b, spark(g, .5, 12, PENT, .1), .3); return verb(b, HALL, .25)
@snd('rankdown', -16)
def _():
    g = rng(29); b = new(1.4)
    for i in range(7): put(b, st(plate(g, 900 - i * 60, .25) * .18, g.uniform(-.5, .5)), i * .045 + g.uniform(0, .012))
    put(b, gliss((74, 70, 67, 62), .09, .8, .2, g), .08); put(b, st(thud(g, 50, .6, .12)), .42, .7); return verb(b, STONE, .3)
# ---- 戦い
@variants('slash', 3, -16)
def _(g):
    d = g.uniform(.2, .24); b = new(.7); t = T(d); c = d * .45; x = air(d, lambda u: 1000 + 4000 * np.exp(-((u - .45) / .2) ** 2), 0, g, .55) * np.exp(-((t - c) / (d * .2)) ** 2); q = (np.linspace(-.7, .7, len(x)) + 1) * np.pi / 4; put(b, np.stack([x * np.cos(q), x * np.sin(q)], 1), 0, .8); y = air(d, 500, 1400, g, .7) * np.exp(-((t - c) / (d * .24)) ** 2); put(b, st(y), 0, .55); put(b, st(blade(g, 2500 * g.uniform(.93, 1.07), .5) * .075, .3), c); return verb(b, STONE, .18)
@variants('slashbig', 2, -14)
def _(g):
    b = new(1.2); t = T(.34); x = air(.34, lambda u: 600 + 4300 * np.exp(-((u - .5) / .2) ** 2), 0, g, .7) * np.exp(-((t - .16) / .07) ** 2); q = (np.linspace(-.9, .9, len(x)) + 1) * np.pi / 4; put(b, np.stack([x * np.cos(q), x * np.sin(q)], 1)); put(b, st(blade(g, 1700, 1.) * .15, .3), .14); put(b, st(np.sin(swp(300, 70, .3)) * np.sin(np.pi * T(.3) / .3) * .35), .05); return verb(b, STONE, .26)
@variants('hit', 3, -14)
def _(g): b = new(.7); put(b, st(crack(g)), 0, .85); put(b, st(thud(g, 74 * g.uniform(.92, 1.08), .35, .06)), .001, .9); put(b, st(plate(g, 520 * g.uniform(.9, 1.1), .35) * .2)); put(b, debris(g, .1, 8, dur=.02), .01, .35); return verb(b, STONE, .2)
@variants('hitbig', 2, -11)
def _(g): b = new(1.4); put(b, st(crack(g, .2)), 0, 1.1); put(b, st(thud(g, 48, .9, .16, 2.2)), .001); put(b, st(plate(g, 300, .9) * .3)); put(b, st(blade(g, 1800, .9) * .1, .3)); put(b, debris(g, .35, 28), .012, .5); return verb(b, STONE, .3)
@snd('hurt', -11)
def _():   # 主人公に入った：重い一撃と、低くしずむうなり
    g = rng(36); b = new(1.7); put(b, st(crack(g)), 0, .6); put(b, st(thud(g, 44, 1., .2, 2.2))); put(b, st(taiko(g, .9, 56)), .004, .7); t = T(.8); put(b, st((np.sin(swp(155, 98, .8)) + np.sin(swp(164, 103, .8))) * np.exp(-t / .2) * .22)); put(b, debris(g, .2, 12, 500, 3000), .02, .35); return verb(b, STONE, .28)
@variants('guard', 2, -14)
def _(g): b = new(1.1); put(b, st(crack(g)), 0, .5); put(b, st(plate(g, 610 * g.uniform(.95, 1.05), 1.) * .5)); put(b, st(blade(g, 2900, .8) * .14, .4), .003); put(b, st(thud(g, 95, .2, .035) * .5)); return verb(b, STONE, .26)
@variants('break', 2, -12)
def _(g):   # ユニットをたおした：石像がくだける
    b = new(1.7); put(b, st(crack(g, .25)), 0, 1.); put(b, st(thud(g, 50, .8, .13, 1.9)), .002, .9); put(b, debris(g, .6, 80, 600, 7500, .035, 2.), .004, .75); t = T(.6); put(b, st(bp(g.normal(size=len(t)), 180, 1600) * np.exp(-t / .12) * .45))
    for _ in range(16): u = g.random() ** 1.6 * .45; put(b, st(modes([g.uniform(2400, 7500)], [1], [g.uniform(.02, .09)], .25, g, 20) * .12, g.uniform(-.9, .9)), .01 + u)
    return verb(b, STONE, .3)
@variants('coin', 3, -20)
def _(g):
    b = new(.8); f = 2750 * g.uniform(.95, 1.06); put(b, st(coin1(g, f, .6) * .5, -.1)); put(b, st(coin1(g, f * 1.12, .7) * .6, .15), .062 + g.uniform(0, .012)); e = T(.02); put(b, st(hp(g.normal(size=len(e)), 5000) * np.exp(-e / .0015) * .25)); return verb(b, ROOM, .24)
@snd('coins', -18)
def _():   # 売り買い：ひとつかみの金貨
    g = rng(41); b = new(1.3)
    for i in range(11): put(b, st(coin1(g, g.uniform(2300, 3600), .55) * g.uniform(.25, .55), g.uniform(-.7, .7)), .42 * (i / 11) ** .8 + g.uniform(0, .015))
    put(b, st(thud(g, 130, .15, .025) * .3)); return verb(b, ROOM, .28)
@snd('heal', -18)
def _():
    g = rng(42); b = new(2.); put(b, gliss((74, 78, 81, 86, 90), .07, 1.2, .2, g)); put(b, choir((69, 74, 78), .9, g, .2, .5), 0, .4); t = T(.6); put(b, st(air(.6, 1200, 5000, g, .8) * np.sin(np.pi * t / .6) ** 2 * .1)); put(b, spark(g, .7, 14, PENT, .08), .15); return verb(b, HALL, .3)
@snd('revive', -14)
def _():
    g = rng(43); b = new(3.); t = T(.6); put(b, st(air(.6, 300, 6500, g, .7) * (t / .6) ** 2 * .3)); put(b, gliss((62, 66, 69, 74, 78, 81, 86, 90), .055, 1.5, .18, g), .12); put(b, choir((62, 66, 69, 74), 1.7, g, .35, .9), .1, .8); put(b, st(thud(g, 60, .7, .13)), .55, .5); put(b, spark(g, 1., 24, PENT, .1), .55); return verb(b, HALL, .32)
@snd('equip', -16)
def _():   # 装備：鞘をすべる音 → カチャッ → 刃の余韻
    g = rng(44); b = new(1.2); t = T(.2); put(b, st(air(.2, 2600, 6800, g, .35) * (t / .2) ** 1.3 * .3, -.2)); put(b, st(blade(g, 2700, .3) * .06), .06)
    for u, q in ((.19, 1.), (.245, .7)): put(b, st(plate(g, 980 * g.uniform(.9, 1.1), .3) * .3 * q), u); put(b, st(crack(g, .05) * .35 * q), u)
    put(b, st(blade(g, 2250, 1.) * .12, .3), .25); return verb(b, STONE, .24)
@snd('buff', -20)
def _(): g = rng(45); b = new(1.); t = T(.24); put(b, st(air(.24, 600, 5500, g, .6) * np.sin(np.pi * t / .24) ** 1.5 * .25)); put(b, gliss((69, 76, 81), .05, .7, .2, g), .06); return verb(b, STONE, .3)
@snd('magic', -17)
def _():   # アイテム・スキルの発動
    g = rng(46); b = new(1.6); t = T(.4); put(b, st(air(.4, 400, 6500, g, .6) * np.sin(np.pi * (t / .4) ** 1.3) ** 1.5 * .4)); put(b, gliss((62, 69, 74, 81), .06, 1., .17, g), .05); put(b, spark(g, .6, 16, MINP, .1), .2); put(b, st(thud(g, 80, .4, .07) * .4), .1); return verb(b, HALL, .26)
@snd('show', -17)
def _(): g = rng(47); b = new(1.4); t = T(.22); put(b, st(air(.22, 500, 4200, g, .7) * (t / .22) ** 2 * .5)); put(b, slap(g, 1.5), .16); put(b, st(thud(g, 56, .5, .1)), .22, .6); put(b, st((bell(50, 1.1, .6, g) + bell(56, 1.1, .6, g)) * .18), .22); return verb(b, STONE, .32)
@snd('thunder', -10.5)
def _():
    g = rng(48); b = new(2.2); t = T(.3); z = hp(g.normal(size=len(t)), 1200) * (g.random(len(t)) < .12) * np.exp(-t / .09) * 2.2; put(b, st(z)); put(b, st(crack(g, .3)), .015, 1.3)
    for i in range(5): put(b, st(crack(g, .1), g.uniform(-.7, .7)), .02 + g.uniform(0, .13), .5)
    t = T(1.8); r = lp(g.normal(size=len(t)), 170, 1) * (.4 + .6 * np.abs(np.interp(t, np.linspace(0, 1.8, 14), g.uniform(0, 1, 14)))) * np.exp(-t / .45); put(b, st(r / np.abs(r).max()), .03, .9); put(b, st(thud(g, 40, 1., .2, 2.4)), .02); return verb(b, STONE, .3)
@snd('fire', -12)
def _():
    g = rng(49); b = new(1.8); t = T(1.1); e = np.minimum(1, t / .1) ** 2 * np.exp(-np.maximum(0, t - .1) / .26); put(b, st(lp(g.normal(size=len(t)), 900, 1) * e * .8 + air(1.1, 2400, 500, g, .9) * e * .5)); put(b, st(thud(g, 46, .9, .18, 2)), .09, .9)
    for _ in range(26): c = T(.012); put(b, st(hp(g.normal(size=len(c)), 2500) * np.exp(-c / .0015) * g.uniform(.1, .4), g.uniform(-.8, .8)), .15 + g.random() ** 1.4 * .8)
    return verb(b, STONE, .25)
@snd('poison', -19)
def _():
    g = rng(50); b = new(1.)
    for i in range(9): d = g.uniform(.05, .09); f = g.uniform(260, 620); put(b, st(np.sin(swp(f, f * g.uniform(1.6, 2.4), d)) * np.sin(np.pi * T(d) / d) ** .7 * g.uniform(.4, .9), g.uniform(-.5, .5)), i * .042 + g.uniform(0, .02))
    t = T(.5); put(b, st(bp(g.normal(size=len(t)), 2500, 7000) * np.exp(-t / .13) * .12)); put(b, st((bell(57, .7, .4, g) + bell(63, .7, .4, g)) * .13)); return verb(b, STONE, .28)
@snd('para', -18)
def _():
    g = rng(51); b = new(.9)
    for i in range(6): d = g.uniform(.03, .07); t = T(d); put(b, st(np.tanh(3 * np.sin(2 * np.pi * g.uniform(90, 140) * t + 5 * np.sin(2 * np.pi * g.uniform(700, 2100) * t))) * np.exp(-t / .03) * .35 + hp(g.normal(size=len(t)), 4000) * np.exp(-t / .012) * .4, g.uniform(-.6, .6)), i * .055 + g.uniform(0, .02))
    return verb(b, ROOM, .3)
@snd('stone', -17)
def _(): g = rng(52); b = new(1.1); put(b, debris(g, .4, 40, 400, 3200, .05, .8), 0, .6); put(b, st(crack(g)), .36, .7); put(b, st(thud(g, 72, .4, .06)), .36, .9); return verb(b, STONE, .26)
# ---- 番・先攻決め
@snd('myturn', -25)
def _(): g = rng(60); b = new(1.4); put(b, st(bell(74, .9, .7, g) * .3, -.25)); put(b, st(bell(81, 1.1, .7, g) * .34, .25), .11); put(b, st(timp(50, .5, g, .3) * .25)); return verb(b, STONE, .26)
@snd('foeturn', -24)
def _(): g = rng(61); b = new(1.); put(b, st(taiko(g, .6, 74) * .8, -.15)); put(b, st(taiko(g, .7, 62), .15), .16); return verb(b, STONE, .3)
@variants('tick', 2, -22)
def _(g): b = new(.25); put(b, st(modes(np.array([820, 1730, 3050]) * g.uniform(.98, 1.02), [1, .6, .3], [.02, .012, .007], .12, g))); put(b, st(thud(g, 150, .1, .018) * .35)); return verb(b, STONE, .16)
@snd('decide', -12)
def _(): g = rng(63); b = new(2.); put(b, st(crack(g)), 0, .7); put(b, st(taiko(g, 1.2, 52))); put(b, st(blade(g, 1900, 1.4) * .16, .2)); put(b, brass((50, 57, 62), .6, g, 1.1, .35), .01, .6); return verb(b, HALL, .27)
# ---- カードパック：袋 → ため → めくった等級
@snd('tear', -15)
def _():
    g = rng(70); b = new(1.5); t = T(.32); x = hp(g.normal(size=len(t)), 1500) * (g.random(len(t)) < .06 + .16 * t / .32) * 1.5 * np.minimum(1, t / .02) * np.minimum(1, (.32 - t) / .02); put(b, st(x)); put(b, st(air(.32, 2200, 6800, g, .6) * (t / .32) * .35)); put(b, st(thud(g, 82, .35, .06)), .3, .7); put(b, spark(g, .6, 18, PENT, .11), .3); return verb(b, STONE, .28)
def charge(d, seed, low):
    g = rng(seed); t = T(d); q = t / d; x = air(d, 220, 7800, g, .8) * q ** 2.4 * .6; s = 0
    for m in low: ph = swp(F(m) * .5, F(m), d, 1.5); s = s + sum(np.sin(ph * k * r) / k for k in (1, 2, 3, 4) for r in (.997, 1.003)) * .05
    tr = .55 + .45 * np.sin(2 * np.pi * np.cumsum(6 + 22 * q ** 2) / SR); y = (x + s * tr * q ** 1.2); b = np.stack([y, np.roll(y, 480) * np.minimum(1, t / .02)], 1); fade = np.minimum(1, (d - t) / .03)[:, None]; return verb(b * fade, STONE, .2)
S['charge1'] = (lambda: charge(.52, 71, (57, 64, 69)), -17, None); S['charge2'] = (lambda: charge(.78, 72, (50, 57, 62, 66)), -15, None); S['charge3'] = (lambda: charge(.87, 73, (50, 57, 62, 66, 69)), -14, None)
def reveal(seed, ms, heavy, tail, br=None, ch=None):
    g = rng(seed); b = new(tail); put(b, st(crack(g)), 0, .25 + .4 * heavy)
    if heavy: put(b, st(thud(g, 60 - 16 * heavy, .5 + heavy, .1 + .16 * heavy, 1.5 + heavy)), .003, .5 + .4 * heavy)
    for i, m in enumerate(ms): put(b, st(bell(m, min(2.6, tail * .7), 1.1, g) * .24, .8 * (-1) ** i * i / len(ms)), i * (.05 - .022 * heavy))
    if br: put(b, brass(br, tail * .36, g, 1.15, tail * .16), .02, .6)
    if ch: put(b, choir(ch, tail * .55, g, .1, tail * .3), .04, .75)
    put(b, spark(g, .35 + heavy * 1.1, int(12 + 34 * heavy), PENT, .1), .08); return verb(b, HALL, .3)
S['revSR'] = (lambda: reveal(74, (74, 78, 81, 86), 0., 1.6), -16, None); S['revSSR'] = (lambda: reveal(75, (62, 69, 74, 78, 81, 86), .5, 2.6, None, (62, 66, 69)), -13, None)
S['revUR'] = (lambda: reveal(76, (62, 69, 74, 78, 81, 86, 90), .9, 3.6, (38, 50, 57, 62, 66), (62, 66, 69, 74)), -11, None); S['revSP'] = (lambda: reveal(77, (62, 66, 69, 74, 78, 81, 86, 90, 93), 1., 4., (50, 57, 62, 66, 69), (66, 69, 74, 78)), -11, None)
# ---- 結果：短い曲（Dの長調／短調）
def tune(g, L, b, br=1.1, vol=.62):   # L＝(時刻, 長さ, 音の組)
    for u, d, ms in L: put(b, brass(ms, d, g, br, min(.4, d * .4)), u, vol)
@snd('win', -13)
def _():
    g = rng(80); b = new(3.6); tune(g, [(0, .13, (62, 66, 69)), (.15, .13, (62, 66, 69)), (.3, .13, (62, 66, 69)), (.45, .42, (66, 69, 74)), (.88, .2, (64, 69, 73)), (1.09, 1.2, (50, 62, 66, 69, 74))], b)
    for u, v in ((0, .5), (.45, .7), (1.09, 1.)): put(b, st(timp(38, 1.3, g)), u, v * .7)
    put(b, spark(g, 1., 22, PENT, .1), 1.1); return verb(b, HALL, .27)
@snd('clear', -11)
def _():
    g = rng(81); b = new(6.4); tune(g, [(0, .14, (62, 66, 69)), (.16, .14, (62, 66, 69)), (.32, .14, (62, 66, 69)), (.48, .5, (66, 69, 74)), (1., .26, (67, 71, 74)), (1.28, .26, (69, 73, 76)), (1.56, .56, (57, 66, 69, 74)), (2.14, .24, (55, 67, 71, 76)), (2.4, .24, (57, 69, 73, 76)), (2.66, 2.3, (38, 50, 62, 66, 69, 74, 78))], b, 1.2, .6)
    for u, v in ((0, .5), (.48, .7), (1.56, .7), (2.14, .5), (2.4, .6), (2.66, 1.1)): put(b, st(timp(38 if u != 2.14 else 43, 1.5, g)), u, v * .7)
    put(b, choir((62, 66, 69, 74), 2.6, g, .2, 1.3), 2.66, .9); put(b, st(plate(g, 330, 1.8) * .12 + blade(g, 2100, 1.8) * .1), 2.66); put(b, spark(g, 1.8, 46, PENT, .11), 2.7); return verb(b, HALL, .3)
@snd('lose', -16)
def _():
    g = rng(82); b = new(3.4); tune(g, [(0, .4, (57, 62, 65)), (.42, .4, (55, 58, 62)), (.84, 1.4, (45, 50, 53, 57))], b, .6, .6); put(b, st(timp(38, 1.8, g, .4)), .84, .8); return verb(b, HALL, .34)
@snd('over', -13)
def _():   # ゲームオーバー：ひびが入って、低くしずむ
    g = rng(83); b = new(5.2); put(b, st(crack(g, .3)), 0, 1.); put(b, debris(g, .7, 60), .01, .6); put(b, st(thud(g, 38, 1.6, .32, 2.3)), .002)
    tune(g, [(.35, .55, (50, 53, 57)), (.92, .55, (48, 51, 55)), (1.5, .6, (46, 50, 53)), (2.12, 2., (33, 45, 49, 52))], b, .65, .6); put(b, choir((50, 53, 57), 2.4, g, .4, 1.4), 1.5, .6); put(b, st(timp(33, 2., g, .5)), 2.12, .9); return verb(b, HALL, .34)
@snd('record', -12)
def _():
    g = rng(84); b = new(4.8); put(b, gliss((62, 66, 69, 74, 78, 81, 86), .05, 1.3, .2, g)); tune(g, [(.36, .16, (62, 66, 69)), (.54, .16, (64, 67, 71)), (.72, 1.9, (50, 57, 66, 69, 74))], b, 1.15); put(b, st(timp(38, 1.6, g)), .72, .8); put(b, choir((62, 66, 69), 2., g, .2, 1.), .72, .7); put(b, spark(g, 1.4, 32, PENT, .11), .75); return verb(b, HALL, .3)
@snd('medal', -15)
def _(): g = rng(85); b = new(2.4); put(b, st(plate(g, 700, .8) * .3)); put(b, st(crack(g, .06)), 0, .3); put(b, gliss((74, 78, 81, 86), .06, 1.5, .26, g), .03); put(b, spark(g, .7, 16, PENT, .1), .25); return verb(b, HALL, .28)
@snd('medalgold', -12)
def _():
    g = rng(86); b = new(4.); put(b, st(plate(g, 420, 1.2) * .3)); put(b, st(crack(g)), 0, .4); put(b, st(timp(38, 1.5, g)), 0, .7); tune(g, [(0, .15, (62, 66, 69)), (.17, .15, (64, 69, 73)), (.34, 1.4, (50, 62, 66, 69, 74))], b, 1.15); put(b, choir((62, 66, 69, 74), 1.7, g, .15, .9), .34, .8); put(b, spark(g, 1.2, 28, PENT, .11), .36); return verb(b, HALL, .3)
# ---------------------------------------------------------------- 仕上げ
def finish(x, lv, end):
    shelf = lambda f: (.42 + (f / 170) ** 2) / (1 + (f / 170) ** 2) / np.sqrt(1 + (36 / f) ** 4) * (1 + .38 * (f / 3000) ** 2) / (1 + (f / 3000) ** 2) / np.sqrt(1 + (f / 11000) ** 4)   # 低すぎる音と、耳につく高い音をしぼる
    x = np.stack([flt(x[:, c], shelf) for c in (0, 1)], 1); w = np.stack([hp(x[:, c], 260, 1) for c in (0, 1)], 1)   # 音量は、小さなスピーカーでも聞こえる高さで測ってそろえる
    e = np.sqrt(np.convolve((w ** 2).mean(1), np.ones(2400) / 2400, 'same')); pk = e.max()
    lv = lv if lv < -17 else -17 + (lv + 17) * .72
    x = x * 10 ** ((lv - 3) / 20) / pk; x = np.where(np.abs(x) > .6, np.sign(x) * (.6 + .35 * np.tanh((np.abs(x) - .6) / .35)), x)   # 出すぎた頭だけ丸める
    e = np.sqrt(np.convolve((x ** 2).mean(1), np.ones(960) / 960, 'same')); q = np.nonzero(e > e.max() * 10 ** (-40 / 20))[0]; n = min(len(x), q[-1] + 1)
    s = max(0, np.nonzero(np.abs(x).max(1) > 10 ** (-60 / 20))[0][0] - 24); x = x[s:n].copy(); f = min(len(x) // 3, int(.12 * SR)); x[-f:] *= (np.cos(np.linspace(0, np.pi, f)) * .5 + .5)[:, None]; return x
def save(p, x):
    w = wave.open(p, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes()); w.close()
def job(k):
    f, lv, end = S[k]; x = finish(f(), lv, end); save(f'{OUT}/{k}.wav', x); return x
def load(k): w = wave.open(f'{OUT}/{k}.wav'); return np.frombuffer(w.readframes(w.getnframes()), '<i2').reshape(-1, 2) / 32767
if __name__ == '__main__':
    from multiprocessing import Pool
    os.makedirs(OUT, exist_ok=True); parts = []; tb = {}; pos = .1; info = []
    head = new(.1); head[0:48] = .5   # 先頭の合図：圧縮でずれた分を、ゲーム側でこの合図から測って直す
    parts.append(head)
    only = sys.argv[2].split(',') if len(sys.argv) > 2 else list(S)   # 直した音だけ作り直せる
    with Pool(3) as P: P.map(job, [k for k in S if k in only], chunksize=1)
    xs = [load(k) for k in S]
    for k, x in zip(S, xs):
        d = len(x) / SR; tb[k] = [round(pos, 4), round(d, 4)]; parts += [x, new(.06)]; pos += d + int(.06 * SR) / SR; info.append((k, d, np.abs(x).max()))
    a = np.concatenate(parts); save(f'{OUT}/_all.wav', a); import imageio_ffmpeg
    subprocess.check_call([imageio_ffmpeg.get_ffmpeg_exe(), '-y', '-loglevel', 'error', '-i', f'{OUT}/_all.wav', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '112k', f'{OUT}/sfx.mp3'])
    json.dump(tb, open(f'{OUT}/sfx.json', 'w')); print(len(S), 'sounds', round(len(a) / SR, 1), 's', os.path.getsize(f'{OUT}/sfx.mp3') // 1024, 'KB')
