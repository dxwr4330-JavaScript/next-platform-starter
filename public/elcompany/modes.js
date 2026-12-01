'use strict';
/* EL COMPANY v3 modes: drag strip vs. AI rival, dyno pull, records, shareable result cards */
(() => {
  Object.assign(TXT.en, {
    dragHint: 'Tap Stage. Wait for the lights: three ambers, then GREEN. Hit Rev on green — too early is a red light. Quarter mile, first to the line wins.',
    dynoHint: 'Tap Run dyno pull: the engine sweeps to the limiter at full load and the curve is drawn live. Upgrades show up here.',
    auto: 'Auto (matched)', you: 'You', win: 'WIN', lose: 'LOSE', foul: 'RED LIGHT', rt: 'Reaction', ft60: '60 ft', et: '¼ mile',
    trap: 'Trap', margin: 'by', wins: 'Wins', peak: 'Peak', torque: 'Torque', power: 'Power', newBest: 'New best!',
    car: 'Car', dnf: 'DNF', needEngine: 'Start the engine first', noGps: 'Switch speed source to Pedals to race', stockTag: 'stock', tunedTag: 'tuned' });
  Object.assign(TXT.ar, {
    dragHint: 'اضغط جهّز. انتظر الإشارات: ثلاث برتقالية وبعدها الأخضر. اضغط تسريع مع الأخضر — إذا بدري تطلع حمرا. ربع ميل، اللي يوصل أول يفوز.',
    dynoHint: 'اضغط شغّل الداينو: المحرك يدور لين الحد الأقصى على فل والمنحنى ينرسم مباشرة. الإضافات تبين هني.',
    auto: 'تلقائي (مكافئ)', you: 'أنت', win: 'فزت', lose: 'خسرت', foul: 'إشارة حمرا', rt: 'رد الفعل', ft60: '60 قدم', et: '¼ ميل',
    trap: 'السرعة النهائية', margin: 'بفارق', wins: 'الفوز', peak: 'الذروة', torque: 'العزم', power: 'القوة', newBest: 'رقم جديد!',
    car: 'السيارة', dnf: 'ما كمّل', needEngine: 'شغّل المحرك أول', noGps: 'غيّر مصدر السرعة إلى الدواسات عشان تسابق', stockTag: 'أصلية', tunedTag: 'معدّلة' });

  const QUARTER = 402.34, FT60 = 18.288;
  const conv = () => S.units === 'mph' ? 0.6214 : 1;
  const uSpd = () => S.units === 'mph' ? 'mph' : 'km/h';
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  let maxShape = 0; for (let i = 0; i <= 200; i++) { const x = i / 200; maxShape = Math.max(maxShape, torqueShape(x) * x); }

  /* ---------- mode switching ---------- */
  function setMode(m) {
    if (!['free', 'drag', 'dyno'].includes(m)) m = 'free';
    if (S.mode !== m) { V.hold = false; V.dyno.on = false; DR.phase = 'idle'; lights(); }
    S.mode = m; save();
    document.querySelectorAll('.modes button').forEach(b => { const on = b.dataset.mode === m; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    document.querySelectorAll('[data-for]').forEach(el => el.hidden = el.dataset.for !== m);
    document.body.dataset.mode = m;
    window.onText();
  }
  document.querySelectorAll('.modes button').forEach(b => b.addEventListener('click', () => { setMode(b.dataset.mode); buzz(8); }));
  window.onText = () => {
    const T = L(), h = $('#hint');
    if (h) h.textContent = S.mode === 'drag' ? T.dragHint : S.mode === 'dyno' ? T.dynoHint : T.hint;
    const st = $('#btnStage'); if (st) st.textContent = DR.phase === 'done' ? T.restage : T.stage;
    fillRivals(); bests(); if (DR.res) showDragRes(); if (DY.res) showDynoRes();
  };
  function bests() {
    const T = L(), b1 = getRec('t100'), b2 = getRec('t200');
    $('#b100').textContent = T.best + ' ' + (b1 ? b1.toFixed(2) : '—');
    $('#b200').textContent = T.best + ' ' + (b2 ? b2.toFixed(2) : '—');
  }
  window.onCarChange = () => { if (window.onText && $('#b100')) { bests(); fillRivals(); } DY.ghost = null; DY.samples = []; DY.res = null; if ($('#dynoRes')) $('#dynoRes').innerHTML = ''; };

  /* ---------- drag strip ---------- */
  const DR = window.DRAG = { phase: 'idle', t: 0, seq: [], green: 0, you: null, riv: null, res: null };
  function rivalProfile(car, tuned) {
    const p = Object.assign({}, tuned && car.tunable ? car.tuned : car.stock);
    applyUps(p, '__none__'); p.peakHp = Math.round(car.hp * p.pw / car.stock.pw); p.vmax = car.tops[5] * 1.02; return p;
  }
  function rivalList() {
    const out = [];
    CARS.forEach(c => { out.push({ k: c.id + ':s', car: c, tuned: false }); if (c.tunable) out.push({ k: c.id + ':t', car: c, tuned: true }); });
    return out;
  }
  function fillRivals() {
    const sel = $('#rivalSel'); if (!sel) return;
    const T = L(), keep = S.rival || 'auto';
    sel.innerHTML = `<option value="auto">${T.auto}</option>` + rivalList().map(r => `<option value="${r.k}">${r.car.name} · ${r.tuned ? T.tunedTag : T.stockTag}</option>`).join('');
    sel.value = [...sel.options].some(o => o.value === keep) ? keep : 'auto';
  }
  $('#rivalSel').addEventListener('change', e => { S.rival = e.target.value; save(); });
  function pickRival() {
    const list = rivalList().filter(r => r.car.id !== CAR.id);
    if (S.rival && S.rival !== 'auto') { const r = rivalList().find(x => x.k === S.rival); if (r) return r; }
    // matched: cars whose acceleration is close to yours, then pick one at random
    const mine = CAR.p.pw * CAR.p.light * (S.turbo ? 1.08 : 1);
    const scored = list.map(r => { const p = rivalProfile(r.car, r.tuned); return { r, d: Math.abs(p.pw * (p.turbo ? 1.08 : 1) - mine) }; }).sort((a, b) => a.d - b.d);
    return scored[Math.floor(Math.random() * Math.min(3, scored.length))].r;
  }
  function newRival(r) {
    const p = rivalProfile(r.car, r.tuned);
    return { car: r.car, tuned: r.tuned, p, v: 0, d: 0, gear: 1, rpm: r.car.idle, shiftT: 0, boost: 0, t: 0, started: false,
      rt: 0.13 + Math.random() * 0.2, skill: 0.97 + Math.random() * 0.06, t60: 0, et: 0, trap: 0, done: false };
  }
  function simRival(R, dt) {
    const p = R.p, car = R.car;
    if (!R.started) return;
    R.t += dt;
    R.shiftT = Math.max(0, R.shiftT - dt);
    const ratio = p.redline / car.tops[R.gear - 1];
    if (R.rpm > p.redline * 0.94 && R.gear < 6 && R.shiftT === 0) { R.gear++; R.shiftT = 0.18; }
    let rpm = Math.max(car.idle, R.v * p.redline / car.tops[R.gear - 1]);
    if (R.gear === 1 && R.v < 12) rpm = Math.max(rpm, car.idle + (p.redline * 0.5 - car.idle) * (1 - R.v / 12));
    R.rpm = Math.min(rpm, p.redline);
    if (p.turbo) { const bt = Math.pow(clamp(R.rpm / p.redline, 0, 1), 1.4) * 1.3; R.boost += (bt - R.boost) * Math.min(1, dt * 3.2); }
    let a = 0;
    if (R.shiftT === 0 && R.rpm < p.redline * 0.995) a = BASEACC[R.gear - 1] * p.pw * torqueShape(R.rpm / p.redline) * (p.turbo ? 1 + R.boost * 0.15 : 1) * R.skill;
    a -= R.v * R.v * 0.00007;
    R.v = clamp(R.v + a * dt, 0, p.vmax);
    void ratio;
    const pd = R.d; R.d += R.v / 3.6 * dt;
    if (!R.t60 && R.d >= FT60) R.t60 = R.t - (R.d - FT60) / Math.max(0.1, R.v / 3.6);
    if (!R.done && R.d >= QUARTER) { R.done = true; R.et = R.t - (R.d - QUARTER) / Math.max(0.1, R.v / 3.6); R.trap = R.v; }
    void pd;
  }
  function lights(on = []) {
    document.querySelectorAll('#tree i').forEach(i => i.classList.toggle('on', on.includes(i.dataset.l)));
  }
  function stage() {
    const T = L();
    if (S.gps) { toast(T.noGps); return; }
    A.init();
    const go = () => {
      V.demo = false; V.launch = 0; V.dyno.on = false; V.v = 0; V.d = 0; V.vtop = 0;
      V.gear = 0; setGear(1); V.hold = true;
      DR.riv = newRival(pickRival());
      DR.you = { rt: 0, t: 0, started: false, t60: 0, et: 0, trap: 0, done: false, d: 0 };
      DR.res = null; $('#dragRes').innerHTML = ''; $('#btnShare').hidden = true;
      const amber = 1.3 + Math.random() * 1.2;
      DR.seq = [[0, ['pre']], [0.6, ['pre', 'stage']], [amber, ['pre', 'stage', 'a1']], [amber + 0.5, ['pre', 'stage', 'a1', 'a2']], [amber + 1.0, ['pre', 'stage', 'a1', 'a2', 'a3']]];
      DR.green = amber + 1.5; DR.t = 0; DR.phase = 'tree'; DR.step = 0;
      window.onText();
    };
    if (!V.on) { toggleEngine(); setTimeout(go, 800); } else go();
  }
  $('#btnStage').addEventListener('click', stage);
  window.onRev = () => {
    if (S.mode !== 'drag') return;
    if (DR.phase === 'tree') { foul(); return; }
    if (DR.phase === 'race' && !DR.you.started) { DR.you.started = true; DR.you.rt = DR.t - DR.green; V.d = 0; }
  };
  function foul() {
    V.hold = false; DR.phase = 'done'; lights(['pre', 'stage', 'foul']); buzz([200]); A.beep(180, 0.5);
    DR.res = { foul: true }; showDragRes(); window.onText();
  }
  function dragTick(dt) {
    if (DR.phase === 'idle') return;
    DR.t += dt;
    if (DR.phase === 'tree') {
      if (!V.on) { DR.phase = 'idle'; V.hold = false; lights(); return; }
      while (DR.step < DR.seq.length && DR.t >= DR.seq[DR.step][0]) { lights(DR.seq[DR.step][1]); if (DR.step >= 2) A.beep(880, 0.09); DR.step++; }
      if (DR.t >= DR.green) {
        lights(['pre', 'stage', 'go']); A.beep(1320, 0.25); buzz(40);
        V.hold = false; DR.phase = 'race';
        if (CAR.p.ecu) { V.launchBoost = 1.1; }
        if (V.rev) { DR.you.started = true; DR.you.rt = 0.0; V.d = 0; }
      }
      return;
    }
    const R = DR.riv, Y = DR.you;
    // rival
    if (!R.started && DR.t - DR.green >= R.rt) R.started = true;
    simRival(R, dt);
    if (DR.phase === 'race') {
      if (Y.started && !Y.done) {
        Y.t += dt; Y.d = V.d;
        if (!Y.t60 && V.d >= FT60) Y.t60 = Y.t;
        if (V.d >= QUARTER) { Y.done = true; Y.et = Y.t; Y.trap = V.v; }
      }
      const tooLong = DR.t - DR.green > 45 || !V.on;
      if ((Y.done && R.done) || tooLong) finishRace(tooLong && !Y.done);
    }
  }
  function finishRace(dnf) {
    const Y = DR.you, R = DR.riv; DR.phase = 'done';
    if (!R.done) { while (!R.done && R.t < 60) simRival(R, 1 / 60); }
    const yt = dnf ? Infinity : Y.rt + Y.et, rt = R.rt + R.et, win = yt < rt;
    const rec = {};
    if (!dnf) {
      rec.et = setRec('et', Y.et, true); rec.trap = setRec('trap', Y.trap, false);
      if (Y.rt > 0) rec.rt = setRec('rt', Y.rt, true);
      if (win) { const k = recKey(); S.rec[k].wins = (S.rec[k].wins || 0) + 1; save(); }
    }
    const pts = win ? 250 : 50, bonus = Object.values(rec).filter(Boolean).length * 50;
    S.pts += pts + bonus; save();
    DR.res = { win, dnf, margin: Math.abs(rt - yt), rec, pts: pts + bonus, Y: Object.assign({}, Y), R: { rt: R.rt, t60: R.t60, et: R.et, trap: R.trap, name: R.car.name, tuned: R.tuned } };
    showDragRes(); window.onText(); buzz(win ? [60, 50, 60, 50, 120] : [120]);
    toast((win ? '🏆 ' + L().win : L().lose) + ' · +' + (pts + bonus) + ' pts');
    $('#btnShare').hidden = dnf;
  }
  function showDragRes() {
    const T = L(), r = DR.res, el = $('#dragRes'); if (!r) { el.innerHTML = ''; return; }
    if (r.foul) { el.innerHTML = `<div class="verdict lose">${T.foul}</div>`; return; }
    const c = conv(), f = x => x ? x.toFixed(3) : '—', s = x => x ? Math.round(x * c) + ' ' + uSpd() : '—', star = k => r.rec[k] ? ' <span class="nb">🏆</span>' : '';
    el.innerHTML = `<div class="verdict ${r.win ? 'win' : 'lose'}">${r.dnf ? T.dnf : r.win ? T.win : T.lose}${r.dnf ? '' : ` <small>${T.margin} ${r.margin.toFixed(3)} s</small>`}</div>
      <table><thead><tr><th></th><th>${T.you}</th><th>${r.R.name}${r.R.tuned ? ' ★' : ''}</th></tr></thead><tbody>
      <tr><td>${T.rt}</td><td>${f(r.Y.rt)}${star('rt')}</td><td>${f(r.R.rt)}</td></tr>
      <tr><td>${T.ft60}</td><td>${f(r.Y.t60)}</td><td>${f(r.R.t60)}</td></tr>
      <tr><td>${T.et}</td><td><b>${f(r.Y.et)}</b>${star('et')}</td><td><b>${f(r.R.et)}</b></td></tr>
      <tr><td>${T.trap}</td><td>${s(r.Y.trap)}${star('trap')}</td><td>${s(r.R.trap)}</td></tr></tbody></table>`;
  }
  function drawStrip() {
    const cv = $('#strip'), w = cv.clientWidth; if (!w) return;
    const h = Math.round(w * 0.3), dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.height = h + 'px'; }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const fg = css('--fg'), muted = css('--muted'), line = css('--line'), pad = 14, x0 = pad + 26, x1 = w - pad - 6;
    const X = d => x0 + (x1 - x0) * clamp(d / QUARTER, 0, 1);
    const lane = [h * 0.3, h * 0.72];
    g.fillStyle = line; g.globalAlpha = 0.5; g.fillRect(x0, lane[0] - h * 0.17, x1 - x0, h * 0.34); g.fillRect(x0, lane[1] - h * 0.17, x1 - x0, h * 0.34); g.globalAlpha = 1;
    g.font = `600 ${Math.max(9, w * 0.022)}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'top';
    [[FT60, '60ft'], [201.17, '⅛'], [QUARTER, '¼']].forEach(([d, t]) => { const x = X(d); g.strokeStyle = d === QUARTER ? '#ff4d6d' : muted; g.lineWidth = d === QUARTER ? 3 : 1; g.setLineDash(d === QUARTER ? [] : [3, 4]); g.beginPath(); g.moveTo(x, 4); g.lineTo(x, h - 14); g.stroke(); g.setLineDash([]); g.fillStyle = muted; g.fillText(t, x, h - 12); });
    const T = L(), Y = DR.you, R = DR.riv;
    g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = muted;
    g.fillText(T.you, pad - 6, lane[0]); g.fillText('AI', pad - 6, lane[1]);
    const car = (x, y, col) => { g.fillStyle = col; g.beginPath(); g.roundRect ? g.roundRect(x - 22, y - 6, 22, 12, 4) : g.rect(x - 22, y - 6, 22, 12); g.fill(); g.fillStyle = '#000a'; g.fillRect(x - 18, y - 8, 4, 16); g.fillRect(x - 7, y - 8, 4, 16); };
    car(X(Y ? (Y.started ? V.d : 0) : 0), lane[0], css('--accent'));
    car(X(R ? R.d : 0), lane[1], '#b36bff');
    if (DR.phase === 'race' || DR.phase === 'done') {
      g.fillStyle = fg; g.textAlign = 'right'; g.font = `700 ${Math.max(10, w * 0.026)}px system-ui,sans-serif`;
      const yt = Y && Y.started ? (Y.done ? Y.et : Y.t) : 0, rtm = R && R.started ? (R.done ? R.et : R.t) : 0;
      g.fillText(yt.toFixed(2) + ' s', x1 - 8, lane[0] - h * 0.24 + 6);
      g.fillText(rtm.toFixed(2) + ' s', x1 - 8, lane[1] + h * 0.24 - 4);
    }
  }

  /* ---------- dyno ---------- */
  const DY = window.DYNO = { samples: [], ghost: null, res: null };
  const hpAt = (rpm, boost) => {
    const x = clamp(rpm / S.redline, 0, 1);
    return CAR.p.peakHp * torqueShape(x) * x / maxShape * (S.turbo ? 0.72 + 0.28 * clamp(boost / 1.1, 0, 1) : 1);
  };
  const nm = (hp, rpm) => hp * 7121 / Math.max(500, rpm);
  function runDyno() {
    if (V.dyno.on) return;
    A.init();
    const go = () => {
      V.hold = false; V.demo = false; V.launch = 0; V.v = 0; V.gear = 0;
      if (DY.samples.length > 10) DY.ghost = DY.samples;
      DY.samples = []; DY.res = null; $('#dynoRes').innerHTML = ''; $('#btnShareDyno').hidden = true;
      V.dyno.t = 0; V.dyno.r0 = Math.max(IDLE + 400, S.redline * 0.22); V.dyno.len = 5.5; V.dyno.on = true;
    };
    if (!V.on) { toggleEngine(); setTimeout(go, 800); } else go();
  }
  $('#btnDyno').addEventListener('click', runDyno);
  window.onDynoDone = () => {
    const s = DY.samples; if (s.length < 5) return;
    let ph = s[0], pt = s[0];
    s.forEach(p => { if (p.hp > ph.hp) ph = p; if (p.nm > pt.nm) pt = p; });
    const best = setRec('hp', Math.round(ph.hp), false);
    S.pts += best ? 100 : 40; save();
    DY.res = { hp: Math.round(ph.hp), hpr: Math.round(ph.rpm), nm: Math.round(pt.nm), nmr: Math.round(pt.rpm), best };
    showDynoRes(); $('#btnShareDyno').hidden = false; buzz([40, 40, 80]);
    toast('⚡ ' + DY.res.hp + ' hp · ' + DY.res.nm + ' Nm' + (best ? ' · 🏆' : '') + ' · +' + (best ? 100 : 40) + ' pts');
  };
  function showDynoRes() {
    const T = L(), r = DY.res; if (!r) return;
    $('#dynoRes').innerHTML = `<div class="stat"><small>${T.peak} ${T.power}</small><b class="pw">${r.hp} hp</b><em>@ ${r.hpr} rpm</em></div>
      <div class="stat"><small>${T.peak} ${T.torque}</small><b class="tq">${r.nm} Nm</b><em>@ ${r.nmr} rpm</em></div>`;
  }
  function dynoTick() {
    if (V.dyno.on && V.cranking <= 0) { const hp = hpAt(V.rpm, V.boost); DY.samples.push({ rpm: V.rpm, hp, nm: nm(hp, V.rpm) }); }
  }
  function drawDyno() {
    const cv = $('#dyno'), w = cv.clientWidth; if (!w) return;
    const h = Math.round(w * 0.56), dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.height = h + 'px'; }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const muted = css('--muted'), line = css('--line'), pw = '#b36bff', tq = css('--accent');
    const l = 40, r = w - 44, t = 22, b = h - 26;
    const maxHp = Math.max(100, CAR.p.peakHp * 1.12, ...(DY.ghost || []).map(p => p.hp * 1.05));
    const maxNm = Math.max(100, ...DY.samples.map(p => p.nm * 1.1), ...(DY.ghost || []).map(p => p.nm * 1.05), nm(CAR.p.peakHp, S.redline * 0.55) * 1.3);
    const X = rpm => l + (r - l) * rpm / S.redline, Yh = v => b - (b - t) * v / maxHp, Yt = v => b - (b - t) * v / maxNm;
    g.strokeStyle = line; g.lineWidth = 1; g.font = `600 ${Math.max(9, w * 0.022)}px system-ui,sans-serif`; g.fillStyle = muted;
    for (let i = 0; i <= 4; i++) { const y = t + (b - t) * i / 4; g.beginPath(); g.moveTo(l, y); g.lineTo(r, y); g.stroke();
      g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillText(Math.round(maxHp * (1 - i / 4)), l - 6, y);
      g.textAlign = 'left'; g.fillText(Math.round(maxNm * (1 - i / 4)), r + 6, y); }
    g.textAlign = 'center'; g.textBaseline = 'top';
    for (let k = 0; k <= S.redline / 1000; k++) g.fillText(k, X(k * 1000), b + 6);
    g.textBaseline = 'top'; g.textAlign = 'left'; g.fillStyle = pw; g.fillText('hp', 6, 3);
    g.textAlign = 'right'; g.fillStyle = tq; g.fillText('Nm', w - 6, 3);
    const plot = (arr, key, Y, col, width, alpha) => {
      if (arr.length < 2) return; g.globalAlpha = alpha; g.strokeStyle = col; g.lineWidth = width; g.lineJoin = 'round'; g.beginPath();
      arr.forEach((p, i) => i ? g.lineTo(X(p.rpm), Y(p[key])) : g.moveTo(X(p.rpm), Y(p[key]))); g.stroke(); g.globalAlpha = 1;
    };
    if (DY.ghost) { g.setLineDash([4, 4]); plot(DY.ghost, 'hp', Yh, pw, 1.5, 0.45); plot(DY.ghost, 'nm', Yt, tq, 1.5, 0.45); g.setLineDash([]); }
    plot(DY.samples, 'nm', Yt, tq, 2.5, 1);
    plot(DY.samples, 'hp', Yh, pw, 3, 1);
    const last = DY.samples[DY.samples.length - 1];
    if (last && V.dyno.on) { g.fillStyle = pw; g.beginPath(); g.arc(X(last.rpm), Yh(last.hp), 4.5, 0, 7); g.fill(); g.fillStyle = tq; g.beginPath(); g.arc(X(last.rpm), Yt(last.nm), 4, 0, 7); g.fill(); }
  }

  /* ---------- records ---------- */
  document.body.insertAdjacentHTML('beforeend', '<dialog id="rdlg"><form method="dialog" class="sheet wide"><div class="sheet-head"><h2 data-i18n="records">Records</h2><button class="chip" value="close" data-i18n="close">Close</button></div><div id="rbody"></div></form></dialog>');
  $('#btnRecords').addEventListener('click', () => {
    const T = L(), c = conv(), rows = Object.entries(S.rec || {}).filter(([, r]) => r && r.name);
    const f = (x, d = 2) => x ? x.toFixed(d) : '—';
    $('#rbody').innerHTML = !rows.length ? `<p class="hint">${T.noRecords}</p>` :
      `<div class="rtable"><table><thead><tr><th>${T.car}</th><th>0–100</th><th>100–200</th><th>${T.et}</th><th>${T.trap}</th><th>${T.rt}</th><th>hp</th><th>${T.wins}</th></tr></thead><tbody>` +
      rows.map(([, r]) => `<tr><td>${r.name}<small>${r.tuned ? T.tunedTag : T.stockTag}</small></td><td>${f(r.t100)}</td><td>${f(r.t200)}</td><td>${f(r.et, 3)}</td><td>${r.trap ? Math.round(r.trap * c) : '—'}</td><td>${f(r.rt, 3)}</td><td>${r.hp || '—'}</td><td>${r.wins || 0}</td></tr>`).join('') +
      '</tbody></table></div>';
    applyText(); $('#rdlg').showModal();
  });

  /* ---------- share card ---------- */
  function shareCard(kind) {
    const T = L(), W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    const bg = g.createRadialGradient(W / 2, -100, 50, W / 2, 300, 1300); bg.addColorStop(0, '#3a2160'); bg.addColorStop(0.5, '#120d22'); bg.addColorStop(1, '#07060c');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#f6f1ff'; g.font = '900 64px system-ui,sans-serif'; g.fillText((S.name || 'EL COMPANY').toUpperCase(), W / 2, 130);
    g.fillStyle = '#b36bff'; g.font = '700 30px system-ui,sans-serif'; g.fillText('ENGINE LAB · V3', W / 2, 190);
    g.fillStyle = '#ffb323'; g.font = '800 46px system-ui,sans-serif'; g.fillText(CAR.name, W / 2, 300);
    g.fillStyle = '#9b91b4'; g.font = '600 30px system-ui,sans-serif'; g.fillText(CAR.layout + ' · ≈' + CAR.p.peakHp + ' hp · ' + (CAR.isTuned ? T.tuned : T.stock), W / 2, 352);
    const big = (label, val, y, col) => { g.fillStyle = '#9b91b4'; g.font = '700 34px system-ui,sans-serif'; g.fillText(label, W / 2, y - 95); g.fillStyle = col; g.font = '900 170px system-ui,sans-serif'; g.fillText(val, W / 2, y); };
    const row = (items, y) => items.forEach(([l, v], i) => { const x = W * (i + 0.5) / items.length; g.fillStyle = '#9b91b4'; g.font = '700 30px system-ui,sans-serif'; g.fillText(l, x, y - 40); g.fillStyle = '#f6f1ff'; g.font = '800 58px system-ui,sans-serif'; g.fillText(v, x, y + 20); });
    if (kind === 'drag' && DR.res && !DR.res.foul) {
      const r = DR.res;
      g.fillStyle = r.win ? '#52eadb' : '#ff4d6d'; g.font = '900 90px system-ui,sans-serif'; g.fillText(r.win ? T.win : T.lose, W / 2, 470);
      big(T.et + ' (s)', r.Y.et.toFixed(3), 720, '#ffffff');
      row([[T.rt, r.Y.rt.toFixed(3)], [T.ft60, r.Y.t60.toFixed(3)], [T.trap, Math.round(r.Y.trap * conv()) + ' ' + uSpd()]], 960);
      g.fillStyle = '#9b91b4'; g.font = '600 32px system-ui,sans-serif'; g.fillText('vs ' + r.R.name + ' · ' + r.R.et.toFixed(3) + ' s', W / 2, 1100);
    } else if (DY.res) {
      big(T.peak + ' ' + T.power, DY.res.hp + ' hp', 620, '#c18aff');
      row([[T.peak + ' ' + T.torque, DY.res.nm + ' Nm'], ['@ rpm', DY.res.hpr]], 900);
      const s = DY.samples; if (s.length > 2) {
        const l = 120, rr = W - 120, t = 1000, b = 1180, mx = Math.max(...s.map(p => p.hp));
        g.strokeStyle = '#b36bff'; g.lineWidth = 6; g.beginPath(); s.forEach((p, i) => { const x = l + (rr - l) * p.rpm / S.redline, y = b - (b - t) * p.hp / mx; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
      }
    }
    g.fillStyle = '#6a6280'; g.font = '600 26px system-ui,sans-serif'; g.fillText(new Date().toLocaleDateString(), W / 2, H - 70);
    cv.toBlob(async blob => {
      if (!blob) return;
      const file = new File([blob], 'elcompany-' + kind + '.png', { type: 'image/png' });
      try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'EL COMPANY' }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, 'image/png');
  }
  $('#btnShare').addEventListener('click', () => shareCard('drag'));
  $('#btnShareDyno').addEventListener('click', () => shareCard('dyno'));

  window.onEngine = on => { if (!on) { DR.phase = 'idle'; lights(); window.onText(); } };
  window.modeTick = dt => {
    if (S.mode === 'drag') { dragTick(dt); drawStrip(); }
    else if (S.mode === 'dyno') { dynoTick(); drawDyno(); }
  };

  fillRivals(); setMode(S.mode);
  if (!S.seen3) { S.seen3 = true; save(); setTimeout(() => toast(S.lang === 'ar' ? 'أهلاً في EL COMPANY V3 · سباق التسارع والداينو صاروا جاهزين' : 'Welcome to EL COMPANY V3 · drag strip & dyno unlocked'), 700); }
})();
