// The evening's plot. Takes 10 ms feature frames, knows nothing about the song beforehand,
// and says where we are: waiting, solid picture, softening, burst, flood, drain.
const dB = v => 20 * Math.log10(v + 1e-6);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const N = 1024;                               // 10 s of history

export class Director {
  constructor() { this.temper = 0.5; this.reset(); }

  reset() {
    this.phase = 'wait';                      // wait > solid > flood > drain > wait
    this.i = 0; this.L = new Float32Array(N); this.A = new Float32Array(N); this.K = [];
    this.music = 0;                           // seconds of music since it began
    this.quiet = 0; this.loud = 0;
    this.pMean = 0; this.pend = -1;
    this.fast = 0; this.slow = 0; this.ref = 0.02; this.refT = 0;
    this.mAvg = this.hAvg = this.mFlux = 1e-5; this.mPrev = [0, 0];
    this.bass = 0; this.bassSlow = 1e-4;
    this.soft = 0; this.calm = 0; this.energy = 0.4; this.kickRate = 0;
    this.sinceBurst = 0; this.sinceDrain = 0; this.power = 0; this.lift = 0; this.best = -99;
    this.events = [];                         // {type:'kick'|'burst'|'surge'|'drain'|'start', power}
    this.hats = 0; this.lowFast = 0; this.lowTop = 1e-6;
  }

  heard(f) {                                  // is there music at all
    const on = f.all > 0.0022;
    if (on) { this.loud += 0.01; if (this.loud > 0.12) this.quiet = 0; } else { this.quiet += 0.01; this.loud = 0; }
  }

  // how much bigger is this hit than everything in the last ten seconds
  liftNow() {
    const n = Math.min(this.i, N - 1), at = (B, k) => B[(this.i - 1 - k + N * 4) % N];
    if (n < 700) return -99;
    let pk = 0, pa = 0; for (let k = 0; k < 6; k++) { pk = Math.max(pk, at(this.L, k)); pa = Math.max(pa, at(this.A, k)); }
    const P = [], Q = [];
    for (let k = 90; k + 12 < Math.min(n, 950); k += 12) {
      let m = 0, a = 0; for (let j = 0; j < 12; j++) { m = Math.max(m, at(this.L, k + j)); a = Math.max(a, at(this.A, k + j)); }
      P.push(m); Q.push(a);
    }
    P.sort((a, b) => a - b); Q.sort((a, b) => a - b);
    const q = S => S[Math.floor(S.length * 0.86)];
    let r = 0, o = 0, rn = 0, on = 0;
    for (let k = 0; k < Math.min(n, 950); k++) { const v = at(this.L, k) ** 2; if (k < 130) { r += v; rn++; } else { o += v; on++; } }
    const rise = dB(Math.sqrt(r / rn)) - dB(Math.sqrt(o / on));
    // a bass that returns out of a second of no bass at all is a drop by definition
    let h = 0; for (let k = 16; k < 116; k++) h += at(this.L, k) ** 2; const gap = 2.2 * ss(0.12, 0.04, Math.sqrt(h / 100) / (pk + 1e-6));
    return gap + (dB(pk) - dB(q(P))) + 0.9 * Math.max(-2, rise) + 0.5 * (dB(pa) - dB(q(Q)));
  }

  // What a lift must score to break the screen. High early (nothing bursts in the first bars),
  // sinking with patience, so a song without a drop gets its flood on an ordinary strong beat.
  bar() { const m = this.music; return m < 22 ? 99 : m < 40 ? 11 - (m - 22) * 0.2 : m < 82 ? 7.4 - (m - 40) * 0.155 : -99; }

  push(f) {
    this.heard(f);
    const ev = this.events;
    if (this.phase === 'wait') {
      if (this.loud > 0.25) { const t = this.temper; this.reset(); this.temper = t; this.phase = 'solid'; this.events.push({ type: 'start' }); return; }
      else return;
    }
    this.music += 0.01;
    this.L[this.i % N] = f.low; this.A[this.i % N] = f.all; this.i++;

    // loudness against the song's own loudness, whatever the volume slider says
    const p = f.all * f.all;
    this.fast += (p - this.fast) * 0.012; this.slow += (p - this.slow) * 0.0025;
    const rms = Math.sqrt(this.slow);
    this.ref = Math.max(this.ref * 0.99997, rms, 0.004);
    const rel = dB(Math.sqrt(this.fast)) - dB(this.ref);          // 0 = as loud as it gets
    this.energy += (ss(-13, 0.5, rel) - this.energy) * 0.012;

    // temper: 0 = tender, 1 = fierce. Chopped mids and bright tops are fierce; long tones are not.
    this.mAvg += (f.mid - this.mAvg) * 0.0012; this.hAvg += (f.high - this.hAvg) * 0.0012;
    this.mFlux += (Math.max(0, f.mid - this.mPrev[1]) - this.mFlux) * 0.0012; this.mPrev = [f.mid, this.mPrev[0]];
    if (this.music > 6) {
      const fl = this.mFlux / this.mAvg * 10, br = dB(this.hAvg) - dB(this.mAvg);
      const t = 0.7 * ss(0.75, 2.1, fl) + 0.3 * ss(-19, -7, br);
      this.temper += (t - this.temper) * (this.music < 30 ? 0.0015 : 0.0004);
    }
    // bass as a smooth pressure, for the chandelier
    this.bassSlow = Math.max(this.bassSlow * 0.9997, f.low);
    this.bass += (f.low / this.bassSlow - this.bass) * (f.low / this.bassSlow > this.bass ? 0.35 : 0.05);
    this.hats = Math.max(this.hats * 0.93, f.hat);
    this.kickRate += ((f.kick ? 100 : 0) - this.kickRate) * 0.002;

    // quiet passage: well under the song's own level, or the beat has gone
    this.lowFast += (f.low * f.low - this.lowFast) * 0.006;
    this.lowTop = Math.max(this.lowTop * 0.9998, this.lowFast);     // the bass of the last half minute
    const drop = dB(Math.sqrt(this.lowFast)) - dB(Math.sqrt(this.lowTop));
    const hush = Math.max(ss(-4.5, -9, rel), ss(-2.2, -4.6, drop), this.music > 20 ? 0.8 * ss(0.8, 0.25, this.kickRate) : 0);
    this.calm += (hush - this.calm) * (hush > this.calm ? 0.0045 : 0.02);

    if (f.kick) { ev.push({ type: 'kick', power: f.kick }); this.pend = 3; }
    if (this.pend >= 0 && this.pend-- === 0) {
      const s = this.lift = this.liftNow();
      if (this.phase === 'solid') {
        this.best = Math.max(this.best, s);
        if (s > this.bar()) {
          this.phase = 'flood'; this.sinceBurst = 0; this.soft = 1;
          this.power = clamp(0.25 + 0.5 * this.temper + 0.03 * clamp(s, 0, 14), 0.25, 1);
          ev.push({ type: 'burst', power: this.power, lift: s });
        }
      } else if (this.phase === 'flood' && this.sinceBurst > 9 && s > 5 && !(this.lastSurge < 9)) {
        this.lastSurge = 0; ev.push({ type: 'surge', power: clamp(s / 14) });
      }
    }
    this.lastSurge = (this.lastSurge ?? 99) + 0.01;

    if (this.phase === 'solid') {
      // the picture gives way with time, quicker while the music climbs
      const climb = clamp((Math.sqrt(this.fast) / (rms + 1e-5) - 1) * 3);
      const age = ss(8, 44, this.music);
      const want = clamp(age * 1.05 + 0.25 * climb * ss(12, 25, this.music) + 0.12 * this.hats * age);
      this.soft += (want - this.soft) * 0.01;
    }
    if (this.phase === 'flood') this.sinceBurst += 0.01;
    if (this.phase === 'drain') { this.sinceDrain += 0.01; }
    // the end: silence that is longer than any musical pause
    if (this.quiet > 2.4 && this.phase !== 'drain') this.end();
  }
  end() { if (this.phase === 'wait' || this.phase === 'drain') return; this.phase = 'drain'; this.sinceDrain = 0; this.events.push({ type: 'drain' }); }
  take() { const e = this.events; this.events = []; return e; }
}
