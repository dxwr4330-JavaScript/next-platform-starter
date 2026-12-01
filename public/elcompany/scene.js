/* EL COMPANY 3D: night drag strip, dyno cell, procedural cars, smoke, flames, cameras. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const canvas = document.getElementById('scene3d');
const stage = canvas.parentElement;
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) { stage.classList.add('no3d'); throw e; }
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.86;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(50, 1, 0.08, 4000);
camera.position.set(-6, 2.2, 6);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enablePan = false;
controls.minDistance = 3.2; controls.maxDistance = 16; controls.maxPolarAngle = 1.48; controls.autoRotateSpeed = 0.6;
let userOrbit = 0; controls.addEventListener('start', () => { userOrbit = 4; });

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.42, 0.9);
composer.addPass(bloom);
composer.addPass(new OutputPass());

/* ---------- helpers ---------- */
const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clampN = (x, a, b) => Math.min(b, Math.max(a, x));
const tex = (w, h, draw, rep) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
};
const neonText = (text, color, w = 1024, h = 192, font = 900) => tex(w, h, (g) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  g.font = `${font} ${h * 0.56}px system-ui,Arial,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = color; g.shadowBlur = h * 0.18; g.fillStyle = color; g.fillText(text, w / 2, h / 2);
  g.shadowBlur = 0; g.fillStyle = '#fff'; g.globalAlpha = 0.85; g.fillText(text, w / 2, h / 2);
});
const radial = (inner, outer) => tex(128, 128, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, inner); gr.addColorStop(1, outer); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
const std = (o) => new THREE.MeshStandardMaterial(o);
const glow = (color, k = 3) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: new THREE.Color(color), emissiveIntensity: k });

/* ---------- sky ---------- */
const sky = new THREE.Mesh(new THREE.SphereGeometry(2500, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new THREE.Color(0x05040b) }, mid: { value: new THREE.Color(0x150c2a) }, hor: { value: new THREE.Color(0x3c1d5c) } },
  vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'uniform vec3 top, mid, hor; varying vec3 vp; void main(){ float h = vp.y; vec3 c = mix(hor, mid, smoothstep(0.0, 0.18, h)); c = mix(c, top, smoothstep(0.18, 0.7, h)); if (h < 0.0) c = hor * 0.5; gl_FragColor = vec4(c,1.0); }'
}));
scene.add(sky);
{
  const n = 1400, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const a = Math.random() * TAU, e = Math.acos(1 - Math.random() * 0.9); p.set([Math.sin(e) * Math.cos(a) * 2200, Math.cos(e) * 2200, Math.sin(e) * Math.sin(a) * 2200], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xcfc6ff, size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 })));
}

/* ---------- lights ---------- */
const hemi = new THREE.HemisphereLight(0x9a8bd0, 0x140d20, 0.7); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xe8e2ff, 2.2); sun.position.set(-14, 30, 12);
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0004;
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 80 });
scene.add(sun, sun.target);

/* ================= DRAG STRIP ================= */
const strip = new THREE.Group(); scene.add(strip);
const LANE = 2.6, TILE = 48;
const asphalt = tex(512, 1024, (g, w, h) => {
  const X = m => (m + 12) / 24 * w;
  g.fillStyle = '#17161c'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 26000; i++) { const v = 18 + Math.random() * 30; g.fillStyle = `rgb(${v},${v},${v + 4})`; g.fillRect(Math.random() * w, Math.random() * h, 1.4, 1.4); }
  g.fillStyle = '#2a2a30'; g.fillRect(0, 0, X(-5.4), h); g.fillRect(X(5.4), 0, w - X(5.4), h);           // concrete shoulders
  [-LANE, LANE].forEach(c => { g.fillStyle = 'rgba(0,0,0,0.38)'; g.fillRect(X(c - 1.05), 0, X(-11.4) - X(-12), h); g.fillRect(X(c + 0.65), 0, X(-11.4) - X(-12), h); });
  g.fillStyle = '#e9e6ef'; g.fillRect(X(-0.08), 0, X(0.08) - X(-0.08), h);
  g.fillRect(X(-5.25), 0, X(-5.1) - X(-5.25), h); g.fillRect(X(5.1), 0, X(5.25) - X(5.1), h);
}, true);
asphalt.repeat.set(1, 1200 / TILE);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(24, 1200), std({ map: asphalt, roughness: 0.82, metalness: 0 }));
ground.rotation.x = -Math.PI / 2; ground.position.z = -500; ground.receiveShadow = true; strip.add(ground);
const outer = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000), std({ color: 0x0b0a10, roughness: 1 }));
outer.rotation.x = -Math.PI / 2; outer.position.y = -0.02; strip.add(outer);
// walls with scrolling panels
const wallTex = tex(1024, 64, (g, w, h) => {
  g.fillStyle = '#8c8794'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) { const v = 110 + Math.random() * 50; g.fillStyle = `rgba(${v},${v},${v + 6},0.5)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  for (let i = 0; i < 8; i++) { g.fillStyle = '#4b4752'; g.fillRect(i * w / 8, 0, 3, h); }
  g.fillStyle = '#2a1745'; g.fillRect(w * 0.25, h * 0.15, w * 0.25, h * 0.7);
  g.font = `900 ${h * 0.5}px system-ui,Arial`; g.fillStyle = '#ffb323'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('EL COMPANY', w * 0.375, h * 0.52);
}, true);
const WALLX = 8.2, wallL = wallTex.clone(); wallL.needsUpdate = true; wallL.repeat.set(1200 / 32, 1);
const wallR = wallTex.clone(); wallR.needsUpdate = true; wallR.repeat.set(1200 / 32, 1);
[[-1, wallL], [1, wallR]].forEach(([s, t]) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1.05), std({ map: t, roughness: 0.9 }));
  m.rotation.y = s < 0 ? Math.PI / 2 : -Math.PI / 2; m.position.set(s * WALLX, 0.52, -500); strip.add(m);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.08, 1200), std({ color: 0x5b5662, roughness: 0.8 })); cap.position.set(s * (WALLX + 0.17), 1.06, -500); strip.add(cap);
  const fence = new THREE.Mesh(new THREE.PlaneGeometry(1200, 2.2), new THREE.MeshBasicMaterial({ color: 0x3a3450, transparent: true, opacity: 0.12, side: THREE.DoubleSide }));
  fence.rotation.y = m.rotation.y; fence.position.set(s * (WALLX + 0.17), 2.2, -500); strip.add(fence);
});
// repeating props: light poles, light pools, grandstands
const SPAN = 1000;
const repeaters = [];
const addRep = (obj, dist, period = SPAN) => { strip.add(obj); repeaters.push({ obj, dist, period }); };
const poleGeo = new THREE.CylinderGeometry(0.12, 0.16, 11, 8), armGeo = new THREE.BoxGeometry(2.6, 0.14, 0.14), lampGeo = new THREE.BoxGeometry(1.6, 0.18, 0.7);
const poleMat = std({ color: 0x2c2934, metalness: 0.6, roughness: 0.5 }), lampMat = glow(0xfff2d8, 4);
const poolTex = radial('rgba(255,236,200,0.28)', 'rgba(255,236,200,0)');
for (let i = 0; i < 20; i++) {
  const s = i % 2 ? 1 : -1, g = new THREE.Group();
  const pole = new THREE.Mesh(poleGeo, poleMat); pole.position.y = 5.5; g.add(pole);
  const arm = new THREE.Mesh(armGeo, poleMat); arm.position.set(-s * 1.2, 10.9, 0); g.add(arm);
  const lamp = new THREE.Mesh(lampGeo, lampMat); lamp.position.set(-s * 2.3, 10.75, 0); g.add(lamp);
  g.position.x = s * 9.4; addRep(g, i * 50);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  pool.rotation.x = -Math.PI / 2; pool.position.set(s * 4.5, 0.03, 0); addRep(pool, i * 50);
}
const crowdTex = tex(1024, 64, (g, w, h) => { g.fillStyle = '#0d0a14'; g.fillRect(0, 0, w, h); const cols = ['#ffb323', '#b36bff', '#52eadb', '#ff4d6d', '#ffffff']; for (let i = 0; i < 1800; i++) { g.fillStyle = cols[i % 5]; g.globalAlpha = 0.25 + Math.random() * 0.75; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } }, true);
crowdTex.repeat.set(6, 1);
for (let i = 0; i < 5; i++) {
  const g = new THREE.Group();
  for (let r = 0; r < 6; r++) {
    const crowd = std({ color: 0x0d0a14, emissive: 0xffffff, emissiveMap: crowdTex, emissiveIntensity: 0.9 });
    const side = std({ color: 0x231d2e, roughness: 0.8 });
    const step = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 90), [side, crowd, std({ color: 0x2b2438 }), side, side, side]);
    step.position.set(r * 2.6, r * 0.9 + 0.45, 0); g.add(step);
  }
  g.position.x = 13; addRep(g, i * 200 + 60);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(18, 0.3, 92), std({ color: 0x1a1522 })); roof.position.set(19, 9.5, 0); g.add(roof);
  const neon = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 90), glow(i % 2 ? 0xb36bff : 0xffb323, 1.4)); neon.position.set(11.2, 9.3, 0); g.add(neon);
}
// fixed drag props (absolute distance from the start line)
const fixed = [];
const addFix = (obj, dist) => { strip.add(obj); fixed.push({ obj, dist }); };
{
  const line = new THREE.Mesh(new THREE.PlaneGeometry(10.2, 0.25), std({ color: 0xffffff, roughness: 0.6 })); line.rotation.x = -Math.PI / 2; line.position.y = 0.02; addFix(line, 0);
  // start arch
  const arch = new THREE.Group();
  [-1, 1].forEach(s => { const p = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7.2, 0.6), std({ color: 0x1d1729, metalness: 0.5, roughness: 0.4 })); p.position.set(s * 7.4, 3.6, 0); arch.add(p);
    const strip2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 6.8, 0.08), glow(0xb36bff, 5)); strip2.position.set(s * 7.1, 3.5, 0.32); arch.add(strip2); });
  const beam = new THREE.Mesh(new THREE.BoxGeometry(15.6, 1.6, 0.7), std({ color: 0x120e1c })); beam.position.y = 7.6; arch.add(beam);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(12, 1.3), new THREE.MeshBasicMaterial({ map: neonText('EL COMPANY DRAG STRIP', '#c18aff', 2048, 220), toneMapped: false }));
  sign.position.set(0, 7.6, 0.37); arch.add(sign);
  const sign2 = sign.clone(); sign2.rotation.y = Math.PI; sign2.position.z = -0.37; arch.add(sign2);
  addFix(arch, -2);
  // 60 ft and 1/8 boards
  [[18.29, '60 FT'], [201.17, '1/8 MILE'], [100.6, '330 FT']].forEach(([d, t]) => {
    [-1, 1].forEach(s => { const b = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.9), new THREE.MeshBasicMaterial({ map: neonText(t, '#ffb323', 512, 192), toneMapped: false }));
      b.position.set(s * (WALLX - 0.05), 1.9, 0); b.rotation.y = -s * Math.PI / 2; addFix(b, d); });
  });
  // finish gantry
  const fin = new THREE.Group();
  [-1, 1].forEach(s => { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 6.5, 0.5), std({ color: 0x1d1729 })); p.position.set(s * 7.4, 3.25, 0); fin.add(p); });
  const fb = new THREE.Mesh(new THREE.BoxGeometry(15.4, 1.4, 0.5), std({ color: 0x120e1c })); fb.position.y = 6.6; fin.add(fb);
  const fs = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.1), new THREE.MeshBasicMaterial({ map: neonText('FINISH', '#52eadb', 1024, 160), toneMapped: false }));
  fs.position.set(0, 6.6, 0.27); fs.rotation.y = Math.PI; fs.position.z = 0.27; fs.rotation.y = 0; fin.add(fs);
  const fs2 = fs.clone(); fs2.position.z = -0.27; fs2.rotation.y = Math.PI; fin.add(fs2);
  const chk = new THREE.Mesh(new THREE.PlaneGeometry(10.2, 0.8), new THREE.MeshBasicMaterial({ map: tex(256, 32, (g, w, h) => { for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#eee'; g.fillRect(i * 8, j * 8, 8, 8); } }) }));
  chk.rotation.x = -Math.PI / 2; chk.position.y = 0.025; fin.add(chk);
  addFix(fin, 402.34);
}
// christmas tree
const treeBulbs = {};
{
  const t = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.BoxGeometry(0.35, 2.2, 0.25), std({ color: 0x15111d, metalness: 0.4 })); pole.position.y = 1.1; t.add(pole);
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.3, 0.3), std({ color: 0x15111d, metalness: 0.4, roughness: 0.5 })); box.position.y = 3.2; t.add(box);
  const rows = [['pre', 4.2, 0xfff3c8, 0.07], ['stage', 4.0, 0xfff3c8, 0.07], ['a1', 3.6, 0xffa21f, 0.1], ['a2', 3.25, 0xffa21f, 0.1], ['a3', 2.9, 0xffa21f, 0.1], ['go', 2.5, 0x2bff7a, 0.11], ['foul', 2.15, 0xff2a4a, 0.11]];
  const bg = new THREE.SphereGeometry(1, 16, 12);
  rows.forEach(([k, y, col, r]) => {
    treeBulbs[k] = [];
    [-0.22, 0.22].forEach(x => {
      const m = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: new THREE.Color(col), emissiveIntensity: 0.05 });
      const b = new THREE.Mesh(bg, m); b.scale.setScalar(r); b.position.set(x, y, 0.16); t.add(b); treeBulbs[k].push(m);
      const b2 = b.clone(); b2.position.z = -0.16; t.add(b2);
    });
  });
  t.position.x = 0; addFix(t, 7);
}

/* ================= DYNO CELL ================= */
const dyno = new THREE.Group(); dyno.visible = false; scene.add(dyno);
const dynoScreenTex = new THREE.CanvasTexture(document.getElementById('dyno')); dynoScreenTex.colorSpace = THREE.SRGBColorSpace;
{
  const floorTex = tex(512, 512, (g, w, h) => { g.fillStyle = '#121019'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2a2140'; g.lineWidth = 3; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * w / 8, 0); g.lineTo(i * w / 8, h); g.stroke(); g.beginPath(); g.moveTo(0, i * h / 8); g.lineTo(w, i * h / 8); g.stroke(); } }, true);
  floorTex.repeat.set(4, 4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), std({ map: floorTex, roughness: 0.22, metalness: 0.35 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; dyno.add(floor);
  const wallMat = std({ color: 0x17131f, roughness: 0.7 });
  [[0, 5, -11, 0], [0, 5, 11, Math.PI], [-11, 5, 0, Math.PI / 2], [11, 5, 0, -Math.PI / 2]].forEach(([x, y, z, ry]) => { const w = new THREE.Mesh(new THREE.PlaneGeometry(22, 10), wallMat); w.position.set(x, y, z); w.rotation.y = ry; dyno.add(w); });
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), std({ color: 0x0c0a12 })); ceil.rotation.x = Math.PI / 2; ceil.position.y = 10; dyno.add(ceil);
  for (let i = -2; i <= 2; i++) { const tube = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 9), glow(0xf4eeff, 5)); tube.position.set(i * 2.2, 9.9, 0); dyno.add(tube); }
  [[-10.9, 0xb36bff], [10.9, 0xffb323]].forEach(([x, c]) => { const n = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 20), glow(c, 2.2)); n.position.set(x, 3, 0); dyno.add(n); const n2 = n.clone(); n2.position.y = 0.15; dyno.add(n2); });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.2), new THREE.MeshBasicMaterial({ map: neonText('EL COMPANY · DYNO CELL', '#c18aff', 2048, 220), toneMapped: false })); sign.position.set(0, 7.6, -10.95); dyno.add(sign);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 4.0), new THREE.MeshBasicMaterial({ map: dynoScreenTex, toneMapped: false })); screen.position.set(0, 4.3, -10.9); dyno.add(screen);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(7.5, 4.3, 0.1), std({ color: 0x050407 })); frame.position.set(0, 4.3, -10.97); dyno.add(frame);
  const pit = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.02, 6.6), std({ color: 0x08070b, roughness: 0.4, metalness: 0.6 })); pit.position.y = 0.011; dyno.add(pit);
  const yell = std({ color: 0xffb323, roughness: 0.5 });
  [[-1.75, 0], [1.75, 0]].forEach(([x]) => { const s = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.025, 6.6), yell); s.position.set(x, 0.02, 0); dyno.add(s); });
  const fan = new THREE.Group(); const housing = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.12, 10, 32), std({ color: 0x24202d, metalness: 0.7, roughness: 0.3 })); fan.add(housing);
  const blades = new THREE.Group(); for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.8, 0.03), std({ color: 0x3b3546, metalness: 0.6 })); b.position.y = 0.4; const h = new THREE.Group(); h.rotation.z = i / 6 * TAU; b.rotation.y = 0.5; h.add(b); blades.add(h); }
  fan.add(blades); fan.position.set(0, 0.95, -5.2); const stand = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.9, 0.2), std({ color: 0x24202d })); stand.position.set(0, -0.5, 0); fan.add(stand);
  dyno.add(fan); dyno.userData.blades = blades;
  const lamp = new THREE.PointLight(0xffe6c8, 22, 30, 1.6); lamp.position.set(0, 8, 3); dyno.add(lamp);
  const lamp2 = new THREE.PointLight(0xb36bff, 14, 25, 1.8); lamp2.position.set(-6, 4, -4); dyno.add(lamp2);
  const lamp3 = new THREE.PointLight(0xffb323, 10, 25, 1.8); lamp3.position.set(6, 3, 5); dyno.add(lamp3);
}
const rollers = [];
{
  const rg = new THREE.CylinderGeometry(0.22, 0.22, 2.6, 24); rg.rotateZ(Math.PI / 2);
  const rm = std({ color: 0x9a96a3, metalness: 0.9, roughness: 0.25 });
  for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(rg, rm); r.position.y = -0.12; dyno.add(r); rollers.push(r); }
}

/* ================= CARS ================= */
const BODIES = {
  coupe: { L: 4.5, W: 1.88, r: 0.34, fx: 3.62, rx: 0.98, sill: 0.3,
    top: [[0, 0.36], [0, 0.72], [0.12, 0.86], [0.6, 0.95], [1.3, 0.99], [3.05, 0.93], [3.9, 0.82], [4.4, 0.66], [4.5, 0.5], [4.48, 0.34]],
    cab: [[1.15, 0.98], [1.95, 1.3], [2.65, 1.31], [3.25, 0.93]] },
  super: { L: 4.55, W: 1.98, r: 0.35, fx: 3.66, rx: 0.98, sill: 0.26,
    top: [[0, 0.36], [0, 0.86], [0.4, 0.96], [1.35, 0.98], [3.0, 0.84], [3.9, 0.66], [4.5, 0.46], [4.55, 0.3]],
    cab: [[1.3, 0.97], [2.0, 1.17], [2.5, 1.17], [3.25, 0.83]] },
  suv: { L: 4.95, W: 1.98, r: 0.43, fx: 4.0, rx: 0.98, sill: 0.5,
    top: [[0, 0.55], [0, 1.15], [0.12, 1.22], [3.7, 1.22], [4.6, 1.12], [4.95, 0.98], [4.95, 0.5]],
    cab: [[0.14, 1.21], [0.32, 1.9], [3.2, 1.93], [3.85, 1.21]] },
  pickup: { L: 5.7, W: 2.02, r: 0.44, fx: 4.75, rx: 1.1, sill: 0.52,
    top: [[0, 0.6], [0, 1.2], [2.05, 1.2], [2.1, 1.24], [4.3, 1.24], [5.4, 1.12], [5.7, 0.98], [5.7, 0.55]],
    cab: [[2.12, 1.23], [2.3, 1.95], [3.75, 1.97], [4.35, 1.23]] }
};
const PAINT = { safari: 0xe9e7e2, patrol: 0xb9bcc2, lc300: 0x1c1d20, g63: 0x2b2b2e, ferrari: 0xc4111a, rav4: 0x2f5d3a, sierra: 0x7a0f16, f150: 0x1d3c6e,
  gt3: 0xd9d6cf, gtr: 0x7d8085, huracan: 0xe6b800, supra: 0xe36a0a, m3: 0x1f4fa0, mustang: 0x111114 };
const PAINTS = { gold: 0xc9a227, purple: 0x5b2a86, black: 0x0c0c0e, white: 0xf1f0ec, red: 0xb5121b, nardo: 0x7c7f80, blue: 0x1a3fbf };
const sharedGeo = {
  rimSpoke: new THREE.BoxGeometry(0.035, 0.065, 1), disc: new THREE.CylinderGeometry(1, 1, 0.03, 24).rotateZ(Math.PI / 2)
};
function makeCar(car, color) {
  const B = BODIES[car.body] || BODIES.coupe, { L, W, r } = B, Z = u => L / 2 - u;
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const paint = new THREE.MeshPhysicalMaterial({ color, metalness: 0.42, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.0 });
  const trim = std({ color: 0x0b0b0e, roughness: 0.5, metalness: 0.3 });
  const glass = std({ color: 0x06080d, roughness: 0.04, metalness: 0.9, envMapIntensity: 1.8 });
  const chrome = std({ color: 0xdedde6, metalness: 1, roughness: 0.12 });
  // ---- lofted body: cross-sections along the length, rounded plan view, carved wheel arches ----
  const R = r + 0.06, sill = B.sill, c = B.cab;
  const up = B.top.slice(1, -1);
  const interp = (line, u) => { if (u <= line[0][0]) return line[0][1]; for (let i = 1; i < line.length; i++) if (u <= line[i][0]) { const t = (u - line[i - 1][0]) / (line[i][0] - line[i - 1][0] || 1); return lerp(line[i - 1][1], line[i][1], t); } return line[line.length - 1][1]; };
  const smoothFn = (f, a0, a1, n, passes = 3) => { const us = [], ys = []; for (let i = 0; i <= n; i++) { const u = lerp(a0, a1, i / n); us.push(u); ys.push(f(u)); } for (let p = 0; p < passes; p++) for (let i = 1; i < n; i++) ys[i] = (ys[i - 1] + 2 * ys[i] + ys[i + 1]) / 4; return u => { const t = clampN((u - a0) / (a1 - a0), 0, 1) * n, i = Math.min(n - 1, Math.floor(t)); return lerp(ys[i], ys[i + 1], t - i); }; };
  const topF = smoothFn(u => interp(up, u), 0, L, 90, 4);
  const plan = u => { const k = Math.abs(2 * u / L - 1); return W / 2 * Math.pow(Math.max(0, 1 - Math.pow(k, 7)), 1 / 7); };
  const archY = u => { let y = sill; [B.fx, B.rx].forEach(cx => { const d = u - cx; if (Math.abs(d) < R) y = Math.max(y, r + Math.sqrt(R * R - d * d) * 0.98); }); return y; };
  const lip = u => { const e = Math.min(u, L - u); return e < 0.25 ? (0.25 - e) * 0.35 : 0; };
  const round = { coupe: 2.5, super: 2.3, suv: 5, pickup: 5.5 }[car.body] || 3;
  const se = (cth, sth, n) => [Math.sign(cth) * Math.pow(Math.abs(cth), 2 / n), Math.sign(sth) * Math.pow(Math.abs(sth), 2 / n)];
  function loft(u0, u1, NS, M, sect, groupOf) {
    const pos = [], idx = [[], []];
    for (let i = 0; i <= NS; i++) { const u = lerp(u0, u1, i / NS); for (let j = 0; j < M; j++) { const [x, y] = sect(u, j / M * TAU); pos.push(x, y, Z(u)); } }
    for (let i = 0; i < NS; i++) for (let j = 0; j < M; j++) {
      const a = i * M + j, b2 = i * M + (j + 1) % M, c2 = (i + 1) * M + j, d = (i + 1) * M + (j + 1) % M;
      const g = groupOf ? groupOf(lerp(u0, u1, (i + 0.5) / NS), (j + 0.5) / M * TAU) : 0;
      idx[g].push(a, c2, b2, b2, c2, d);
    }
    // end caps
    [0, NS].forEach((i, e) => { const ci = pos.length / 3; let cx = 0, cy = 0; for (let j = 0; j < M; j++) { cy += pos[(i * M + j) * 3 + 1]; } pos.push(0, cy / M, pos[(i * M) * 3 + 2]); for (let j = 0; j < M; j++) { const a = i * M + j, b2 = i * M + (j + 1) % M; if (e) idx[0].push(ci, b2, a); else idx[0].push(ci, a, b2); } void cx; });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex([...idx[0], ...idx[1]]); g.addGroup(0, idx[0].length, 0); g.addGroup(idx[0].length, idx[1].length, 1);
    g.computeVertexNormals(); return g;
  }
  const bodyGeo = loft(0, L, 120, 32, (u, th) => {
    const bot = Math.max(archY(u), sill + lip(u)), top = Math.max(bot + 0.06, topF(u)), cy = (bot + top) / 2, h = (top - bot) / 2, w = Math.max(0.02, plan(u));
    const s0 = Math.sin(th), [x, y] = se(Math.cos(th), s0, s0 < 0 ? 9 : round);
    return [x * w * (1 - 0.05 * Math.max(0, y)), cy + y * h];
  });
  const bm = new THREE.Mesh(bodyGeo, [paint, paint]); bm.castShadow = true; body.add(bm);
  // greenhouse: glass with painted roof and pillars
  const cabTop = smoothFn(u => interp(c, u), c[0][0], c[3][0], 40, 2);
  const tumble = car.body === 'suv' || car.body === 'pickup' ? 0.1 : 0.2, cr = car.body === 'suv' || car.body === 'pickup' ? 4 : 2.4;
  const cabGeo = loft(c[0][0], c[3][0], 48, 28, (u, th) => {
    const bot = topF(u) - 0.03, top = Math.max(bot + 0.03, cabTop(u)), cy = (bot + top) / 2, h = (top - bot) / 2, w = plan(u) * 0.86;
    const s0 = Math.sin(th), [x, y] = se(Math.cos(th), s0, s0 < 0 ? 10 : cr);
    return [x * w * (1 - tumble * Math.max(0, y)), cy + y * h];
  }, (u, th) => {
    const sn = Math.sin(th), cs = Math.abs(Math.cos(th));
    if (u > c[1][0] - 0.06 && u < c[2][0] + 0.06 && sn > 0.62) return 1;                    // roof
    if ((u < c[1][0] || u > c[2][0]) && sn > 0.05 && cs > 0.42 && cs < 0.86) return 1;        // A / C pillars
    if (Math.abs(u - (c[1][0] + c[2][0]) / 2) < 0.05 && sn > -0.3) return 1;                // B pillar
    if (sn < 0.05 && sn > -0.2) return 1;                                                   // belt line
    return 0;
  });
  const cab = new THREE.Mesh(cabGeo, [glass, paint]); cab.castShadow = true; body.add(cab);
  const Lr = L;
  if (car.body === 'pickup') { const bed = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.02, 1.9), trim); bed.position.set(0, 1.215, Z(1.0)); body.add(bed); }
  // lights
  const frontY = topF(L - 0.1) - 0.09, rearY = topF(0.06) - 0.07, hw = plan(L - 0.06), tw = plan(0.05);
  const headMat = glow(0xeaf2ff, 5), tailMat = glow(0xff1030, 1.6), drl = glow(0xbfe6ff, 3);
  [-1, 1].forEach(s => {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.06), headMat); h.position.set(s * (hw - 0.3), frontY, Z(L - 0.05)); body.add(h);
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.065), drl); d.position.set(s * (hw - 0.3), frontY - 0.075, Z(L - 0.045)); body.add(d);
  });
  const tail = new THREE.Mesh(new THREE.BoxGeometry(tw * 1.8, 0.055, 0.05), tailMat); tail.position.set(0, rearY, Z(0.04)); body.add(tail);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(W * 0.5, 0.2, 0.04), trim); grille.position.set(0, Math.max(sill + 0.12, frontY - 0.2), Z(L - 0.02)); body.add(grille);
  const diff = new THREE.Mesh(new THREE.BoxGeometry(W * 0.7, 0.14, 0.05), trim); diff.position.set(0, sill + 0.06, Z(0) + 0.01); body.add(diff);
  // exhaust tips + flames
  const tips = car.body === 'super' ? [-0.25, -0.12, 0.12, 0.25] : [-(W / 2 - 0.38), W / 2 - 0.38];
  const flames = [], tipGeo = new THREE.CylinderGeometry(0.05, 0.055, 0.22, 16).rotateX(Math.PI / 2);
  const fOuter = new THREE.ConeGeometry(0.1, 0.75, 12, 1, true).translate(0, 0.375, 0).rotateX(Math.PI / 2);
  const fInner = new THREE.ConeGeometry(0.05, 0.45, 10, 1, true).translate(0, 0.225, 0).rotateX(Math.PI / 2);
  tips.forEach(x => {
    const t = new THREE.Mesh(tipGeo, chrome); t.position.set(x, sill + 0.1, Z(0) + 0.06); body.add(t);
    const fl = new THREE.Group(); fl.position.set(x, sill + 0.1, Z(0) + 0.16);
    const mo = new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const mi = new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    fl.add(new THREE.Mesh(fOuter, mo), new THREE.Mesh(fInner, mi)); fl.userData = { mo, mi }; body.add(fl); flames.push(fl);
  });
  const flameLight = new THREE.PointLight(0xff8a30, 0, 6, 2); flameLight.position.set(0, sill + 0.2, Z(0) + 0.6); body.add(flameLight);
  // headlight beams
  const beams = [];
  [-1, 1].forEach(s => { const sp = new THREE.SpotLight(0xeef4ff, 22, 70, 0.42, 0.6, 1.4); sp.position.set(s * (hw - 0.3), frontY, Z(L) - 0.1); sp.target.position.set(s * 0.8, 0, Z(L) - 25); body.add(sp, sp.target); beams.push(sp); });
  // underglow
  const ug = new THREE.Mesh(new THREE.PlaneGeometry(W + 1.2, L + 1.4), new THREE.MeshBasicMaterial({ map: radial('rgba(179,107,255,0.75)', 'rgba(179,107,255,0)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  ug.rotation.x = -Math.PI / 2; ug.position.y = 0.03; root.add(ug);
  // wheels
  const wheels = [];
  const tireGeo = new THREE.CylinderGeometry(r, r, 0.27, 36).rotateZ(Math.PI / 2);
  const tireMat = std({ color: 0x0d0d0f, roughness: 0.92 });
  const rimMat = std({ color: car.body === 'super' || car.body === 'coupe' ? 0x232329 : 0x6d6d76, metalness: 0.9, roughness: 0.3 });
  const spokeMat = std({ color: car.body === 'super' || car.body === 'coupe' ? 0x9a9aa6 : 0xd7d7e0, metalness: 1, roughness: 0.18 });
  const calMat = std({ color: car.body === 'suv' || car.body === 'pickup' ? 0x2a2a2f : 0xd01a22, roughness: 0.4 });
  [[B.fx, 1], [B.fx, -1], [B.rx, 1], [B.rx, -1]].forEach(([u, s]) => {
    const holder = new THREE.Group(); holder.position.set(s * (W / 2 - 0.16), r, Z(u)); root.add(holder);
    const spin = new THREE.Group(); holder.add(spin);
    const tire = new THREE.Mesh(tireGeo, tireMat); tire.castShadow = true; spin.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.7, r * 0.7, 0.275, 28).rotateZ(Math.PI / 2), rimMat); spin.add(rim);
    for (let i = 0; i < 5; i++) { const sp = new THREE.Mesh(sharedGeo.rimSpoke, spokeMat); sp.scale.set(1, 1, r * 0.6); const h = new THREE.Group(); h.rotation.x = i / 5 * TAU; sp.position.set(s * 0.142, 0, r * 0.3); h.add(sp); spin.add(h); }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.29, 12).rotateZ(Math.PI / 2), chrome); spin.add(hub);
    const disc = new THREE.Mesh(sharedGeo.disc, std({ color: 0x55525c, metalness: 0.9, roughness: 0.4 })); disc.scale.set(1, r * 0.55, r * 0.55); disc.position.x = -s * 0.03; spin.add(disc);
    const cal = new THREE.Mesh(new THREE.BoxGeometry(0.07, r * 0.42, r * 0.28), calMat); cal.position.set(s * 0.09, r * 0.28, r * 0.25); holder.add(cal);
    wheels.push(spin);
  });
  // steering wheel (cockpit cam)
  const sw = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 8, 24), trim); sw.position.set(-W * 0.2, c[0][1] + 0.06, Z(c[3][0] - 0.55)); sw.rotation.x = -0.35; body.add(sw);
  const dash = new THREE.Mesh(new THREE.BoxGeometry(W * 0.76, 0.12, 0.5), trim); dash.position.set(0, c[3][1] - 0.02, Z(c[3][0] - 0.25)); body.add(dash);
  return { root, body, wheels, flames, flameLight, tail: tailMat, beams, ug, B, Z, paint, r, rearZ: Z(B.rx), W };
}
function disposeCar(m) { if (!m) return; m.root.parent && m.root.parent.remove(m.root); m.root.traverse(o => { if (o.geometry && !Object.values(sharedGeo).includes(o.geometry)) o.geometry.dispose(); }); }

let me = null, meKey = '', riv = null, rivKey = '';
function paintFor(car) { return S.paint && S.paint !== 'auto' && PAINTS[S.paint] !== undefined ? PAINTS[S.paint] : (PAINT[car.id] ?? 0x888888); }
function ensureCars() {
  const k = CAR.id + '|' + S.paint;
  if (k !== meKey) { disposeCar(me); me = makeCar(CAR, paintFor(CAR)); scene.add(me.root); meKey = k; }
  const R = window.DRAG && DRAG.riv, rk = R && S.mode === 'drag' ? R.car.id + (R.tuned ? 't' : 's') : '';
  if (rk !== rivKey) { disposeCar(riv); riv = rk ? makeCar(R.car, R.tuned ? 0x5b2a86 : (PAINT[R.car.id] ?? 0x666666)) : null; if (riv) scene.add(riv.root); rivKey = rk; }
}

/* ---------- smoke ---------- */
const SMOKE_N = 420;
const smoke = { pos: new Float32Array(SMOKE_N * 3), vel: new Float32Array(SMOKE_N * 3), life: new Float32Array(SMOKE_N), size: new Float32Array(SMOKE_N), alpha: new Float32Array(SMOKE_N), i: 0 };
const smokeGeo = new THREE.BufferGeometry();
smokeGeo.setAttribute('position', new THREE.BufferAttribute(smoke.pos, 3));
smokeGeo.setAttribute('size', new THREE.BufferAttribute(smoke.size, 1));
smokeGeo.setAttribute('alpha', new THREE.BufferAttribute(smoke.alpha, 1));
const smokeMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { scale: { value: 600 }, map: { value: radial('rgba(255,255,255,1)', 'rgba(255,255,255,0)') }, color: { value: new THREE.Color(0xd8d4e0) } },
  vertexShader: 'attribute float size; attribute float alpha; varying float va; uniform float scale; void main(){ va = alpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }',
  fragmentShader: 'uniform sampler2D map; uniform vec3 color; varying float va; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(color, t.a * va); }'
});
const smokePts = new THREE.Points(smokeGeo, smokeMat); smokePts.frustumCulled = false; scene.add(smokePts);
function emitSmoke(x, y, z, k) {
  const i = smoke.i = (smoke.i + 1) % SMOKE_N;
  smoke.pos.set([x + (Math.random() - 0.5) * 0.3, y, z + (Math.random() - 0.5) * 0.3], i * 3);
  smoke.vel.set([(Math.random() - 0.5) * 1.6, 0.4 + Math.random() * 0.8, 1 + Math.random() * 2.5], i * 3);
  smoke.life[i] = 1; smoke.size[i] = 0.5 + Math.random() * 0.4; smoke.alpha[i] = 0.14 * k;
}
function updSmoke(dt, worldV) {
  for (let i = 0; i < SMOKE_N; i++) {
    if (smoke.life[i] <= 0) { smoke.alpha[i] = 0; continue; }
    smoke.life[i] -= dt / 2.6;
    smoke.pos[i * 3] += smoke.vel[i * 3] * dt; smoke.pos[i * 3 + 1] += smoke.vel[i * 3 + 1] * dt; smoke.pos[i * 3 + 2] += (smoke.vel[i * 3 + 2] + worldV) * dt;
    smoke.vel[i * 3] *= 0.985; smoke.vel[i * 3 + 1] *= 0.99;
    smoke.size[i] += dt * 1.8; smoke.alpha[i] = Math.max(0, smoke.alpha[i] - dt * 0.12) * (smoke.life[i] > 0 ? 1 : 0);
  }
  smokeGeo.attributes.position.needsUpdate = smokeGeo.attributes.size.needsUpdate = smokeGeo.attributes.alpha.needsUpdate = true;
}

/* ---------- flames (exhaust pops & NOS) ---------- */
let flameT = 0, flameK = 0;
window.onPop = s => { flameT = 0.09 + Math.random() * 0.05; flameK = Math.min(1.4, s); V.shake = Math.max(V.shake, 0.1); };

/* ---------- camera ---------- */
const CAMS = ['auto', 'chase', 'side', 'front', 'cockpit', 'orbit'];
const camLabel = { auto: '🎥 Auto', chase: '🎥 Chase', side: '🎥 Side', front: '🎥 Front', cockpit: '🎥 Cockpit', orbit: '🎥 Orbit' };
const btnCam = document.getElementById('btnCam');
const setCamBtn = () => { btnCam.textContent = camLabel[S.cam || 'auto']; };
btnCam.addEventListener('click', () => { S.cam = CAMS[(CAMS.indexOf(S.cam || 'auto') + 1) % CAMS.length]; save(); setCamBtn(); });
setCamBtn();
let raceT = 0, lastPhase = '';
function camMode() {
  const c = S.cam || 'auto';
  if (c !== 'auto') return c;
  if (S.mode === 'dyno') return 'orbit';
  if (S.mode === 'drag' && window.DRAG) {
    const p = DRAG.phase;
    if (p === 'tree') return 'tv';
    if (p === 'race') return raceT < 1.4 ? 'tv2' : 'chase';
    if (p === 'done') return raceT < 3 ? 'front' : 'chase';
  }
  return V.v > 4 ? 'chase' : 'orbit';
}
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(-1, 0.8, 0), tmpV = new THREE.Vector3();
let lastCam = '';

/* ---------- sizing & quality ---------- */
function applyQuality() {
  const hi = (S.quality || 'high') === 'high';
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, hi ? 2 : 1));
  renderer.shadowMap.enabled = hi; sun.castShadow = hi; composer.setPixelRatio(renderer.getPixelRatio());
  resize();
}
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h, false); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  smokeMat.uniforms.scale.value = h * 0.9;
}
new ResizeObserver(resize).observe(stage);
window.addEventListener('elc-quality', applyQuality);
applyQuality();

/* ---------- frame ---------- */
let last = performance.now(), dist = 0, prevV = 0, pitch = 0, roll = 0, prevRpm = 0, spinAngle = 0, rivSpin = 0, venue = '';
const treeState = () => { const o = {}; document.querySelectorAll('#tree i').forEach(i => { o[i.dataset.l] = i.classList.contains('on'); }); return o; };
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (document.hidden || !stage.clientWidth) return;
  ensureCars();
  const inDyno = S.mode === 'dyno';
  strip.visible = !inDyno; dyno.visible = inDyno;
  const v = venue !== (inDyno ? 'garage' : 'strip'); if (v) { venue = inDyno ? 'garage' : 'strip'; if (A.setVenue) A.setVenue(venue); scene.fog = inDyno ? null : new THREE.Fog(0x0d0818, 120, 900); hemi.intensity = inDyno ? 0.3 : 0.6; scene.environmentIntensity = inDyno ? 0.55 : 0.32; }
  const ms = V.v / 3.6;
  // distance used for world scrolling
  const D = S.mode === 'drag' && window.DRAG && DRAG.you && DRAG.phase !== 'idle' ? (DRAG.you.started ? V.d : 0) : V.d;
  dist = D;
  const myX = inDyno ? 0 : -LANE;
  me.root.position.set(myX, 0, 0);
  // world scroll
  asphalt.offset.y = (D / TILE) % 1;
  wallL.offset.x = (D / 32) % 1; wallR.offset.x = (-D / 32) % 1;
  repeaters.forEach(r => { const rel = ((r.dist - D) % r.period + r.period) % r.period; r.obj.position.z = -(rel - 150); });
  fixed.forEach(f => { const rel = f.dist - D; f.obj.visible = rel > -200 && rel < 1300; f.obj.position.z = -rel; });
  // tree lights
  if (!inDyno) { const ts = treeState(); for (const k in treeBulbs) treeBulbs[k].forEach(m => { m.emissiveIntensity = ts[k] ? 9 : 0.04; }); }
  // car body dynamics
  const acc = (V.v - prevV) / Math.max(dt, 1e-3); prevV = V.v;
  const drpm = (V.rpm - prevRpm) / Math.max(dt, 1e-3); prevRpm = V.rpm;
  pitch = lerp(pitch, THREE.MathUtils.clamp(acc * 0.0011, -0.045, 0.05) + V.slip * 0.012, Math.min(1, dt * 6));
  roll = lerp(roll, V.gear === 0 || inDyno ? THREE.MathUtils.clamp(drpm * 0.0000035, -0.02, 0.035) : 0, Math.min(1, dt * 8));
  const idleShake = V.on ? (0.0012 + (CAR.snd?.lump || 0.08) * 0.006) * (1 - Math.min(1, V.rpm / S.redline)) : 0;
  me.body.rotation.x = pitch + (Math.random() - 0.5) * idleShake;
  me.body.rotation.z = roll + (Math.random() - 0.5) * idleShake;
  me.body.position.y = (Math.random() - 0.5) * idleShake * 2 + (V.burn ? 0.01 : 0);
  // wheels
  let wheelV = ms;
  if (inDyno) wheelV = V.rpm / RATIO[3] / 3.6;
  const spinRear = wheelV + V.slip * 22;
  spinAngle += dt; const rad = me.r;
  me.wheels.forEach((w, i) => { w.rotation.x -= ((i >= 2 ? spinRear : (V.burn ? 0 : wheelV)) / rad) * dt; });
  // brake / lights
  me.tail.emissiveIntensity = V.brk ? 7 : 1.6;
  me.beams.forEach(b => { b.intensity = V.on ? 22 : 0; });
  me.ug.visible = S.glow !== false;
  // flames
  flameT = Math.max(0, flameT - dt);
  const nos = V.nosOn;
  me.flames.forEach(f => {
    const on = flameT > 0 || nos, k = nos ? 1 : flameK;
    f.userData.mo.opacity = on ? 0.85 : 0; f.userData.mi.opacity = on ? 0.95 : 0;
    f.userData.mo.color.setHex(nos ? 0x4aa8ff : 0xff7a1a); f.userData.mi.color.setHex(nos ? 0xd8f2ff : 0xfff2b0);
    f.scale.set(1, 1, on ? (0.6 + Math.random() * 0.7) * k : 0.001);
  });
  me.flameLight.intensity = flameT > 0 ? 14 * flameK : nos ? 6 : 0; me.flameLight.color.setHex(nos ? 0x5aa8ff : 0xff8a30);
  // smoke from rear tyres
  const worldV = inDyno ? 0 : ms;
  if (V.slip > 0.15 && !inDyno) {
    const n = Math.random() < V.slip ? 1 : 0;
    for (let j = 0; j < n; j++) [-1, 1].forEach(s => emitSmoke(myX + s * (me.W / 2 - 0.16), 0.15, me.rearZ + 0.3, V.slip));
  }
  updSmoke(dt, worldV);
  // rival
  if (riv) {
    const R = DRAG.riv, rel = (R.d || 0) - D;
    riv.root.position.set(LANE, 0, -rel);
    riv.wheels.forEach(w => { w.rotation.x -= (R.v / 3.6 / riv.r) * dt; });
    riv.beams.forEach(b => { b.intensity = 20; });
    riv.body.rotation.x = R.started && R.v < 100 ? 0.02 : 0;
    riv.root.visible = Math.abs(rel) < 900;
  }
  // dyno extras
  if (inDyno) {
    const B = me.B, Z = me.Z;
    [[B.fx, 0], [B.fx, 1], [B.rx, 2], [B.rx, 3]].forEach(([u, j]) => { rollers[j].position.z = Z(u) + (j % 2 ? 0.26 : -0.26); rollers[j].rotation.x += (wheelV / 0.22) * dt; });
    dyno.userData.blades.rotation.z += dt * (4 + V.rpm / 400);
    dynoScreenTex.needsUpdate = true;
  }
  // camera
  const mode = camMode();
  if (window.DRAG && DRAG.phase !== lastPhase) { lastPhase = DRAG.phase; raceT = 0; }
  raceT += dt;
  if (A.setInterior) A.setInterior(mode === 'cockpit');
  const orbit = mode === 'orbit';
  controls.enabled = orbit;
  const target = tmpV.set(myX, 0.75, 0);
  if (orbit) {
    if (lastCam !== 'orbit') { controls.target.copy(target); }
    controls.target.lerp(target, Math.min(1, dt * 4));
    userOrbit = Math.max(0, userOrbit - dt); controls.autoRotate = userOrbit <= 0;
    controls.update();
    camLook.copy(controls.target);
  } else {
    const B = me.B, kmh = V.v;
    if (mode === 'chase') { camPos.set(myX, 1.75 + kmh * 0.0018, me.B.L / 2 + 4.2 + kmh * 0.008); camLook.set(myX, 0.9, -4); }
    else if (mode === 'side') { camPos.set(myX - 5.1, 1.0, 0.6); camLook.set(myX, 0.7, 0); }
    else if (mode === 'front') { camPos.set(myX + 1.4, 0.55, -B.L / 2 - 4.8); camLook.set(myX, 0.75, 0); }
    else if (mode === 'cockpit') { const c = B.cab; camPos.set(myX - me.W * 0.2, c[0][1] + 0.34, me.Z(c[3][0] - 0.95)); camLook.set(myX - me.W * 0.2, c[0][1] + 0.2, -40); }
    else if (mode === 'tv') { camPos.set(-8.5, 2.6, -10); camLook.set(0, 1.1, -1); }
    else if (mode === 'tv2') { camPos.set(-1.2, 0.9, -16 + raceT * 2); camLook.set(myX * 0.5, 0.8, 0); }
    const snap = lastCam !== mode && (mode === 'cockpit' || lastCam === 'cockpit' || mode === 'tv' || mode === 'front' || lastCam === 'orbit');
    const k = snap ? 1 : Math.min(1, dt * (mode === 'chase' ? 5 : 3));
    camera.position.lerp(camPos, k);
  }
  lastCam = mode;
  // shake & fov
  const shake = 0.014 * Math.pow(V.v / 260, 2) + V.shake * 0.06 + (V.cutting ? 0.008 : 0) + V.slip * 0.012 + (mode === 'cockpit' ? idleShake * 2 : 0);
  if (!orbit) { camera.lookAt(camLook); camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake; }
  const fov = (mode === 'cockpit' ? 62 : 50) + Math.min(14, V.v * 0.05) + (nos ? 5 : 0);
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = lerp(camera.fov, fov, Math.min(1, dt * 3)); camera.updateProjectionMatrix(); }
  // shadow follows the car
  sun.target.position.set(myX, 0, 0); sun.position.set(myX - 14, 30, 12);
  // render
  if ((S.quality || 'high') === 'high') composer.render(); else renderer.render(scene, camera);
}
stage.classList.add('ready');
requestAnimationFrame(frame);
