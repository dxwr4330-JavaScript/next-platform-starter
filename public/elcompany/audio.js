'use strict';
/* EL COMPANY audio graph: physical engine model (engine-dsp.js) + turbo, supercharger, BOV, NOS,
   tyre squeal, wind, venue reverb and interior/exterior camera filtering. */
const A = {
  ctx: null, node: null, ready: false, interior: false, venue: 'strip',
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    // unlock iOS output inside the user gesture
    const sb = c.createBufferSource(); sb.buffer = c.createBuffer(1, 1, c.sampleRate); sb.connect(c.destination); sb.start();
    this.master = c.createGain(); this.master.gain.value = S.vol;
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.knee.value = 10; this.comp.ratio.value = 4; this.comp.attack.value = 0.004; this.comp.release.value = 0.18;
    this.master.connect(this.comp); this.comp.connect(c.destination);
    // engine bus: camera filter -> EQ -> dry + reverb
    this.bus = c.createGain(); this.bus.gain.value = 1.6;
    this.cam = c.createBiquadFilter(); this.cam.type = 'lowpass'; this.cam.frequency.value = 18000; this.cam.Q.value = 0.5;
    const pk = (f, g, q) => { const b = c.createBiquadFilter(); b.type = 'peaking'; b.frequency.value = f; b.gain.value = g; b.Q.value = q; return b; };
    this.eq1 = pk(110, 3, 0.9); this.eq2 = pk(2600, 2.5, 0.8);
    // gentle harmonic exciter so the low end still reads on phone / tablet speakers
    this.exc = c.createWaveShaper(); const n = 512, cv = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; cv[i] = Math.tanh(x * 2.2) / Math.tanh(2.2); }
    this.exc.curve = cv; this.excHp = c.createBiquadFilter(); this.excHp.type = 'bandpass'; this.excHp.frequency.value = 160; this.excHp.Q.value = 0.7;
    this.excG = c.createGain(); this.excG.gain.value = 0.35;
    this.bus.connect(this.cam); this.cam.connect(this.eq1); this.eq1.connect(this.eq2); this.eq2.connect(this.master);
    this.eq1.connect(this.excHp); this.excHp.connect(this.exc); this.exc.connect(this.excG); this.excG.connect(this.master);
    this.conv = c.createConvolver(); this.wet = c.createGain(); this.wet.gain.value = 0.22;
    this.eq2.connect(this.conv); this.conv.connect(this.wet); this.wet.connect(this.master);
    this.setVenue(this.venue, true);
    // shared noise
    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    const noise = () => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = Math.random(); s.start(0, Math.random() * 1.5); return s; };
    const chain = (src, ...nodes) => { let p = src; nodes.forEach(nd => { p.connect(nd); p = nd; }); return p; };
    const g0 = () => { const g = c.createGain(); g.gain.value = 0; return g; };
    // turbo: whistle + spool hiss
    this.whine = c.createOscillator(); this.whine.type = 'sine'; this.wg = g0(); chain(this.whine, this.wg, this.bus); this.whine.start();
    this.whine2 = c.createOscillator(); this.whine2.type = 'triangle'; this.wg2 = g0(); chain(this.whine2, this.wg2, this.bus); this.whine2.start();
    this.hbp = c.createBiquadFilter(); this.hbp.type = 'bandpass'; this.hbp.Q.value = 2.5; this.hg = g0(); chain(noise(), this.hbp, this.hg, this.bus);
    // NOS hiss
    this.nhp = c.createBiquadFilter(); this.nhp.type = 'highpass'; this.nhp.frequency.value = 3800; this.nosG = g0(); chain(noise(), this.nhp, this.nosG, this.master);
    // tyre squeal: narrow band noise with wobble
    this.sbp = c.createBiquadFilter(); this.sbp.type = 'bandpass'; this.sbp.frequency.value = 1500; this.sbp.Q.value = 7; this.sqG = g0();
    this.sqLfo = c.createOscillator(); this.sqLfo.frequency.value = 7; this.sqLg = c.createGain(); this.sqLg.gain.value = 160; this.sqLfo.connect(this.sqLg); this.sqLg.connect(this.sbp.frequency); this.sqLfo.start();
    chain(noise(), this.sbp, this.sqG, this.master);
    // wind / road
    this.wlp = c.createBiquadFilter(); this.wlp.type = 'lowpass'; this.wlp.frequency.value = 500; this.windG = g0(); chain(noise(), this.wlp, this.windG, this.master);
    if (c.state === 'suspended') c.resume();
    this.loadEngine();
  },
  async loadEngine() {
    const c = this.ctx;
    const onPop = s => { if (window.onPop) window.onPop(s); };
    try {
      if (!c.audioWorklet) throw new Error('no worklet');
      await c.audioWorklet.addModule('engine-dsp.js');
      this.node = new AudioWorkletNode(c, 'elc-engine', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
      this.port = this.node.port; this.port.onmessage = e => { if (e.data && e.data.pop) onPop(e.data.pop); };
    } catch (e) {
      // fallback: same DSP on the main thread
      const d = new EngineDSP(c.sampleRate); d.onPop = onPop;
      this.node = c.createScriptProcessor(1024, 0, 2);
      this.node.onaudioprocess = ev => d.render(ev.outputBuffer.getChannelData(0), ev.outputBuffer.getChannelData(1));
      this.port = { postMessage: m => d.msg(m) };
    }
    this.node.connect(this.bus); this.ready = true; this.configure();
  },
  configure() { if (this.ready) this.port.postMessage({ cfg: soundCfg() }); },
  setVenue(v, force) {
    if (!this.ctx || (v === this.venue && !force)) { this.venue = v; return; }
    this.venue = v;
    const c = this.ctx, garage = v === 'garage', secs = garage ? 0.9 : 1.6, ir = c.createBuffer(2, Math.round(c.sampleRate * secs), c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < d.length; i++) {
        const t = i / c.sampleRate;
        // garage: dense, bright early reflections; strip: sparse slap-back off the stands and walls
        const dens = garage ? 1 : (Math.random() < 0.08 ? 1 : 0.12);
        d[i] = (Math.random() * 2 - 1) * dens * Math.pow(1 - i / d.length, garage ? 2.2 : 3.2);
        if (!garage && Math.abs(t - 0.09 - ch * 0.013) < 0.002) d[i] += (Math.random() - 0.5) * 1.6;
      }
    }
    this.conv.buffer = ir; this.wet.gain.value = garage ? 0.3 : 0.16;
  },
  setInterior(on) {
    this.interior = on; if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.cam.frequency.setTargetAtTime(on ? 2300 : 18000, t, 0.08);
    this.eq1.gain.setTargetAtTime(on ? 7 : 3, t, 0.08);
  },
  update(rpm, thr, on, boost, cutting) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, x = rpm / S.redline;
    this.master.gain.setTargetAtTime(S.vol, t, 0.05);
    if (this.ready) this.port.postMessage({ p: { rpm, thr, on, crank: V.cranking > 0, cut: cutting, bangs: S.bangs ? (CAR.p.bang || 0.3) : 0,
      ecu: !!CAR.p.ecu, antilag: !!(S.turbo && V.rev && V.brk && CAR.p.ecu && V.gear === 0), vol: 1, redline: S.redline, idle: IDLE } });
    // turbo whistle & spool, supercharger whine
    const tb = on && S.turbo ? boost : 0;
    this.wg.gain.setTargetAtTime(on ? (S.turbo ? tb * 0.022 : CAR.p.charger ? (0.012 + 0.03 * thr) * (0.4 + x) : 0) : 0, t, 0.05);
    this.whine.frequency.setTargetAtTime(CAR.p.charger ? 700 + rpm * 0.85 : 1800 + boost * 5200 + x * 900, t, 0.05);
    this.wg2.gain.setTargetAtTime(on && CAR.p.charger ? (0.006 + 0.016 * thr) * (0.4 + x) : 0, t, 0.05);
    this.whine2.frequency.setTargetAtTime(CAR.p.charger ? 1400 + rpm * 1.7 : 2000, t, 0.05);
    this.hg.gain.setTargetAtTime(tb * 0.05 * thr, t, 0.06); this.hbp.frequency.setTargetAtTime(2500 + boost * 3500, t, 0.06);
    this.nosG.gain.setTargetAtTime(on && V.nosOn ? 0.13 : 0, t, 0.04);
    const slip = clamp(V.slip || 0, 0, 1);
    this.sqG.gain.setTargetAtTime(slip * 0.11, t, 0.05); this.sbp.frequency.setTargetAtTime(1250 + slip * 500, t, 0.1);
    const w = clamp(V.v / 280, 0, 1);
    this.windG.gain.setTargetAtTime(w * w * (this.interior ? 0.1 : 0.22), t, 0.2); this.wlp.frequency.setTargetAtTime(350 + w * 1200, t, 0.2);
  },
  burst(kind) {
    if (!this.ctx) return;
    if (kind === 'bang') { if (this.ready) this.port.postMessage({ pop: 0.9 }); return; }
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(), g = c.createGain();
    const flut = kind === 'flutter', sharp = kind === 'sharp' || kind === 'ebov';
    f.type = 'bandpass'; f.Q.value = 0.9; f.frequency.setValueAtTime(sharp ? 4200 : 2600, t); f.frequency.exponentialRampToValueAtTime(sharp ? 1800 : 1200, t + 0.35);
    const dur = sharp ? 0.24 : 0.42;
    if (flut) { for (let i = 0; i < 5; i++) { g.gain.setValueAtTime(0.42, t + i * 0.075); g.gain.exponentialRampToValueAtTime(0.02, t + i * 0.075 + 0.06); } }
    else { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dur); }
    src.connect(f); f.connect(g); g.connect(this.bus); src.start(t, Math.random(), flut ? 0.5 : dur + 0.05);
    if (kind === 'ebov') setTimeout(() => this.burst('sharp'), 110);
  },
  beep(freq, dur) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = 'square'; o.frequency.value = freq; g.gain.setValueAtTime(0.1, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
};
/* per-car exhaust character, adjusted by tune and upgrades */
function soundCfg() {
  const s = Object.assign({ hdr: 1.8, hdrVar: 0.3, pipe: [3.6, 3.9], refl: -0.6, muff: 1200, open: 0.3, rasp: 0.25, lump: 0.08, intake: 0.5, gain: 1 }, CAR.snd || {});
  s.pipe = s.pipe.slice();
  const u = ups(CAR.id);
  if (CAR.isTuned && CAR.tunable) { s.muff *= 1.3; s.open += 0.12; s.rasp += 0.08; s.lump += 0.03; s.gain *= 1.12; }
  if (u.includes('exh')) { s.muff *= 1.55; s.open += 0.18; s.refl *= 1.08; s.gain *= 1.22; s.pipe = s.pipe.map(p => p * 0.8); }
  if (u.includes('head')) { s.lump += 0.07; s.rasp += 0.05; s.intake += 0.2; }
  if (CAR.p.turbo && !CAR.snd?.turboOpen) { s.open *= 0.82; s.muff *= 0.9; }
  s.open = Math.min(0.92, s.open); s.refl = Math.max(-0.85, s.refl);
  s.layout = CAR.snd?.layout || CAR.layout; s.redline = S.redline; s.idle = IDLE;
  return s;
}
