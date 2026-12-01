'use strict';
/* EL COMPANY physical engine sound model.
   Every cylinder fires at its real crank angle (true firing order per layout). Each firing creates an
   exhaust blowdown pulse that travels down its own header (unequal lengths) into a per-bank collector,
   then a waveguide exhaust pipe with open-end reflections (pipe resonances), a muffler, and is radiated.
   Plus intake roar, valvetrain ticks, cycle-to-cycle combustion variation (cam lope), overrun pops,
   fuel-cut limiter and a starter motor. Runs inside an AudioWorklet (or a ScriptProcessor fallback). */
class EngineDSP {
  constructor(sr) {
    this.sr = sr;
    this.N = 16384; this.M = this.N - 1;
    this.bank = [new Float32Array(this.N), new Float32Array(this.N)];
    this.mech = new Float32Array(this.N);
    this.w = 0;
    this.pipe = [new Float32Array(4096), new Float32Array(4096)];
    this.cham = [new Float32Array(4096), new Float32Array(4096)];
    this.pw = 0;
    this.st = [this.mkState(), this.mkState()];
    this.seed = 0x9e3779b9;
    this.theta = 0; this.rpm = 0; this.rpmT = 0; this.thr = 0; this.thrT = 0;
    this.on = false; this.crank = false; this.cut = false; this.bangs = 1; this.ecu = false; this.antilag = false;
    this.amp = 0; this.vol = 0.8; this.redline = 7000; this.idle = 800;
    this.env = 0; this.sv = { low: 0, band: 0 }; this.sv2 = { low: 0, band: 0 }; this.stPh = 0; this.lastPop = 0; this.t = 0;
    this.onPop = null;
    // normalized pulse envelope table: fast rise, exponential blowdown decay
    this.ENV = new Float32Array(2048);
    for (let i = 0; i < 2048; i++) { const u = i / 2048; this.ENV[i] = u < 0.035 ? u / 0.035 : Math.exp(-(u - 0.035) * 6.5) * (1 - u * 0.25); }
    this.configure({ layout: 'V8' });
  }
  mkState() { return { lp: 0, c: 0, m1: 0, m2: 0, prev: 0, hp: 0, dc: 0 }; }
  rnd() { let x = this.seed; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; this.seed = x >>> 0; return this.seed / 4294967296; }

  static layout(name) {
    // [crank angle (deg in 720 cycle), bank] in firing order
    const even = (order, banks) => order.map((c, i) => [i * 720 / order.length, banks(c)]);
    switch (name) {
      case 'Inline-4': return { evs: even([1, 3, 4, 2], () => 0), single: true };
      case 'Inline-6': return { evs: even([1, 5, 3, 6, 2, 4], c => c <= 3 ? 0 : 1) };
      case 'V6': return { evs: even([1, 2, 3, 4, 5, 6], c => (c + 1) % 2) };
      case 'Flat-6': return { evs: even([1, 6, 2, 4, 3, 5], c => c <= 3 ? 0 : 1) };
      case 'V10': return { evs: even([1, 6, 5, 10, 2, 7, 3, 8, 4, 9], c => c <= 5 ? 0 : 1) };
      case 'V12': return { evs: even([1, 7, 5, 11, 3, 9, 6, 12, 2, 8, 4, 10], c => c <= 6 ? 0 : 1) };
      case 'V8-flat': return { evs: even([1, 5, 3, 7, 4, 8, 2, 6], c => c <= 4 ? 0 : 1) };
      default: return { evs: even([1, 8, 4, 3, 6, 5, 7, 2], c => c % 2 ? 0 : 1) }; // cross-plane V8: uneven bank pulses = burble
    }
  }
  configure(c) {
    const L = EngineDSP.layout(c.layout || 'V8');
    const ms = x => Math.round(x * this.sr / 1000);
    this.evs = L.evs; this.single = !!L.single; this.n = this.evs.length;
    const hb = c.hdr || 1.8, hv = c.hdrVar === undefined ? 0.3 : c.hdrVar;
    // deterministic per-car header lengths so each car always sounds the same
    let s = 1234 + Math.round(hb * 1000); const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    this.hdr = this.evs.map(() => ms(hb + (r() - 0.5) * 2 * hv));
    this.pipeLen = [ms((c.pipe || [3.6, 3.9])[0]), ms((c.pipe || [3.6, 3.9])[1] || (c.pipe || [3.6])[0] * 1.07)];
    this.chamLen = [ms((c.pipe || [3.6])[0] * 0.37), ms(((c.pipe || [3.6, 3.9])[1] || 3.9) * 0.41)];
    this.refl = c.refl === undefined ? -0.6 : c.refl;
    this.muff = c.muff || 1200; this.open = c.open === undefined ? 0.3 : c.open;
    this.rasp = c.rasp === undefined ? 0.25 : c.rasp; this.lump = c.lump === undefined ? 0.08 : c.lump;
    this.body = c.body === undefined ? 1 : c.body; this.intake = c.intake === undefined ? 0.5 : c.intake;
    this.gain = c.gain || 1;
    if (c.redline) this.redline = c.redline; if (c.idle) this.idle = c.idle;
    this.next = 0; this.ang = 0; this.base = 0; this.nextAt = this.evs[0][0];
  }
  msg(d) {
    if (d.cfg) this.configure(d.cfg);
    if (d.p) {
      const p = d.p; this.rpmT = p.rpm; this.thrT = p.thr; this.on = p.on; this.crank = p.crank; this.cut = p.cut;
      this.bangs = p.bangs; this.ecu = p.ecu; this.antilag = p.antilag; this.vol = p.vol; this.redline = p.redline; this.idle = p.idle;
    }
    if (d.pop) this.pop(Math.random() < 0.5 ? 0 : 1, d.pop);
  }
  /* write one exhaust blowdown pulse for a firing event */
  fire(ev) {
    const sr = this.sr, rpm = Math.max(60, this.rpm), x = rpm / this.redline, thr = this.thr;
    let s;
    const overrun = thr < 0.08 && rpm > this.idle * 1.45;
    if (!this.on) s = 0.05 * (rpm / 400);                       // spinning down: compression only
    else if (this.crank) s = this.rnd() < 0.25 ? 0.45 : 0.08;      // starter: occasional catches
    else if (this.cut) {                                          // limiter fuel cut
      s = 0.03;
      if (this.ecu && this.rnd() < 0.18) this.pop(ev[1], 0.9);
    } else if (overrun) {
      s = 0.07 + 0.05 * this.rnd();
      const pp = this.bangs * 0.02 * Math.min(1, rpm / this.idle - 1.4);
      if (this.rnd() < pp) this.pop(ev[1], 0.5 + this.rnd() * 0.7);
    } else {
      s = 0.26 + 0.74 * Math.pow(thr, 0.8);
      if (this.antilag && this.rnd() < 0.3) this.pop(ev[1], 1.1);
    }
    // cycle-to-cycle variation: big cams lope at idle, smooth out with revs
    const idleness = Math.max(0, 1 - (rpm - this.idle) / (this.idle * 1.5));
    const v = 0.05 + this.lump * (0.4 + 2.2 * idleness);
    s *= 1 + (this.rnd() - 0.5) * 2 * v;
    if (idleness > 0.3 && this.rnd() < this.lump * 0.06) s *= 0.35;   // lazy cylinder at idle
    // pulse length = exhaust valve open time (~230 crank degrees)
    const len = Math.min(2600, Math.max(24, Math.round(230 / 360 / (rpm / 60) * sr)));
    const B = this.bank[this.single ? 0 : ev[1]], M = this.M, E = this.ENV, k2 = 2048 / len;
    const crackL = 0.00032 * sr, crackA = (0.35 + this.open) * (0.5 + thr * 0.8) * (0.6 + 0.6 * x);
    let idx = (this.w + this.hdr[ev[2]]) & M, lp = 0;
    const rasp = this.rasp * (0.6 + 0.8 * x);
    for (let k = 0; k < len; k++) {
      const n = this.rnd() * 2 - 1; lp += (n - lp) * 0.45;
      const e = E[(k * k2) | 0];
      B[idx] += s * (e * (1 + rasp * lp) + (k < crackL * 6 ? crackA * Math.exp(-k / crackL) * (0.7 + 0.3 * n) : 0));
      idx = (idx + 1) & M;
    }
    // valvetrain tick
    let mi = (this.w + 3) & M;
    for (let k = 0; k < 28; k++) { this.mech[mi] += (this.rnd() * 2 - 1) * 0.05 * (1 - k / 28); mi = (mi + 1) & M; }
  }
  /* afterfire in the exhaust: a loud, dark burst */
  pop(b, strength) {
    if (this.t - this.lastPop < 0.03) return; this.lastPop = this.t;
    const B = this.bank[this.single ? 0 : b], M = this.M, len = Math.round(this.sr * (0.025 + this.rnd() * 0.035));
    let idx = (this.w + Math.round(this.sr * 0.002)) & M, lp = 0;
    const a = 2.6 * strength;
    for (let k = 0; k < len; k++) { lp += ((this.rnd() * 2 - 1) - lp) * 0.32; B[idx] += a * lp * Math.exp(-k / (len * 0.28)) * (k < 8 ? k / 8 : 1); idx = (idx + 1) & M; }
    if (this.onPop) this.onPop(strength);
  }
  render(L, R) {
    const n = L.length, sr = this.sr, M = this.M, PM = 4095;
    const evs = this.evs, ne = this.n;
    for (let i = 0; i < n; i++) {
      this.t += 1 / sr;
      this.rpm += (this.rpmT - this.rpm) * 0.0016;
      this.thr += (this.thrT - this.thr) * 0.004;
      const rpm = this.rpm, x = rpm / this.redline;
      // crank rotation & firing events
      if (rpm > 20) {
        this.ang += rpm * 6 / sr;                         // crank degrees per sample
        let guard = 0;
        while (this.ang >= this.nextAt && guard++ < ne) {
          this.fire([evs[this.next][0], evs[this.next][1], this.next]);
          this.next++;
          if (this.next >= ne) { this.next = 0; this.base += 720; }
          this.nextAt = this.base + evs[this.next][0];
        }
        if (this.ang > 72000) { this.ang -= 72000; this.base -= 72000; this.nextAt -= 72000; }
      }
      // amplitude envelope (engine on, or spinning down)
      const ampT = this.on || rpm > 120 ? 1 : 0;
      this.amp += (ampT - this.amp) * 0.0008;
      // exhaust system per bank
      const muffFc = this.muff * (0.55 + 0.45 * this.thr) * (1 + 0.5 * x);
      const ma = 1 - Math.exp(-2 * Math.PI * Math.min(muffFc, sr * 0.45) / sr);
      let out0 = 0, out1 = 0, sum = 0;
      for (let b = 0; b < 2; b++) {
        const st = this.st[b];
        const xin = this.bank[b][this.w]; this.bank[b][this.w] = 0;
        sum += Math.abs(xin);
        // waveguide pipe: delayed reflection from the open end, low-passed and inverted
        const P = this.pipe[b], dl = P[(this.pw - this.pipeLen[b]) & PM];
        st.lp += (dl - st.lp) * 0.38;
        let y = xin + this.refl * st.lp;
        P[this.pw] = y;
        // muffler chamber (short comb, softer)
        const C = this.cham[b], dc = C[(this.pw - this.chamLen[b]) & PM];
        st.c += (dc - st.c) * 0.3;
        const yc = y + 0.35 * st.c; C[this.pw] = y;
        // muffler low-pass (2 poles); open exhaust lets more of the raw crack through
        st.m1 += ma * (yc - st.m1); st.m2 += ma * (st.m1 - st.m2);
        const o = st.m2 * this.body + (yc - st.m2) * this.open;
        // radiation from the tailpipe ~ derivative, plus DC blocking
        const hp = o - st.prev + 0.996 * st.hp; st.prev = o; st.hp = hp;
        const r = hp * 0.75 + st.m2 * 0.25 * this.body;
        st.dc += (r - st.dc) * 0.0005;
        if (b === 0) out0 = r - st.dc; else out1 = r - st.dc;
      }
      if (this.single) out1 = out0;
      // intake roar: band-passed noise breathing with the pulses
      this.env += (sum - this.env) * 0.01;
      const sv = this.sv, fc = Math.min(0.9, 2 * Math.sin(Math.PI * (180 + rpm * 0.11) / sr));
      const nIn = (this.rnd() * 2 - 1) * (0.25 + Math.min(2, this.env * 3));
      sv.low += fc * sv.band; const hi = nIn - sv.low - 0.7 * sv.band; sv.band += fc * hi;
      const intake = sv.band * this.intake * (0.04 + 0.5 * this.thr) * (0.25 + x);
      // valvetrain
      const m = this.mech[this.w]; this.mech[this.w] = 0;
      const sv2 = this.sv2, f2 = 0.55; sv2.low += f2 * sv2.band; const h2 = m - sv2.low - 0.5 * sv2.band; sv2.band += f2 * h2;
      const mech = h2 * (0.4 + 0.6 * x) * (this.on ? 1 : 0.3);
      // starter motor
      let starter = 0;
      if (this.crank) { this.stPh += (95 + rpm * 0.4) / sr; starter = Math.tanh(Math.sin(this.stPh * 2 * Math.PI) * 3) * 0.05 + (this.rnd() - 0.5) * 0.02; }
      let l = (out0 * 0.78 + out1 * 0.34) * this.gain + intake + mech + starter;
      let rr = (out1 * 0.78 + out0 * 0.34) * this.gain + intake + mech + starter;
      const g = this.amp * this.vol * 0.55;
      l *= g; rr *= g;
      // soft saturation
      L[i] = l / (1 + Math.abs(l) * 0.6); R[i] = rr / (1 + Math.abs(rr) * 0.6);
      this.w = (this.w + 1) & M; this.pw = (this.pw + 1) & PM;
    }
  }
}

if (typeof registerProcessor === 'function') {
  class EngineProc extends AudioWorkletProcessor {
    constructor() {
      super();
      this.d = new EngineDSP(sampleRate);
      this.port.onmessage = e => this.d.msg(e.data);
      this.d.onPop = s => this.port.postMessage({ pop: s });
    }
    process(_, outputs) {
      const o = outputs[0]; if (!o || !o[0]) return true;
      this.d.render(o[0], o[1] || o[0]);
      return true;
    }
  }
  registerProcessor('elc-engine', EngineProc);
} else if (typeof window !== 'undefined') {
  window.EngineDSP = EngineDSP;
} else if (typeof module !== 'undefined') {
  module.exports = EngineDSP;
}
