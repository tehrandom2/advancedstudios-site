// Listening. Pure code, no browser: the same class runs in the AudioWorklet or on a file.
// Feed it mono samples; every 10 ms it emits one feature frame.
class Biquad {
  constructor(type, f, sr, q = 0.7071) {
    const w = 2 * Math.PI * f / sr, c = Math.cos(w), a = Math.sin(w) / (2 * q), n = 1 + a;
    if (type === 'lp') { this.b0 = (1 - c) / 2 / n; this.b1 = (1 - c) / n; this.b2 = this.b0; }
    else { this.b0 = (1 + c) / 2 / n; this.b1 = -(1 + c) / n; this.b2 = this.b0; }
    this.a1 = -2 * c / n; this.a2 = (1 - a) / n; this.z1 = 0; this.z2 = 0;
  }
  run(x) {
    const y = this.b0 * x + this.z1;
    this.z1 = this.b1 * x - this.a1 * y + this.z2; this.z2 = this.b2 * x - this.a2 * y;
    return y;
  }
}

export class Dsp {
  constructor(sr) {
    this.hop = Math.round(sr / 100); this.n = 0;
    this.l1 = new Biquad('lp', 115, sr); this.l2 = new Biquad('lp', 115, sr);
    this.m1 = new Biquad('hp', 250, sr); this.m2 = new Biquad('lp', 2500, sr);
    this.h1 = new Biquad('hp', 5500, sr);
    this.eL = this.eM = this.eH = this.eA = 0;
    this.t = 0;                       // seconds of audio heard
    this.hist = new Float32Array(64); // low band amplitude, last 640 ms
    this.hi = 0; this.last = -1;
    this.peakL = 1e-4; this.avgL = 0; this.avgH = 0;
  }
  // returns a feature frame each time a hop completes, through cb(frame)
  push(x, cb) {
    for (let i = 0; i < x.length; i++) {
      const s = x[i], l = this.l2.run(this.l1.run(s)), m = this.m2.run(this.m1.run(s)), h = this.h1.run(s);
      this.eL += l * l; this.eM += m * m; this.eH += h * h; this.eA += s * s;
      if (++this.n === this.hop) { cb(this.frame()); this.n = 0; this.eL = this.eM = this.eH = this.eA = 0; }
    }
  }
  frame() {
    const q = v => Math.sqrt(v / this.hop);
    const low = q(this.eL), mid = q(this.eM), high = q(this.eH), all = q(this.eA);
    this.t += 0.01;
    const H = this.hist;
    // mean of the low band 60..300 ms ago: what the hit has to stand out from
    let base = 0; for (let k = 6; k < 30; k++) base += H[(this.hi - k + 64) & 63]; base /= 24;
    H[this.hi] = low; this.hi = (this.hi + 1) & 63;
    this.peakL = Math.max(this.peakL * 0.9985, low, 1e-4);   // ~7 s memory of how big a hit is here
    let kick = 0;
    if (this.t - this.last > 0.17 && low > 0.004 && low > 1.45 * base && low > 0.42 * this.peakL && low > H[(this.hi - 2 + 64) & 63]) {
      kick = Math.min(1, low / this.peakL) * Math.min(1, (low / (base + 1e-5) - 1) * 0.8); this.last = this.t;
    }
    this.avgH += (high - this.avgH) * 0.08;
    const hat = high > 1.8 * this.avgH && high > 0.003 ? 1 : 0;
    return { t: this.t, low, mid, high, all, kick, hat };
  }
}
