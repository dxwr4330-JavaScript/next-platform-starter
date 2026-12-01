const CACHE = 'elc-v3.1-3d';
const FILES = ["index.html", "style.css", "engine-dsp.js", "audio.js", "app.js", "garage.js", "modes.js", "scene.js", "manifest.webmanifest", "icon-192.png", "icon-512.png", "vendor/three.module.min.js", "vendor/jsm/postprocessing/EffectComposer.js", "vendor/jsm/postprocessing/MaskPass.js", "vendor/jsm/postprocessing/OutputPass.js", "vendor/jsm/postprocessing/Pass.js", "vendor/jsm/postprocessing/RenderPass.js", "vendor/jsm/postprocessing/ShaderPass.js", "vendor/jsm/postprocessing/UnrealBloomPass.js", "vendor/jsm/controls/OrbitControls.js", "vendor/jsm/environments/RoomEnvironment.js", "vendor/jsm/shaders/CopyShader.js", "vendor/jsm/shaders/LuminosityHighPassShader.js", "vendor/jsm/shaders/OutputShader.js"];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res; })
    .catch(() => caches.match(e.request).then(hit => hit || caches.match('index.html'))));
});
