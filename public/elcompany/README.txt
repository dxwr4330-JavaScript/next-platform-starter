EL COMPANY ENGINE LAB — V3 (3D)
Standalone engine simulator PWA. No backend, no external server, works offline. Saves stay on the device.

3D (Three.js, bundled in vendor/)
- Night drag strip: stadium lights, grandstands, walls, start arch, working 3D Christmas tree,
  60 ft / 330 ft / 1/8 boards, finish gantry. The world scrolls under the car at real speed.
- Dyno cell: rollers, cooling fan, neon, and a big screen showing the live dyno curve.
- Smooth lofted car bodies per type (SUV, pickup, coupe, supercar) with clearcoat paint,
  glass, alloy wheels, brakes, headlights (real beams), brake lights, underglow.
- Exhaust flames on every pop, blue flames on NOS, tyre smoke on launches and burnouts,
  suspension squat/dive, engine shake at idle, torque roll when revving in neutral.
- Cameras (🎥 button): Auto, Chase, Side, Front, Cockpit, Orbit (drag to look around).
- Bloom + shadows on "High" graphics; "Battery saver" turns them off.

REALISTIC SOUND (engine-dsp.js, AudioWorklet)
- Physical model, not oscillators: every cylinder fires at its real crank angle in the real
  firing order (cross-plane V8 burble, V10, V12, flat-6, inline-6, V6, inline-4).
- Exhaust pulses travel through unequal-length headers into per-bank collectors, a waveguide
  exhaust pipe with open-end reflections, muffler chamber and muffler, then radiate in stereo
  (left/right bank).
- Intake roar, valvetrain ticks, starter motor, cam lope at idle, fuel-cut limiter, overrun
  crackle and pops, anti-lag. Each car has its own exhaust character; tune and Race exhaust
  change the sound.
- Turbo whistle and spool, supercharger whine, BOV, NOS hiss, tyre squeal, wind.
- Garage-style reverb in the dyno, slap-back on the strip, muffled cabin sound in Cockpit cam.

GAMEPLAY (from V3)
- Free rev / Drag strip vs AI rival / Dyno. Records, share cards, 100–200 timer, distance.
- Burnout: hold Brake + Rev in gear.
- 14 cars, 9 garage upgrades (incl. Nitrous, Sequential gearbox, Drag radials).
- English / Arabic. Existing saves carry over.

KEYS
Space/↑ rev · ↓/B brake · →/E gear up · ←/Q gear down · N or Left Shift NOS · Enter engine

RUN
Serve the folder over HTTPS or localhost (e.g. `python3 -m http.server`) and open index.html.
(Opening the file directly from disk will not load 3D or the sound engine.)
On iPad Safari: Share › Add to Home Screen. Audio starts after you tap Start engine.
In this repo it is served by Next.js from public/elcompany at /elcompany.
