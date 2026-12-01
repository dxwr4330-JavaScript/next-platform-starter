'use strict';
/* EL Company garage: points, tuning upgrades, purple shift light, timer rewards */
(() => {
  Object.assign(TXT.en, { garage: 'Garage', installed: 'Installed', earn: 'Points: ~20/s while revving, +100 for a 0–100 run, +150 for 100–200, +250 for a drag win, bonus for new records.',
    hint: 'Hold Rev to rev in neutral. Shift with + / − (or arrow keys). Launch control and anti-lag (hold Brake + Rev) need MaxxECU from the garage. NOS: hold the NOS pedal (or N).',
    perCar: 'Upgrades are fitted to the selected car.' });
  Object.assign(TXT.ar, { garage: 'الكراج', installed: 'مركّب', earn: 'النقاط: حوالي 20 بالثانية وقت التسريع، +100 لكل 0–100، +150 لـ 100–200، +250 لما تفوز بسباق، وبونص للأرقام القياسية.',
    hint: 'اضغط مطولاً على تسريع للتزويد في الحياد. غيّر الغيار بـ + / − (أو الأسهم). التحكم بالانطلاق والـ anti-lag (الفرامل والتسريع معاً) يحتاجون MaxxECU من الكراج. النيترو: اضغط مطولاً على NOS.',
    perCar: 'الإضافات تتركب على السيارة المختارة.' });
  const UPS = [
    { id: 'head', en: 'Head work', ar: 'شغل هيد', c: 60, d: '+12% power · +300 rpm · sharper tone', da: '+12% قوة · +300 دورة · صوت أحد' },
    { id: 'exh', en: 'Race exhaust', ar: 'شكمان رياضي', c: 80, d: 'Louder, deeper note', da: 'صوت أعلى وأعمق' },
    { id: 'bov', en: 'Electronic BOV', ar: 'دبة إلكترونية', c: 100, d: 'Electronic blow-off, works on any car', da: 'تنفيس إلكتروني، يشتغل على أي سيارة' },
    { id: 'tire', en: 'Drag radials', ar: 'كفرات دراق', c: 120, d: '+15% grip in 1st and 2nd gear', da: '+15% تماسك في الغيار الأول والثاني' },
    { id: 'wt', en: 'Weight reduction', ar: 'تخفيف وزن', c: 140, d: '+8% acceleration in every gear', da: '+8% تسارع في كل الغيارات' },
    { id: 'ecu', en: 'MaxxECU', ar: 'MaxxECU', c: 150, d: 'Launch control · anti-lag · pops and bangs', da: 'تحكم بالانطلاق · anti-lag · فرقعة' },
    { id: 'gear', en: 'Sequential gearbox', ar: 'قير تتابعي', c: 180, d: 'Shifts twice as fast', da: 'تبديل أسرع بالضعف' },
    { id: 'boo', en: 'Boost kit', ar: 'كيت بوست', c: 200, d: '+15% power · louder whistle', da: '+15% قوة · صفير أعلى' },
    { id: 'nos', en: 'Nitrous kit', ar: 'كيت نيترو', c: 250, d: '+35% power while held · 6 s bottle that refills', da: '+35% قوة وقت الضغط · قارورة 6 ثواني تتعبى' }];
  S.up = Object.assign({}, S.up); S.pts = +S.pts || 0;
  document.body.insertAdjacentHTML('beforeend', '<dialog id="gdlg"><form method="dialog" class="sheet"><div class="sheet-head"><h2 data-i18n="garage">Garage</h2><button class="chip" value="close" data-i18n="close">Close</button></div><b id="gcar"></b><small class="hint" data-i18n="perCar"></small><div id="gbody"></div><p id="gmsg" class="hint"></p><p class="hint" data-i18n="earn"></p></form></dialog><div id="toast"></div>');
  const has = id => ups(CAR.id).includes(id);
  function renderG() {
    const ar = S.lang === 'ar', T = L();
    $('#gcar').textContent = CAR.name + ' · ≈' + CAR.p.peakHp + ' hp · ' + Math.floor(S.pts) + ' pts';
    $('#gbody').innerHTML = UPS.map(u => `<div class="up${has(u.id) ? ' got' : ''}"><div><b>${ar ? u.ar : u.en}</b><small>${ar ? u.da : u.d}</small></div><button type="button" class="chip" data-u="${u.id}" ${has(u.id) ? 'disabled' : ''}>${has(u.id) ? T.installed : u.c + ' pts'}</button></div>`).join('');
  }
  window.toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('s'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('s'), 2600); };
  $('#btnGarage').addEventListener('click', () => { $('#gmsg').textContent = ''; applyText(); renderG(); $('#gdlg').showModal(); });
  $('#gbody').addEventListener('click', e => {
    const b = e.target.closest('button[data-u]'); if (!b) return;
    const u = UPS.find(x => x.id === b.dataset.u); if (!u || has(u.id)) return;
    if (S.pts < u.c) { $('#gmsg').textContent = S.lang === 'ar' ? 'تحتاج ' + Math.ceil(u.c - S.pts) + ' نقطة زيادة. زوّد المحرك عشان تجمع.' : 'Need ' + Math.ceil(u.c - S.pts) + ' more pts. Rev the engine to earn them.'; return; }
    S.pts -= u.c; (S.up[CAR.id] = S.up[CAR.id] || []).push(u.id); save(); buzz([20, 30, 40]);
    applyCar(); applyText(); $('#boostWrap').hidden = !S.turbo; $('#gmsg').textContent = ''; renderG();
  });
  const bar = $('#shift'); bar.innerHTML = '<i></i>'.repeat(12); const leds = [...bar.children];
  let ln = -1, lh = false, shown = -1, wasDone = false, was2 = false, acc = 0, hotT = 0;
  window.elcTick = dt => {
    if (V.on && V.cranking <= 0) S.pts += dt * (V.thr > 0.3 ? 20 : 8);
    const d = V.timer.done;
    if (d && !wasDone) {
      const best = setRec('t100', V.timer.t, true);
      S.pts += best ? 150 : 100;
      toast('0–100 · ' + V.timer.t.toFixed(2) + ' s' + (best ? ' · 🏆 ' + L().best : '') + ' · +' + (best ? 150 : 100) + ' pts');
      if (best) buzz([40, 40, 80]);
    }
    wasDone = d;
    const d2 = V.t2.done;
    if (d2 && !was2) {
      const best = setRec('t200', V.t2.t, true);
      S.pts += best ? 200 : 150;
      toast('100–200 · ' + V.t2.t.toFixed(2) + ' s' + (best ? ' · 🏆 ' + L().best : '') + ' · +' + (best ? 200 : 150) + ' pts');
    }
    was2 = d2;
    const fr = clamp(V.rpm / S.redline, 0, 1);
    if (V.on && (fr >= 0.9 || V.cutting)) hotT = 0.3; else hotT = Math.max(0, hotT - dt);
    const hot = hotT > 0, n = hot ? 12 : Math.round(clamp((fr - 0.6) / 0.4, 0, 1) * 12);
    V.hot = hot;
    if (n !== ln || hot !== lh) { ln = n; lh = hot; leds.forEach((e, i) => e.classList.toggle('on', i < n)); bar.classList.toggle('hot', hot); document.body.classList.toggle('lim', hot); }
    const p = Math.floor(S.pts); if (p !== shown) { shown = p; $('#pts').textContent = p; }
    acc += dt; if (acc > 3) { acc = 0; save(); }
  };
  applyText();
})();
