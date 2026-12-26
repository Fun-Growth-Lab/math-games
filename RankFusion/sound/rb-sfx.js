// ランクブレイカー専用の効果音。sfx.mp3（全部の音を1本につないだもの）を先に読みこんでおき、必要なところだけ鳴らす。
// 音量・設定画面・最初の操作のあつかいは、共通の fgl-sfx.js をそのまま使う（読みこめなかったときも、共通の音で鳴る）。
//   SFX.play('slash', {x:640, delay:.1, vol:.8, rate:1})   x＝鳴る場所（ゲーム画面の横 0〜1280）
//   音の作り方：make_sfx.py  →  sfx.mp3 と sfx.json（下の MAP）
(function () {
    const MAP = /*MAP*/{"tap1":[0.1,0.2463],"tap2":[0.4063,0.2479],"sel":[0.7142,0.2674],"ok":[1.0416,1.1703],"back":[2.2719,0.3315],"no":[2.6635,0.3478],"card1":[3.0712,0.2996],"card2":[3.4309,0.302],"card3":[3.7929,0.3032],"draw1":[4.1561,0.3134],"draw2":[4.5295,0.3143],"draw3":[4.9038,0.3146],"flip1":[5.2784,0.4241],"flip2":[5.7625,0.4234],"shuffle":[6.2459,0.8301],"swap":[7.136,0.5508],"sum1":[7.7468,0.814],"sum2":[8.6208,0.9194],"sum3":[9.6002,2.2035],"sum4":[11.8637,2.566],"sum5":[14.4897,3.7776],"cut":[18.3273,1.0927],"cutbig":[19.48,3.2356],"merge":[22.7756,2.6606],"rankup":[25.4963,2.5382],"rankdown":[28.0945,1.4629],"slash1":[29.6174,0.7655],"slash2":[30.4429,0.7977],"slash3":[31.3006,0.7947],"slashbig1":[32.1553,1.0956],"slashbig2":[33.3109,1.1364],"hit1":[34.5073,0.7754],"hit2":[35.3427,0.7779],"hit3":[36.1807,0.7731],"hitbig1":[37.0138,1.1049],"hitbig2":[38.1787,1.0876],"hurt":[39.3264,1.1973],"guard1":[40.5837,0.9678],"guard2":[41.6115,1.0741],"break1":[42.7456,0.9893],"break2":[43.7949,0.9897],"coin1":[44.8446,0.7779],"coin2":[45.6824,0.7698],"coin3":[46.5122,0.7722],"coins":[47.3444,0.9512],"heal":[48.3556,2.6239],"revive":[51.0395,3.1804],"equip":[54.2799,1.1945],"buff":[55.5344,1.2574],"magic":[56.8518,2.3405],"show":[59.2523,1.3907],"thunder":[60.703,1.5474],"fire":[62.3104,1.1934],"poison":[63.5638,1.2205],"para":[64.8443,0.4877],"stone":[65.392,1.2083],"myturn":[66.6603,1.4526],"foeturn":[68.173,1.2642],"tick1":[69.4972,0.6271],"tick2":[70.1843,0.659],"decide":[70.9033,2.2455],"tear":[73.2089,1.309],"charge1":[74.5779,1.1694],"charge2":[75.8073,1.4691],"charge3":[77.3364,1.5655],"revSR":[78.9618,2.5329],"revSSR":[81.5547,2.9296],"revUR":[84.5443,3.336],"revSP":[87.9403,3.4486],"win":[91.4489,3.8401],"clear":[95.349,6.7169],"lose":[102.126,3.7838],"over":[105.9697,5.3534],"record":[111.3831,4.2503],"medal":[115.6934,2.769],"medalgold":[118.5225,3.5139]}/*END*/;
    const VAR = {};   // slash1・slash2・slash3 → slash（毎回ちがうものを鳴らす）
    for (const k in MAP) { const m = /^(tap|card|draw|flip|slash|slashbig|hit|hitbig|guard|break|coin|tick)(\d)$/.exec(k); if (m) (VAR[m[1]] = VAR[m[1]] || []).push(k); }
    const ALIAS = { click: 'tap', select: 'sel', error: 'no', preview: 'coin' };
    const OLD = { tap: 'click', sel: 'select', no: 'error', card: 'place', draw: 'move', flip: 'swap', shuffle: 'discard', sum1: 'place', sum2: 'place', sum3: 'merge', sum4: 'crit', sum5: 'fanfare', cut: 'attack', cutbig: 'attack', rankup: 'levelup', rankdown: 'miss', slash: 'attack', slashbig: 'crit', hitbig: 'hit', break: 'garbagebreak', coins: 'buy', revive: 'heal', buff: 'item', magic: 'itemuse', show: 'select', thunder: 'crit', fire: 'hit', poison: 'miss', para: 'miss', stone: 'garbage', decide: 'ok', tear: 'discard', charge1: 'itemuse', charge2: 'itemuse', charge3: 'itemuse', revSR: 'chest', revSSR: 'bigclear', revUR: 'record', revSP: 'crown', win: 'clearstage', clear: 'fanfare', lose: 'hurt', over: 'gameover', medal: 'unlock', medalgold: 'fanfare' };
    const WOB = /^(tap|card|draw|flip|slash|slashbig|hit|hitbig|guard|break|coin|equip|swap)$/;   // 少しずつ高さを変えて、同じ音のくり返しに聞こえないようにする
    const SOLO = /^(win|clear|lose|over|record|medalgold)$/;                                    // 曲になっている音：前の長い音をひかせる
    const DUCK = { sum4: 1400, sum5: 2600, revSSR: 1300, revUR: 2200, revSP: 2400, win: 2800, clear: 5200, lose: 2600, over: 4400, record: 3000, medalgold: 2300 };   // BGMを少し下げる長さ
    const BASE = .56, MAXV = 26;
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
