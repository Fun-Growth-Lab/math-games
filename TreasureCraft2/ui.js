// トレジャー＆クラフト2: 画面と操作(HUD・持ち物・クラフト・地図・タイトル・ランキング・チュートリアル)
'use strict';
const $ = id => document.getElementById(id);
const SFX = FGLSfx.create({ key: 'treasurecraft2' });
const BGM = FGLBgm.create({ key: 'treasurecraft2' });
// ことば: 道具の名前の組み立てと「木」(素材)の名前
if (LANG !== 'ja') { HEADS.wood.n = LANG === 'en' ? 'Wood' : 'き'; toolName = i18nToolName; }
const MOVE_MS = 125, SWIM_MS = 240, FIRST_REPEAT_MS = 190;
const moveWait = () => TILE[getT(S.f, S.x, S.y)].swim ? SWIM_MS : MOVE_MS;
let ctrlHeld = false;   // Ctrl を押しているあいだは 向きを変えずに歩く
let strafe = false;     // 向き固定ボタン: 押すと 向きを変えずに歩く(もう一度押すと もどる)
let mode = 'title', held = null, holdLock = false, nextAct = 0, turnOnly = false, autoPath = [], logs = [], stageScale = 1, stageRot = false;

// ---------- 舞台の大きさ ----------
function fit() {
    const w = innerWidth, h = innerHeight, st = $('stage');
    stageRot = h > w;
    if (stageRot) {
        stageScale = Math.min(h / 1280, w / 720);
        st.style.transform = 'translate(' + ((w + 720 * stageScale) / 2) + 'px,' + ((h - 1280 * stageScale) / 2) + 'px) rotate(90deg) scale(' + stageScale + ')';
    } else {
        stageScale = Math.min(w / 1280, h / 720);
        st.style.transform = 'translate(' + ((w - 1280 * stageScale) / 2) + 'px,' + ((h - 720 * stageScale) / 2) + 'px) scale(' + stageScale + ')';
    }
}
addEventListener('resize', fit); fit();
// タッチの機器では、指で押せる大きさ(十字1つが実寸56px以上)になるよう操作部品を広げる
function fitTouch() {
    if (!window.matchMedia || !matchMedia('(pointer: coarse)').matches || document.body.classList.contains('haskeys')) { document.body.classList.remove('bigui'); return; }
    const k = Math.max(1, Math.min(1.7, 56 / (78 * stageScale)));
    const left = 14 + 156 * k + 10, right = 216 * k + 24, kh = Math.max(1, Math.min(k, (1280 - left - right) / 586));
    document.body.classList.add('bigui');
    const st = document.body.style;
    st.setProperty('--k', k); st.setProperty('--kh', kh); st.setProperty('--hl', Math.max(left, Math.min((1280 - 586 * kh) / 2, 1280 - right - 586 * kh)) + 'px');   // 手持ちは できるだけ画面のまん中に st.setProperty('--logb', (98 * kh + 14) + 'px');
}
addEventListener('resize', fitTouch); fitTouch();
function clientToStage(cx, cy) {
    const r = $('stage').getBoundingClientRect();
    if (stageRot) return [(cy - r.top) / stageScale, 720 - (cx - r.left) / stageScale];
    return [(cx - r.left) / stageScale, (cy - r.top) / stageScale];
}

// ---------- ゲームから画面への指示 ----------
Object.assign(H, {
    // 向き・形を えらぶ: 絵のボタン(タッチ / 矢印と Z)。同じ物を えらべば ターンは進まない
    openTurn(x, y) {
        const ch = turnChoices(x, y);
        if (!ch) return;
        const wire = isWire(getT(S.f, x, y)), cls = wire ? 'wire' : ch.list.length === 4 ? 'cross' : 'two';
        dialog('<h2>' + (wire ? '形をえらぶ' : '向きをえらぶ') + '</h2><div class="turngrid ' + cls + '">' + ch.list.map((c, i) => '<button class="turnbtn' + (i === ch.cur ? ' go' : '') + '" id="tn' + i + '"></button>').join('') + '</div><div class="row"><button class="wbtn" id="tn-back">もどる</button></div>', b => {
            ch.list.forEach((c, i) => { const el = b.querySelector('#tn' + i); el.appendChild(turnThumb(x, y, c)); if (cls === 'cross') { const v = rv(DIR4[i][0], DIR4[i][1]); el.style.gridArea = 'nesw'[dirIndex(v)]; } el.onclick = () => { closeDialog(); if (i !== ch.cur) applyTurn(x, y, c); }; });
            b.querySelector('#tn-back').onclick = closeDialog;
            setKf(b.querySelector('#tn' + ch.cur));
        });
    },
    log(text, cls) { logs.push({ text, cls, at: performance.now() }); if (logs.length > 3) logs.shift(); drawLog(); },
    gain(id, n) {
        // まだ出ていない同じ物は まとめる(連続で掘っても文字がたまり続けないように)
        const q = FX.gains.find(g => g.id === id);
        if (q) q.n += n; else FX.gains.push({ id, n });
        VIEW.needDraw = true;
    },
    float(x, y, text, c, big) {
        FX.floats.push({ x, y, z: 1, text, c, life: 1, size: big ? 30 : 20 });
        if (big && x === S.x && y === S.y) P.flash = 1;
        VIEW.needDraw = true;
    },
    chips(x, y, c) {
        if (Math.abs(x - S.x) + Math.abs(y - S.y) === 1) { P.ax = (x - S.x) * .3; P.ay = (y - S.y) * .3; }   // たたく動き
        for (let i = 0; i < 6; i++) FX.parts.push({ x: x + .5, y: y + .5, z: .5, vx: (Math.random() - .5) * 3, vy: (Math.random() - .5) * 3, vz: 1 + Math.random() * 2, c, life: .5 });
        VIEW.needDraw = true;
    },
    shake(n) { VIEW.shake = Math.max(VIEW.shake, n); },
    sfx(n) { SFX.play(n); },
    slash(x, y, crit) { FX.slashes.push({ x, y, crit, life: 1 }); P.ax = Math.sign(x - S.x) * .35; P.ay = Math.sign(y - S.y) * .35; },
    shot(x0, y0, x1, y1, c, arrow) { FX.shots.push({ x0, y0, x1, y1, c, arrow, t: 0 }); VIEW.needDraw = true; },
    seen(f, cx, cy) { mapPaint(f, cx, cy); },
    achieve(a) { achQueue.push(a); showAchToast(); },
    refresh() { refreshHud(); VIEW.needDraw = true; },
    banner(a, b) { showBanner(a, b); },
    floorFx(text) { fadeFx(text); },
    dead(src) { holdLock = true; autoPath = []; setTimeout(showDead, 50, src); },
    victory() { setTimeout(showVictory, 1200); },
    openCraft(st, x, y) { panelTarget = { x, y, st }; openPanel(st === 'furnace' ? 'make' : st === 'anvil' ? 'forge' : st === 'ench' ? 'ench' : 'tool', true); },
    openChest(k, cap) { openChest(k, cap); },
    openBed(x, y) { openBedDialog(x, y); },
    openTrade(m) { openTrade(m); },
    stopHold() { holdLock = true; autoPath = []; fishing = null; },
    clearPath() { autoPath = []; }
});
// 実績の知らせ: 順番に出す。操作は止めない
const achQueue = [];
let achShowing = false;
function showAchToast() {
    if (achShowing || !achQueue.length) return;
    const a = achQueue.shift(), el = $('ach-toast');
    achShowing = true;
    el.innerHTML = '<b>🏆 実績 ' + a.n + '</b><span>' + a.d + '</span>';
    el.classList.add('on');
    SFX.play('unlock');
    setTimeout(() => { el.classList.remove('on'); setTimeout(() => { achShowing = false; showAchToast(); }, 350); }, 2800);
}
function drawLog() {
    const now = performance.now();
    logs = logs.filter(l => now - l.at < 4500);
    $('log').innerHTML = logs.map(l => '<div class="' + (l.cls || '') + '">' + l.text + '</div>').join('');
}
setInterval(() => { if (logs.length) drawLog(); }, 800);
function showBanner(a, b) {
    const el = $('banner'); el.querySelector('b').textContent = a; el.querySelector('span').textContent = b || '';
    el.style.opacity = 1;
    clearTimeout(showBanner.t); showBanner.t = setTimeout(() => el.style.opacity = 0, 2400);
}
function fadeFx(text) {
    // 先の階が 一瞬見えないように、暗くするのは すぐ(明けるときだけ ゆっくり)
    const el = $('fade'); el.textContent = text || '';
    el.style.transition = 'none'; el.style.opacity = 1; void el.offsetWidth; el.style.transition = '';
    clearTimeout(fadeFx.t); fadeFx.t = setTimeout(() => { snapView(); el.style.opacity = 0; }, 420);
}

// ---------- HUD ----------
function slotHtml(s, opt) {
    opt = opt || {};
    let inner = '';
    if (s) {
        if (s.tool) {
            const st = toolStats(s.tool);
            inner = '<img src="' + toolIconUrl(s.tool) + '" alt=""><span class="dur"><i style="width:' + Math.max(3, 100 * s.tool.d / st.dur) + '%;background:' + matColor(s.tool) + '"></i></span>' + (s.tool.eq ? '<span class="eq">E</span>' : '');
        } else {
            const u = iconUrl(s.id);
            inner = (u ? '<img src="' + u + '" alt="">' : '<span class="emo">' + (ITEM[s.id].e || '❔') + '</span>') + (infItem(s.id) ? '<span class="n">∞</span>' : s.n > 1 ? '<span class="n">' + s.n + '</span>' : '');
        }
    }
    return '<button class="slot' + (opt.sel ? ' sel' : '') + '" data-i="' + opt.i + '"' + (s ? ' data-tip="' + slotTip(s) + '"' : '') + '>' + (opt.key ? '<span class="key">' + opt.key + '</span>' : '') + inner + '</button>';
}
const TOOL_KIND_KEYS = Object.keys(TOOL_KINDS);
function matColor(t) { return ({ wood: '#a8743c', stone: '#8e8e8a', bone: '#d8d0b8', copper: '#e08a4a', gold: '#ffd84a', iron: '#b8c0c8', ancient: '#5ac8a8', star: '#7fe8ff', demon: '#a030b0', hide: '#9c6a3c' })[t.a] || '#6ad05a'; }
function slotTip(s) {
    if (s.tool) { const q = toolStats(s.tool); return tr(toolName(s.tool)) + ' ' + (isArmor(s.tool.k) ? trf('守り{0}', q.def) : s.tool.k === 'bow' ? trf('攻撃{0}', q.atk) + ' ' + trf('射程{0}', q.range) : trf('攻撃{0}', q.atk) + ' ' + trf('掘る力{0}', q.mine)) + ' ' + trf('耐久{0}/{1}', s.tool.d, q.dur); }
    const it = ITEM[s.id];
    return tr(it.n) + (it.food ? ' ' + trf('満腹+{0}', it.food) : '') + (it.heal ? ' HP+' + it.heal : '') + (it.desc ? ' ' + tr(it.desc) : '');
}
// アイテム名の札。マウスは乗せるだけ、タッチは長押しで出る。下の枠をえらんだときも少しだけ出る
let tipTimer = null, tipLong = false, tipHideT = null;
function showTip(el) {
    const tip = $('tip');
    tip.textContent = el.dataset.tip;
    const r = el.getBoundingClientRect(), p = clientToStage(r.x + r.width / 2, r.y + r.height / 2);
    tip.classList.remove('hidden');
    const half = el.offsetHeight / 2 + 6, w = tip.offsetWidth;
    tip.style.left = Math.max(w / 2 + 6, Math.min(1280 - w / 2 - 6, p[0])) + 'px';
    tip.style.top = (p[1] - half) + 'px';
}
const hideTip = () => { $('tip').classList.add('hidden'); };
function flashTip(el) { showTip(el); clearTimeout(tipHideT); tipHideT = setTimeout(hideTip, 1500); }
$('stage').addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const el = e.target.closest && e.target.closest('.slot[data-tip]'); if (el) { clearTimeout(tipHideT); showTip(el); } else if (!tipHideT) hideTip(); });
$('stage').addEventListener('pointerout', e => { if (e.pointerType === 'mouse' && e.target.closest && e.target.closest('.slot[data-tip]')) hideTip(); });
$('stage').addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    const el = e.target.closest && e.target.closest('.slot[data-tip]');
    if (el) tipTimer = setTimeout(() => { tipLong = true; showTip(el); }, 350);
});
['pointerup', 'pointercancel'].forEach(n => $('stage').addEventListener(n, () => { clearTimeout(tipTimer); if (tipLong) { hideTip(); setTimeout(() => { tipLong = false; }, 60); } }));
$('stage').addEventListener('click', e => { if (tipLong) { e.stopPropagation(); e.preventDefault(); tipLong = false; } }, true);   // 長押しのあとは 押したことにしない
let lastHot = '';
// コンパス: 世界の北が 画面のどちらか(画面を回すと 回る)
function updateCompass() {
    const v = rv(0, -1), p = pj(v[0], v[1], 0), ang = Math.atan2(p[0], -p[1]);
    $('cmp-needle').setAttribute('transform', 'rotate(' + (ang * 180 / Math.PI).toFixed(1) + ' 30 30)');
    const t = $('cmp-n'); t.setAttribute('x', (30 + Math.sin(ang) * 16).toFixed(1)); t.setAttribute('y', (30 - Math.cos(ang) * 16).toFixed(1));
}
function refreshHud() {
    if (!S || mode !== 'play') return;
    updateCompass();
    TOOL_KIND_KEYS.forEach(equipped);   // 装備の印をそろえる
    const mx = maxHp();
    $('hp-fill').style.width = Math.max(0, 100 * S.hp / mx) + '%'; $('hp-num').textContent = Math.max(0, S.hp) + '/' + mx;
    $('food-fill').style.width = S.hunger + '%'; $('food-num').textContent = S.hunger + '/100';
    { const low = S.hp > 0 && S.hp <= mx * .3 ? 'hp' : S.hunger <= 30 ? 'food' : ''; const el = $('lowfx'); if (el.className !== low) el.className = low; }
    const am = airMax(), air = S.air === undefined ? am : S.air;
    $('air-row').classList.toggle('hidden', air >= am);
    $('air-fill').style.width = (100 * air / am) + '%'; $('air-num').textContent = air + '/' + am;
    const dir = bossDirection();
    $('clock').innerHTML = (S.reb ? '<b class="rebb notr">' + trf('転生{0}回目', S.reb) + '</b>' : '') + (isNight() ? '🌙' : '☀️') + ' ' + dayNo() + '日目 ' + hourStr() + '<small><span>' + FLOOR_NAME[S.f] + '</span>' + (S.f === 0 ? '・<span>' + BIOME_NAME[biomeAt(S.x, S.y)] + '</span>' : '') + (dir ? '・<span>' + trf('魔王城 {0} {1}マス', dir.name, dir.dist) + '</span>' : '') + '</small>';
    const gi = goalIndex();
    // 目標の帯: 魔王をたおしたあとは OKで消せる。転生した世界では 出さない
    const done = !circuitMode() && gi < 0;
    $('goal').classList.toggle('hidden', !circuitMode() && (!!S.reb || (done && !!S.goalOff)));
    if (done) { if (!$('goal-ok')) { $('goal').innerHTML = '<span>魔王をたおした! 自由に遊ぼう</span><button class="wbtn" id="goal-ok">OK</button>'; $('goal-ok').onclick = () => { S.goalOff = 1; SFX.play('select'); refreshHud(); }; } }
    else $('goal').textContent = circuitMode() ? '回路モード: 自由に回路をつくろう' : '目標: ' + GOALS[gi].t;
    // できることに合わせて ボタンの文字を変える。2つあるときだけ もう1つのボタンを出す
    // 「ほる」ボタン: 前のマスに合わせて こうげき・ほる・こわす。使う道具の絵(なければ手)。できないときは うすく
    { const di = digInfo(), bt = $('btn-dig'), ic = bt.querySelector('b'), tl = di.tool, k = tl ? tl.k + tl.a + tl.b + (tl.gem ? 'g' : '') : 'hand'; if (ic.dataset.k !== k) { ic.dataset.k = k; ic.innerHTML = tl ? toolImg(tl) : '✋'; } bt.querySelector('span').textContent = di.l; bt.classList.toggle('dim', !di.ok); }
    const acts = useActions(), lab = $('btn-use').querySelector('span'), b2 = $('btn-use2');
    lab.textContent = acts[0] ? acts[0].l : useHint ? useHint.l : 'つかう';
    $('btn-use').classList.toggle('dim', !acts[0]);
    b2.classList.toggle('hidden', !acts[1]);
    if (acts[1]) b2.querySelector('span').textContent = acts[1].l;
    const key = JSON.stringify([S.inv.slice(0, HOT_SIZE), S.sel]);
    if (key !== lastHot) {
        lastHot = key;
        let h = '';
        for (let i = 0; i < HOT_SIZE; i++) h += slotHtml(S.inv[i], { i, sel: i === S.sel, key: String(i + 1) });
        $('hot').innerHTML = h;
    }
}
$('hot').addEventListener('click', e => {
    const b = e.target.closest('.slot'); if (!b) return;
    selectSlot(+b.dataset.i);
});
// 枠をえらぶ。道具をえらぶと それを装備する
function selectSlot(i) {
    S.sel = i;
    const s = S.inv[i];
    if (s && s.tool) equipTool(s.tool); else SFX.play('select');
    lastHot = ''; refreshHud();
    const el = $('hot').querySelector('.slot.sel');
    if (el && el.dataset.tip) flashTip(el); else hideTip();
}

// ---------- 操作 ----------
const overlayOpen = () => ['panel', 'chest-modal', 'map-modal', 'dialog'].some(id => !$(id).classList.contains('hidden'));
const canAct = () => mode === 'play' && !overlayOpen() && S.hp > 0;
let useHeld = false;   // 「つかう」(Z・ボタン)を押している間
// d は 画面の向き(矢印)。画面を回していても 見たとおりの方向へ進む
function doDir(d) {
    const w = rvInv(d[0], d[1]);
    if (turnOnly) { S.face = w; turnOnly = false; $('btn-turn').classList.remove('on'); VIEW.needDraw = true; refreshHud(); return; }
    step(w[0], w[1], ctrlHeld || strafe);
    if (useHeld && S.hp > 0) { sowWalking(); lastHot = ''; refreshHud(); }
}
addEventListener('keydown', e => { if (e.key === 'z' || e.key === 'Z' || e.key === ' ' || e.key === 'Enter') useHeld = true; });
addEventListener('keyup', e => { if (e.key === 'z' || e.key === 'Z' || e.key === ' ' || e.key === 'Enter') useHeld = false; });
addEventListener('blur', () => { useHeld = false; });
function pressDir(d) {
    autoPath = [];
    held = d; holdLock = false;
    if (canAct()) { if (performance.now() < nextAct && TILE[getT(S.f, S.x, S.y)].swim) return; doDir(d); nextAct = performance.now() + Math.max(FIRST_REPEAT_MS, moveWait()); }
}
function releaseDir(d) { if (!d || (held && held[0] === d[0] && held[1] === d[1])) { held = null; holdLock = false; } }
addEventListener('keydown', () => { document.body.classList.add('haskeys'); fitTouch(); }, { once: true });   // キーボードがあるとわかったらキー表示を出す
const KEYS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0], W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0] };
addEventListener('keyup', e => { ctrlHeld = e.ctrlKey; });
addEventListener('keydown', e => {
    ctrlHeld = e.ctrlKey;
    if (e.target && e.target.tagName === 'INPUT') {
        if (e.key === 'Enter') { const g = $('dialog-box').querySelector('.go'); if (g) g.click(); }
        if (e.key === 'Escape') e.target.blur();
        return;
    }
    if (navKey(e)) return;
    if (mode !== 'play') return;
    if (e.key === 'Escape') { if (canAct()) openMenu(); return; }
    if ((e.key === 'h' || e.key === 'H') && canAct()) { openKeys(); return; }
    const k = KEYS[e.key];
    if (k) {
        e.preventDefault();
        if (e.repeat) return;
        if (e.shiftKey && canAct()) { S.face = rvInv(k[0], k[1]); VIEW.needDraw = true; refreshHud(); return; }
        pressDir(k);
        return;
    }
    if (e.repeat && !['x', 'X', 'z', 'Z', ' ', 'q', 'Q'].includes(e.key)) return;
    if (!canAct()) return;
    if (e.key === ' ' || e.key === 'z' || e.key === 'Z' || e.key === 'Enter') { e.preventDefault(); useSelected(); }
    else if (e.key === 'c' || e.key === 'C') useSelected(1);
    else if (e.key === 'p' || e.key === 'P') setAuto(!autoOn);
    else if (e.key === 'f' || e.key === 'F') fireBow(equipped('bow'));
    else if (e.key === 'x' || e.key === 'X') digFacing();
    else if (e.key === 'q' || e.key === 'Q') { const now = performance.now(); if (e.repeat && now - (waitTurn.last || 0) < MOVE_MS) return; waitTurn.last = now; waitTurn(); }   // 押しっぱなしで 待ちつづける
    else if (e.key === 'e' || e.key === 'E' || e.key === 'i') openPanel('inv');
    else if (e.key === 'm' || e.key === 'M') openMap();
    else if (e.key === 'r' || e.key === 'R') rotateView(1);
    else if (e.key >= '1' && e.key <= '8') selectSlot(+e.key - 1);
});
// パネル・ダイアログ・タイトルを 矢印とEnterで操作する
let kfEl = null, kfKey = '';
function navRoot() {
    if (document.querySelector('.fgh-ov, .fgb-ov:not(.hide)')) return null;
    for (const id of ['dialog', 'chest-modal', 'map-modal', 'panel']) if (!$(id).classList.contains('hidden')) return $(id);
    return mode === 'title' ? $('title-screen').querySelector('.fgt-menu') : null;
}
function navButtons(root) { return [...root.querySelectorAll('button, input')].filter(b => !b.disabled && b.offsetParent !== null && b.getBoundingClientRect().width > 0 && !b.closest('#title-real')); }
const elKey = el => el.id || (el.dataset.i !== undefined ? 'i' + el.dataset.i + (el.closest('#chest-box') ? 'b' : '') : '') || el.dataset.tab || el.dataset.kind || el.dataset.a || el.dataset.b || el.dataset.rec || el.textContent.trim().slice(0, 12);
function setKf(el) {
    if (kfEl) kfEl.classList.remove('kf');
    kfEl = el; kfKey = el ? elKey(el) : '';
    if (el) { el.classList.add('kf'); el.scrollIntoView({ block: 'nearest' }); if (el.tagName === 'INPUT') el.focus(); }
}
function currentKf(list) {
    if (kfEl && kfEl.isConnected && list.includes(kfEl)) return kfEl;
    return list.find(b => elKey(b) === kfKey) || null;
}
function navKey(e) {
    const root = navRoot();
    if (!root) { if (kfEl) setKf(null); return false; }
    const list = navButtons(root), cur = currentKf(list);
    if (cur && cur !== kfEl) setKf(cur);
    const dir = KEYS[e.key];
    if (dir && !/^[wasdWASD]$/.test(e.key)) {
        e.preventDefault();
        if (!cur) { setKf(list.find(b => b.classList.contains('go') || b.classList.contains('primary')) || list[0] || null); return true; }
        const r = cur.getBoundingClientRect(), cx = r.x + r.width / 2, cy = r.y + r.height / 2;
        let best = null, bv = 1e9;
        for (const b of list) {
            if (b === cur) continue;
            const q = b.getBoundingClientRect(), dx = q.x + q.width / 2 - cx, dy = q.y + q.height / 2 - cy, along = dx * dir[0] + dy * dir[1], side = Math.abs(dx * dir[1]) + Math.abs(dy * dir[0]);
            if (along <= 2) continue;
            const v = along + side * 2.5;
            if (v < bv) { bv = v; best = b; }
        }
        if (best) { setKf(best); SFX.play('select'); }
        return true;
    }
    if (e.repeat && cur && cur.classList.contains('mk') && (e.key === 'Enter' || e.key === ' ' || e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        const now = performance.now();
        if (now - (navKey.last || 0) < 100) return true;
        navKey.last = now;
    } else if (e.repeat) return true;
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        const t = cur || list.find(b => b.classList.contains('go') || b.classList.contains('primary')) || list[0];
        if (t) { const k = elKey(t); t.click(); setTimeout(() => { kfKey = k; const l = navRoot() ? navButtons(navRoot()) : []; const n = l.find(b => elKey(b) === k); if (n) setKf(n); }, 0); }
        return true;
    }
    if (e.key === 'Tab' && root === $('panel')) {
        e.preventDefault();
        if (mode !== 'play') return true;
        const order = visibleTabs();
        tab = order[(order.indexOf(tab) + (e.shiftKey ? order.length - 1 : 1)) % order.length]; SFX.play('select'); drawPanel();
        return true;
    }
    if (e.key === 'Escape' || ((e.key === 'e' || e.key === 'E' || e.key === 'i') && root === $('panel')) || ((e.key === 'm' || e.key === 'M') && root === $('map-modal'))) {
        if (root === $('dialog')) { const b = [...root.querySelectorAll('button')].find(x => /-(back|close)$/.test(x.id)); if (b) b.click(); }
        else if (root !== $('title-screen').querySelector('.fgt-menu')) closeOverlays();
        setKf(null);
        return true;
    }
    return mode === 'title' ? false : true;
}
addEventListener('keyup', e => { const k = KEYS[e.key]; if (k) releaseDir(k); });
addEventListener('blur', () => { held = null; ctrlHeld = false; });
function waitTurn() { autoPath = []; endTurn(1, true); }
// ---------- 進行モード: 画面を開いている間、現実の時間でターンが進む ----------
// 攻撃されたり HPが30%以下になったら 止まる。空腹で 下の枠が食べ物なら 自動で食べる(生肉は食べない)
const AUTO_SPD = [[2000, 'ゆっくり'], [1000, 'ふつう'], [500, 'はやい'], [250, 'とてもはやい']];
let autoOn = false, autoNext = 0, autoLastT = -1, autoMs = 1000;
try { autoMs = +localStorage.getItem('tc2_auto_ms') || 1000; } catch (e) { }
function setAuto(on) {
    if (on && (mode !== 'play' || S.hp <= maxHp() * .3)) { SFX.play('error'); on = false; }
    autoOn = on; autoLastT = -1;
    const b = $('btn-auto'); b.classList.toggle('on', on);
    b.querySelector('b').textContent = on ? '⏸' : '▶';
    b.querySelector('span').textContent = on ? 'とめる' : 'すすめる';
}
H.hurtHook = () => { if (autoOn) setAuto(false); };
H.rideAuto = on => { if (!on) { if (autoOn) setAuto(false); } else if (!autoOn && S.hp > maxHp() * .3) setAuto(true); };   // トロッコに乗ると 進行モード、おりたら 解除
function autoTurn() {
    const s = S.inv[S.sel], it = s && ITEM[s.id];
    if (S.hunger <= 30 && it && it.food > 0 && !it.raw) { eat(s.id, it); lastHot = ''; refreshHud(); }
    else waitTurn();
}
function autoTick(now) {
    if (mode !== 'play' || S.hp <= maxHp() * .3) { setAuto(false); return; }
    if (!canAct() || fishing || autoPath.length || held || S.sleeping) { autoLastT = -1; return; }
    if (S.T !== autoLastT) { autoLastT = S.T; autoNext = now + autoMs; return; }   // 自分で動いたら そこから数えなおす
    if (now < autoNext || now < nextAct) return;
    autoTurn();
    autoLastT = S.T; autoNext = now + autoMs;
}
// 速さをえらぶ(メニューと設定)
function autoSpdPick(el, seg) {
    const draw = () => {
        el.innerHTML = '<div class="' + (seg ? 'seg' : 'langpick spdpick') + '">' + (seg ? '' : '<b>進行モードの速さ</b>') + AUTO_SPD.map(q => '<button class="wbtn' + (q[0] === autoMs ? ' go' : '') + '" data-ms="' + q[0] + '">' + q[1] + '</button>').join('') + '</div>';
        el.querySelectorAll('[data-ms]').forEach(b => b.onclick = () => { autoMs = +b.dataset.ms; try { localStorage.setItem('tc2_auto_ms', autoMs); } catch (e) { } draw(); });
    };
    draw();
}
$('btn-auto').addEventListener('click', () => setAuto(!autoOn));
// 十字ボタン(指をすべらせても切りかわる)
const dpad = $('dpad');
let padPointer = null;
function padAt(e) { const el = document.elementFromPoint(e.clientX, e.clientY); return el && el.closest && el.closest('.pad[data-d]'); }
function setPad(btn) {
    dpad.querySelectorAll('.pad[data-d].on').forEach(b => b.classList.remove('on'));   // 矢印だけ消す(向きだけ・向き固定の点灯は のこす)
    if (!btn) { held = null; return; }
    btn.classList.add('on');
    const d = btn.dataset.d.split(',').map(Number);
    if (!held || held[0] !== d[0] || held[1] !== d[1]) pressDir(d);
}
dpad.addEventListener('pointerdown', e => { const b = padAt(e); if (b) { padPointer = e.pointerId; try { dpad.setPointerCapture(e.pointerId); } catch (x) { } setPad(b); e.preventDefault(); } });
dpad.addEventListener('pointermove', e => { if (e.pointerId === padPointer) { const b = padAt(e); if (b) setPad(b); } });
const padUp = e => { if (e.pointerId === padPointer) { padPointer = null; setPad(null); } };
dpad.addEventListener('pointerup', padUp); dpad.addEventListener('pointercancel', padUp);
// 「向きだけ」と「向き固定」は どちらか1つだけ点く
function setStrafe(on) { strafe = on; $('btn-strafe').classList.toggle('on', on); if (on) { turnOnly = false; $('btn-turn').classList.remove('on'); } }
if (LANG !== 'ja') { $('btn-turn').querySelector('span').innerHTML = LANG === 'en' ? 'Face<br>only' : 'むき<br>だけ'; $('btn-strafe').querySelector('span').innerHTML = LANG === 'en' ? 'Lock<br>face' : 'むき<br>こてい'; }
$('btn-turn').addEventListener('click', () => { turnOnly = !turnOnly; $('btn-turn').classList.toggle('on', turnOnly); if (turnOnly) setStrafe(false); });
$('btn-strafe').addEventListener('click', () => setStrafe(!strafe));
// 押しっぱなしで続けられるボタン
function repeatBtn(id, fn) {
    const b = $(id); let t = null;
    const stop = () => { clearInterval(t); clearTimeout(t); t = null; };
    b.addEventListener('pointerdown', e => { e.preventDefault(); if (!canAct()) return; holdLock = false; fn(); stop(); t = setTimeout(() => { t = setInterval(() => { if (canAct() && !holdLock) fn(); else stop(); }, MOVE_MS); }, 260); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(n => b.addEventListener(n, stop));
}
repeatBtn('btn-dig', digFacing);
repeatBtn('btn-wait', waitTurn);
$('btn-use').addEventListener('pointerdown', e => { e.preventDefault(); useHeld = true; if (canAct()) useSelected(0); });
['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => $('btn-use').addEventListener(ev, () => { useHeld = false; }));
$('btn-use2').addEventListener('pointerdown', e => { e.preventDefault(); if (canAct()) useSelected(1); });
$('btn-craft').addEventListener('click', () => { if (canAct()) openPanel('inv'); });
$('btn-map').addEventListener('click', () => { if (canAct()) openMap(); });
// グリッド線: ボタンかGキーを押している間だけ出す
function setGrid(on) { VIEW.grid = on; $('btn-grid').classList.toggle('on', on); VIEW.needDraw = true; }
$('btn-grid').addEventListener('pointerdown', e => { e.preventDefault(); setGrid(true); });
$('btn-rot').addEventListener('click', () => rotateView(1));
['pointerup', 'pointerleave', 'pointercancel'].forEach(n => $('btn-grid').addEventListener(n, () => setGrid(false)));
addEventListener('keydown', e => { if ((e.key === 'g' || e.key === 'G') && !e.repeat && mode === 'play' && !(e.target && e.target.tagName === 'INPUT')) setGrid(true); });
addEventListener('keyup', e => { if (e.key === 'g' || e.key === 'G') setGrid(false); });
addEventListener('blur', () => setGrid(false));
$('btn-menu').addEventListener('click', () => { if (canAct()) openMenu(); });
// 画面タップで その場所へ歩く
$('world').addEventListener('click', e => {
    if (!canAct() || S.ride) return;
    const p = clientToStage(e.clientX, e.clientY), t = tapToTile(p[0], p[1]);
    const dx = t[0] - S.x, dy = t[1] - S.y;
    if (Math.abs(dx) + Math.abs(dy) === 1) { autoPath = []; step(dx, dy); return; }
    const path = pathTo(t[0], t[1]);
    autoPath = path || [];
    holdLock = false; nextAct = 0;
});

// ---------- 持ち物とクラフトのパネル ----------
let panelTarget = null, tab = 'inv', invPick = null, toolKind = 'pick', toolA = 'wood', toolB = 'wood';
function closeOverlays() {
    ['panel', 'chest-modal', 'map-modal'].forEach(id => $(id).classList.add('hidden'));
    invPick = null; held = null;
    document.body.classList.remove('ach-only');
    if (mode === 'play') { refreshHud(); VIEW.needDraw = true; }
}
$('panel-sort').onclick = () => { sortInv(); invPick = null; SFX.play('select'); lastHot = ''; refreshHud(); drawPanel(); };
$('panel-remove').onclick = () => { const q = panelTarget; closeOverlays(); if (q) removePlaced(q.x, q.y); };
$('panel-close').onclick = closeOverlays; $('chest-close').onclick = closeOverlays;
$('chest-remove').onclick = () => { const p = chestKey.split(','); closeOverlays(); removePlaced(+p[1], +p[2]); }; $('map-close').onclick = closeOverlays;
function openPanel(t, keepTarget) { if (!keepTarget) panelTarget = null; tab = t; invPick = null; held = null; autoPath = []; $('panel').classList.remove('hidden'); SFX.play('select'); drawPanel(); }
document.querySelectorAll('.tab[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; SFX.play('select'); drawPanel(); });
// 設備にぶつかって開いたときは「持ち物」と その設備でできることだけ。持ち物ボタンで開いたときは どこでも作れる物と図鑑・実績
const panelStation = () => (panelTarget && panelTarget.st) || null;
const ASSEMBLE_AT = { bench: true };
function visibleTabs() {
    const st = panelStation();
    if (st === 'anvil') return ['inv', 'forge'];
    if (st === 'ench') return ['inv', 'ench'];
    if (st) return ['inv', 'make'].concat(ASSEMBLE_AT[st] ? ['tool'] : []);
    return document.body.classList.contains('ach-only') ? ['ach'] : ['inv', 'stat', 'make', 'book', 'ach'];
}
function drawPanel() {
    const st = panelStation(), vis = visibleTabs();
    if (!vis.includes(tab)) tab = vis[0];
    document.querySelectorAll('.tab[data-tab]').forEach(b => { b.classList.toggle('on', b.dataset.tab === tab); b.classList.toggle('hidden', !vis.includes(b.dataset.tab)); });
    $('panel-title').innerHTML = st ? '<img src="' + iconUrl(st) + '" alt=""><span>' + STATION_NAME[st] + '</span>' : '';
    $('panel-title').classList.toggle('hidden', !st);
    const near = nearStations();
    $('chips').innerHTML = '';
    const rm = $('panel-remove'), target = panelTarget && TILE[getT(S.f, panelTarget.x, panelTarget.y)];
    rm.classList.toggle('hidden', !target || !target.back);
    $('panel-sort').classList.toggle('hidden', tab !== 'inv');
    if (target) { rm.textContent = '片づける'; rm.title = target.n + 'を片づける'; }
    fitTabs();
    if (tab === 'inv') drawInv(); else if (tab === 'make') drawMake(); else if (tab === 'book') drawBook(); else if (tab === 'ach') drawAch(); else if (tab === 'stat') drawStat(); else if (tab === 'forge') drawForge(); else if (tab === 'ench') drawEnch(); else drawTool();
}
// 上の列(設備の名前・タブ・分類・片づける・とじる)が 横にあふれたら 少しずつ詰める(言語や 設備で 長さが変わる)
//   1: 設備の名前を消して 絵だけ  2: 分類ボタンを細く  3: タブの左右の余白を へらす
function fitTabs() {
    const row = $('panel').querySelector('.tabs');
    const fit = () => {
        row.classList.remove('t1', 't2', 't3');
        for (const c of ['t1', 't2', 't3']) { if (row.scrollWidth <= row.clientWidth + 1) break; row.classList.add(c); }
    };
    fit(); requestAnimationFrame(fit); setTimeout(fit, 60);   // ことばの置きかえ(訳)が 終わってから もう一度
}
function drawInv() {
    let h = '<div class="grid">';
    for (let i = 0; i < INV_SIZE; i++) h += slotHtml(S.inv[i], { i, sel: invPick === i, key: i < HOT_SIZE ? String(i + 1) : '' });
    h += '</div><div class="detail" id="inv-detail">' + invDetail() + '</div>';
    const b = $('pbody'); b.innerHTML = h;
    b.querySelectorAll('.slot').forEach(el => el.onclick = () => {
        const i = +el.dataset.i;
        if (invPick === null) { invPick = S.inv[i] ? i : null; }
        else if (invPick === i) invPick = null;
        else { const t = S.inv[invPick]; S.inv[invPick] = S.inv[i]; S.inv[i] = t; invPick = null; lastHot = ''; }
        SFX.play('select'); drawInv();
    });
    const eq = $('inv-equip');
    if (eq) eq.onclick = () => { equipTool(S.inv[invPick].tool); lastHot = ''; drawInv(); };
    const drop = $('inv-drop');
    if (drop) drop.onclick = () => { S.inv[invPick] = null; invPick = null; lastHot = ''; SFX.play('discard'); drawInv(); };
    const use = $('inv-use');
    if (use) use.onclick = () => { S.sel = invPick; if (invPick >= HOT_SIZE) { const t = S.inv[0]; S.inv[0] = S.inv[invPick]; S.inv[invPick] = t; S.sel = 0; } lastHot = ''; useSelected(); invPick = null; drawInv(); };
}
function invDetail() {
    const s = invPick !== null ? S.inv[invPick] : null;
    if (!s) {
        const list = TOOL_KIND_KEYS.map(k => { const t = equipped(k); return toolImg({ k, a: 'iron', b: k === 'bow' ? 'hide' : 'wood' }) + ' ' + TOOL_KINDS[k].n + ': ' + (t ? toolName(t) : 'なし'); }).join('<br>');
        return '<h3>装備中</h3>' + list + '<br><br>枠をタップして 別の枠をタップすると 入れかえられます。上の1〜8は 画面の下の枠と同じです。';
    }
    if (s.tool) {
        const st = toolStats(s.tool), t = s.tool;
        const lines = isArmor(t.k) ? '守り ' + st.def + (st.hp ? '<br>HP +' + st.hp : '') + (st.thorn ? '<br>なぐられると ' + st.thorn + ' やり返す' : '') + (t.k === 'armor' ? '<br>裏地: ' + LININGS[t.b].n : '') : t.k === 'bow' ? '攻撃 ' + st.atk + '<br>射程 ' + st.range + '<br>' + STRINGS[t.b].n : '攻撃 ' + st.atk + '<br>掘る力 ' + st.mine + '<br>' + HANDLES[t.b].n;
        return '<h3>' + toolImg(t) + ' ' + toolName(t) + '</h3>' + lines + '<br>耐久 ' + t.d + '/' + st.dur + '<br><br><div style="display:flex;gap:8px">' + (t.eq ? '<span style="font-weight:900;color:#c8701c;padding:8px 0">装備中</span>' : '<button class="wbtn go" id="inv-equip">装備する</button>') + '<button class="wbtn" id="inv-drop">すてる</button></div>';
    }
    const it = ITEM[s.id];
    let h = '<h3>' + it.n + ' ×' + s.n + '</h3>';
    if (it.food) h += '満腹 +' + it.food + '<br>';
    if (it.heal) h += 'HP +' + it.heal + '<br>';
    if (it.use === 'home') h += '復活地点へ もどる<br>';
    if (it.use === 'shard') h += '周りの地図が 広がる<br>';
    const usable = it.food !== undefined || it.heal !== undefined || it.use === 'home' || it.use === 'shard';
    h += '<br><div style="display:flex;gap:8px">' + (usable ? '<button class="wbtn go" id="inv-use">つかう</button>' : '') + (s.id === 'rebox' ? '' : '<button class="wbtn" id="inv-drop">すてる</button>') + '</div>';
    return h;
}
function needHtml(need) {
    return Object.keys(need).map(k => { const c = count(k), ok = c >= need[k]; return '<span class="' + (ok ? 'ok' : 'lack') + '">' + ITEM[k].n + ' ' + c + '/' + need[k] + '</span>'; }).join(' ');
}
const toolImg = t => '<img class="tic" src="' + toolIconUrl({ k: t.k, a: t.a, b: t.b }) + '" alt="">';
function iconHtml(id) { const u = iconUrl(id); return u ? '<img src="' + u + '" alt="">' : (ITEM[id].e || '❔'); }
const MAKE_ORDER = {
    '': ['bench'],
    bench: ['torch', 'furnace', 'anvil', 'ench', 'bed', 'wall_w', 'door', 'floor', 'fence', 'chest', 'ladder', 'rail', 'cart', 'bucket', 'wall_s', 'fletch', 'arrow', 'carpet', 'clamp', 'rod', 'arrow_fe', 'glass_w', 'bottle', 'wall_nw', 'floor_nw', 'switch', 'plate', 'bulb', 'conv', 'disp', 'piston', 'spiston', 'rep', 'notg', 'wall_cu', 'door_cu', 'fence_cu', 'floor_cu', 'wall_fe', 'door_fe', 'fence_fe', 'floor_fe', 'wall_au', 'door_au', 'fence_au', 'floor_au', 'floor_s', 'fence_s', 'door_s', 'fence_nw', 'door_nw', 'wall_sr', 'door_sr', 'fence_sr', 'floor_sr', 'wall_dm', 'door_dm', 'fence_dm', 'floor_dm', 'feather_home', 'crown', 'gate', 'coinpile', 'fossil', 'mclock', 'sball', 'phoenix', 'dpot'],
    furnace: ['charcoal', 'glass', 'steak', 'ingot_cu', 'roast', 'bread', 'ingot_fe', 'gfish', 'fegg', 'stew', 'pie', 'potion', 'ingot_au', 'ingot_n', 'feast'],
};
// つくる物の分類(作業台・かまど)。[名前, 絵にする物, 入る物]。どれにも入らない物は 1つめの分類に入る
const MAKE_CATS = {
    bench: [['くらし', 'bed', ['torch', 'furnace', 'anvil', 'ench', 'bed', 'chest', 'ladder', 'rail', 'cart', 'carpet', 'gate']],
        ['建材', 'wall_s', null],
        ['道具', 'rod', ['bucket', 'fletch', 'arrow', 'arrow_fe', 'rod', 'bottle', 'feather_home']],
        ['回路', 'bulb', ['switch', 'plate', 'bulb', 'conv', 'disp', 'piston', 'spiston', 'rep', 'notg']],
        ['かざり', 'crown', ['clamp', 'crown', 'coinpile', 'fossil', 'mclock', 'sball', 'phoenix', 'dpot']]],
    furnace: [['素材', 'ingot_fe', ['charcoal', 'glass', 'ingot_cu', 'ingot_fe', 'ingot_au', 'ingot_n']], ['料理', 'steak', null]]
};
const makeCat = {};   // 設備ごとに 選んでいる分類(-1 = ぜんぶ)
function catOf(st, out) {
    const cs = MAKE_CATS[st];
    let i = cs.findIndex(c => c[2] && c[2].includes(out));
    if (i < 0) i = cs.findIndex(c => !c[2]);
    return i < 0 ? 0 : i;
}
function drawCats(st) {
    const cs = MAKE_CATS[st], cur = makeCat[st] === undefined ? -1 : makeCat[st];
    const el = $('chips');
    el.innerHTML = '<button class="cat' + (cur === -1 ? ' on' : '') + '" data-cat="-1"><b class="all">全</b><span>ぜんぶ</span></button>' +
        cs.map((c, i) => '<button class="cat' + (cur === i ? ' on' : '') + '" data-cat="' + i + '">' + iconHtml(c[1]) + '<span>' + c[0] + '</span></button>').join('');
    el.querySelectorAll('.cat').forEach(b => b.onclick = () => { makeCat[st] = +b.dataset.cat; SFX.play('select'); drawPanel(); });
    return cur;
}
function drawMake() {
    const st = panelStation(), cat = MAKE_CATS[st] ? drawCats(st) : -1;
    // 設備では その設備のレシピ全部(材料をまだ見つけていない物は ？？？)。持ち物画面では 作業台だけ
    // 並びは MAKE_ORDER(序盤に作る物・よく使う物が上)
    const ord = MAKE_ORDER[st || ''], pos = r => { const i = ord.indexOf(r.out); return i < 0 ? 999 : i; };
    const list = RECIPES.filter(r => (r.st || null) === st && (cat < 0 || catOf(st, r.out) === cat)).sort((p, q) => pos(p) - pos(q));
    const card = r => {
        const known = !st || Object.keys(r.need).some(k => S.got[k] || count(k) > 0);
        if (!known) return '<div class="rec off"><div class="ic" style="font-size:30px;color:#a89878">？</div><div class="tx"><div class="nm">？？？</div><div class="nd">まだ材料を見つけていない</div></div></div>';
        const ok = hasAll(r.need), desc = ITEM[r.out];
        return '<div class="rec' + (ok ? '' : ' off') + '" id="rec-' + r.out + '"><div class="ic">' + iconHtml(r.out) + '</div><div class="tx"><div class="nm">' + desc.n + (r.n ? ' ×' + r.n : '') + ' <small class="own">持っている ' + count(r.out) + '</small>' + (desc.food ? ' <small>満腹+' + desc.food + '</small>' : '') + (desc.heal ? ' <small>HP+' + desc.heal + '</small>' : '') + '</div>' + (desc.desc ? '<div class="nd" style="color:#6a4c2c">' + desc.desc + '</div>' : '') + '<div class="nd">' + needHtml(r.need) + (r.t > 1 ? ' <span style="color:#6a4c2c">(' + r.t + 'ターン)</span>' : '') + '</div></div><button class="wbtn' + (ok ? ' go' : ' no') + ' mk" data-out="' + r.out + '" data-rec="' + RECIPES.indexOf(r) + '">つくる</button>' + (ok && makeTimes(r) >= FAST_MAKE_MIN ? '<button class="wbtn blue mkf" data-rec="' + RECIPES.indexOf(r) + '">⏩高速</button>' : '') + '</div>';
    };
    // 作り直す前の スクロール位置(同じ場所のレシピ一覧なら そのまま残す)
    const old = $('pbody').querySelector('.list.mklist'), keep = old && old.dataset.st === st + ':' + cat ? old.scrollTop : 0;
    let h = '<div class="list mklist" data-st="' + st + ':' + cat + '">' + list.map(card).join('');
    if (!st) h += '<div class="sec off" style="font-size:16px">作業台・かまどに ぶつかると、そこでつくれる物が出ます</div>';
    $('pbody').innerHTML = h + '</div>';
    if (keep) $('pbody').querySelector('.mklist').scrollTop = keep;
    $('pbody').querySelectorAll('.mk, .mkf').forEach(b => {
        b.onclick = () => { if (makeHold.fired) { makeHold.fired = false; return; } makeOnce(+b.dataset.rec, st); };
        b.onpointerdown = () => startMakeHold(+b.dataset.rec, st, b.classList.contains('mkf'));
    });
}
// つくるボタン: 1回つくる。押しっぱなしなら 少し待ってから くり返す(ターンは ふつうに進む)
// つくる画面の中に 知らせを出す(画面を開いている間は 下のログが見えないため)
function panelToast(msg) {
    let el = $('ptoast');
    if (!el) { el = document.createElement('div'); el.id = 'ptoast'; $('panel').querySelector('.sheet').appendChild(el); }
    el.textContent = tr(msg); el.classList.add('show');
    clearTimeout(panelToast.t); panelToast.t = setTimeout(() => el.classList.remove('show'), 1600);
}
function makeOnce(idx, st, noDraw) {
    const msg = craftRecipe(RECIPES[idx], st);
    if (msg) { SFX.play('error'); H.log(msg, 'warn'); panelToast(msg); }
    if (noDraw && !msg) return true;   // 高速: まとめて作り、画面は最後に1回だけ描きなおす
    lastHot = ''; if (S.hp > 0) drawPanel();
    return !msg;
}
const makeHold = { timer: 0, fired: false };
// 材料が 10回分以上あるときは「高速」ボタン(押しっぱなしで ふつうの5倍: 0.1秒ごとに 5回まとめて作る)
const FAST_MAKE_MIN = 10, MAKE_MS = 100, FAST_MAKE_N = 5;
const makeTimes = r => Math.min(...Object.keys(r.need).map(k => Math.floor(count(k) / r.need[k])));
function stopMakeHold() { clearTimeout(makeHold.timer); makeHold.timer = 0; }
function startMakeHold(idx, st, fast) {
    stopMakeHold(); makeHold.fired = false;
    const tick = () => {
        if ($('panel').classList.contains('hidden') || S.hp <= 0) return stopMakeHold();
        makeHold.fired = true;
        const n = fast ? FAST_MAKE_N : 1;
        for (let i = 0; i < n; i++) if (!makeOnce(idx, st, i < n - 1)) return stopMakeHold();
        makeHold.timer = setTimeout(tick, MAKE_MS);
    };
    makeHold.timer = setTimeout(tick, fast ? 150 : 300);
}
['pointerup', 'pointercancel', 'blur'].forEach(ev => addEventListener(ev, stopMakeHold));
const mobIconCache = {};
function mobIcon(k) {
    if (mobIconCache[k]) return mobIconCache[k];
    const s = actorSprite(k, MOBS[k].box, 2, false), c = mkCanvas(96, 96);
    c.getContext('2d').drawImage(s.cv, 48 - s.ox - 12, 84 - s.oy - 26);
    return (mobIconCache[k] = c.toDataURL());
}
function drawAch() {
    let h = '<div class="list" style="display:block"><div class="sec">実績 <small style="color:#5c3c1c">' + achCount() + '/' + ACH.length + '</small><small style="color:#6a4c2c;font-weight:700">世界が変わっても残ります</small></div>';
    ACH_CATS.forEach(c => {
        const list = ACH.filter(a => a.c === c[0]);
        h += '<div class="sec">' + c[1] + ' <small style="color:#5c3c1c">' + list.filter(a => achHas(a.id)).length + '/' + list.length + '</small></div><div class="agrid">' + list.map(a => {
            const got = achHas(a.id), secret = a.hide && !got;
            return '<div class="ac' + (got ? ' got' : '') + '"><i>' + (got ? '🏆' : secret ? '？' : '🔒') + '</i><div><b>' + (secret ? '？？？' : a.n) + '</b><span>' + (secret ? a.hint : a.d) + '</span></div></div>';
        }).join('') + '</div>';
    });
    $('pbody').innerHTML = h + '</div>';
}
function drawBook() {
    const cell = (known, img, name) => '<div class="bk' + (known ? '' : ' un') + '">' + (known ? img : '<div class="q">？</div>') + '<span>' + (known ? name : '？？？') + '</span></div>';
    const places = Object.keys(PLACE_NAMES), mobKeys = Object.keys(MOBS).filter(k => k !== 'villager' || true), items = Object.keys(ITEM).filter(k => !ITEM[k].pseudo && !ITEM[k].old && ITEM[k].deco === undefined), decos = DECOS.map(q => q[0]);
    const num = (o, l) => l.filter(k => o[k]).length + '/' + l.length;
    const placeImg = t => '<div class="q" style="color:#2a8a70">★</div>';
    const h = '<div class="list" style="display:block"><div class="sec">場所 <small style="color:#5c3c1c">' + num(S.book.p, places) + '</small></div><div class="bgrid">' + places.map(k => cell(S.book.p[k], placeImg(k), PLACE_NAMES[k])).join('') + '</div>' +
        '<div class="sec">生き物 <small style="color:#5c3c1c">' + num(S.book.m, mobKeys) + '</small></div><div class="bgrid">' + mobKeys.map(k => cell(S.book.m[k], '<img src="' + (S.book.m[k] ? mobIcon(k) : '') + '" alt="">', MOBS[k].n)).join('') + '</div>' +
        '<div class="sec">おたから <small style="color:#5c3c1c">' + num(S.book.i, decos) + '</small></div><div class="bgrid">' + decos.map(k => cell(S.book.i[k], S.book.i[k] ? iconHtml(k) : '', ITEM[k].n)).join('') + '</div>' +
        '<div class="sec">アイテム <small style="color:#5c3c1c">' + num(S.book.i, items) + '</small></div><div class="bgrid">' + items.map(k => cell(S.book.i[k], S.book.i[k] ? iconHtml(k) : '', ITEM[k].n)).join('') + '</div></div>';
    $('pbody').innerHTML = h;
}
// 持っている道具の数(同じ種類 / 同じ素材の組み合わせ)
function ownKind(k) { let c = 0; eachTool(q => { if (q.k === k) c++; }); return c; }
function ownSame(t) { let c = 0; eachTool(q => { if (q.k === t.k && q.a === t.a && (isArmor(t.k) || q.b === t.b)) c++; }); return c; }
let toolGem = false;
function drawTool() {
    const station = panelStation();
    // 種類ごとに この設備で使える素材があるか
    const headsAt = k => { const src = isArmor(k) ? BODIES : HEADS; const o = {}; Object.keys(src).forEach(q => { if (src[q].st === station) o[q] = src[q]; }); return o; };
    if (!Object.keys(headsAt(toolKind)).length) toolKind = Object.keys(TOOL_KINDS).find(k => Object.keys(headsAt(k)).length);
    const armor = isArmor(toolKind), bow = toolKind === 'bow', HA = headsAt(toolKind), HB = toolKind === 'armor' ? LININGS : armor ? { none: LININGS.none } : bow ? STRINGS : HANDLES;
    if (!HA[toolA]) toolA = Object.keys(HA)[0];
    if (!HB[toolB]) toolB = armor ? 'none' : bow ? 'hide' : 'wood';
    if (!armor && toolB === 'none') toolB = bow ? 'hide' : 'wood';
    const kinds = Object.keys(TOOL_KINDS).filter(k => Object.keys(headsAt(k)).length).map(k => '<button class="pickb kindb' + (k === toolKind ? ' on' : '') + '" data-kind="' + k + '">' + toolImg({ k, a: 'iron', b: k === 'bow' ? 'hide' : 'wood' }) + ' ' + TOOL_KINDS[k].n + (ownKind(k) ? ' <small class="own">×' + ownKind(k) + '</small>' : '') + '</button>').join('');
    // その素材で作ったときの数値
    const headStat = key => {
        const q = toolStats({ k: toolKind, a: key, b: toolB });
        return armor ? trf('守り{0}', q.def) + ' ' + trf('耐久{0}', q.dur) : toolKind === 'sword' || bow ? trf('攻撃{0}', q.atk) + ' ' + trf('耐久{0}', q.dur) : trf('掘る力{0}', q.mine) + ' ' + trf('耐久{0}', q.dur);
    };
    const line = (m, key, on, sel) => {
        const known = !m.item || S.got[m.item] || count(m.item) > 0;
        if (!known) return '<button class="pickb lock" disabled>？？？<small>まだ見つけていない</small></button>';
        const c = m.item ? count(m.item) : 0;
        const info = '<span class="notr">' + (sel === 'a' ? headStat(key) + (m.note ? '・' + tr(m.note) : '') : (m.note ? tr(m.note) : '&nbsp;')) + '</span>';
        // 素材が足りないときは 数を赤にして ボタンを薄くする(知っているが今は作れない)
        const cost = sel === 'a' && armor ? pieceCost(toolKind, key) : m.cost, short = m.item && c < cost;
        return '<button class="pickb' + (on ? ' on' : '') + (short ? ' short' : '') + '" data-' + sel + '="' + key + '">' + m.n + (m.item ? ' <small style="display:inline">' + ITEM[m.item].n + ' <span class="' + (short ? 'lack' : 'ok') + '">' + c + '/' + cost + '</span></small>' : '') + '<small>' + info + '</small></button>';
    };
    const gemKnown = S.got.gem || count('gem') > 0;
    if (!gemKnown) toolGem = false;
    const t = { k: toolKind, a: toolA, b: toolB, gem: toolGem ? 1 : 0 }, st = toolStats(t), need = Object.assign({}, partNeed(toolKind, toolA, toolB));
    if (toolGem) need.gem = (need.gem || 0) + 1;
    const gc = count('gem'), gemBtn = gemKnown ? '<button class="pickb' + (toolGem ? ' on' : '') + (gc < 1 ? ' short' : '') + '" id="tool-gem" style="margin-top:6px">宝石の飾り <small style="display:inline">耐久+30% 宝石 <span class="' + (gc < 1 ? 'lack' : 'ok') + '">' + gc + '/1</span></small></button>' : '';
    const ok = hasAll(need);
    const cur = equipped(toolKind), cs = cur ? toolStats(cur) : null;
    const cmp = (lab, key) => { const v = st[key] || 0, o = cs ? (cs[key] || 0) : 0, d = Math.round((v - o) * 10) / 10; return '<div class="stat"><span>' + lab + '</span><span>' + v + (d ? ' <small class="' + (d > 0 ? 'up' : 'down') + '">(' + (d > 0 ? '+' : '') + d + ')</small>' : '') + '</span></div>'; };
    const stats = armor ? cmp('守り', 'def') + cmp('HP', 'hp') + cmp('耐久', 'dur') : bow ? cmp('攻撃', 'atk') + cmp('射程', 'range') + cmp('耐久', 'dur') : (toolKind === 'sword' ? cmp('攻撃', 'atk') + cmp('耐久', 'dur') : cmp('掘る力', 'mine') + cmp('掘れる強さ', 'tier') + cmp('攻撃', 'atk') + cmp('耐久', 'dur'));
    const chips = '';
    const h = '<div class="col" style="width:170px"><h4>つくる物</h4><div class="scr">' + kinds + chips + '</div></div>' +
        '<div class="col" style="width:330px"><h4>' + TOOL_KINDS[toolKind].head + 'の素材</h4><div class="scr">' + Object.keys(HA).map(k => line(HA[k], k, k === toolA, 'a')).join('') + '</div></div>' +
        (toolKind !== 'armor' && armor ? '<div class="col" style="width:290px"></div>' : '<div class="col" style="width:290px"><h4>' + (armor ? '裏地' : bow ? (LANG === 'en' ? 'String' : 'つる') : '柄') + '</h4><div class="scr">' + Object.keys(HB).map(k => line(HB[k], k, k === toolB, 'b')).join('') + '</div></div>') +
        '<div class="detail col"><h3>' + toolImg(t) + ' ' + toolName(t) + '</h3><div class="own" style="font-size:16px">持っている ' + ownSame(t) + ' / ' + TOOL_KINDS[toolKind].n + 'は全部で ' + ownKind(toolKind) + '</div>' + stats +
        gemBtn + '<div class="nd" style="font-size:16px;line-height:1.5;margin-top:6px">' + needHtml(need) + '</div>' +
        '<button class="wbtn' + (ok ? ' go' : ' no') + '" id="tool-make" style="margin-top:auto;font-size:24px">組み立てる</button></div>';
    $('pbody').innerHTML = h;
    const pb = $('pbody');
    pb.querySelectorAll('[data-kind]').forEach(b => b.onclick = () => { toolKind = b.dataset.kind; SFX.play('select'); drawTool(); });
    pb.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { toolA = b.dataset.a; SFX.play('select'); drawTool(); });
    pb.querySelectorAll('[data-b]').forEach(b => b.onclick = () => { toolB = b.dataset.b; SFX.play('select'); drawTool(); });
    if ($('tool-gem')) $('tool-gem').onclick = () => { toolGem = !toolGem; SFX.play('select'); drawTool(); };
    $('tool-make').onclick = () => {
        const msg = craftTool(toolKind, toolA, toolB, station, toolGem);
        if (msg) { SFX.play('error'); H.log(msg, 'warn'); panelToast(msg); }
        lastHot = ''; if (S.hp > 0) drawPanel();
    };
}

// 金床・エンチャント台: 左に 持っている武器と防具。えらんだ物を 強化 / エンチャント
let forgePick = null, forgeMsg = '', enchPick = null, enchId = null, enchLv = 1;
function gearList(cur, onlyEnch) {
    const list = []; eachTool((t, i) => { if (!onlyEnch || Object.keys(ENCHANTS).some(id => enchFits(t, id))) list.push(t); });
    return list;
}
function gearButtons(list, cur) {
    return list.map((t, i) => '<button class="pickb' + (t === cur ? ' on' : '') + '" data-g="' + i + '" style="font-size:17px">' + toolImg(t) + ' ' + toolName(t) + (t.en ? ' <small style="display:inline;color:#8a2a9c">' + ENCHANTS[t.en.id].n + ' Lv' + t.en.lv + '</small>' : '') + (t.eq ? ' <small style="display:inline" class="own">E</small>' : '') + '</button>').join('');
}
const statLine = (t, st) => isArmor(t.k) ? trf('守り{0}', st.def) + ' ' + trf('耐久{0}', st.dur) : t.k === 'sword' || t.k === 'bow' ? trf('攻撃{0}', st.atk) + ' ' + trf('耐久{0}', st.dur) : trf('攻撃{0}', st.atk) + ' ' + trf('耐久{0}', st.dur);
function drawForge() {
    const list = gearList();
    if (!list.includes(forgePick)) forgePick = list[0] || null;
    let right = '<div class="nd" style="font-size:18px">' + '武器や防具を持っていない' + '</div>';
    if (forgePick) {
        const t = forgePick, p = t.p || 0, now = toolStats(t), nx = toolStats(Object.assign({}, t, { p: Math.min(FORGE_MAX, p + 1) })), need = forgeCost(t), ok = p < FORGE_MAX && hasAll(need);
        right = '<h3>' + toolImg(t) + ' ' + toolName(t) + '</h3>' +
            (p >= FORGE_MAX ? '<div class="stat"><span>+10</span><span>MAX</span></div>' :
                '<div class="stat"><span>+' + p + '</span><span class="notr">' + statLine(t, now) + '</span></div>' +
                '<div class="stat"><span>+' + (p + 1) + '</span><span class="notr">' + statLine(t, nx) + '</span></div>' +
                '<div class="stat"><span>' + '成功する確率' + '</span><span>' + Math.round(FORGE_RATE[p] * 100) + '%</span></div>' +
                (p > 0 ? '<div class="nd" style="font-size:15px;color:#a8301c">' + trf('失敗すると +{0} に下がる', p - 1) + '</div>' : '') +
                '<div class="nd" style="font-size:16px;margin-top:6px">' + needHtml(need) + '</div>') +
            '<div id="forge-msg" style="font-size:20px;font-weight:900;min-height:30px;margin-top:6px">' + forgeMsg + '</div>' +
            '<button class="wbtn' + (ok ? ' go' : ' no') + '" id="forge-go" style="margin-top:auto;font-size:24px">' + '強化する' + '</button>';
    }
    $('pbody').innerHTML = '<div class="col" style="width:420px"><h4>' + '強化する物' + '</h4><div class="scr">' + gearButtons(list, forgePick) + '</div></div><div class="detail col">' + right + '</div>';
    $('pbody').querySelectorAll('[data-g]').forEach(b => b.onclick = () => { forgePick = list[+b.dataset.g]; forgeMsg = ''; SFX.play('select'); drawForge(); });
    const go = $('forge-go');
    if (go) go.onclick = () => {
        const r = forgeTool(forgePick);
        if (r.msg) { SFX.play('error'); H.log(r.msg, 'warn'); forgeMsg = ''; }
        else forgeMsg = r.ok ? '<span style="color:#2c8a1c">' + trf('成功! +{0} になった', r.p) + '</span>' : '<span style="color:#c8301c">' + trf('失敗… +{0} になった', r.p) + '</span>';
        lastHot = ''; if (S.hp > 0) drawPanel();
    };
}
function drawEnch() {
    const list = gearList(null, true);
    if (!list.includes(enchPick)) enchPick = list[0] || null;
    let mid = '', right = '<div class="nd" style="font-size:18px">' + '武器や防具を持っていない' + '</div>';
    if (enchPick) {
        const t = enchPick, ids = Object.keys(ENCHANTS).filter(id => enchFits(t, id));
        if (!ids.includes(enchId)) enchId = ids[0];
        const e = ENCHANTS[enchId], need = ENCH_COST[enchLv - 1], ok = hasAll(need);
        mid = ids.map(id => '<button class="pickb' + (id === enchId ? ' on' : '') + '" data-e="' + id + '">' + ENCHANTS[id].n + '<small>' + trf(ENCHANTS[id].d, ENCHANTS[id].v[enchLv - 1]) + '</small></button>').join('');
        right = '<h3>' + toolImg(t) + ' ' + toolName(t) + '</h3>' +
            '<div class="stat"><span>' + 'いまの能力' + '</span><span>' + (t.en ? ENCHANTS[t.en.id].n + ' Lv' + t.en.lv : 'なし') + '</span></div>' +
            '<div style="display:flex;gap:8px;margin:8px 0">' + [1, 2, 3].map(l => '<button class="pickb' + (l === enchLv ? ' on' : '') + '" data-lv="' + l + '" style="flex:1;text-align:center">Lv' + l + '</button>').join('') + '</div>' +
            '<div style="font-size:19px;font-weight:800">' + e.n + ' Lv' + enchLv + '</div><div class="nd" style="font-size:16px">' + trf(e.d, e.v[enchLv - 1]) + '</div>' +
            '<div class="nd" style="font-size:16px;margin-top:6px">' + needHtml(need) + '</div>' +
            (t.en ? '<div class="nd" style="font-size:15px;color:#a8301c">' + 'いまの能力は 消える' + '</div>' : '') +
            '<button class="wbtn' + (ok ? ' go' : ' no') + '" id="ench-go" style="margin-top:auto;font-size:24px">' + 'エンチャントする' + '</button>';
    }
    $('pbody').innerHTML = '<div class="col" style="width:380px"><h4>' + 'つける物' + '</h4><div class="scr">' + gearButtons(list, enchPick) + '</div></div>' +
        '<div class="col" style="width:330px"><h4>' + '能力' + '</h4><div class="scr">' + mid + '</div></div><div class="detail col">' + right + '</div>';
    const pb = $('pbody');
    pb.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { enchPick = list[+b.dataset.g]; SFX.play('select'); drawEnch(); });
    pb.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { enchId = b.dataset.e; SFX.play('select'); drawEnch(); });
    pb.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { enchLv = +b.dataset.lv; SFX.play('select'); drawEnch(); });
    const go = $('ench-go');
    if (go) go.onclick = () => {
        const msg = enchantTool(enchPick, enchId, enchLv);
        if (msg) { SFX.play('error'); H.log(msg, 'warn'); }
        lastHot = ''; if (S.hp > 0) drawPanel();
    };
}

// ステータス: 左に 大きな主人公、まん中に 身につけている物、右に 数値と その内わけ(もと + 装備)
// 主人公の絵は 拡大でぼやけないよう、6倍の大きさで 描きなおしてから 切りぬく
const portraitCache = {};
function heroPortrait(o) {
    if (portraitCache[o.id]) return portraitCache[o.id];
    const K = 6, rot = VIEW.rot; VIEW.rot = 0;
    const spr = boxSprite(o.box.map(b => rotBox(b.slice(), FACE_ROT[2])), { sc: K, w: O_W * K, h: O_H * K, ox: O_X * K, oy: O_Y * K });
    VIEW.rot = rot;
    const c = spr.cv.getContext('2d'), W = spr.cv.width, Hh = spr.cv.height, d = c.getImageData(0, 0, W, Hh).data;
    let x0 = W, x1 = 0, y0 = Hh, y1 = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 20) { const p = (i - 3) / 4, x = p % W, y = (p / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const out = mkCanvas(x1 - x0 + 1, y1 - y0 + 1);
    out.getContext('2d').drawImage(spr.cv, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
    return (portraitCache[o.id] = out.toDataURL());
}
function drawStat() {
    const eq = k => equipped(k);
    const slot = k => {
        const t = eq(k);
        return '<div class="eqs' + (t ? '' : ' none') + '"><div class="ei">' + (t ? toolImg(t) : '') + '</div><div class="et"><span class="ek">' + TOOL_KINDS[k].n + '</span><b>' + (t ? toolName(t) : 'なし') + '</b>' + (t && t.en ? '<small>✦ ' + ENCHANTS[t.en.id].n + ' Lv' + t.en.lv + '</small>' : '') + '</div></div>';
    };
    const num = v => Math.round(v * 10) / 10;
    const row = (ico, lab, val, parts) => '<div class="srow"><span class="si">' + ico + '</span><div class="sm"><span class="sl">' + lab + '</span><span class="sp notr">' + parts.map(p => '<i>' + tr(p[0]) + ' <b>' + p[1] + '</b></i>').join('<em>+</em>') + '</span></div><span class="sv">' + val + '</span></div>';
    const w = bestWeapon(), ws = w ? toolStats(w) : null, bow = eq('bow'), bs = bow ? toolStats(bow) : null, pick = eq('pick'), ps = pick ? toolStats(pick) : null;
    const armor = ARMOR_KINDS.map(eq).filter(Boolean), body = eq('armor'), lin = body && LININGS[body.b];
    const rows = [];
    rows.push(row('❤️', 'HP', maxHp(), [['もと', 100]].concat(lin && lin.hp ? [[lin.n, lin.hp]] : [], armor.filter(t => BODIES[t.a].hp).map(t => [toolName(t), BODIES[t.a].hp]))));
    { const parts = [['もと', 2]]; if (w) parts.push([toolName(w), ws.atk]); if (ws && ws.burn) parts.push(['炎の追加ダメージ', 5]); armor.filter(t => BODIES[t.a].atk).forEach(t => parts.push([toolName(t), BODIES[t.a].atk])); if (w && enchV(w, 'fire')) parts.push([ENCHANTS.fire.n, enchV(w, 'fire')]); rows.push(row('⚔️', '攻撃', parts.reduce((s, p) => s + p[1], 0), parts)); }
    { const parts = armor.map(t => [toolName(t), num(toolStats(t).def)]); rows.push(row('🛡️', '守り', Math.round(armor.reduce((s, t) => s + toolStats(t).def, 0)), parts.length ? parts : [['なし', 0]])); }
    if (bow) { const fe = count('arrow_fe') > 0, parts = [['もと', 2], [toolName(bow), bs.atk]]; if (fe) parts.push(['鉄の矢', 5]); if (enchV(bow, 'fire')) parts.push([ENCHANTS.fire.n, enchV(bow, 'fire')]); rows.push(row('🏹', '弓の攻撃', parts.reduce((s, p) => s + p[1], 0), parts)); rows.push(row('🎯', '射程', bs.range, [[toolName(bow), bs.range]])); }
    if (pick) rows.push(row('⛏️', '掘る力', ps.mine, [[toolName(pick), ps.mine]]));
    rows.push(row('🫧', '息', airMax(), [['もと', AIR_MAX]].concat(enchV(eq('helm'), 'breath') ? [[ENCHANTS.breath.n, enchV(eq('helm'), 'breath')]] : [])));
    const ens = [w, bow, pick, eq('axe'), eq('shovel'), eq('hoe')].concat(armor).filter((t, i, a) => t && t.en && a.indexOf(t) === i);
    const enHtml = ens.length ? '<div class="sen"><h4>✦ 特別な力</h4>' + ens.map(t => '<div><b>' + ENCHANTS[t.en.id].n + ' Lv' + t.en.lv + '</b><span class="notr">' + tr(trf(ENCHANTS[t.en.id].d, ENCHANTS[t.en.id].v[t.en.lv - 1])) + '</span></div>').join('') + '</div>' : '';
    const look = heroLook();
    $('pbody').innerHTML = '<div class="stcard"><div class="sthero"><img src="' + heroPortrait(look) + '" alt=""></div><div class="stname">' + look.n + '</div></div>' +
        '<div class="steq"><h4>身につけている物</h4><div class="eqgrid">' + ['sword', 'helm', 'bow', 'armor', 'pick', 'glove', 'axe', 'boot', 'shovel', 'hoe'].map(slot).join('') + '</div>' + enHtml + '</div>' +
        '<div class="stlist"><div class="srows">' + rows.join('') + '</div></div>';
}

// ---------- 箱 ----------
let chestKey = null, chestCap = 24;
function openChest(k, cap) {
    chestKey = k; chestCap = cap || 24;
    if (!S.ex[k] || !S.ex[k].items) S.ex[k] = Object.assign({ items: [] }, cap ? { rebox: 1 } : {});
    $('chest-title').textContent = tr(cap ? '転生の箱' : '箱(タップで出し入れ)');
    held = null; $('chest-modal').classList.remove('hidden'); SFX.play('chest'); drawChest();
}
function drawChest() {
    const box = S.ex[chestKey].items;
    let a = '', b = '';
    for (let i = 0; i < INV_SIZE; i++) a += slotHtml(S.inv[i], { i });
    for (let i = 0; i < chestCap; i++) b += slotHtml(box[i], { i });
    $('chest-inv').innerHTML = a; $('chest-box').innerHTML = b;
    $('chest-inv').querySelectorAll('.slot').forEach(el => el.onclick = () => {
        const i = +el.dataset.i, s = S.inv[i];
        if (!s || box.length >= chestCap) return;
        if (s.id === 'rebox') { SFX.play('error'); return; }   // 転生の箱は 箱に入れられない
        if (s.tool) delete s.tool.eq;
        if (!s.tool && chestCap === 24) { const q = box.find(x => x && x.id === s.id && x.n + s.n <= STACK); if (q) { q.n += s.n; S.inv[i] = null; lastHot = ''; drawChest(); return; } }
        box.push(s); S.inv[i] = null; lastHot = ''; SFX.play('select'); drawChest();
    });
    $('chest-box').querySelectorAll('.slot').forEach(el => el.onclick = () => {
        const i = +el.dataset.i, s = box[i];
        if (!s) return;
        if (s.tool) { if (!S.inv.some(x => !x)) return; putTool(s.tool); box.splice(i, 1); }
        else { const left = addItem(s.id, s.n); if (left) s.n = left; else box.splice(i, 1); }
        lastHot = ''; SFX.play('select'); drawChest();
    });
}

// ---------- 地図 ----------
let mapFloor = 0;
const MAP_COL = {};
function mapColor(t) {
    if (MAP_COL[t]) return MAP_COL[t];
    const k = TILE[t].key, table = { GRASS: '#7fbf55', GRASS2: '#5fa544', FLOWER: '#c8d070', BERRY: '#5a7ad0', VEG: '#e8a040', WHEATW: '#e0c860', DIRT: '#8a6a44', SAND: '#ecd9a0', SNOW: '#f0f6fb', WATER: '#4a9fd8', TREE: '#3f8a45', PINE: '#2a6e50', CACTUS: '#5a9a4a', ROCK: '#8e8e8a', RWALL: '#c8c090', RFLOOR: '#a4a49c', FLOOR_ST: '#a4a49c', CHEST_W: '#ffd84a', CAVE: '#5a4a3e', WDIRT: '#3a2c20', WSTONE: '#4a4a48', WHARD: '#2e2e3a', MAGMA: '#e8561c', ORE_STAR: '#7fe8ff', GIANT: '#1f6a2a', GIANTB: '#1f6a2a', TOWERW: '#d8d0a8', SANDB1: '#c8a858', SANDB2: '#b89848', SANDB3: '#a88838', METEOR: '#ff6a2c', SCORCH: '#3c3430', HULL: '#6e5230', MAST: '#6e5230', HUTW: '#b8543c', CRYSTAL: '#c8a8ff', SPAWNER: '#c05aff', RAIL: '#a87c40', CAVEIN: '#111111', SAPLING: '#5ab04a', BURIED: '#8e8e8a', WIRE: '#a8301c', WIRE_W: '#c8301c', REP_N: '#a8a8a8', REP_E: '#a8a8a8', REP_S: '#a8a8a8', REP_W: '#a8a8a8', NOT_N: '#4a4a56', NOT_E: '#4a4a56', NOT_S: '#4a4a56', NOT_W: '#4a4a56', CARPET: '#c8443c', CLAMP: '#d8c8ff', CROWN: '#f2c840', WALL_NW: '#6c2448', FLOOR_NW: '#6c2448', STAIRS_U: '#a2a29c', TRAP_PIT: '#c8c090', TRAP_ARROW: '#c8c090', FOSSIL: '#d8d0b8', GEM: '#ff6ac8', GMUSH: '#3ad8c8', GLOWM: '#3ad8c8', VWALL: '#3a2a4a', CCARPET: '#a8342c', THRONE: '#e8c040', BRAZIER: '#ff9a2c', CBANNER: '#4a2a6c', CTOWER: '#1c1424', NBRIDGE: '#6c3c2c', FTRAP: '#7a2c1c', STRAP: '#5a5464', AST_E: '#8a8494', AST_W: '#8a8494', GSTONE: '#7a7484', NCRYS: '#b060e8', OBSIDIAN: '#2a1c34', ASH: '#5c464a', NROCK: '#7a2c2c', CWALL: '#2a1c34', CFLOOR: '#44334c', ORE_N: '#b0349a', NTREE: '#6c2448' };
    const hex = table[k] || '#6a8a50', n = parseInt(hex.slice(1), 16);
    return (MAP_COL[t] = [n >> 16, (n >> 8) & 255, n & 255]);
}
// 地図は裏の絵にためておく。歩いて増えた所だけ描き足すので、開くときは写すだけ
const mapLayers = [];
function mapLayer(f) {
    if (!mapLayers[f]) {
        const cv = mkCanvas(250, 250), g = cv.getContext('2d');
        g.fillStyle = '#16100c'; g.fillRect(0, 0, 250, 250);
        mapLayers[f] = cv;
    }
    return mapLayers[f];
}
function mapPaint(f, cx, cy) {
    const q = mapColor(getTFast(f, cx * 4 + 2, cy * 4 + 2)), g = mapLayer(f).getContext('2d');
    g.fillStyle = 'rgb(' + q[0] + ',' + q[1] + ',' + q[2] + ')';
    g.fillRect(cx, cy, 1, 1);
}
// つづきから始めたときは、ゲームを止めないよう少しずつ描きなおす
let mapJob = 0;
function mapRebuild() {
    const job = ++mapJob;
    mapLayers.length = 0;
    let f = 0, cy = 0;
    const slice = () => {
        if (job !== mapJob || !S) return;
        const end = Math.min(250, cy + 6);
        for (; cy < end; cy++) for (let cx = 0; cx < 250; cx++) if (isSeen(f, cx, cy)) mapPaint(f, cx, cy);
        if (cy >= 250) { cy = 0; f++; }
        if (f < FLOORS) setTimeout(slice, 12);
    };
    slice();
}
function openMap() { mapFloor = S.f; held = null; autoPath = []; $('map-modal').classList.remove('hidden'); SFX.play('select'); drawMap(); }
// 見つけた場所の印: 形(四角・丸・三角・ひし形)と色の組み合わせで 場所ごとに ちがう印にする
const MARK_COL = ['#3fe0c0', '#ff9a3c', '#ff7aa0', '#7fb8ff', '#c08aff'], MARK_SHAPE = ['sq', 'ci', 'tr', 'di'];
const PLACE_KINDS = Object.keys(PLACE_NAMES).filter(k => k !== 'mine');
const placeMarkOf = k => { const i = Math.max(0, PLACE_KINDS.indexOf(k)); return { col: MARK_COL[i % 5], shape: MARK_SHAPE[Math.floor(i / 5) % 4] }; };
function markPath(c, x, y, shape, r) {
    c.beginPath();
    if (shape === 'ci') c.arc(x, y, r, 0, 7);
    else if (shape === 'tr') { c.moveTo(x, y - r * 1.15); c.lineTo(x + r * 1.1, y + r * .8); c.lineTo(x - r * 1.1, y + r * .8); c.closePath(); }
    else if (shape === 'di') { c.moveTo(x, y - r * 1.2); c.lineTo(x + r * 1.2, y); c.lineTo(x, y + r * 1.2); c.lineTo(x - r * 1.2, y); c.closePath(); }
    else c.rect(x - r, y - r, r * 2, r * 2);
}
function placeMark(c, x, y, k, r) { const m = placeMarkOf(k); markPath(c, x, y, m.shape, r + 1.2); c.fillStyle = '#000'; c.fill(); markPath(c, x, y, m.shape, r); c.fillStyle = m.col; c.fill(); }
function placeMarkSvg(k) {
    const m = placeMarkOf(k), s = m.shape, a = 'fill="' + m.col + '" stroke="#000" stroke-width="1.5"';
    const body = s === 'ci' ? '<circle cx="8" cy="8" r="6" ' + a + '/>' : s === 'tr' ? '<polygon points="8,1.5 15,14 1,14" ' + a + '/>' : s === 'di' ? '<polygon points="8,1 15,8 8,15 1,8" ' + a + '/>' : '<rect x="2" y="2" width="12" height="12" ' + a + '/>';
    return '<svg width="16" height="16" viewBox="0 0 16 16" style="vertical-align:-2px">' + body + '</svg>';
}
function drawMap() {
    const c = $('map-cv').getContext('2d');
    c.drawImage(mapLayer(mapFloor), 0, 0);
    const pin = (x, y, col, r) => { c.fillStyle = '#000'; c.fillRect((x >> 2) - r - 1, (y >> 2) - r - 1, r * 2 + 3, r * 2 + 3); c.fillStyle = col; c.fillRect((x >> 2) - r, (y >> 2) - r, r * 2 + 1, r * 2 + 1); };
    const notes = [];
    if (S.f === mapFloor) notes.push('▶ 自分');
    if (S.bed && S.bed.f === mapFloor) { pin(S.bed.x, S.bed.y, '#ff5a5a', 1); notes.push('🟥 寝床'); }
    if (S.gate && (mapFloor === 0 || mapFloor === 2)) { pin(S.gate.x, S.gate.y, '#c05aff', 1); notes.push('🟪 門'); }
    S.graves.filter(g => g.f === mapFloor).forEach(g => pin(g.x, g.y, '#ffd84a', 1));
    const fnd = Object.values(S.found).filter(p => p.f === mapFloor && p.type !== 'mine');
    fnd.forEach(p => placeMark(c, (p.x >> 2) + .5, (p.y >> 2) + .5, p.type, 3.2));
    const kinds = {}; fnd.forEach(p => kinds[p.type] = (kinds[p.type] || 0) + 1);
    for (const k in kinds) notes.push(placeMarkSvg(k) + ' ' + PLACE_NAMES[k] + (kinds[k] > 1 ? ' ×' + kinds[k] : ''));
    if (S.graves.some(g => g.f === mapFloor)) notes.push('🟨 落とした荷物');
    { const rb = reboxes().filter(b => b.f === mapFloor); rb.forEach(b => { pin(b.x, b.y, '#3fe8ff', 2); }); if (rb.length) notes.push('🟦 転生の箱' + (rb.length > 1 ? ' ×' + rb.length : '')); }
    if (mapFloor === 2 && !S.bossDead && S.got.castle_seen) { const p = bossPos(); pin(p.x, p.y, '#ff2a2a', 2); notes.push('🔺 魔王城'); }
    if (S.f === mapFloor) {
        // 自分: 向いている方へ とがった 三角。ほかの印より あとに描いて いつも いちばん上に
        const cx = (S.x >> 2) + .5, cy = (S.y >> 2) + .5, fx = S.face[0], fy = S.face[1], px = -fy, py = fx;
        const tri = r => { c.beginPath(); c.moveTo(cx + fx * r * 1.6, cy + fy * r * 1.6); c.lineTo(cx - fx * r + px * r * 1.2, cy - fy * r + py * r * 1.2); c.lineTo(cx - fx * r - px * r * 1.2, cy - fy * r - py * r * 1.2); c.closePath(); };
        tri(4.2); c.fillStyle = '#000'; c.fill(); tri(3); c.fillStyle = '#fff'; c.fill();
    }
    $('map-tabs').innerHTML = FLOOR_ORDER.map(i => (i === 0 || S.got['reach_' + i] || reboxes().some(b => b.f === i)) ? '<button class="tab' + (i === mapFloor ? ' on' : '') + '" data-f="' + i + '">' + FLOOR_NAME[i] + '</button>' : '').join('');
    $('map-tabs').querySelectorAll('[data-f]').forEach(b => b.onclick = () => { mapFloor = +b.dataset.f; drawMap(); });
    // コンパス(地図は いつも 北が上)
    c.save(); c.translate(232, 18); c.fillStyle = 'rgba(255,248,230,.9)'; c.strokeStyle = '#7c5228'; c.lineWidth = 1.5; c.beginPath(); c.arc(0, 0, 13, 0, 7); c.fill(); c.stroke();
    c.fillStyle = '#d8301c'; c.beginPath(); c.moveTo(0, -10); c.lineTo(3.5, 0); c.lineTo(-3.5, 0); c.closePath(); c.fill();
    c.fillStyle = '#9a9a9a'; c.beginPath(); c.moveTo(0, 10); c.lineTo(3.5, 0); c.lineTo(-3.5, 0); c.closePath(); c.fill(); c.restore();
    c.font = '900 9px sans-serif'; c.textAlign = 'center'; c.fillStyle = '#5c3c1c'; c.fillText(tr('北'), 232, 40);
    $('map-info').innerHTML = notes.join('<br>');
}
// 地図用: まだ読みこんでいないチャンクは作らず、生成式だけで見る(チャンクの入れ物をあふれさせない)
function getTFast(f, x, y) {
    const key = f * 1048576 + (y >> 5) * 1024 + (x >> 5);
    const c = chunkCache.get(key);
    if (c) return c[(y & 31) * CHUNK + (x & 31)];
    const d = diffs[f][(x >> 5) + ',' + (y >> 5)], i = (y & 31) * CHUNK + (x & 31);
    if (d && d[i] !== undefined) return d[i];
    return genTile(f, x, y);
}

// ---------- ダイアログ ----------
function dialog(html, wire) { $('dialog-box').className = 'sheet box'; $('dialog-box').innerHTML = html; $('dialog').classList.remove('hidden'); if (wire) wire($('dialog-box')); held = null; autoPath = []; }
function closeDialog() { $('dialog').classList.add('hidden'); }
// BGM/効果音ボタンは 1つの場所につき1回だけ作る(作るたびに入れ直しの見張りが残り、ボタンがふえるため)
const SOUND_BTN = {};
function soundBtn(sel) { if (SOUND_BTN[sel]) SOUND_BTN[sel](); else SOUND_BTN[sel] = FGLBgm.settingsButton(BGM, { parent: sel, sfx: SFX, getLang: () => LANG }); }
// メニュー: 横長の2列(左 = 世界の情報と大きなボタン、右 = ガイド・速さ・音)。画面の高さに おさまる
function openMenu() {
    saveGame();
    const name = circuitMode() ? '回路モード' : curSlot ? ((slotList().find(q => q.id === curSlot) || {}).name || '') : '';
    dialog('<h2>メニュー</h2><div class="mnu-body">' +
        '<div class="mnu-l"><div class="mnu-info">' + (name ? '<div class="mi-name">' + escapeHtml(name) + '</div>' : '') +
        '<div class="mi-grid' + (S.reb ? ' g4' : '') + '">' + (S.reb ? '<div><span>転生</span><b class="notr">' + S.reb + '</b></div>' : '') + '<div><span>日数</span><b class="notr">' + dayNo() + '</b></div><div><span>ターン</span><b class="notr">' + S.T + '</b></div><div><span>世界コード</span><b class="notr">' + seedToCode(S.seed) + '</b></div></div></div>' +
        '<button class="wbtn go mbig" id="m-back">つづける</button><button class="wbtn blue mbig" id="m-title">セーブしてタイトルへ</button>' + (S.bossDead && !circuitMode() && curSlot ? '<button class="wbtn danger" id="m-reb">✦ 転生する</button>' : '') + '</div>' +
        '<div class="mnu-r"><div class="mnu-sec"><h4>ガイド</h4><div class="mtiles"><button class="wbtn" id="m-howto"><i>📖</i>あそびかた</button><button class="wbtn" id="m-keys"><i>⌨️</i>キー操作</button><button class="wbtn" id="m-look"><i>🧑</i>主人公</button></div></div>' +
        '<div class="mnu-sec"><h4>進行モードの速さ</h4><div id="m-spd"></div></div>' +
        '<div class="mnu-sec"><h4>音</h4><div id="m-sound"></div></div></div></div>', b => {
        b.classList.add('mnu-box');
        b.querySelector('#m-back').onclick = closeDialog;
        b.querySelector('#m-howto').onclick = () => { closeDialog(); openHowto(); };
        b.querySelector('#m-keys').onclick = openKeys;
        b.querySelector('#m-look').onclick = () => openLooks(openMenu);
        b.querySelector('#m-title').onclick = () => { saveGame(); location.reload(); };
        if (b.querySelector('#m-reb')) b.querySelector('#m-reb').onclick = openRebirth;
        soundBtn('#m-sound');
        autoSpdPick(b.querySelector('#m-spd'), true);
    });
}
function openRebirth() {
    const n = reboxCount(), mul = Math.round((1 + ((S.reb || 0) + 1) * .2) * 10) / 10;
    dialog('<h2>転生する?</h2><div class="rebinfo"><div>新しい世界で はじめから。持ち物・家は なくなる</div><div>転生の箱 <b class="notr">' + n + '</b> こと 中身だけが 新しい世界の どこかへ</div><div>敵の強さ <b class="notr">×' + mul + '</b></div></div><div class="row"><button class="wbtn danger" id="r-go">転生する</button><button class="wbtn" id="r-back">もどる</button></div>', b => {
        b.querySelector('#r-back').onclick = openMenu;
        b.querySelector('#r-go').onclick = () => {
            const fl = rebirth(), cnt = {};
            underCache.clear(); mapRebuild();   // 新しいシードの世界: 前の世界の地図・床の絵を 消して 作りなおす
            fl.forEach(f => cnt[f] = (cnt[f] || 0) + 1);
            closeDialog(); snapView(); lastHot = ''; refreshHud(); saveGame();
            SFX.play('clearstage');
            H.banner(trf('転生{0}回目', S.reb), FLOOR_ORDER.filter(f => cnt[f]).map(f => tr(FLOOR_NAME[f]) + (cnt[f] > 1 ? ' ×' + cnt[f] : '')).join('・'));
        };
    });
}
function openTrade(m) {   // 村人に話しかけたとき(手伝い)
    const hp = HELPERS[m.role || 0];
    const draw = () => {
        const done = helpedToday(m);
        dialog('<h2>' + hp.n + '</h2><p style="font-size:20px;font-weight:700;margin:10px 0 16px">「' + (done ? 'また明日ね!' : hp.say) + '」</p><div class="row"><button class="wbtn' + (done ? ' no' : ' go') + '" id="h-do">' + hp.btn + '</button><button class="wbtn" id="t-back">もどる</button></div>', b => {
            b.querySelector('#t-back').onclick = closeDialog;
            b.querySelector('#h-do').onclick = () => { if (useHelper(m)) { lastHot = ''; refreshHud(); closeDialog(); } else SFX.play('error'); };
        });
    };
    draw();
}
function openKeys() {
    const rows = [['矢印 / WASD', '移動(長押しで歩き続ける)'], ['Shift + 矢印', '向きだけ変える'], ['Ctrl + 矢印', '向きを変えずに歩く'], ['R', '画面を回す'], ['Z / スペース / Enter', 'つかう・置く・食べる'], ['C', 'もう1つの使い方(ボタンが出ているとき)'], ['F', '弓をうつ(装備している弓)'], ['X', 'ほる'], ['Q', '1ターンまつ'], ['P', '進行モード(時間でターンが進む)'], ['1〜8', '下の枠をえらぶ(道具なら装備)'], ['E', '持ち物・つくる'], ['M', '地図'], ['Esc', 'メニュー・とじる'], ['G(押している間)', 'グリッド線を出す'], ['H', 'この一覧'],
        ['画面を開いているとき', '矢印でえらぶ / Enter で決定 / Tab でタブ切りかえ / Esc でとじる']];
    dialog('<h2>キー操作</h2><div class="keys">' + rows.map(r => '<b>' + r[0] + '</b><span>' + r[1] + '</span>').join('') + '</div><div class="row"><button class="wbtn go" id="k-back">とじる</button></div>', b => { b.querySelector('#k-back').onclick = closeDialog; });
}
function openBedDialog(x, y) {
    const night = isNight();
    // 囲いや明るさの判定は出さない。眠る前に たしかめることを 書いておくだけ
    dialog('<h2>寝床</h2><div class="bedcheck"><b>眠る前に たしかめよう</b><div>☐ かべと扉で 囲んだ?(まものが 入ってこない)</div><div>☐ 松明で 明るくした?(部屋の中に まものが わかない)</div></div>' + '<div style="font-size:17px">' + (night ? '朝まで眠ると HPが全回復します。おそわれると目がさめます。' : '少し休むと HPが回復します。夜なら朝まで眠れます。') + '</div><div class="row"><button class="wbtn go" id="b-go">' + (night ? '朝まで眠る' : '少し休む') + '</button><button class="wbtn" id="b-rm">片づける</button><button class="wbtn" id="b-back">もどる</button></div>', b => {
        b.querySelector('#b-go').onclick = () => { closeDialog(); sleep(x, y); };
        b.querySelector('#b-rm').onclick = () => { closeDialog(); removePlaced(x, y); };
        b.querySelector('#b-back').onclick = closeDialog;
    });
}
function showDead(src) {
    dialog('<h2>力つきた…</h2>' + src + 'にやられた。<br>持ち物は その場所に落ちている。地図の🟨から 取りに行こう。<div class="row"><button class="wbtn go" id="d-ok">起きる</button></div>', b => {
        b.querySelector('#d-ok').onclick = () => { closeDialog(); snapView(); holdLock = false; lastHot = ''; refreshHud(); };
    });
    lastHot = ''; refreshHud();
}
function escapeHtml(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }
const getName = () => { try { return localStorage.getItem('tc2_name') || ''; } catch (e) { return ''; } };
const setName = n => { try { localStorage.setItem('tc2_name', n); } catch (e) { } };
function showVictory() {
    const days = dayNo(), name = getName();
    SFX.play('clearstage');
    dialog('<h2>魔王をたおした!</h2><b style="font-size:30px;color:#c8301c">' + days + '日目</b> でクリア (' + S.T + ' ターン / 力つきた回数 ' + S.deaths + ')<br>世界コード ' + seedToCode(S.seed) + '<br>実績 ' + achCount() + '/' + ACH.length + '' + (S.reb ? '' : '<div class="row"><input id="v-name" maxlength="12" placeholder="ニックネーム" value="' + escapeHtml(name) + '"><button class="wbtn go" id="v-send">ランキングに のせる</button></div>') + '<div id="v-msg" style="font-size:16px"></div><div class="row hidden" id="v-next"><button class="wbtn go" id="v-more">このまま遊ぶ</button><button class="wbtn blue" id="v-title">セーブしてタイトルへ</button></div>', b => {
        // ランキングに のせたあとで 次へ進める(通信に失敗したときも 進めるようにする)
        const next = () => b.querySelector('#v-next').classList.remove('hidden');
        if (S.reb) { next(); b.querySelector('#v-more').onclick = closeDialog; b.querySelector('#v-title').onclick = () => { saveGame(); location.reload(); }; return; }
        b.querySelector('#v-send').onclick = async () => {
            const v = FGLName.validate(b.querySelector('#v-name').value), msg = b.querySelector('#v-msg');
            if (!v.ok) { msg.textContent = v.reason === 'empty' ? 'ニックネームを入れてね' : FGLName.message(v.reason, 'simple'); return; }
            setName(v.name);
            b.querySelector('#v-send').disabled = true;
            try { await window.saveOnlineScore(v.name, 1000000 - S.T, days); msg.textContent = 'のせました!'; b.querySelector('#v-name').disabled = true; b.querySelector('#v-send').classList.add('hidden'); next(); }
            catch (e) { msg.textContent = '通信に失敗しました'; b.querySelector('#v-send').disabled = false; next(); }
        };
        b.querySelector('#v-more').onclick = closeDialog;
        b.querySelector('#v-title').onclick = () => { saveGame(); location.reload(); };
    });
}
async function showRanking(back) {
    dialog('<h2>ランキング</h2>魔王をたおすまでの日数<div class="rk" id="rk-list">読みこみ中…</div><div class="row"><button class="wbtn" id="rk-close">とじる</button></div>', b => {
        b.querySelector('#rk-close').onclick = () => { closeDialog(); if (back) back(); };
    });
    const rows = await window.loadRanking(), list = $('rk-list');
    if (!list) return;
    if (!rows) { list.textContent = '読みこめませんでした'; return; }
    if (!rows.length) { list.textContent = 'まだ誰もクリアしていません'; return; }
    list.innerHTML = rows.map((r, i) => '<div><b>' + (i + 1) + '</b><span class="notr">' + escapeHtml(r.name) + '</span><em>' + r.days + '日目</em><small>' + r.turns + 'ターン</small></div>').join('');
}
(function () {
    const base = 'https://rpxassndgiunoqkxqcco.supabase.co/rest/v1', key = 'sb_publishable_Wnge6OPvSf5l2YEgaPg4rw_nj4CyYAH', GAME = 'treasure_craft2_v1';
    const hdr = { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', Prefer: 'return=minimal' };
    // point_score は 100万-ターン数(大きいほど早いクリア)、stage_score は日数
    window.saveOnlineScore = async (name, score, days) => {
        const res = await fetch(base + '/rankings', { method: 'POST', headers: hdr, keepalive: true, body: JSON.stringify({ game: GAME, difficulty: 'normal', player_name: FGLName.display(name || 'ななしさん'), point_score: score, stage_score: days, turns: 1000000 - score, class_name: 'クリア' }) });
        if (!res.ok) throw new Error('HTTP ' + res.status);
    };
    window.loadRanking = async () => {
        try {
            const q = new URLSearchParams({ select: 'player_name,point_score,stage_score,turns', game: 'eq.' + GAME, order: 'point_score.desc,created_at.asc', limit: '30' });
            const res = await fetch(base + '/rankings?' + q, { headers: { apikey: key, Authorization: 'Bearer ' + key } });
            if (!res.ok) throw new Error();
            return (await res.json()).map(r => ({ name: FGLName.display(r.player_name), days: r.stage_score, turns: r.turns }));
        } catch (e) { return null; }
    };
})();

// ---------- あそびかた ----------
function openHowto() {
    const pic = (n, h) => FGLHowto.img(n, h || 90);
    const ic = id => { const u = iconUrl(id); return u ? pic(u, 86) : '<span style="font-size:60px">' + ITEM[id].e + '</span>'; };
    const mob = k => { const s = actorSprite(k, MOBS[k].box, 2, false); const c = mkCanvas(110, 130), x = c.getContext('2d'); x.drawImage(s.cv, 55 - s.ox - 12, 100 - s.oy - 20); return pic(c.toDataURL(), 96); };
    const op = FGLHowto.op;
    FGLHowto.open({
        lang: langSimple(), root: $('stage'), accent: '#7c5228', artBg: 'linear-gradient(#a6dcf4,#8ccb60)', rows: [
            { c: '#5aa83f', art: ic('wood') + op('▶') + ic('bench') + op('▶') + pic(toolIconUrl({ k: 'pick', a: 'iron', b: 'wood' }), 86), t: tr('集めて つくる'), b: tr('1歩ごとに時間が進む。ぶつかると 切る・掘る・たたかう。集めた素材で道具を組み立てよう') },
            { c: '#7c5228', art: pic(toolIconUrl({ k: 'pick', a: 'iron', b: 'wood' }), 86) + op('▶') + ic('ladder') + op('▶') + ic('star'), t: tr('地下を掘る'), b: tr('「ほる」で穴をあけ、はしごをかけると地下へ。世界のはしに近い深部に 星晶がある') },
            { c: '#3f4f8c', art: mob('zombie') + mob('wolf') + mob('golem'), t: tr('夜は気をつけて'), b: tr('夜はまものが増える。寝床で朝まで眠れる。おなかが減るので 料理も大事') },
            { c: '#8a2a9c', art: ic('gate') + op('▶') + mob('knight') + op('▶') + '<span style="font-size:60px">👑</span>', t: tr('魔王をたおす'), b: tr('山・雪原・砂漠の魔物の宝と 星晶で門をつくり、異世界へ。光ったマスから にげて 魔王をたおそう') }
        ]
    });
}

// ---------- タイトル ----------
function startPlay() {
    mode = 'play';
    mapRebuild();
    VIEW.title = false;
    $('title-screen').classList.add('hidden');
    $('hud').classList.remove('hidden');
    lastHot = '';
    snapView();
    refreshHud();
    SFX.play('start');
}
function startNew(seed, mode) {
    closeDialog();
    if (mode === 'circuit') newCircuitGame(seed); else newGame(seed);
    curSlot = newSlot(null, mode); saveGame(); startPlay();
    if (mode === 'circuit') H.log('回路モード: 回路の部品は ∞。おなかも HPも へらず、敵も出ない', 'good');
    else H.log('まずは 木にぶつかって 切ってみよう', 'good');
}
// モードを えらぶ
function askMode(seed) {
    dialog('<h2>はじめから</h2><div class="modepick"><button class="wbtn big go" id="m-surv">サバイバルモード<small>魔王をたおす ぼうけん</small></button><button class="wbtn big blue" id="m-circ">回路モード<small>自由に 回路をつくる</small></button></div><div class="row"><button class="wbtn" id="m-back">もどる</button></div>', b => {
        b.querySelector('#m-surv').onclick = () => startNew(seed || 0);
        b.querySelector('#m-circ').onclick = () => startNew(seed || 0, 'circuit');
        b.querySelector('#m-back').onclick = closeDialog;
    });
}
// はじめから: 新しい枠をつくる。いっぱいなら 一覧で消してもらう
function askNewWorld(seed) {
    if (slotList().length < SLOT_MAX) { askMode(seed); return; }
    dialog('<h2>はじめから</h2>セーブが いっぱいです(' + SLOT_MAX + 'こ)。<br>いらない世界を 消してから はじめよう。<div class="row"><button class="wbtn go" id="n-list">セーブの一覧</button><button class="wbtn" id="n-back">もどる</button></div>', b => {
        b.querySelector('#n-back').onclick = closeDialog;
        b.querySelector('#n-list').onclick = openSlots;
    });
}
const fmtTime = t => { const d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); };
// つづきから: セーブの一覧(新しく遊んだ順)。つづける・なまえ・けす
function openSlots() {
    const list = slotList().sort((a, b) => b.updated - a.updated);
    if (!list.length) { closeDialog(); refreshTitleButtons(); return; }
    const row = q => '<div class="slotrow"><div class="sn"><b>' + (q.mode === 'circuit' ? '<span class="modetag">回路</span>' : '') + '<span class="notr-if">' + escapeHtml(q.name) + '</span></b><small>' + q.day + '日目 ・ ' + fmtTime(q.updated) + ' に遊んだ</small></div>' +
        '<button class="wbtn go" data-play="' + q.id + '">つづける</button><button class="wbtn" data-ren="' + q.id + '">なまえ</button><button class="wbtn danger" data-del="' + q.id + '">けす</button></div>';
    dialog('<h2>つづきから</h2><div class="slotlist">' + list.map(row).join('') + '</div><div class="row">' + (list.length < SLOT_MAX ? '<button class="wbtn" id="s-new">はじめから</button>' : '') + '<button class="wbtn" id="s-back">もどる</button></div>', b => {
        b.querySelector('#s-back').onclick = closeDialog;
        if (b.querySelector('#s-new')) b.querySelector('#s-new').onclick = () => askMode(0);
        b.querySelectorAll('[data-play]').forEach(el => el.onclick = () => {
            const id = +el.dataset.play;
            if (!loadGame(slotKey(id))) { SFX.play('error'); return; }
            curSlot = id; closeDialog(); startPlay(); H.log(dayNo() + '日目から つづき', 'good');
        });
        b.querySelectorAll('[data-ren]').forEach(el => el.onclick = () => {
            const q = list.find(q => q.id === +el.dataset.ren);
            dialog('<h2>世界のなまえ</h2><div class="row"><input id="r-name" maxlength="20" value="' + escapeHtml(q.name) + '"></div><div class="row"><button class="wbtn go" id="r-ok">きめる</button><button class="wbtn" id="r-back">もどる</button></div>', c => {
                c.querySelector('#r-back').onclick = openSlots;
                c.querySelector('#r-ok').onclick = () => { const v = c.querySelector('#r-name').value.trim(); if (v) renameSlot(q.id, v); SFX.play('select'); openSlots(); };
            });
        });
        b.querySelectorAll('[data-del]').forEach(el => el.onclick = () => {
            const q = list.find(q => q.id === +el.dataset.del);
            dialog('<h2>世界を消す</h2>「' + escapeHtml(q.name) + '」を消します。<br><span style="color:#c8301c">消すと もとに もどせません。</span><div class="row"><button class="wbtn danger" id="d-ok">消す</button><button class="wbtn go" id="d-back">やめる</button></div>', c => {
                c.querySelector('#d-back').onclick = openSlots;
                c.querySelector('#d-ok').onclick = () => { deleteSlot(q.id); SFX.play('select'); refreshTitleButtons(); openSlots(); };
            });
        });
    });
}
// タイトルのボタン: セーブがあれば 大きいボタンは「つづきから」
function refreshTitleButtons() {
    const any = slotList().length > 0;
    $('btn-start').textContent = any ? 'つづきから' : 'はじめから';
    $('btn-new').style.display = any ? '' : 'none';
}
// 世界コードは 設定の中のオプション
// 主人公をえらぶ(この端末で全部の世界に使う)
function lookThumb(o) {
    const s = poseSprite('player_' + o.id, o.box, 2, false, 0), c = s.cv.getContext('2d'), d = c.getImageData(0, 0, s.cv.width, s.cv.height).data, w = s.cv.width;
    let x0 = w, x1 = 0, y0 = s.cv.height, y1 = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 20) { const p = (i - 3) / 4, x = p % w, y = (p / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const out = mkCanvas(x1 - x0 + 1, y1 - y0 + 1);
    out.getContext('2d').drawImage(s.cv, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
    return out.toDataURL();
}
function openLooks(back) {
    const cur = lookId();
    const cell = o => '<button class="look' + (o.id === cur ? ' on' : '') + '" data-look="' + o.id + '"><img src="' + lookThumb(o) + '" alt=""><span>' + o.n + '</span></button>';
    dialog('<h2>主人公をえらぶ</h2><div class="lookrow">' + LOOKS.filter(o => o.g === 'm').map(cell).join('') + '</div><div class="lookrow">' + LOOKS.filter(o => o.g === 'f').map(cell).join('') + '</div><div class="row"><button class="wbtn go" id="lk-close">けってい</button></div>', b => {
        b.querySelectorAll('.look').forEach(el => el.onclick = () => {
            try { localStorage.setItem(LOOK_KEY, el.dataset.look); } catch (e) { }
            b.querySelectorAll('.look').forEach(q => q.classList.toggle('on', q === el));
            SFX.play('select'); VIEW.needDraw = true;
        });
        b.querySelector('#lk-close').onclick = () => { closeDialog(); if (back) back(); };
    });
}
function askWorldCode() {
    dialog('<h2>世界コードではじめる</h2>同じコードなら 同じ世界で遊べます。' + '<div class="row"><input id="n-code" maxlength="10" placeholder="世界コード"></div><div id="n-msg" style="color:#c8301c;font-size:16px"></div><div class="row"><button class="wbtn go" id="n-go">はじめる</button><button class="wbtn" id="n-back">もどる</button></div>', b => {
        b.querySelector('#n-back').onclick = closeDialog;
        b.querySelector('#n-go').onclick = () => {
            const seed = codeToSeed(b.querySelector('#n-code').value);
            if (!seed) { b.querySelector('#n-msg').textContent = 'そのコードは使えません'; return; }
            askNewWorld(seed);
        };
    });
}
$('btn-start').onclick = () => { SFX.unlock && SFX.unlock(); if (slotList().length) openSlots(); else askNewWorld(); };
$('btn-new').onclick = () => askNewWorld();
$('btn-ach').onclick = () => { document.body.classList.add('ach-only'); openPanel('ach'); };
$('btn-rank').onclick = () => showRanking();
$('btn-howto').onclick = () => openHowto();
$('btn-home').onclick = () => { location.href = '../index.html'; };
$('btn-sound').onclick = () => { dialog('<h2>設定</h2><div class="langpick"><b>言語</b>' + LANGS.map(l => '<button class="wbtn notr' + (l === LANG ? ' go' : '') + '" data-lang="' + l + '">' + LANG_LABEL[l] + '</button>').join('') + '</div><div id="t-spd"></div><div id="t-sound"></div><div class="row"><button class="wbtn" id="t-look">主人公をえらぶ</button><button class="wbtn" id="t-code">世界コードではじめる</button><button class="wbtn" id="t-close">とじる</button></div>', b => { soundBtn('#t-sound'); autoSpdPick(b.querySelector('#t-spd')); b.querySelectorAll('[data-lang]').forEach(el => el.onclick = () => { if (el.dataset.lang !== LANG) setLang(el.dataset.lang); }); b.querySelector('#t-code').onclick = askWorldCode; b.querySelector('#t-look').onclick = () => openLooks(); b.querySelector('#t-close').onclick = closeDialog; }); };
// ---------- チュートリアル ----------
$('btn-tutorial').onclick = () => {
    // 枠が しぼむ動き・押す所の赤い矢印・やさしい注意(fancy)
    FGLTutorial.begin({ root: '#stage', getLang: () => langEasy(), fancy: true, warn: { ja: 'そこではありません。光っているところを 押してみてくださいね', easy: 'そこでは ありません。ひかっている ところを おしてみてくださいね', en: 'Not there. Try the glowing spot!' },
        // 案内キャラ（アビスラビリンスから。tutorial-engine.js の CAST）
        guide: 'archer', look: { bg: 'rgba(20,34,20,.96)', line: '#b6e28f' },
        hello: { ja: 'はじめまして、アーチャーです。\n森での くらしかたを、ご案内しますね。', easy: 'はじめまして、アーチャーです。\nもりでの くらしかたを、ごあんないしますね。', en: 'Hello, I\'m the Archer.\nLet me show you how to live in the wild.' },
        bye: { ja: 'お見事です。夜は危ないので、早めに家を作りましょう。', easy: 'おみごとです。よるは あぶないので、はやめに いえを つくりましょう。', en: 'Well done. Nights are dangerous, so build a home early.' } });
    H.noAch = true;
    curSlot = null;
    newGame(777777);
    const tx = S.x, ty = S.y;
    for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) setT(0, tx + x, ty + y, T.GRASS);
    setT(0, tx + 2, ty, T.TREE);
    S.face = [1, 0];
    const tx3 = text => ({ ja: text, easy: tr(text), en: tr(text) });
    const say = (target, text, o) => Object.assign({ type: 'say', target, text: tx3(text) }, o || {});
    const doo = (target, text, until, only) => ({ type: 'do', target, text: tx3(text), until, only });
    const pad = d => '.pad[data-d="' + d + '"]', PADKEY = { '1,0': ['ArrowRight', 'd', 'D'], '0,-1': ['ArrowUp', 'w', 'W'], '0,1': ['ArrowDown', 's', 'S'] };
    // ▶を押しすぎて歩きすぎても 手順が止まらないように、向いているマスを必ず空ける
    const clearAt = dy => { setT(0, S.x, S.y + dy, T.GRASS); const m = mobAt(S.x, S.y + dy); if (m) mobs.splice(mobs.indexOf(m), 1); VIEW.needDraw = true; };
    const padOnly = d => ({ from: pad(d), keys: PADKEY[d] });
    const me = () => { const p = toScreen(P.rx + .5, P.ry + .5, .7); return { rect: [p[0] - 70, p[1] - 95, 140, 150] }; };
    const panelOpen = () => !$('panel').classList.contains('hidden');
    startPlay();
    FGLTutorial.run([
        // まず 画面全体
        say(null, 'ようこそ! これが ゲームの画面です。どこに 何があるか、ひとつずつ 見ていきましょう。', { overview: true }),
        say(me, 'まん中にいるのが あなた。足もとの 白いわくは、いま 向いている マスです。', { arrow: true }),
        say('#bars', '左上の 赤いのが HP、オレンジが 満腹度。HPが 0になると たおれてしまいます。', { arrow: true }),
        say('#goal', '上の まん中は 目標。つぎに やることが いつも ここに 出ます。', { arrow: true }),
        say('#clock', '右上は 日にちと 時間。夜になると まものが 出てきます。', { arrow: true }),
        say('#hot', '下の 8つの わくは 手に持つ物。押すと 持ちかえられます。', { arrow: true }),
        say('#dpad', '左下の 十字ボタンで 歩きます。1回 押すと 1マス すすみます。', { arrow: true }),
        say('#actions', '右下は 行動ボタン。いちばん大きいのが「つかう」、となりが「ほる・こわす」です。', { arrow: true }),
        say(null, '1回 うごくたびに 時間が すすみます。まものも そのあいだに うごくんです。では やってみましょう!', { overview: true }),
        // 木を切る
        doo('#dpad', '右の ▶を 1回 押して、右へ 1マス 歩きましょう。', () => S.x === tx + 1, padOnly('1,0')),
        doo('#dpad', '目の前に 木が ありますね。もう一度 ▶を 押すと 木に ぶつかって 切れます。何回か 押しましょう。', () => S.got.wood > 0, padOnly('1,0')),
        { type: 'run', fn: () => { give('wood', 14); give('leaf', 5); } },
        say(null, '木材が 手に入りました! 木材で 道具を つくる台(作業台)を つくりましょう。', { overview: true }),
        // 作業台をつくる
        doo('#btn-craft', '「持ち物」ボタンを 押しましょう。', panelOpen),
        doo('#tab-make', '上の「つくる」を 押しましょう。', () => tab === 'make'),
        doo(() => document.querySelector('#rec-bench .mk'), '作業台の よこの「つくる」を 押しましょう。', () => count('bench') > 0),
        doo('#panel-close', 'できました! 右上の「とじる」で もどりましょう。', () => !panelOpen()),
        { type: 'run', fn: () => { for (let i = 0; i < INV_SIZE; i++) if (S.inv[i] && S.inv[i].id === 'bench') S.sel = i; if (S.sel >= HOT_SIZE) { const q = S.inv[S.sel]; S.inv[S.sel] = S.inv[0]; S.inv[0] = q; S.sel = 0; } S.face = [0, -1]; clearAt(-1); lastHot = ''; refreshHud(); } },
        say('#hot', '作業台を 手に持ちました。光っている わくが 持っている物です。', { arrow: () => $('hot').querySelector('.slot.sel') }),
        say(me, 'いまは 上を 向いています。白いわくの マスに 置けるんです。', { arrow: true }),
        doo('#btn-use', '「置く」ボタンを 押して、作業台を 置きましょう。', () => S.got.placed_bench),
        // つるはしを組み立てる
        doo('#dpad', '置いた 作業台に ぶつかると 作業台の 画面が 開きます。▲を 押しましょう。', () => panelOpen() && panelStation() === 'bench', padOnly('0,-1')),
        { type: 'run', fn: () => { tab = 'tool'; toolKind = 'pick'; give('wood', 6); drawPanel(); } },   // 木材を使いすぎていても 組み立てられるように
        say('#pbody', 'ここは「組み立て」。左で 道具の 種類、まん中で 素材を えらびます。素材で 強さが かわるんです。'),
        doo('#tool-make', '木の つるはしが えらばれています。「組み立てる」を 押しましょう。', () => S.got.tool_pick),
        doo('#panel-close', '「とじる」で もどりましょう。', () => !panelOpen()),
        // 穴をほって 地下へ
        { type: 'run', fn: () => { S.face = [0, 1]; clearAt(1); refreshHud(); } },
        say(me, 'こんどは 下を 向きました。この 白いわくの マスを ほって、穴を あけます。', { arrow: true }),
        doo('#btn-dig', '「ほる」ボタンを 何回か 押して、穴を あけましょう。', () => getT(0, S.x, S.y + 1) === T.PIT),
        { type: 'run', fn: () => { give('ladder', 2); for (let i = 0; i < INV_SIZE; i++) if (S.inv[i] && S.inv[i].id === 'ladder') { const q = S.inv[i]; S.inv[i] = S.inv[1]; S.inv[1] = q; } S.sel = 1; lastHot = ''; refreshHud(); } },
        doo('#btn-use', 'はしごを 持たせました。「かける」ボタンで 穴に はしごを かけましょう。', () => getT(0, S.x, S.y + 1) === T.LADDER_D),
        doo('#dpad', '▼を 押して はしごに 乗ると 地下へ 行けますよ!', () => S.f === 1, padOnly('0,1')),
        say('#goal', 'ここは 地下。つぎに やることは いつも 上の 目標に 出ます。地下の 鉱石で 道具を 強くして、異世界の 魔王を たおしましょう!', { arrow: true })
    ]);
};

// ---------- 環境音(音声ファイルなしで合成。音量は効果音の設定にしたがう) ----------
let ambAc = null, ambNoise = null;
function ambInit() {
    if (ambAc) return;
    try {
        ambAc = new (window.AudioContext || window.webkitAudioContext)();
        const len = ambAc.sampleRate * 2, buf = ambAc.createBuffer(1, len, ambAc.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        ambNoise = buf;
    } catch (e) { ambAc = null; }
}
addEventListener('pointerdown', ambInit, { once: true }); addEventListener('keydown', ambInit, { once: true });
function ambTone(freq, dur, vol, type, slide, delay) {
    const t = ambAc.currentTime + (delay || 0), o = ambAc.createOscillator(), g = ambAc.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * .25); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g); g.connect(ambAc.destination); o.start(t); o.stop(t + dur + .05);
}
function ambNoiseBurst(dur, vol, freq) {
    const t = ambAc.currentTime, s = ambAc.createBufferSource(), f = ambAc.createBiquadFilter(), g = ambAc.createGain();
    s.buffer = ambNoise; s.loop = true; f.type = 'lowpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * .4); g.gain.linearRampToValueAtTime(.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(ambAc.destination); s.start(t); s.stop(t + dur + .05);
}
setInterval(() => {
    if (!ambAc || mode !== 'play' || document.hidden || overlayOpen() || !S) return;
    if (ambAc.state === 'suspended') ambAc.resume();
    const v = (SFX.volume || 0) / 10 * .12, r = Math.random();
    if (v <= 0) return;
    if (isCave(S.f)) {
        if (r < .16) ambTone(55 + Math.random() * 25, 3, v * 1.4, 'sine', 42);              // 低いうなり
        else if (r < .3) { const f = 900 + Math.random() * 500; ambTone(f, .12, v * .7, 'sine', f * 1.5); }   // しずく
        else if (r < .36) ambNoiseBurst(1.2, v * .7, 220);                                  // どこかで岩がくずれる
    } else if (S.f === 2) {
        if (r < .3) ambTone(44 + Math.random() * 15, 3.5, v * 1.6, 'sawtooth', 36);
        else if (r < .4) ambNoiseBurst(2, v * .7, 300);
    } else {
        let water = false;
        for (let y = -4; y <= 4 && !water; y += 2) for (let x = -4; x <= 4; x += 2) if (TILE[getT(0, S.x + x, S.y + y)].swim) { water = true; break; }
        if (water && r < .3) ambNoiseBurst(2.5, v * .8, 700);
        if (isNight()) { if (Math.random() < .4) for (let i = 0; i < 4; i++) ambTone(3800 + Math.random() * 200, .05, v * .35, 'sine', null, i * .09); }   // 虫の声
        else if (Math.random() < .22) { const f = 2200 + Math.random() * 1500; for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) ambTone(f, .09, v * .5, 'sine', f * 1.25, i * .14); }   // 鳥の声
    }
}, 1600);

// ---------- ループ ----------
let fishNext = 0;
function loop(now) {
    requestAnimationFrame(loop);
    if (fishing && mode === 'play' && canAct() && now >= fishNext) { fishNext = now + 230; fishTick(); }
    if (mode === 'play' && canAct() && now >= nextAct) {
        if (autoPath.length) {
            const d = autoPath.shift();
            step(d[0], d[1]);
            nextAct = now + moveWait();
        } else if (held && !holdLock) {
            doDir(held);
            nextAct = now + moveWait();
        }
    }
    if (autoOn) autoTick(now);
    if (VIEW.needDraw) render(now);
}

// ---------- 起動 ----------
initRender($('world'));
(function titleScene() {
    // タイトルの背景は 本物のゲーム画面
    newGame(20261103);
    VIEW.title = true;
    const sp = [['cow', 4, 2], ['chicken', -4, 3], ['sheep', 7, -2], ['pig', -7, -2]];
    sp.forEach(q => { const x = S.x + q[1], y = S.y + q[2]; if (TILE[getT(0, x, y)].ground) spawnMob(q[0], x, y); });
    snapView();
    refreshTitleButtons();   // セーブがないときは大きなボタンだけ
})();
FGLTitle.mount({
    host: '#title-screen', hue: 100, art: 'compact', skin: 'board', fill: true, tag: 'FUN & GROWTH LAB', bg: "url('title_bg.webp') center / cover no-repeat",
    name: { ja: 'トレジャー＆クラフト2', simple: 'トレジャー＆クラフト2', en: 'Treasure & Craft 2' },
    sub: { ja: '≪開発中≫ 掘って つくって 魔王をたおせ', simple: '≪かいはつちゅう≫ ほって つくって まおうを たおせ', en: '[In development] Dig, craft, defeat the demon king' },
    lang: () => langSimple(),
    buttons: {
        start: '#btn-start', row: [
            { sel: '#btn-new', ico: 'play' }, { sel: '#btn-tutorial', ico: 'help' }, { sel: '#btn-howto', ico: 'star' }, { sel: '#btn-rank', ico: 'trophy' }, { sel: '#btn-ach', ico: 'star' }, { sel: '#btn-sound', ico: 'gear' },
            { sel: '#btn-home', ico: 'home' }]
    }
});
requestAnimationFrame(loop);
addEventListener('pagehide', () => { if (mode === 'play') saveGame(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') saveGame(); });
