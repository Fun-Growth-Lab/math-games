// ランクブレイカー専用の効果音。sfx.mp3（全部の音を1本につないだもの）を先に読みこんでおき、必要なところだけ鳴らす。
// 音量・設定画面・最初の操作のあつかいは、共通の fgl-sfx.js をそのまま使う（読みこめなかったときも、共通の音で鳴る）。
//   SFX.play('slash', {x:640, delay:.1, vol:.8, rate:1})   x＝鳴る場所（ゲーム画面の横 0〜1280）
//   音の作り方：make_sfx.py  →  sfx.mp3 と sfx.json（下の MAP）
(function () {
    const MAP = /*MAP*/{"tap1":[0.1,0.246],"tap2":[0.406,0.2678],"sel":[0.7337,0.2557],"ok":[1.0494,1.1985],"back":[2.3079,0.3298],"no":[2.6977,0.3691],"card1":[3.1268,0.3],"card2":[3.4868,0.3026],"card3":[3.8494,0.3019],"draw1":[4.2113,0.3262],"draw2":[4.5975,0.3271],"draw3":[4.9846,0.3281],"flip1":[5.3727,0.426],"flip2":[5.8587,0.4243],"shuffle":[6.343,0.8309],"swap":[7.2339,0.5489],"sum1":[7.8428,0.8141],"sum2":[8.717,0.9945],"sum3":[9.7714,2.2276],"sum4":[12.0591,2.7536],"sum5":[14.8726,3.7766],"cut":[18.7093,1.1028],"cutbig":[19.872,3.2746],"merge":[23.2066,2.501],"rankup":[25.7676,2.8125],"rankdown":[28.6401,1.4596],"slash1":[30.1597,0.849],"slash2":[31.0687,0.8435],"slash3":[31.9722,0.8473],"slashbig1":[32.8795,1.251],"slashbig2":[34.1906,1.1771],"hit1":[35.4277,0.7837],"hit2":[36.2714,0.7826],"hit3":[37.1139,0.7816],"hitbig1":[37.9555,1.1057],"hitbig2":[39.1213,1.107],"hurt":[40.2882,1.1974],"guard1":[41.5456,0.9748],"guard2":[42.5804,1.0626],"break1":[43.703,1.0953],"break2":[44.8583,1.0906],"coin1":[46.0089,0.7912],"coin2":[46.8601,0.7852],"coin3":[47.7053,0.7718],"coins":[48.5371,0.9549],"heal":[49.5521,2.5574],"revive":[52.1695,3.1328],"equip":[55.3622,1.2045],"buff":[56.6268,1.1779],"magic":[57.8646,2.321],"show":[60.2456,1.3081],"thunder":[61.6137,1.7374],"fire":[63.4111,1.1921],"poison":[64.6632,1.2202],"para":[65.9434,0.4965],"stone":[66.4999,1.211],"myturn":[67.7709,1.4948],"foeturn":[69.3257,1.2646],"tick1":[70.6503,0.6344],"tick2":[71.3447,0.7166],"decide":[72.1213,2.2907],"tear":[74.472,1.3619],"charge1":[75.894,1.2212],"charge2":[77.1751,1.4761],"charge3":[78.7113,1.6179],"revSR":[80.3892,2.4893],"revSSR":[82.9385,2.9312],"revUR":[85.9297,3.3224],"revSP":[89.3121,3.4795],"win":[92.8517,3.7748],"clear":[96.6864,6.6808],"lose":[103.4272,3.6794],"over":[107.1667,5.2571],"record":[112.4838,4.2122],"medal":[116.756,2.8085],"medalgold":[119.6245,3.5252]}/*END*/;
    const VAR = {};   // slash1・slash2・slash3 → slash（毎回ちがうものを鳴らす）
    for (const k in MAP) { const m = /^(tap|card|draw|flip|slash|slashbig|hit|hitbig|guard|break|coin|tick)(\d)$/.exec(k); if (m) (VAR[m[1]] = VAR[m[1]] || []).push(k); }
    const ALIAS = { click: 'tap', select: 'sel', error: 'no', preview: 'coin' };
    const OLD = { tap: 'click', sel: 'select', no: 'error', card: 'place', draw: 'move', flip: 'swap', shuffle: 'discard', sum1: 'place', sum2: 'place', sum3: 'merge', sum4: 'crit', sum5: 'fanfare', cut: 'attack', cutbig: 'attack', rankup: 'levelup', rankdown: 'miss', slash: 'attack', slashbig: 'crit', hitbig: 'hit', break: 'garbagebreak', coins: 'buy', revive: 'heal', buff: 'item', magic: 'itemuse', show: 'select', thunder: 'crit', fire: 'hit', poison: 'miss', para: 'miss', stone: 'garbage', decide: 'ok', tear: 'discard', charge1: 'itemuse', charge2: 'itemuse', charge3: 'itemuse', revSR: 'chest', revSSR: 'bigclear', revUR: 'record', revSP: 'crown', win: 'clearstage', clear: 'fanfare', lose: 'hurt', over: 'gameover', medal: 'unlock', medalgold: 'fanfare' };
    const WOB = /^(tap|card|draw|flip|slash|slashbig|hit|hitbig|guard|break|coin|equip|swap)$/;   // 少しずつ高さを変えて、同じ音のくり返しに聞こえないようにする
    const SOLO = /^(win|clear|lose|over|record|medalgold)$/;                                    // 曲になっている音：前の長い音をひかせる
    const DUCK = { sum4: 1400, sum5: 2600, revSSR: 1300, revUR: 2200, revSP: 2400, win: 2800, clear: 5200, lose: 2600, over: 4400, record: 3000, medalgold: 2300 };   // BGMを少し下げる長さ
    const BASE = .36, MAXV = 26;
    function create(opts) {
        const base = window.FGLSfx.create(opts), oldPlay = base.play.bind(base);
        let ac = null, master = null, buf = null, zero = 0, gesture = false; const at = {}, last = {}, live = [], hist = [];
        const gain = () => BASE * Math.pow(base.volume / 5, 1.4);
        // 読みこみ：最初の操作を待たずに終わらせておく（鳴らすときに遅れないように）
        const load = () => fetch(opts.src).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => new Promise((ok, no) => { const O = window.OfflineAudioContext || window.webkitOfflineAudioContext, o = new O(2, 1, 48000), p = o.decodeAudioData(b, ok, no); if (p && p.catch) p.catch(no); })).then(b => {
            const d = b.getChannelData(0); let i = 0; while (i < 12000 && Math.abs(d[i]) < .15) i++;   // 先頭の合図をさがし、圧縮でずれた分を直す
            zero = i < 12000 ? i / b.sampleRate : 0; buf = b;
        }).catch(() => { buf = null; });
        if (document.readyState === 'complete') load(); else window.addEventListener('load', load);
        function audio() {
            if (!ac) {
                ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); master = ac.createGain(); master.gain.value = gain();
                const c = ac.createDynamicsCompressor(); c.threshold.value = -9; c.knee.value = 8; c.ratio.value = 12; c.attack.value = .002; c.release.value = .16;   // 重なったときの音割れどめ
                master.connect(c); c.connect(ac.destination);
            }
            if (ac.state !== 'running') ac.resume();
            return ac;
        }
        const fade = (v, s) => { try { const t = ac.currentTime; v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, s / 3); v.s.stop(t + s * 1.5); } catch (e) {} v.dead = true; };
        ['pointerdown', 'keydown', 'touchstart', 'touchend', 'click'].forEach(ev => document.addEventListener(ev, () => { gesture = true; if (base.volume > 0 && (!ac || ac.state !== 'running')) try { audio(); } catch (e) {} }, { capture: true, passive: true }));
        base.play = function (name, o) {
            o = o && typeof o === 'object' ? o : {}; name = ALIAS[name] || name;
            const vs = VAR[name] || (MAP[name] ? [name] : null);
            if (base.volume <= 0 || !gesture) return;
            const now = performance.now() + (o.delay || 0) * 1000;
            if (Math.abs(now - (last[name] ?? -1e9)) < 45) return; last[name] = now;
            hist.push(name); if (hist.length > 400) hist.shift();
            if (!buf || !vs) { const f = OLD[name] || name; if (o.delay) setTimeout(() => oldPlay(f), o.delay * 1000); else oldPlay(f); return; }
            try {
                const a = audio(); master.gain.value = gain();
                let i = Math.floor(Math.random() * vs.length); if (vs.length > 1 && i === at[name]) i = (i + 1) % vs.length; at[name] = i;
                const [p, d] = MAP[vs[i]], off = o.off || 0, t = a.currentTime + (o.delay || 0), s = a.createBufferSource(), g = a.createGain();
                for (let j = live.length; j--;) if (live[j].dead) live.splice(j, 1);
                if (SOLO.test(name)) live.forEach(v => { if (v.d > .9) fade(v, .35); });
                const same = live.filter(v => v.n === name && !v.dead); if (same.length >= 3) fade(same[0], .08);
                if (live.length >= MAXV) fade(live[0], .08);
                s.buffer = buf; s.playbackRate.value = (o.rate || 1) * (WOB.test(name) ? 1 + (Math.random() - .5) * .07 : 1); g.gain.value = (o.vol ?? 1) * (WOB.test(name) ? .92 + Math.random() * .16 : 1);
                s.connect(g);
                if (o.x != null && a.createStereoPanner) { const q = a.createStereoPanner(); q.pan.value = Math.max(-.6, Math.min(.6, (o.x - 640) / 640 * .7)); g.connect(q); q.connect(master); } else g.connect(master);
                const v = { n: name, s, g, d: d - off }; live.push(v); s.onended = () => { v.dead = true; };
                s.start(t, zero + p + off, d - off);   // MAP の時刻は、先頭の合図からの位置
                if (DUCK[name] && opts.bgm && opts.bgm()) { const b = opts.bgm(); if (b.duck) b.duck(.38, DUCK[name] + (o.delay || 0) * 1000); }
            } catch (e) { oldPlay(OLD[name] || name); }
        };
        base.onChange(() => { if (master) master.gain.value = gain(); });
        Object.defineProperty(base, 'ready', { get: () => !!buf }); base.hist = hist; base.names = Object.keys(MAP);
        base._ctx = () => ({ ac, live: live.filter(v => !v.dead).length, zero });
        return base;
    }
    window.RBSfx = { create, MAP };
})();
