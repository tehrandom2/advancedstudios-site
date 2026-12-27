import * as THREE from '../vendor/three.module.js';
// Plaster ornament, modelled the way a plasterer would: strokes of clay pressed on a board. Heights become normals and cavities.
const N = 1024;
export const ORN = { scroll: 0, panel: 1, bands: 2, leaf: 3 };

class Board {
  constructor() { this.h = new Float32Array(N * N); }
  dab(x, y, w, ht, base = 0, wrapY = true) {                        // a rounded pellet
    const R = w * N, cx = x * N, cy = y * N, h = this.h;
    for (let j = Math.floor(cy - R); j <= cy + R; j++) { if (!wrapY && (j < 0 || j >= N)) continue;
      for (let i = Math.floor(cx - R); i <= cx + R; i++) {
        const d = ((i - cx) ** 2 + (j - cy) ** 2) / (R * R); if (d >= 1) continue;
        const v = base + ht * Math.sqrt(1 - d), k = (((j % N) + N) % N) * N + (((i % N) + N) % N); if (v > h[k]) h[k] = v; } }
  }
  stroke(P, ht, groove = 0) {                                        // P: [x, y, width]
    for (let s = 0; s + 1 < P.length; s++) { const [x0, y0, w0] = P[s], [x1, y1, w1] = P[s + 1], L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(L / Math.max(0.0012, Math.min(w0, w1) * 0.22)));
      for (let k = 0; k < n; k++) { const t = k / n, w = Math.max(0.0012, w0 + (w1 - w0) * t); this.dab(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, w, ht * (0.35 + 0.65 * Math.min(1, w / 0.025))); } }
    if (groove) for (let s = 0; s + 1 < P.length; s++) { const [x0, y0, w0] = P[s], [x1, y1, w1] = P[s + 1], n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * N);
      for (let k = 0; k < n; k++) { const t = k / n; this.cut(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, (w0 + (w1 - w0) * t) * 0.22, groove); } }
  }
  cut(x, y, w, d) { const R = Math.max(1, w * N), cx = x * N, cy = y * N; for (let j = Math.floor(cy - R); j <= cy + R; j++) for (let i = Math.floor(cx - R); i <= cx + R; i++) { const q = ((i - cx) ** 2 + (j - cy) ** 2) / (R * R); if (q < 1) { const k = (((j % N) + N) % N) * N + (((i % N) + N) % N); this.h[k] = Math.min(this.h[k], this.h[k] * (1 - d * (1 - q) * 0.25)); } } }
  leaf(x, y, a, len, w, curl = 0.8, ht = 0.5) {                     // one acanthus lobe, bending as it goes
    const P = []; for (let k = 0; k <= 9; k++) { const t = k / 9; P.push([x, y, w * Math.sin(Math.PI * Math.min(1, 0.18 + t * 0.82)) ** 0.8 + 0.001]); x += Math.cos(a) * len / 9; y += Math.sin(a) * len / 9; a += curl / 9 * (0.4 + 1.4 * t); }
    this.stroke(P, ht, 0.9);
  }
  acanthus(x, y, a, len, spread = 1, ht = 0.55) {                   // a whole leaf: midrib and paired lobes
    for (let k = 0; k < 5; k++) { const t = k / 5, px = x + Math.cos(a) * len * t, py = y + Math.sin(a) * len * t, l = len * (0.52 - 0.3 * t) * spread;
      for (const s of [-1, 1]) this.leaf(px, py, a + s * (1.05 - 0.35 * t), l, l * 0.17, -s * 0.9, ht); }
    this.leaf(x, y, a, len * 1.08, len * 0.1, 0.12, ht * 1.15);
  }
  spiral(cx, cy, r0, r1, a0, turns, w0, w1, ht, lobes = 0) {
    const P = [], n = Math.ceil(Math.abs(turns) * 40); for (let k = 0; k <= n; k++) { const t = k / n, r = r0 * Math.pow(r1 / r0, t), a = a0 + turns * 2 * Math.PI * t; P.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, w0 + (w1 - w0) * t]); }
    this.stroke(P, ht, 0.8);
    for (let k = 0; k < lobes; k++) { const t = k / lobes * 0.72, r = r0 * Math.pow(r1 / r0, t), a = a0 + turns * 2 * Math.PI * t, s = Math.sign(turns), l = r * 0.46;
      this.leaf(cx + Math.cos(a) * r, cy + Math.sin(a) * r, a + s * 0.95, l, l * 0.2, -s * -1.1, ht * 0.85); }
  }
  rosette(cx, cy, r, n = 8, ht = 0.6) { for (let k = 0; k < n; k++) { const a = k / n * 2 * Math.PI; this.dab(cx + Math.cos(a) * r * 0.6, cy + Math.sin(a) * r * 0.6, r * 0.36, ht); this.leaf(cx + Math.cos(a + .4) * r * .4, cy + Math.sin(a + .4) * r * .4, a + .4, r * .7, r * .13, 0, ht * .8); } this.dab(cx, cy, r * 0.32, ht * 1.35); }
  band(y0, y1, fn) { for (let j = Math.round(y0 * N); j < Math.round(y1 * N); j++) { const v = (j / N - y0) / (y1 - y0); for (let i = 0; i < N; i++) { const q = fn(i / N, v), k = j * N + i; if (q > this.h[k]) this.h[k] = q; } } }
}

function scroll() {                                                   // rinceau: a running vine, tile twice as long as high (u 0..1 = 2 units)
  const b = new Board(); const Y = y => y;
  b.stroke(Array.from({ length: 81 }, (_, k) => { const t = k / 80; return [t, 0.5 + 0.30 * Math.sin(2 * Math.PI * t), 0.020]; }), 0.5, 0.6);
  for (const [cx, s] of [[0.25, 1], [0.75, -1]]) {
    b.spiral(cx, 0.5 - s * 0.04, 0.215, 0.05, s > 0 ? -2.6 : 0.54, s * 1.55, 0.026, 0.012, 0.6, 13);
    b.rosette(cx, 0.5 - s * 0.04, 0.062, 7, 0.7);
    b.acanthus(cx - 0.13, 0.5 - s * 0.36, s * 0.35, 0.15, 1, 0.5); b.acanthus(cx + 0.13, 0.5 - s * 0.36, Math.PI - s * 0.35, 0.15, 1, 0.5);
    b.acanthus(cx, 0.5 + s * 0.42, s * -Math.PI / 2, 0.1, 1.1, 0.5);
  }
  for (const x of [0, 0.5]) for (const s of [-1, 1]) { b.acanthus(x, 0.5 + s * 0.12, s * Math.PI / 2, 0.24, 0.8, 0.5); b.dab(x + 0.035, 0.5 + s * 0.42, 0.016, 0.45); b.dab(x - 0.035, 0.5 + s * 0.42, 0.016, 0.45); }
  return b;
}
function panel() {                                                    // a symmetrical field: shell, C-scrolls, vase of leaves
  const b = new Board(), M = (f) => { f(1); f(-1); };
  M(s => { const X = x => 0.5 + s * x;
    const sp = (cx, cy, r0, r1, a0, t, w0, w1, h, l) => b.spiral(X(cx), cy, r0, r1, s > 0 ? a0 : Math.PI - a0, s * t, w0, w1, h, l);
    sp(0.17, 0.66, 0.13, 0.03, -1.9, 1.6, 0.022, 0.010, 0.62, 10);
    sp(0.27, 0.36, 0.17, 0.035, 2.2, -1.5, 0.024, 0.010, 0.62, 12);
    sp(0.10, 0.20, 0.09, 0.02, 1.0, 1.5, 0.016, 0.008, 0.5, 8);
    sp(0.37, 0.83, 0.11, 0.025, -2.4, 1.5, 0.018, 0.008, 0.52, 9);
    b.acanthus(X(0.05), 0.5, s > 0 ? 0.6 : Math.PI - 0.6, 0.17, 1, 0.55); b.acanthus(X(0.42), 0.56, s > 0 ? 1.8 : Math.PI - 1.8, 0.16, 1, 0.5);
    b.acanthus(X(0.42), 0.12, s > 0 ? 2.4 : Math.PI - 2.4, 0.16, 1, 0.5); b.rosette(X(0.5), 0.0, 0.05, 8, 0.6); b.rosette(X(0.5), 0.5, 0.045, 8, 0.6);
  });
  for (let k = -4; k <= 4; k++) b.leaf(0.5, 0.80, Math.PI / 2 + k * 0.3, 0.13 - Math.abs(k) * 0.006, 0.017, k * -0.1, 0.65);
  b.rosette(0.5, 0.79, 0.045, 8, 0.8); b.acanthus(0.5, 0.36, Math.PI / 2, 0.30, 0.95, 0.6); b.acanthus(0.5, 0.30, -Math.PI / 2, 0.2, 0.9, 0.55); b.rosette(0.5, 0.33, 0.05, 8, 0.85);
  return b;
}
export const BAND = { egg: [0.02, 0.23], bead: [0.27, 0.35], dentil: [0.39, 0.55], leafrow: [0.59, 0.82], rope: [0.86, 0.96] };
function bands() {                                                    // strips of running mouldings, stacked
  const b = new Board(); const S = 8;
  b.band(...BAND.egg, (u, v) => { const x = ((u * S) % 1) - 0.5, y = (v - 0.56) * 1.15; const e = 1 - (x / 0.24) ** 2 - (y / (y > 0 ? 0.36 : 0.5)) ** 2; const c = Math.abs(Math.hypot(x / 0.34, y / (y > 0 ? 0.48 : 0.62)) - 1); const d = Math.abs(Math.abs(x) - 0.5) < 0.035 * (1.2 - v) ? 0.5 : 0; return Math.max(e > 0 ? 0.25 + 0.6 * Math.sqrt(e) : 0, c < 0.13 && y < 0.36 ? 0.5 * Math.sqrt(1 - (c / 0.13) ** 2) : 0, d, v > 0.94 || v < 0.05 ? 0.55 : 0.05); });
  b.band(...BAND.bead, (u, v) => { const x = ((u * 32) % 1) - 0.5, y = (v - 0.5) * 1.1, e = 0.19 - x * x - y * y * 1.0; return e > 0 ? Math.sqrt(e) * 1.5 : 0.04; });
  b.band(...BAND.dentil, (u, v) => (((u * 16) % 1) < 0.62 && v > 0.12 && v < 0.86) ? 0.75 : v >= 0.86 ? 0.8 : 0.0);
  b.band(...BAND.rope, (u, v) => { const y = v * 2 - 1, r = Math.sqrt(Math.max(0, 1 - y * y)); return r * (0.45 + 0.35 * Math.abs(Math.sin(Math.PI * (u * 24 + v * 0.9)))); });
  const [y0, y1] = BAND.leafrow, hgt = y1 - y0; for (let k = 0; k < 8; k++) b.acanthus((k + 0.5) / 8, y0 + 0.02, Math.PI / 2, hgt * 0.74, 0.62, 0.62); for (let k = 0; k < 8; k++) b.leaf(k / 8, y0 + 0.02, Math.PI / 2, hgt * 0.85, 0.014, 0, 0.4);
  return b;
}
function leafy() {                                                    // dense laurel and lattice for column shafts and grilles
  const b = new Board(); for (let r = 0; r < 8; r++) for (let c = 0; c < 6; c++) { const x = (c + (r % 2) * 0.5) / 6, y = r / 8; b.acanthus(x, y, Math.PI / 2 + 0.25, 0.115, 0.8, 0.55); b.dab(x + 0.08, y + 0.03, 0.014, 0.6); }
  return b;
}

export function ornamentTexture(aniso) {
  const L = [scroll(), panel(), bands(), leafy()], data = new Uint8Array(N * N * 4 * 4);
  L.forEach((b, l) => { const h = b.h, W = i => (i + N) % N;
    // cavity: height against a blurred neighbourhood
    const B = blur(h, 9);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, s = 26;
      const gx = (h[j * N + W(i + 1)] - h[j * N + W(i - 1)]) * s, gy = (h[W(j + 1) * N + i] - h[W(j - 1) * N + i]) * s, m = 1 / Math.hypot(gx, gy, 1), o = (l * N * N + k) * 4;
      data[o] = 127.5 - gx * m * 127; data[o + 1] = 127.5 - gy * m * 127; data[o + 2] = Math.min(255, h[k] * 230);
      data[o + 3] = Math.max(0, Math.min(255, 255 * (0.62 + (h[k] - B[k]) * 1.5))); } });
  const t = new THREE.DataArrayTexture(data, N, N, 4); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t;
}
function blur(h, r) { let a = h; for (let p = 0; p < 2; p++) for (const d of [1, 0]) { const o = new Float32Array(N * N); for (let j = 0; j < N; j++) { let s = 0; const at = i => d ? a[j * N + ((i + N) % N)] : a[((i + N) % N) * N + j]; for (let i = -r; i <= r; i++) s += at(i); for (let i = 0; i < N; i++) { o[d ? j * N + i : i * N + j] = s / (2 * r + 1); s += at(i + r + 1) - at(i - r); } } a = o; } return a; }
