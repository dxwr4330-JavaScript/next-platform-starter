---
name: elcompany
description: Work on EL COMPANY Engine Lab, the 3D engine-sound simulator PWA in public/elcompany (Three.js scene, physical engine sound AudioWorklet, drag strip, dyno, garage upgrades, records). Use when changing its cars, sounds, 3D scene, upgrades, modes, UI or translations, or when testing or packaging it.
---

# EL COMPANY Engine Lab

Static PWA, no build step. Served by Next.js from `public/elcompany/` (`/elcompany` redirects to `/elcompany/index.html`).

## Files (load order)
- `engine-dsp.js`: physical engine sound (`EngineDSP`): firing order per layout, header/pipe waveguides, muffler, intake, pops. Registers the `elc-engine` AudioWorklet, and is also loaded as a plain script for the ScriptProcessor fallback.
- `audio.js`: Web Audio graph `A` (worklet node, turbo/SC/BOV/NOS/squeal/wind, reverb by venue, cockpit filter) and `soundCfg()` (per-car `snd` + tune/upgrades).
- `app.js`: settings `S` (localStorage key `elc4`; keep it so old saves carry over), i18n `TXT.en`/`TXT.ar`, `CARS` (with `hp`, `snd`), `profile()`/`applyUps()`, state `V`, `step(dt)` physics (slip, burnout), gauge, main loop.
- `garage.js`: points, `UPS` upgrades, shift LEDs, timer rewards.
- `modes.js`: Free / Drag / Dyno, AI rival, dyno curve, records, share card. Exposes `window.DRAG` and `window.DYNO` for the 3D scene.
- `scene.js` (ES module, importmap → `vendor/`): Three.js world, lofted car builder `makeCar()`, smoke, flames, cameras. It reads the globals `V`, `S`, `CAR`, `RATIO` and `A`.
- `sw.js`: offline cache. **Bump `CACHE`** on every change and list any new files in `FILES`.

## Rules
- Every user-facing string needs `en` and `ar` (Gulf Arabic). Check the RTL layout.
- New car: add it to `CARS` with `hp`, `tops`, `tm`, `snd` (`hdr`, `hdrVar`, `pipe`, `refl`, `muff`, `open`, `rasp`, `lump`, …), `stock`/`tuned`, and a `body` that exists in `BODIES` in scene.js; add a factory color to `PAINT`.
- Sound changes: render offline first (load `engine-dsp.js` with `vm`, call `render(L, R)`), and check for NaN/clipping and the CPU cost (it is about 5% of realtime now).

## Test
```bash
cd public/elcompany && python3 -m http.server 8765
```
Use Playwright with `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader` and wait for `#stage.ready`. Drag: `[data-mode=drag]` → `#btnStage` → wait for `#tree [data-l=go].on` → `pointerdown` on `#btnRev`. Dyno: `#btnDyno` (SwiftShader runs at ~10 fps, so shorten `V.dyno.len` in tests). Check that no `pageerror` fired.
