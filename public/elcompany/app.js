'use strict';
/* EL COMPANY Engine Lab v3 - core: settings, synthesized engine audio, vehicle model, gauge.
   All sound is synthesized with Web Audio. */
const $ = s => document.querySelector(s);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const VERSION = '3.0';

/* ---------- i18n ---------- */
const TXT = {
  en: { install:'Install', settings:'Settings', close:'Close', boost:'Boost', sec:'sec', reset:'Reset',
    startEngine:'Start engine', stopEngine:'Stop engine', gear:'Gear', brake:'Brake', rev:'Rev',
    demo:'▶ Demo run · 0–130', launch:'🏁 Launch control', launchArmed:'🏁 Armed - tap to launch',
    hint:'Hold Rev to rev in neutral. Shift with + / − (or arrow keys). Brake + Rev in gear = burnout.',
    language:'Language', dashName:'Dash name', dashStyle:'Dash style', theme:'Theme', units:'Units', volume:'Volume',
    engine:'Engine', gearboxMode:'Gearbox', turbo:'Turbo', bov:'Blow-off valve', bangs:'Exhaust bangs',
    redline:'Redline (RPM)', gpsMode:'Speed source', showDemo:'Show demo button', showLaunch:'Show launch control',
    resetAll:'Reset to defaults', car:'Car', tuned:'Tuned', stock:'Stock', tunedBy:'by', showCar:'Show car icon',
    carPos:'Car icon position', carSize:'Car icon size', left:'Left', right:'Right', haptics:'Vibration',
    quality:'Graphics', qHigh:'High (bloom + shadows)', qLow:'Battery saver', paint:'Paint', paintAuto:'Factory', glow:'Underglow', modeFree:'Free rev', modeDrag:'Drag strip', modeDyno:'Dyno', dist:'Distance', best:'Best', top:'Top',
    rival:'Rival', stage:'🚦 Stage', restage:'🚦 Race again', share:'📤 Share', runDyno:'⚡ Run dyno pull',
    records:'Records', noRecords:'No records yet. Run 0–100, race the strip or pull on the dyno.',
    needEcu:'Install MaxxECU in the garage to unlock launch control' },
  ar: { install:'تثبيت', settings:'الإعدادات', close:'إغلاق', boost:'البوست', sec:'ث', reset:'إعادة',
    startEngine:'تشغيل المحرك', stopEngine:'إيقاف المحرك', gear:'الغيار', brake:'فرامل', rev:'تسريع',
    demo:'▶ تجربة · 0–130', launch:'🏁 التحكم بالانطلاق', launchArmed:'🏁 جاهز - اضغط للانطلاق',
    hint:'اضغط مطولاً على تسريع للتزويد في الحياد. غيّر الغيار بـ + / − (أو الأسهم). فرامل + تسريع على غيار = تفحيط.',
    language:'اللغة', dashName:'اسم اللوحة', dashStyle:'نمط اللوحة', theme:'المظهر', units:'الوحدات', volume:'الصوت',
    engine:'المحرك', gearboxMode:'ناقل الحركة', turbo:'تيربو', bov:'صمام التنفيس', bangs:'فرقعة العادم',
    redline:'الحد الأقصى (RPM)', gpsMode:'مصدر السرعة', showDemo:'إظهار زر التجربة', showLaunch:'إظهار التحكم بالانطلاق',
    resetAll:'استعادة الإعدادات', car:'السيارة', tuned:'معدّلة', stock:'أصلية', tunedBy:'بواسطة', showCar:'إظهار أيقونة السيارة',
    carPos:'موضع الأيقونة', carSize:'حجم الأيقونة', left:'يسار', right:'يمين', haptics:'الاهتزاز',
    quality:'الجرافيكس', qHigh:'عالي (توهج + ظلال)', qLow:'توفير البطارية', paint:'اللون', paintAuto:'لون المصنع', glow:'إضاءة سفلية', modeFree:'تزويد حر', modeDrag:'سباق تسارع', modeDyno:'داينو', dist:'المسافة', best:'الأفضل', top:'الأعلى',
    rival:'المنافس', stage:'🚦 جهّز', restage:'🚦 سباق ثاني', share:'📤 مشاركة', runDyno:'⚡ شغّل الداينو',
    records:'الأرقام القياسية', noRecords:'ما فيه أرقام للحين. سوّ 0–100 أو سابق أو شغّل الداينو.',
    needEcu:'ركّب MaxxECU من الكراج عشان تفتح التحكم بالانطلاق' }
};
const L = () => TXT[S.lang] || TXT.en;

/* ---------- settings (same save key as the remake, so existing saves carry over) ---------- */
const DEF = { lang:'en', style:'classic', theme:'dark', vol:0.8, units:'kmh', gearbox:'auto', cyl:8,
  turbo:false, bov:'stock', bangs:true, name:'EL COMPANY', showDemo:true, showLaunch:true, gps:false, redline:7000,
  car:'safari', tunes:{}, showCar:true, carPos:'left', carSize:100, up:{}, pts:0,
  mode:'free', rival:'auto', haptics:true, quality:'high', paint:'auto', glow:true, cam:'auto', rec:{}, nos:1, seen3:false };
let S = Object.assign({}, DEF);
try { Object.assign(S, JSON.parse(localStorage.getItem('elc4') || '{}')); } catch (e) {}
if (!S.rec || typeof S.rec !== 'object') S.rec = {};
const save = () => { try { localStorage.setItem('elc4', JSON.stringify(S)); } catch (e) {} };
const buzz = p => { if (S.haptics && navigator.vibrate) try { navigator.vibrate(p); } catch (e) {} };

/* ---------- vehicle model ---------- */
const BASEACC = [30, 23, 17, 12.5, 8.5, 5.5];  // base acceleration km/h per sec
const RATIO = [130, 80, 55, 42, 34, 28];       // rpm per km/h in each gear (set per car)
const ACC = [30, 23, 17, 12.5, 8.5, 5.5];      // acceleration per gear (set per car)
let IDLE = 850, VMAX = 290, SHIFT = 1;
const torqueShape = x => 0.6 + 0.4 * Math.sin(Math.min(1, x) * Math.PI * 0.85);

/* ---------- garage: original sound models approximating each car's character ---------- */
const CARS = [
  { id:'safari', snd:{ hdr:2.2, hdrVar:0.4, pipe:[4.2,4.6], refl:-0.6, muff:900, open:0.25, rasp:0.25, lump:0.12, intake:0.6 }, name:'VTC4800 Super Safari 2024', tuneBy:'Buobaid Pref', layout:'Inline-6', cyl:6, idle:750, body:'suv', tunable:true, hp:280,
    tops:[48,85,125,170,215,250], tm:[0.5,0.5,0.3,0.25],
    stock:{ redline:5600, pw:0.62, turbo:false, charger:false, bang:0.2, dist:2, lp:0.8 },
    tuned:{ redline:6200, pw:0.95, turbo:true,  charger:false, bang:1.2, dist:4, lp:1.0 } },
  { id:'patrol', snd:{ hdr:2.0, hdrVar:0.6, pipe:[3.8,4.1], refl:-0.62, muff:850, open:0.26, rasp:0.2, lump:0.15 }, name:'Nissan Patrol Y62 V8', layout:'V8', cyl:8, idle:650, body:'suv', tunable:true, hp:400,
    tops:[50,88,128,170,210,240], tm:[0.45,0.5,0.35,0.25],
    stock:{ redline:6000, pw:0.85, turbo:false, charger:false, bang:0.2, dist:3, lp:0.95 },
    tuned:{ redline:6500, pw:1.25, turbo:false, charger:true, bang:1.2, dist:3.8, lp:1.05 } },
  { id:'lc300', snd:{ hdr:1.9, hdrVar:0.3, pipe:[4.4,4.6], refl:-0.52, muff:700, open:0.18, rasp:0.15, lump:0.06, intake:0.4 }, name:'Toyota Land Cruiser 300', layout:'V6', cyl:6, idle:650, body:'suv', tunable:true, hp:409,
    tops:[48,84,124,165,205,235], tm:[0.5,0.35,0.4,0.35],
    stock:{ redline:5800, pw:0.9, turbo:true, charger:false, bang:0.2, dist:2.5, lp:0.95 },
    tuned:{ redline:6200, pw:1.25, turbo:true, charger:false, bang:1.2, dist:3.5, lp:1.1 } },
  { id:'g63', snd:{ hdr:1.6, hdrVar:0.5, pipe:[2.2,2.4], refl:-0.66, muff:1300, open:0.45, rasp:0.35, lump:0.1, turboOpen:true, gain:1.2 }, name:'Mercedes-AMG G63', layout:'V8', cyl:8, idle:700, body:'suv', tunable:true, hp:577,
    tops:[55,95,138,180,220,240], tm:[0.45,0.5,0.35,0.3],
    stock:{ redline:6500, pw:1.15, turbo:true, charger:false, bang:0.6, dist:3, lp:1.05 },
    tuned:{ redline:6800, pw:1.45, turbo:true, charger:false, bang:1.4, dist:3.8, lp:1.15 } },
  { id:'ferrari', snd:{ hdr:1.2, hdrVar:0.1, pipe:[2.6,2.7], refl:-0.7, muff:2600, open:0.6, rasp:0.35, lump:0.02, intake:0.8, gain:1.1 }, name:'Ferrari V12', layout:'V12', cyl:12, idle:1000, body:'super', tunable:true, hp:789,
    tops:[70,110,155,205,255,310], tm:[0.45,0.2,0.45,0.55],
    stock:{ redline:8500, pw:1.2,  turbo:false, charger:false, bang:0.3, dist:1.5, lp:1.6 },
    tuned:{ redline:9000, pw:1.35, turbo:false, charger:false, bang:1.0, dist:2,   lp:1.8 } },
  { id:'rav4', snd:{ hdr:1.6, hdrVar:0.2, pipe:[3.4,3.6], refl:-0.55, muff:1100, open:0.25, rasp:0.3, lump:0.05, intake:0.7 }, name:'Toyota RAV4 1998', layout:'Inline-4', cyl:4, idle:800, body:'suv', tunable:true, hp:127,
    tops:[50,90,135,180,215,240], tm:[0.5,0.35,0.35,0.4],
    stock:{ redline:6500, pw:0.5,  turbo:false, charger:false, bang:0.1, dist:2.5, lp:1.0 },
    tuned:{ redline:7400, pw:0.8,  turbo:true,  charger:false, bang:1.3, dist:4,   lp:1.2 } },
  { id:'sierra', snd:{ hdr:2.1, hdrVar:0.6, pipe:[4.4,4.7], refl:-0.6, muff:750, open:0.2, rasp:0.18, lump:0.18 }, name:'GMC Sierra 2023', layout:'V8', cyl:8, idle:650, body:'pickup', tunable:true, hp:420,
    tops:[55,90,130,175,220,260], tm:[0.45,0.5,0.35,0.25],
    stock:{ redline:6000, pw:0.8,  turbo:false, charger:false, bang:0.2, dist:3,   lp:0.9 },
    tuned:{ redline:6400, pw:1.2,  turbo:false, charger:true,  bang:1.1, dist:3.5, lp:1.0 } },
  { id:'f150', snd:{ hdr:2.0, hdrVar:0.5, pipe:[4.1,4.4], refl:-0.6, muff:900, open:0.28, rasp:0.22, lump:0.12 }, name:'Ford F-150', layout:'V8', cyl:8, idle:700, body:'pickup', tunable:true, hp:400,
    tops:[55,92,132,178,222,262], tm:[0.45,0.45,0.35,0.3],
    stock:{ redline:7000, pw:0.85, turbo:false, charger:false, bang:0.2, dist:3,   lp:1.0 },
    tuned:{ redline:7300, pw:1.2,  turbo:false, charger:true,  bang:1.2, dist:3.5, lp:1.1 } },
  { id:'gt3', snd:{ hdr:1.0, hdrVar:0.05, pipe:[2.2,2.3], refl:-0.72, muff:3000, open:0.65, rasp:0.4, lump:0.03, intake:0.9, gain:1.1 }, name:'Porsche 911 GT3 RS', layout:'Flat-6', cyl:6, idle:900, body:'coupe', tunable:false, hp:518,
    tops:[70,105,145,190,240,300], tm:[0.45,0.25,0.4,0.5],
    stock:{ redline:9000, pw:1.15, turbo:false, charger:false, bang:0.3, dist:2, lp:1.5 } },
  { id:'gtr', snd:{ hdr:1.4, hdrVar:0.2, pipe:[3.0,3.1], refl:-0.6, muff:1300, open:0.35, rasp:0.3, lump:0.05 }, name:'Nissan GT-R R35', layout:'V6', cyl:6, idle:800, body:'coupe', tunable:true, hp:565,
    tops:[62,100,140,185,235,290], tm:[0.5,0.3,0.4,0.45],
    stock:{ redline:7000, pw:1.15, turbo:true, charger:false, bang:0.3, dist:2.5, lp:1.1 },
    tuned:{ redline:7200, pw:1.45, turbo:true, charger:false, bang:1.1, dist:3.5, lp:1.2 } },
  { id:'huracan', snd:{ hdr:1.3, hdrVar:0.15, pipe:[2.4,2.5], refl:-0.7, muff:2600, open:0.6, rasp:0.45, lump:0.03, intake:0.8, gain:1.15 }, name:'Lamborghini Huracán', layout:'V10', cyl:10, idle:950, body:'super', tunable:true, hp:610,
    tops:[68,105,150,198,250,325], tm:[0.45,0.2,0.45,0.55],
    stock:{ redline:8400, pw:1.25, turbo:false, charger:false, bang:0.3, dist:1.5, lp:1.7 },
    tuned:{ redline:8700, pw:1.4, turbo:false, charger:false, bang:1.0, dist:2, lp:1.9 } },
  { id:'supra', snd:{ hdr:1.7, hdrVar:0.2, pipe:[3.3,3.5], refl:-0.6, muff:1400, open:0.35, rasp:0.3, lump:0.06, turboOpen:true }, name:'Toyota Supra MK4 (2JZ)', layout:'Inline-6', cyl:6, idle:800, body:'coupe', tunable:true, hp:320,
    tops:[55,95,140,185,230,280], tm:[0.5,0.45,0.3,0.3],
    stock:{ redline:6800, pw:1.0, turbo:true, charger:false, bang:0.2, dist:2.5, lp:1.0 },
    tuned:{ redline:7600, pw:1.45, turbo:true, charger:false, bang:1.3, dist:4, lp:1.2 } },
  { id:'m3', snd:{ hdr:1.3, hdrVar:0.15, pipe:[2.9,3.0], refl:-0.66, muff:2200, open:0.5, rasp:0.35, lump:0.04, intake:0.9 }, name:'BMW M3 E92', layout:'V8', cyl:8, idle:850, body:'coupe', tunable:true, hp:414,
    tops:[60,98,138,180,225,270], tm:[0.4,0.35,0.35,0.5],
    stock:{ redline:8400, pw:1.05, turbo:false, charger:false, bang:0.3, dist:2, lp:1.5 },
    tuned:{ redline:8600, pw:1.2, turbo:false, charger:false, bang:1.0, dist:2.5, lp:1.7 } },
  { id:'mustang', snd:{ hdr:2.1, hdrVar:0.6, pipe:[3.9,4.2], refl:-0.62, muff:1000, open:0.35, rasp:0.25, lump:0.2, gain:1.1 }, name:'Ford Mustang GT', layout:'V8', cyl:8, idle:700, body:'coupe', tunable:true, hp:450,
    tops:[58,95,135,178,222,268], tm:[0.45,0.5,0.35,0.3],
    stock:{ redline:7000, pw:0.95, turbo:false, charger:false, bang:0.3, dist:3, lp:1.1 },
    tuned:{ redline:7300, pw:1.3, turbo:false, charger:true, bang:1.2, dist:3.5, lp:1.2 } }
];
let CAR = CARS[0];
const BODY = {
  suv:'M10 56 L13 38 L42 33 L54 15 L150 15 L164 33 L190 38 L192 56 Z',
  pickup:'M8 56 L10 40 L48 35 L62 17 L108 17 L114 35 L192 35 L194 56 Z',
  super:'M6 56 L18 46 L70 38 L102 22 L142 22 L166 40 L194 46 L196 56 Z',
  coupe:'M8 56 L22 47 L58 40 L84 22 L128 21 L152 38 L190 44 L194 56 Z'
};
function carSvg(car, color) {
  return `<path d="${BODY[car.body]}" fill="${color}"/>` +
    `<circle cx="48" cy="58" r="13" fill="var(--panel)" stroke="${color}" stroke-width="5"/>` +
    `<circle cx="152" cy="58" r="13" fill="var(--panel)" stroke="${color}" stroke-width="5"/>`;
}
const ups = id => (S.up && S.up[id]) || [];
function applyUps(p, id) {
  const u = ups(id);
  p.ecu = u.includes('ecu'); p.ebov = u.includes('bov'); p.seq = u.includes('gear'); p.nos = u.includes('nos');
  p.grip = u.includes('tire') ? 1.15 : 1; p.light = u.includes('wt') ? 1.08 : 1;
  if (u.includes('head')) { p.pw *= 1.12; p.redline += 300; p.lp *= 1.1; p.bang += 0.3; }
  if (u.includes('exh')) { p.dist += 1; p.lp *= 1.12; p.bang += 0.3; }
  if (u.includes('boo')) { p.pw *= 1.15; if (!p.charger) p.turbo = true; }
  if (p.ecu) p.bang += 0.5;
}
/* resolved profile for any car (used by the player car and the drag-strip rival) */
function profile(car, forceStock) {
  const tuned = !forceStock && car.tunable && !!(S.tunes && S.tunes[car.id]);
  const p = Object.assign({}, tuned ? car.tuned : car.stock);
  if (!forceStock) applyUps(p, car.id); else applyUps(p, '__none__');
  p.isTuned = tuned;
  p.peakHp = Math.round(car.hp * p.pw / car.stock.pw);
  p.vmax = car.tops[5] * 1.02;
  return p;
}
function applyCar() {
  CAR = CARS.find(c => c.id === S.car) || CARS[0];
  if (!S.tunes || typeof S.tunes !== 'object') S.tunes = {};
  if (S.tunes[CAR.id] === undefined) S.tunes[CAR.id] = CAR.tunable;
  CAR.p = profile(CAR); CAR.isTuned = CAR.p.isTuned;
  S.cyl = CAR.cyl; S.redline = CAR.p.redline; S.turbo = !!(CAR.p.turbo || CAR.p.ebov); IDLE = CAR.idle;
  VMAX = CAR.p.vmax; SHIFT = CAR.p.seq ? 0.5 : 1;
  for (let i = 0; i < 6; i++) { RATIO[i] = CAR.p.redline / CAR.tops[i]; ACC[i] = BASEACC[i] * CAR.p.pw * CAR.p.light * (i < 2 ? CAR.p.grip : 1); }
  A.configure();
  renderCar();
  if (window.onCarChange) window.onCarChange();
}
const recKey = () => CAR.id + (CAR.isTuned ? ':t' : ':s');
/* store a record if it beats the previous one; returns true when it is a new best */
function setRec(field, val, lowerBetter) {
  const k = recKey(), r = S.rec[k] = S.rec[k] || {};
  const old = r[field];
  if (old === undefined || (lowerBetter ? val < old : val > old)) { r[field] = val; r.name = CAR.name; r.tuned = CAR.isTuned; save(); return true; }
  return false;
}
const getRec = f => (S.rec[recKey()] || {})[f];

function renderCar() {
  const T = L();
  const sel = $('#carSel'); if (sel) sel.value = CAR.id;
  const bt = $('#btnTune');
  if (bt) {
    bt.textContent = CAR.isTuned ? T.tuned : T.stock;
    bt.classList.toggle('on', CAR.isTuned); bt.disabled = !CAR.tunable; bt.style.opacity = CAR.tunable ? 1 : 0.6;
  }
  $('#btnNos').hidden = !CAR.p.nos; $('#pedals').classList.toggle('three', !!CAR.p.nos); $('#nosWrap').hidden = !CAR.p.nos;
  const row = $('#carRow'); if (!row) return;
  row.hidden = !S.showCar; row.dataset.pos = S.carPos; row.style.setProperty('--car-size', S.carSize);
  $('#carName').textContent = CAR.name;
  const extra = CAR.p.turbo ? ' · Turbo' : CAR.p.charger ? ' · Supercharged' : '';
  const by = CAR.isTuned && CAR.tuneBy ? ' · ' + T.tunedBy + ' ' + CAR.tuneBy : '';
  $('#carSpec').textContent = CAR.layout + extra + ' · ≈' + CAR.p.peakHp + ' hp · ' + (CAR.isTuned ? T.tuned : T.stock) + by;
  $('#carIcon').innerHTML = carSvg(CAR, CAR.isTuned ? 'var(--accent)' : 'var(--muted)');
}
const V = {
  on: false, cranking: 0, rpm: 0, v: 0, gear: 0, thr: 0, brk: false, rev: false, boost: 0,
  shiftT: 0, cool: 0, cutting: false, limT: 0, d: 0, vtop: 0,
  demo: false, launch: 0, launchBoost: 0, timer: { run: false, t: 0, done: false }, t2: { run: false, t: 0, done: false },
  gpsV: 0, prevThr: 0, bangT: 0, shake: 0,
  hold: false, nos: false, slip: 0, burn: false, nosOn: false, dyno: { on: false, t: 0, len: 5, r0: 1500 }
};

function gearShiftFX(direction) {
  const dash = $('.dash'), label = $('.gearlabel');
  if (!dash) return;
  buzz(direction >= 0 ? 18 : 10);
  dash.classList.remove('shift-up','shift-down');
  label?.classList.remove('shift-flash');
  // Restart the animation so every shift gets the same crisp response.
  void dash.offsetWidth;
  dash.classList.add(direction >= 0 ? 'shift-up' : 'shift-down');
  label?.classList.add('shift-flash');
  clearTimeout(dash._shiftFxTimer);
  dash._shiftFxTimer = setTimeout(() => {
    dash.classList.remove('shift-up','shift-down');
    label?.classList.remove('shift-flash');
  }, 460);
}

function step(dt) {
  const redline = S.redline;
  let thr = V.rev ? 1 : 0;
  if (V.demo) { thr = 1; if (V.v >= 130) { V.demo = false; } }
  if (V.launch === 1) thr = 0;                      // armed: held by launch logic
  if (V.dyno.on) thr = 1;
  V.thr += (thr - V.thr) * Math.min(1, dt * 14);
  const t = V.thr;

  // nitrous bottle: ~6 s of spray, refills slowly when not in use
  V.nosOn = !!(CAR.p.nos && V.nos && V.on && V.gear > 0 && t > 0.5 && S.nos > 0 && !V.hold && !V.dyno.on);
  if (V.nosOn) S.nos = Math.max(0, S.nos - dt / 6); else S.nos = Math.min(1, S.nos + dt / 45);

  if (!V.on) {
    V.rpm = Math.max(0, V.rpm - 2500 * dt);
    V.v = Math.max(0, V.v - (V.brk ? 55 : 6) * dt);
    V.boost = Math.max(0, V.boost - dt * 2);
    return;
  }
  if (V.cranking > 0) {
    V.cranking -= dt;
    V.rpm += (260 + Math.sin(performance.now() / 45) * 60 - V.rpm) * Math.min(1, dt * 10);
    if (V.cranking <= 0) V.rpm = 600;
    return;
  }

  V.cool = Math.max(0, V.cool - dt);
  V.shiftT = Math.max(0, V.shiftT - dt);
  V.launchBoost = Math.max(0, V.launchBoost - dt);

  let target;
  if (S.gps) {
    V.v += (V.gpsV - V.v) * Math.min(1, dt * 3);
  }

  if (V.gear === 0) {
    target = IDLE + t * (redline - IDLE);
    if (V.launch === 1) target = IDLE + 0.01 * redline;
    V.rpm += (target - V.rpm) * Math.min(1, dt * (t > V.thr - 0.01 && t > 0.1 ? 7 : 4.5));
    if (V.dyno.on) {   // dyno pull: sweep the engine at full load from low rpm to the limiter
      const D = V.dyno; D.t += dt;
      V.rpm = D.r0 + (redline * 0.99 - D.r0) * clamp(D.t / D.len, 0, 1);
      if (D.t >= D.len) { D.on = false; if (window.onDynoDone) window.onDynoDone(); }
    }
    if (!S.gps) V.v = Math.max(0, V.v - (4 + V.v * 0.03 + (V.brk ? 45 : 0)) * dt);
  } else {
    // auto upshift / downshift
    if (S.gearbox !== 'manual' && V.cool === 0 && !V.hold) {
      if (S.gearbox === 'auto' && V.rpm > redline * 0.94 && V.gear < 6 && t > 0.3) { V.gear++; V.cool = 0.4; V.shiftT = 0.18 * SHIFT; gearShiftFX(1); }
      else if (V.rpm < redline * 0.3 && V.gear > 1 && V.v > 5) { V.gear--; V.cool = 0.4; V.shiftT = 0.12 * SHIFT; gearShiftFX(-1); }
    }
    const held = V.launch === 1 || V.hold;
    const burn = V.brk && t > 0.5 && V.v < 3 && !held && !S.gps;   // brake + throttle in gear = burnout
    const fromSpeed = Math.max(IDLE, V.v * RATIO[V.gear - 1]);
    let tgt = fromSpeed;
    if (V.launch === 1) {
      tgt = redline * (S.launchPct || 0.6); V.v = 0;
    } else if (V.hold) {
      tgt = IDLE + t * (redline * 0.45 - IDLE); V.v = 0;   // staged on the brakes
    } else if (V.launchBoost > 0 && V.gear === 1) {
      tgt = Math.max(fromSpeed, redline * (S.launchPct || 0.6) * (V.launchBoost));
    }
    if (burn) tgt = Math.max(tgt, IDLE + t * (redline * 0.78 - IDLE));
    // clutch slip at very low speed in 1st gear with throttle
    if (V.gear === 1 && V.v < 12 && t > 0.2 && !held) tgt = Math.max(tgt, IDLE + t * (redline * 0.5 - IDLE) * (1 - V.v / 12));
    V.rpm += (tgt - V.rpm) * Math.min(1, dt * (held ? 8 : 14));

    if (!S.gps && !held) {
      const x = V.rpm / redline;
      const pc = torqueShape(x);
      let a = 0;
      const limited = V.rpm >= redline * 0.995;
      if (V.shiftT > 0 || limited) a = 0;
      else a = ACC[V.gear - 1] * t * pc * (S.turbo ? 1 + V.boost * 0.15 : 1) * (V.nosOn ? 1.35 : 1);
      a -= V.v * V.v * 0.00007;
      if (t < 0.05) a -= 5 + V.v * 0.03;
      if (V.brk) a -= 48;
      V.v = clamp(V.v + a * dt, 0, VMAX);
      if (V.v === 0 && V.rpm < IDLE + 50) V.rpm = IDLE;
    }
  }
  // wheelspin: strong cars on street tyres spin off the line
  {
    const held = V.launch === 1 || V.hold, burn = V.gear > 0 && V.brk && V.thr > 0.5 && V.v < 3 && !held;
    const grunt = clamp(CAR.p.pw * (S.turbo ? 1 + V.boost * 0.15 : 1) * (V.nosOn ? 1.35 : 1) / (CAR.p.grip * 1.05) - 0.55, 0, 1);
    const launch = V.gear === 1 && V.thr > 0.6 && V.v < 45 && !held ? (1 - V.v / 45) * grunt : 0;
    V.burn = burn; V.slip += ((burn ? 1 : launch) - V.slip) * Math.min(1, dt * 8);
  }
  V.d += V.v / 3.6 * dt;
  if (V.v > V.vtop) V.vtop = V.v;

  // limiter
  const atLimit = V.rpm >= redline * 0.993 && t > 0.5;
  if (atLimit) { V.limT += dt; V.cutting = (Math.floor(V.limT / 0.055) % 2) === 0; if (V.cutting) V.rpm -= 220 * dt * 6; if (V.cutting && CAR.p.ecu && Math.random() < dt * 14) A.burst('bang'); }
  else { V.cutting = false; V.limT = 0; }
  V.rpm = clamp(V.rpm, IDLE * 0.8, redline * 1.02);
  if (V.v < 0.3 && t < 0.05 && V.gear > 0 && V.launch !== 1) V.rpm = Math.max(V.rpm, IDLE);

  // boost
  if (S.turbo) {
    let bt = t * Math.pow(clamp(V.rpm / redline, 0, 1), 1.4) * 1.3;
    if (V.rev && V.brk && CAR.p.ecu) bt = 1.1;      // anti-lag
    V.boost += (bt - V.boost) * Math.min(1, dt * (bt > V.boost ? 3.2 : 6));
    if (V.prevThr > 0.6 && t < 0.35 && V.boost > 0.35 && S.bov !== 'off') A.burst(CAR.p.ebov ? 'ebov' : S.bov);
    if (t < 0.35 && V.prevThr > 0.6) V.boost *= 0.4;
  } else V.boost = 0;

  // bangs on lift-off or anti-lag
  if (S.bangs && V.rpm > redline * 0.4) {
    V.bangT -= dt;
    const lifting = CAR.p.bang > 0.5 && V.prevThr > 0.5 && t < 0.4;
    const antilag = S.turbo && V.rev && V.brk && CAR.p.ecu;
    if ((lifting || antilag) && V.bangT <= 0) {
      A.burst('bang'); V.bangT = antilag ? 0.07 + Math.random() * 0.09 : 0.08 + Math.random() * 0.25; V.shake = 0.15;
      if (lifting) V.prevThr = 0;
    }
  }
  V.prevThr += (t - V.prevThr) * Math.min(1, dt * 3);
  V.shake = Math.max(0, V.shake - dt);

  // 0-100 timer
  const T = V.timer;
  if (!T.run && !T.done && V.v < 1) T.t = 0;
  if (!T.run && !T.done && V.v >= 1 && t > 0.2) { T.run = true; T.t = 0; }
  if (T.run) { T.t += dt; if (V.v >= 100) { T.run = false; T.done = true; } if (V.v < 0.5 && T.t > 1) { T.run = false; T.t = 0; } }
  // 100-200 timer
  const T2 = V.t2;
  if (!T2.run && !T2.done && V.v < 95) T2.t = 0;
  if (!T2.run && !T2.done && V.v >= 100 && V.v < 104 && t > 0.2) { T2.run = true; T2.t = 0; }
  if (T2.run) { T2.t += dt; if (V.v >= 200) { T2.run = false; T2.done = true; } if (V.v < 95 || T2.t > 40) { T2.run = false; T2.t = 0; } }
  if (T2.done && V.v < 95) { T2.done = false; T2.t = 0; }
}

/* ---------- gauge ---------- */
const STYLE_ACCENT = { classic: '#ff8a00', rainbow: '#ffffff', red: '#ff3b30', ice: '#5ad1ff', royal: '#b36bff' };
function drawGauge() {
  const cv = $('#gauge'), w = cv.clientWidth; if (!w) return;
  const dpr = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(w * dpr)) { cv.width = cv.height = Math.round(w * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, w);
  const cs = getComputedStyle(document.documentElement);
  const fg = cs.getPropertyValue('--fg').trim(), muted = cs.getPropertyValue('--muted').trim(), line = cs.getPropertyValue('--line').trim();
  const hot = !!V.hot;
  const accent = hot ? '#b36bff' : (STYLE_ACCENT[S.style] || '#ff8a00');
  const cx = w / 2, cy = w / 2 + (V.shake ? (Math.random() - .5) * 3 : 0), R = w * 0.44;
  const maxK = Math.ceil(S.redline / 1000) + 1;
  const ang = k => (135 + 270 * k / maxK) * Math.PI / 180;
  g.lineCap = 'butt';
  // track
  g.lineWidth = w * 0.035; g.strokeStyle = line; g.beginPath(); g.arc(cx, cy, R, ang(0), ang(maxK)); g.stroke();
  // active arc
  const rk = clamp(V.rpm / 1000, 0, maxK);
  if (S.style === 'rainbow' && !hot) {
    const n = 40; for (let i = 0; i < n; i++) { const k0 = i / n * maxK; if (k0 > rk) break; g.strokeStyle = `hsl(${240 - 240 * i / n},90%,55%)`; g.beginPath(); g.arc(cx, cy, R, ang(k0), ang(Math.min(rk, (i + 1) / n * maxK)) + 0.004); g.stroke(); }
  } else { g.strokeStyle = accent; g.beginPath(); g.arc(cx, cy, R, ang(0), ang(rk)); g.stroke(); }
  // redline zone
  g.strokeStyle = '#ff3b30'; g.lineWidth = w * 0.012; g.beginPath(); g.arc(cx, cy, R + w * 0.03, ang(S.redline / 1000), ang(maxK)); g.stroke();
  // ticks + labels
  g.fillStyle = muted; g.font = `600 ${w * 0.042}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let k = 0; k <= maxK; k += 0.5) {
    const a = ang(k), major = Number.isInteger(k), r1 = R - w * 0.035, r2 = r1 - (major ? w * 0.04 : w * 0.02);
    g.strokeStyle = k >= S.redline / 1000 ? '#ff3b30' : (major ? fg : muted); g.lineWidth = major ? 2 : 1;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); g.stroke();
    if (major) g.fillText(k, cx + Math.cos(a) * (r2 - w * 0.045), cy + Math.sin(a) * (r2 - w * 0.045));
  }
  // needle
  const na = ang(rk);
  g.strokeStyle = accent === '#ffffff' ? '#ff3b30' : accent; g.lineWidth = w * 0.012; g.lineCap = 'round';
  g.beginPath(); g.moveTo(cx + Math.cos(na) * R * 0.3, cy + Math.sin(na) * R * 0.3); g.lineTo(cx + Math.cos(na) * (R - w * 0.08), cy + Math.sin(na) * (R - w * 0.08)); g.stroke();
  // centre readouts
  const conv = S.units === 'mph' ? 0.6214 : 1;
  g.fillStyle = fg; g.font = `700 ${w * 0.16}px system-ui,sans-serif`; g.fillText(Math.round(V.v * conv), cx, cy + R * 0.28);
  g.fillStyle = muted; g.font = `600 ${w * 0.038}px system-ui,sans-serif`; g.fillText(S.units === 'mph' ? 'MPH' : 'KM/H', cx, cy + R * 0.28 + w * 0.09);
  g.font = `600 ${w * 0.035}px system-ui,sans-serif`; g.fillText('RPM ×1000', cx, cy - R * 0.38);
  // gear pill in the gauge (v3)
  const gt = V.gear === 0 ? 'N' : String(V.gear);
  g.fillStyle = V.nosOn ? '#52eadb' : accent; g.font = `800 ${w * 0.075}px system-ui,sans-serif`; g.fillText(gt, cx, cy - R * 0.12);
  g.fillStyle = fg; g.font = `700 ${w * 0.045}px system-ui,sans-serif`; g.fillText((S.name || '').toUpperCase(), cx, cy + R * 0.72);
  g.fillStyle = muted; g.font = `600 ${w * 0.035}px system-ui,sans-serif`; g.fillText(Math.round(V.rpm) + ' rpm', cx, cy + R * 0.72 + w * 0.06);
}

/* ---------- UI ---------- */
function applyText() {
  const T = L();
  document.documentElement.lang = S.lang; document.documentElement.dir = S.lang === 'ar' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i18n]').forEach(el => { const k = el.dataset.i18n; if (T[k]) el.textContent = T[k]; });
  $('#btnEngine').textContent = V.on ? T.stopEngine : T.startEngine;
  $('#btnLaunch').textContent = V.launch === 1 ? T.launchArmed : T.launch;
  if (window.onText) window.onText();
}
function titleAnim(n) {
  const h = $('#title'); if (h.dataset.n === n) return; h.dataset.n = n; h.textContent = '';
  [...n].forEach((ch, i) => { const s = document.createElement('span'); if (ch === ' ') s.className = 'sp'; else { s.textContent = ch; s.style.setProperty('--i', i); } h.appendChild(s); });
}
function applySettings() {
  document.documentElement.dataset.theme = S.theme;
  document.querySelector('meta[name=theme-color]').content = S.theme === 'light' ? '#f4f1fa' : '#07060c';
  titleAnim((S.name || 'EL COMPANY').toUpperCase());
  document.querySelectorAll('.u100').forEach(e => e.textContent = S.units === 'mph' ? 'mph·62' : 'km/h');
  $('#btnDemo').hidden = !S.showDemo; $('#btnLaunch').hidden = !S.showLaunch;
  $('#boostWrap').hidden = !S.turbo;
  applyText(); startGps(); renderCar();
}
function bindSettings() {
  const map = [['#sLang', 'lang'], ['#sName', 'name'], ['#sStyle', 'style'], ['#sTheme', 'theme'], ['#sUnits', 'units'], ['#sBox', 'gearbox'], ['#sBov', 'bov'], ['#sCarPos', 'carPos'], ['#sQuality', 'quality'], ['#sPaint', 'paint']];
  const load = () => {
    map.forEach(([id, k]) => $(id).value = S[k]);
    $('#sVol').value = Math.round(S.vol * 100); $('#sShowCar').checked = S.showCar; $('#sCarSize').value = S.carSize;
    $('#sBangs').value = S.bangs ? '1' : '0'; $('#sGps').value = S.gps ? '1' : '0';
    $('#sShowDemo').checked = S.showDemo; $('#sShowLaunch').checked = S.showLaunch; $('#sHaptics').checked = S.haptics; $('#sGlow').checked = S.glow !== false;
  };
  load();
  map.forEach(([id, k]) => $(id).addEventListener('input', e => { S[k] = e.target.value; save(); applySettings(); }));
  $('#sVol').addEventListener('input', e => { S.vol = e.target.value / 100; save(); });
  $('#sShowCar').addEventListener('change', e => { S.showCar = e.target.checked; save(); renderCar(); });
  $('#sHaptics').addEventListener('change', e => { S.haptics = e.target.checked; save(); buzz(20); });
  $('#sGlow').addEventListener('change', e => { S.glow = e.target.checked; save(); });
  $('#sQuality').addEventListener('input', () => window.dispatchEvent(new Event('elc-quality')));
  $('#sCarSize').addEventListener('input', e => { S.carSize = +e.target.value; save(); renderCar(); });
  $('#sBangs').addEventListener('input', e => { S.bangs = e.target.value === '1'; save(); });
  $('#sGps').addEventListener('input', e => { S.gps = e.target.value === '1'; save(); applySettings(); });
  $('#sShowDemo').addEventListener('change', e => { S.showDemo = e.target.checked; save(); applySettings(); });
  $('#sShowLaunch').addEventListener('change', e => { S.showLaunch = e.target.checked; save(); applySettings(); });
  $('#sReset').addEventListener('click', e => { e.preventDefault(); S = Object.assign({}, DEF, { tunes: {}, up: S.up, pts: S.pts, rec: S.rec }); save(); load(); applyCar(); applySettings(); });
}

let gpsId = null;
function startGps() {
  if (S.gps && gpsId === null && navigator.geolocation) {
    gpsId = navigator.geolocation.watchPosition(p => { V.gpsV = Math.max(0, (p.coords.speed || 0) * 3.6); },
      () => { S.gps = false; save(); $('#sGps').value = '0'; stopGps(); }, { enableHighAccuracy: true, maximumAge: 500 });
  } else if (!S.gps) stopGps();
}
function stopGps() { if (gpsId !== null) { navigator.geolocation.clearWatch(gpsId); gpsId = null; } V.gpsV = 0; }

function setGear(g) {
  g = clamp(g, 0, 6);
  if (!V.on || g === V.gear || V.dyno.on) return;
  const previousGear = V.gear;
  if (S.gps === false && previousGear > 0 && g > 0 && S.gearbox === 'manual') V.shiftT = (g > previousGear ? 0.18 : 0.12) * SHIFT;
  if (previousGear > 0 && g > 0) gearShiftFX(g > previousGear ? 1 : -1);
  V.gear = g; $('#gearTxt').textContent = g === 0 ? 'N' : (S.gearbox === 'auto' && g >= 1 ? 'D' + g : g);
  if (V.launch === 1 && g !== 1) { V.launch = 0; applyText(); }
}
const resetTimers = () => { V.timer = { run: false, t: 0, done: false }; V.t2 = { run: false, t: 0, done: false }; V.d = 0; V.vtop = 0; };
function toggleEngine() {
  A.init();
  if (V.on) { V.on = false; V.gear = 0; V.launch = 0; V.demo = false; V.hold = false; V.dyno.on = false; resetTimers(); $('#btnEngine').classList.remove('running'); }
  else { V.on = true; V.cranking = 0.7; V.gear = 0; resetTimers(); $('#btnEngine').classList.add('running'); buzz([30, 40, 30]); }
  $('#gearTxt').textContent = 'N'; applyText();
  if (window.onEngine) window.onEngine(V.on);
}
function press(btn, onDown, onUp) {
  const down = e => { e.preventDefault(); try { btn.setPointerCapture(e.pointerId); } catch (_) {} btn.classList.add('down'); onDown(); A.init(); };
  const up = () => { btn.classList.remove('down'); onUp(); };
  btn.addEventListener('pointerdown', down); btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up); btn.addEventListener('lostpointercapture', up);
  btn.addEventListener('contextmenu', e => e.preventDefault());
}
const fmtT = x => x.toFixed(2);

function init() {
  const sel = $('#carSel');
  CARS.forEach(c => { const o = document.createElement('option'); o.value = c.id; o.textContent = c.name; sel.appendChild(o); });
  applyCar();
  bindSettings(); applySettings();
  sel.addEventListener('change', () => {
    S.car = sel.value; save();
    V.v = 0; V.gear = 0; V.demo = false; V.launch = 0; V.hold = false; V.dyno.on = false; resetTimers();
    applyCar(); applyText(); $('#boostWrap').hidden = !S.turbo;
  });
  $('#btnTune').addEventListener('click', () => {
    if (!CAR.tunable) return;
    S.tunes[CAR.id] = !S.tunes[CAR.id]; save(); applyCar(); $('#boostWrap').hidden = !S.turbo;
  });
  $('#btnEngine').addEventListener('click', toggleEngine);
  $('#btnSettings').addEventListener('click', () => $('#dlg').showModal());
  $('#gUp').addEventListener('click', () => setGear(V.gear + 1));
  $('#gDown').addEventListener('click', () => setGear(V.gear - 1));
  press($('#btnRev'), () => { V.rev = true; if (window.onRev) window.onRev(); }, () => V.rev = false);
  press($('#btnBrake'), () => V.brk = true, () => V.brk = false);
  press($('#btnNos'), () => { V.nos = true; if (S.nos <= 0) toast('NOS 0%'); }, () => V.nos = false);
  $('#btnResetTimer').addEventListener('click', () => { resetTimers(); if (V.v > 0.5 && !S.gps) { V.v = 0; } });
  $('#btnDemo').addEventListener('click', () => {
    if (!V.on) toggleEngine();
    setTimeout(() => { V.v = 0; resetTimers(); if (S.gearbox === 'manual') S.gearbox = 'auto'; setGear(1); V.demo = true; }, V.cranking > 0 ? 800 : 0);
  });
  $('#btnLaunch').addEventListener('click', () => {
    if (!V.on || S.gps) return;
    if (!CAR.p.ecu) { toast(L().needEcu); return; }
    if (V.launch === 0) { V.v = 0; setGear(1); V.launch = 1; }
    else { V.launch = 2; V.launchBoost = 1.1; V.thr = 1; V.rev = true; setTimeout(() => { V.rev = false; V.launch = 0; applyText(); }, 4500); }
    applyText();
  });
  const anyOpen = () => document.querySelector('dialog[open]');
  window.addEventListener('keydown', e => {
    if (e.repeat || anyOpen()) return;
    if (e.code === 'Space' || e.code === 'ArrowUp') { e.preventDefault(); V.rev = true; A.init(); if (window.onRev) window.onRev(); }
    else if (e.code === 'ArrowDown' || e.code === 'KeyB') V.brk = true;
    else if (e.code === 'ArrowRight' || e.code === 'KeyE') setGear(V.gear + 1);
    else if (e.code === 'ArrowLeft' || e.code === 'KeyQ') setGear(V.gear - 1);
    else if (e.code === 'KeyN' || e.code === 'ShiftLeft') V.nos = true;
    else if (e.code === 'Enter') toggleEngine();
  });
  window.addEventListener('keyup', e => {
    if (e.code === 'Space' || e.code === 'ArrowUp') V.rev = false;
    else if (e.code === 'ArrowDown' || e.code === 'KeyB') V.brk = false;
    else if (e.code === 'KeyN' || e.code === 'ShiftLeft') V.nos = false;
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { V.rev = V.brk = V.nos = false; if (A.ctx) A.master.gain.value = 0; } });

  // install
  let deferred = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('#btnInstall').hidden = false; });
  $('#btnInstall').addEventListener('click', async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $('#btnInstall').hidden = true; });
  window.addEventListener('appinstalled', () => $('#btnInstall').hidden = true);

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
  if ('wakeLock' in navigator) document.addEventListener('pointerdown', () => navigator.wakeLock.request('screen').catch(() => {}), { once: true });

  let last = performance.now(), uiAcc = 0;
  (function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    step(dt);
    if (window.elcTick) window.elcTick(dt);
    if (window.modeTick) window.modeTick(dt);
    A.update(V.rpm, V.thr, V.on, V.boost, V.cutting);
    drawGauge();
    uiAcc += dt;
    if (uiAcc > 0.05) {
      uiAcc = 0;
      $('#t100').textContent = fmtT(V.timer.t); $('#t100').classList.toggle('done', V.timer.done);
      $('#t200').textContent = fmtT(V.t2.t); $('#t200').classList.toggle('done', V.t2.done);
      const conv = S.units === 'mph' ? 0.6214 : 1;
      $('#dist').textContent = V.d >= 1000 ? (V.d / 1000).toFixed(2) + ' km' : Math.round(V.d) + ' m';
      $('#vmax').textContent = L().top + ' ' + Math.round(V.vtop * conv);
      if (S.turbo) { $('#boostBar').style.width = clamp(V.boost / 1.3, 0, 1) * 100 + '%'; $('#boostVal').textContent = (V.boost * 1.2).toFixed(2) + ' bar'; }
      if (CAR.p.nos) { $('#nosBar').style.width = S.nos * 100 + '%'; $('#nosVal').textContent = Math.round(S.nos * 100) + '%'; $('#btnNos').classList.toggle('lit', V.nosOn); }
    }
    const gt = V.gear === 0 ? 'N' : (S.gearbox === 'auto' ? 'D' + V.gear : String(V.gear));
    if ($('#gearTxt').textContent !== gt) $('#gearTxt').textContent = gt;
    requestAnimationFrame(loop);
  })(last);
}
init();
