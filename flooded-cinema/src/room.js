import * as THREE from '../vendor/three.module.js';
import { H, U, COMMON, floorY } from './glsl.js?v=1a114aa';
import { LIGHT } from './light.js?v=1a114aa';
import { ornamentTexture, ORN, BAND } from './ornament.js?v=1a114aa';
import { rowBend } from './water.js?v=1a114aa';

// materials
const GOLD = 0, WALL = 1, WOOD = 2, VELVET = 3, CARPET = 4, FRESCO = 5, LAMP = 6, BLACK = 7, GRILLE = 8, VAULT = 9, MARBLE = 10;

class Build {
  constructor() { this.P = []; this.N = []; this.T = []; this.A = []; this.I = []; }
  // a curved sheet p(u,v); normals turned towards `to`
  sheet(p, nu, nv, { m = GOLD, layer = 0, uv = (u, v) => [u, v], ao = () => 1, to = [0, 9, 0], out = null, mirror = false }) {
    const go = sx => {
      const b0 = this.P.length / 3, e = 1e-3;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv, a = p(u, v), du = u > 0.5 ? -e : e, dv = v > 0.5 ? -e : e, b = p(u + du, v), c = p(u, v + dv);
        let X = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), Y = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), Z = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        let L = Math.hypot(X, Y, Z); if (L < 1e-14) { X = 0; Y = 0; Z = 0; L = 1; } let s = 1 / L; const o = out ? out(u, v, a) : [to[0] - a[0], to[1] - a[1], to[2] - a[2]];
        if (!X && !Y && !Z) { const l = Math.hypot(...o) || 1; X = o[0] / l; Y = o[1] / l; Z = o[2] / l; } if (X * o[0] + Y * o[1] + Z * o[2] < 0) s = -s;
        this.P.push(a[0] * sx, a[1], a[2]); this.N.push(X * s * sx, Y * s, Z * s); const t = uv(u, v); this.T.push(t[0], t[1]); this.A.push(m, layer, ao(u, v), 0);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = b0 + j * (nu + 1) + i; this.I.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1); }
    };
    go(1); if (mirror) go(-1); return this;
  }
  // run a moulding profile along a path. at(u) gives point P and the two directions A, B the profile is drawn in.
  // segs: [a0,b0,a1,b1,{layer,band,bulge,m}] ; len = length of the path in metres
  run(at, len, nu, segs, o = {}) {
    for (const [a0, b0, a1, b1, q = {}] of segs) {
      const w = Math.hypot(a1 - a0, b1 - b0), nx = -(b1 - b0) / (w || 1), ny = (a1 - a0) / (w || 1), bg = q.bulge || 0, band = q.band;
      const rep = band ? Math.max(1, Math.round(len / (w / (band[1] - band[0])))) : (q.layer === ORN.scroll ? Math.max(1, Math.round(len / (w * 2))) : Math.max(1, Math.round(len / w)));
      this.sheet((u, v) => { const f = at(u), t = v, s = Math.sin(Math.PI * t) * bg, a = a0 + (a1 - a0) * t + nx * s, b = b0 + (b1 - b0) * t + ny * s; return [0, 1, 2].map(k => f.P[k] + f.A[k] * a + f.B[k] * b); },
        nu, bg ? 8 : 1, { m: q.m ?? GOLD, layer: band ? ORN.bands : (q.layer ?? ORN.scroll), uv: (u, v) => [u * rep, band ? band[0] + (band[1] - band[0]) * v : v], ao: () => q.ao ?? 1, ...o });
    }
  }
  box(x0, y0, z0, x1, y1, z1, o) {
    const c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], f = (p, w, h) => this.sheet(p, 1, 1, { uv: (u, v) => [u * w, v * h], out: (u, v, a) => [a[0] - c[0], a[1] - c[1], a[2] - c[2]].map((q, i) => q * (Math.abs(p(.5, .5)[i] - c[i]) > 1e-6 ? 1 : 0)), ...o });
    const l = (a, b, t) => a + (b - a) * t, X = x1 - x0, Y = y1 - y0, Z = z1 - z0;
    for (const x of [x0, x1]) f((u, v) => [x, l(y0, y1, v), l(z0, z1, u)], Z, Y);
    for (const z of [z0, z1]) f((u, v) => [l(x0, x1, u), l(y0, y1, v), z], X, Y);
    f((u, v) => [l(x0, x1, u), y1, l(z0, z1, v)], X, Z); f((u, v) => [l(x0, x1, u), y0, l(z0, z1, v)], X, Z);
  }
  // turned work: profile [[r,y],...] round a vertical axis
  lathe(cx, cz, prof, n, o = {}, twist = null) {
    const m = prof.length - 1, at = v => { const k = Math.min(m - 1, Math.floor(v * m)), t = v * m - k; return [prof[k][0] + (prof[k + 1][0] - prof[k][0]) * t, prof[k][1] + (prof[k + 1][1] - prof[k][1]) * t]; };
    this.sheet((u, v) => { const [r, y] = at(v), a = u * 2 * Math.PI, R = twist ? r * (1 + twist[0] * Math.cos(twist[1] * a + y * twist[2])) : r; return [cx + Math.cos(a) * R, y, cz + Math.sin(a) * R]; }, n, twist ? 80 : m * (o.sub ?? 1), { out: (u, v) => [Math.cos(u * 2 * Math.PI), 0, Math.sin(u * 2 * Math.PI)], uv: (u, v) => [u * (o.ru ?? 3), v * (o.rv ?? 6)], ...o });
  }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.T, 2)); g.setAttribute('aM', new THREE.Float32BufferAttribute(this.A, 4)); g.setIndex(this.I); return g; }
}

// the arch: straight jambs and a flattened crown, walked at even speed from left foot to right foot
const ARCH = (() => {
  const w = H.openW, y0 = H.stageY, ys = 9.6, b = H.openTop - ys, n = 3.6, pts = [];
  for (let k = 0; k <= 60; k++) pts.push([-w, y0 + (ys - y0) * k / 60]);
  for (let k = 1; k < 400; k++) { const a = Math.PI * k / 400, c = Math.cos(a), s = Math.sin(a); pts.push([-w * Math.sign(c) * Math.abs(c) ** (2 / n), ys + b * s ** (2 / n)]); }
  for (let k = 60; k >= 0; k--) pts.push([w, y0 + (ys - y0) * k / 60]);
  const L = [0]; for (let k = 1; k < pts.length; k++) L.push(L[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
  const len = L[L.length - 1];
  const at = u => { const s = Math.min(Math.max(u, 0), 1) * len; let a = 0, c = L.length - 1; while (c - a > 1) { const m = (a + c) >> 1; if (L[m] <= s) a = m; else c = m; } const t = (s - L[a]) / (L[c] - L[a] || 1); return [pts[a][0] + (pts[c][0] - pts[a][0]) * t, pts[a][1] + (pts[c][1] - pts[a][1]) * t]; };
  return { len, at, frame: z => u => { const p = at(u), q = at(Math.min(1, u + .004)), r = at(Math.max(0, u - .004)); let dx = q[0] - r[0], dy = q[1] - r[1]; const l = Math.hypot(dx, dy); return { P: [p[0], p[1], z], A: [-dy / l, dx / l, 0], B: [0, 0, 1] }; } };
})();
const smooth = (a, b, t) => { t = Math.min(1, Math.max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t); };

function architecture() {
  const B = new Build(), W = H.W, zF = H.zS + 0.7, top = H.wallTop, BAY = 6.3, bays = [-2, -1, 0, 1, 2, 3].map(k => 1.5 + k * BAY);

  // floor, apron, stage
  B.sheet((u, v) => { const z = -16.4 + u * 40.4; return [(v * 2 - 1) * W, z < H.zApron + .05 ? 0 : floorY(z), z]; }, 60, 8, { m: CARPET, uv: (u, v) => [u * 40.4, v * 34], out: () => [0, 1, 0] });
  const lip = x => H.zApron + 1.5 * (1 - (x / W) ** 2);
  B.sheet((u, v) => { const x = (u * 2 - 1) * W; return [x, H.stageY, H.zStage + (lip(x) - H.zStage) * v]; }, 40, 12, { m: WOOD, uv: (u, v) => [u * 34, v * 14], out: () => [0, 1, 0] });
  B.run(u => { const x = (u * 2 - 1) * W; return { P: [x, 0, lip(x)], A: [0, 1, 0], B: [0, 0, 1] }; }, 34, 60, [[0, 0, .95, 0, { layer: ORN.scroll }], [.95, 0, .97, .10, { band: BAND.bead }], [.97, .10, 1.22, .12, { band: BAND.leafrow, bulge: -.03 }], [1.22, .12, 1.22, -.1, { band: BAND.rope }]], { out: () => [0, .4, 1] });
  // stage house, black
  for (const s of [-1, 1]) B.sheet((u, v) => [s * (H.openW + .2), v * 21, H.zStage + u * (zF - H.zStage)], 1, 1, { m: BLACK });
  B.sheet((u, v) => [(u * 2 - 1) * 11, v * 21, H.zStage], 1, 1, { m: BLACK, out: () => [0, 0, 1] });
  B.sheet((u, v) => [(u * 2 - 1) * 11, 21, H.zStage + v * 9], 1, 1, { m: BLACK, out: () => [0, -1, 0] });

  // proscenium: nested mouldings round the arch
  B.run(ARCH.frame(zF), ARCH.len, 150, [
    [0, -1.6, 0, -.15, { layer: ORN.leaf }], [0, -.15, .16, 0, { band: BAND.rope, bulge: .04 }], [.16, 0, .30, .02, { band: BAND.bead }],
    [.30, .02, 1.28, .34, { layer: ORN.scroll, bulge: -.16 }], [1.28, .34, 1.40, .42, { band: BAND.bead }], [1.40, .42, 1.74, .60, { band: BAND.egg, bulge: .05 }],
    [1.74, .60, 1.92, .60, { band: BAND.rope, bulge: .06 }], [1.92, .60, 2.02, .30, { band: BAND.dentil }], [2.02, .30, 2.05, 0, { m: WALL }]], { out: () => [0, 0, 1] });
  // wall round the arch
  B.sheet((u, v) => { const p = ARCH.at(u), f = ARCH.frame(zF)(u), ax = p[0] + f.A[0] * 2, ay = p[1] + f.A[1] * 2; const tx = Math.max(-W, Math.min(W, p[0] * 1.75)), side = Math.abs(p[0]) > 10.5; const ex = side ? Math.sign(p[0]) * W : tx, ey = side ? ay : top + 1; return [ax + (ex - ax) * v, ay + (ey - ay) * v, zF]; }, 150, 6, { m: WALL, uv: (u, v) => { const p = ARCH.at(u); return [p[0] / 3 + v, p[1] / 3 + v]; }, out: () => [0, 0, 1] });
  B.sheet((u, v) => [12.7 + u * 4.3, 1.2 + v * 15.8, zF + .02], 1, 1, { m: WALL, uv: (u, v) => [u * 1.4, v * 5.2], out: () => [0, 0, 1], mirror: true });
  // cartouche over the crown: a shell with sprays
  const relief = (cx, cy, z, w, h, dep, layer, ru = 1) => B.sheet((u, v) => { const x = u * 2 - 1, y = v * 2 - 1, r = Math.max(0, 1 - x * x) * Math.max(0, 1 - y * y); return [cx + x * w * (1 - .25 * y * y), cy + y * h * (1 - .3 * x * x), z + dep * Math.sqrt(r)]; }, 32, 24, { layer, uv: (u, v) => [u * ru, v], out: () => [0, 0, 1] });
  relief(0, 16.2, zF + .5, 3.6, 1.5, 1.1, ORN.panel); relief(0, 16.0, zF + 1.0, 1.3, 1.2, .8, ORN.panel);
  for (const s of [-1, 1]) { relief(s * 5.4, 16.3, zF + .3, 2.0, .8, .6, ORN.scroll); relief(s * 14.8, 15.4, zF + .1, 1.5, 1.1, .5, ORN.panel); }

  // side walls
  for (const s of [-1, 1]) {
    B.sheet((u, v) => [s * W, v * top, zF + u * (H.zBack - zF)], 40, 8, { m: WALL, uv: (u, v) => [u * (H.zBack - zF) / 3, v * top / 3], ao: (u, v) => .6 + .4 * smooth(0, .25, v), out: () => [-s, 0, 0] });
    const X = (y, z, d) => [s * (W - d), y, z], line = (z0, z1, y) => u => ({ P: [s * W, y, z0 + (z1 - z0) * u], A: [0, 1, 0], B: [-s, 0, 0] }), out = { out: () => [-s, .15, 0] };
    const full = [zF, H.zBack], L = full[1] - full[0];
    // dado, rail
    B.run(line(...full, 0), L, 60, [[0, .10, 2.5, .10, { m: MARBLE }], [2.5, .10, 2.62, .24, { band: BAND.egg, bulge: .05 }], [2.62, .24, 2.8, .26, { band: BAND.rope, bulge: .04 }], [2.8, .26, 2.82, 0, { m: WOOD }]], out);
    // entablature
    B.run(line(...full, top - 2.3), L, 80, [[0, .0, .18, .30, { band: BAND.bead }], [.18, .30, .42, .34, { band: BAND.rope }], [.42, .34, 1.36, .40, { layer: ORN.scroll, bulge: -.05 }], [1.36, .40, 1.6, .62, { band: BAND.dentil }], [1.6, .62, 1.92, .98, { band: BAND.egg, bulge: .05 }], [1.92, .98, 2.26, 1.30, { band: BAND.leafrow, bulge: -.06 }], [2.26, 1.30, 2.40, 1.32, { band: BAND.bead }], [2.40, 1.32, 2.42, .2, { m: WOOD }]], out);
    // loges: a swelling gilded parapet along the wall
    const z0 = -10.6, z1 = 20, by = z => { const t = ((z + 11.1) / BAY) % 1; return 1.05 + .75 * Math.sin(Math.PI * t) ** .8; };
    const par = u => { const z = z0 + (z1 - z0) * u; return { P: [s * (W - by(z)), 5.0, z], A: [0, 1, 0], B: [-s, 0, 0] }; };
    B.run(par, z1 - z0, 160, [[-.75, -.85, -.35, -.18, { layer: ORN.leaf, bulge: .1 }], [-.35, -.18, -.18, .02, { band: BAND.egg, bulge: .05 }], [-.18, .02, .74, .0, { layer: ORN.scroll, bulge: .12 }], [.74, .0, .86, .08, { band: BAND.bead }], [.86, .08, 1.02, .10, { m: VELVET, bulge: .07 }], [1.02, .10, 1.03, -.2, { m: VELVET }]], out);
    B.sheet((u, v) => { const z = z0 + (z1 - z0) * u; return [s * (W - by(z) * v), 4.72, z]; }, 160, 1, { m: WOOD, out: () => [0, -1, 0] });
    for (const zc of bays) if (zc > -14) {
      // pilaster with a twisted column before it
      const zz = zc;
      B.box(Math.min(s * W, s * (W - .32)), 2.8, zz - .62, Math.max(s * W, s * (W - .32)), top - 2.3, zz + .62, { m: GOLD, layer: ORN.panel });
      const cx = s * (W - .72);
      B.lathe(cx, zz, [[.46, 6.35], [.46, 6.5], [.40, 6.55], [.44, 6.68], [.36, 6.8]], 20, { layer: ORN.bands, ru: 1, rv: .3 });
      B.lathe(cx, zz, [[.30, 6.8], [.27, 12.6]], 28, { layer: ORN.leaf, ru: 1, rv: 3 }, [.14, 2, 5.2]);
      B.lathe(cx, zz, [[.27, 12.6], [.33, 12.7], [.29, 12.8], [.34, 13.3], [.56, 13.85], [.56, 14.0]], 20, { layer: ORN.leaf, ru: 1, rv: .7 });
      B.box(cx - .6, 14.0, zz - .6, cx + .6, 14.85, zz + .6, { m: GOLD, layer: ORN.panel });
      B.box(cx - .5, 5.4, zz - .5, cx + .5, 6.36, zz + .5, { m: GOLD, layer: ORN.panel });
      // lamp: bracket and glowing glass
      const lx = s * (W - 1.12);
      B.lathe(lx, zz, [[.02, 7.5], [.09, 7.62], [.04, 7.72], [.16, 7.86], [.05, 7.90]], 12, { layer: ORN.leaf, ru: 1, rv: .5 });
      B.lathe(lx, zz, [[.05, 7.90], [.17, 8.02], [.19, 8.16], [.12, 8.34], [.02, 8.44]], 14, { m: LAMP });
    }
    for (let k = 0; k < bays.length - 1; k++) { const zc = (bays[k] + bays[k + 1]) / 2, hw = 1.75, ys = 10.6;           // arched niche with a dark drape
      const arch = u => { const a = u * (2 * (ys - 6.2) + Math.PI * hw), l = ys - 6.2; let y, z, ny, nz; if (a < l) { z = -hw; y = 6.2 + a; ny = 0; nz = -1; } else if (a < l + Math.PI * hw) { const t = (a - l) / hw; z = -Math.cos(t) * hw; y = ys + Math.sin(t) * hw; nz = -Math.cos(t); ny = Math.sin(t); } else { z = hw; y = ys - (a - l - Math.PI * hw); ny = 0; nz = 1; } return { P: [s * W, y, zc + z], A: [0, ny, nz], B: [-s, 0, 0] }; };
      B.run(arch, 14, 60, [[-.02, .0, .02, .22, { band: BAND.rope }], [.02, .22, .42, .30, { band: BAND.leafrow, bulge: .05 }], [.42, .30, .56, .24, { band: BAND.bead }], [.56, .24, .6, 0, { band: BAND.rope }]], out);
      B.sheet((u, v) => { const z = (u * 2 - 1) * hw, yt = ys + Math.sqrt(Math.max(0, hw * hw - z * z)); return [s * (W - .06 - .05 * Math.cos(u * 60)), 6.0 + (yt - 6.0) * v, zc + z]; }, 60, 2, { m: VELVET, uv: (u, v) => [u * 3, v * 5], ao: (u, v) => .55 + .35 * Math.cos(u * 60), out: () => [-s, 0, 0] });
      const R = (cy, w, h, d, ly) => B.sheet((u, v) => { const x = u * 2 - 1, y = v * 2 - 1, r = Math.max(0, 1 - x * x) * Math.max(0, 1 - y * y); return [s * (W - .25 - d * Math.sqrt(r)), cy + y * h * (1 - .3 * x * x), zc + x * w * (1 - .25 * y * y)]; }, 20, 16, { layer: ly, out: () => [-s, 0, 0] });
      R(12.95, 1.25, .95, .5, ORN.panel); R(6.35, 1.6, .5, .5, ORN.scroll);
    }
    // organ bay beside the arch: grille between paired columns, a box below, swagged velvet above
    const oz = -14.9, ow = 2.5;
    B.sheet((u, v) => [s * (W - .12), 6.4 + v * 7.0, oz + (u * 2 - 1) * ow], 1, 1, { m: GRILLE, layer: ORN.leaf, uv: (u, v) => [u * 5, v * 7], out: () => [-s, 0, 0] });
    for (let k = 0; k < 13; k++) { const z = oz + (k - 6) * .36, h = 11.8 - Math.abs(k - 6) * .22; B.lathe(s * (W - .34), z, [[.05, 6.5], [.135, 6.9], [.135, h], [.10, h + .02], [.02, h - .1]], 10, { m: GOLD, layer: 9 }); }
    for (const dz of [-ow - .25, ow + .25]) { const z = oz + dz, cx = s * (W - .7);
      B.box(cx - .5, 2.8, z - .45, cx + .5, 6.2, z + .45, { layer: ORN.panel });
      B.lathe(cx, z, [[.46, 6.2], [.46, 6.4], [.38, 6.45], [.42, 6.6], [.34, 6.72]], 20, { layer: ORN.bands, ru: 1, rv: .3 });
      B.lathe(cx, z, [[.32, 6.7], [.28, 13]], 28, { layer: ORN.leaf, ru: 1, rv: 3 }, [.16, 2, 5]);
      B.lathe(cx, z, [[.28, 13], [.34, 13.1], [.3, 13.2], [.36, 13.6], [.6, 14.2], [.6, 14.4]], 20, { layer: ORN.leaf, ru: 1, rv: .7 }); }
    B.sheet((u, v) => { const pl = A => { const k = Math.min(3, Math.floor(v * 4)), t = v * 4 - k; return A[k] + (A[k + 1] - A[k]) * t; }, a = u * Math.PI, r = pl([.7, 1.3, 1.55, 1.6, 1.75]), y = pl([3.3, 4.0, 4.5, 5.9, 6.1]); return [s * (W - Math.sin(a) * r), y, oz - Math.cos(a) * r * 1.35]; }, 40, 4, { layer: ORN.scroll, uv: (u, v) => [u * 2, v * 2], out: (u) => [-s, 0, -Math.cos(u * Math.PI)] });
    B.sheet((u, v) => { const x = u * 2 - 1, n = 4, t = (u * n) % 1, sag = Math.sin(Math.PI * t) ** .7; return [s * (W - .45 - .16 * Math.cos(v * 26) * sag - .1 * sag), 13.7 - v * (.7 + 1.1 * sag), oz + x * ow]; }, 90, 30, { m: VELVET, uv: (u, v) => [u * 5, v * 2], ao: (u, v) => .55 + .45 * Math.cos(v * 26), out: () => [-s, 0, 0] });
    R2(oz);
    function R2(z) { B.sheet((u, v) => { const x = u * 2 - 1, y = v * 2 - 1, r = Math.max(0, 1 - x * x) * Math.max(0, 1 - y * y); return [s * (W - .3 - .8 * Math.sqrt(r)), 14.3 + y * .9, z + x * 1.9 * (1 - .2 * y * y)]; }, 24, 16, { layer: ORN.panel, out: () => [-s, 0, 0] }); }
  }
  // entablature across the back wall and the arch wall top
  const xline = (y, z, d) => u => ({ P: [(u * 2 - 1) * W, y, z], A: [0, 1, 0], B: [0, 0, d] });
  B.run(xline(top - .1, zF, 1), 34, 80, [[-.55, .1, -.3, .34, { band: BAND.dentil }], [-.3, .34, 0, .62, { band: BAND.egg, bulge: .05 }], [0, .62, .1, .66, { band: BAND.bead }], [.1, .66, .12, .1, { m: WOOD }]], { out: () => [0, .1, 1] });
  B.sheet((u, v) => [(u * 2 - 1) * W, v * top, H.zBack], 8, 4, { m: WALL, uv: (u, v) => [u * 11, v * 6], out: () => [0, 0, -1] });

  // cove, and the ceiling with its painting in a gilded frame
  const cz0 = zF, cz1 = H.zBack, inX = 11.6, inZ0 = cz0 + 5.0, inZ1 = cz1 - 5.0;
  const cove = (u, v) => { // u around, v from cornice to ceiling
    const a = u * 4, k = Math.floor(Math.min(3.9999, a)), t = a - k, e = Math.sin(v * Math.PI / 2), up = 1 - Math.cos(v * Math.PI / 2), X = [[-W, cz1], [-W, cz0], [W, cz0], [W, cz1], [-W, cz1]], Y = [[-inX, inZ1], [-inX, inZ0], [inX, inZ0], [inX, inZ1], [-inX, inZ1]], l = (p, q) => p + (q - p) * t;
    const ox = l(X[k][0], X[k + 1][0]), oz = l(X[k][1], X[k + 1][1]), ix = l(Y[k][0], Y[k + 1][0]), iz = l(Y[k][1], Y[k + 1][1]); return [ox + (ix - ox) * up, top + .1 + (H.ceil - top - .1) * e, oz + (iz - oz) * up]; };
  B.sheet(cove, 160, 14, { m: VAULT, layer: ORN.panel, uv: (u, v) => [u * 36, v * 1.7], out: () => [0, -1, 0], to: [0, 5, 2] });
  const cyc = (inZ0 + inZ1) / 2, ex = 9.6, ez = (inZ1 - inZ0) / 2 - 1.2, sup = (a, n) => { const c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** (2 / n), Math.sign(s) * Math.abs(s) ** (2 / n)]; };
  B.sheet((u, v) => { const a = u * 2 * Math.PI, [c, s] = sup(a, 3), [c2, s2] = sup(a, 40), x0 = c * ex, z0 = s * ez; return [x0 + (c2 * inX - x0) * v, H.ceil, cyc + z0 + (s2 * (inZ1 - inZ0) / 2 - z0) * v]; }, 120, 4, { m: VAULT, layer: ORN.panel, uv: (u, v) => [u * 24, v], out: () => [0, -1, 0] });
  const ring = u => { const a = u * 2 * Math.PI, [c, s] = sup(a, 3); const e = .001, [c1, s1] = sup(a + e, 3), [c0, s0] = sup(a - e, 3); let dx = (c1 - c0) * ex, dz = (s1 - s0) * ez; const l = Math.hypot(dx, dz) || 1; return { P: [c * ex, H.ceil, cyc + s * ez], A: [dz / l, 0, -dx / l], B: [0, -1, 0] }; };
  B.run(ring, 66, 200, [[-.1, -1.0, -.1, .1, { band: BAND.leafrow }], [-.1, .1, .15, .28, { band: BAND.egg, bulge: .05 }], [.15, .28, .75, .22, { layer: ORN.scroll, bulge: .16 }], [.75, .22, .95, .10, { band: BAND.rope, bulge: .06 }], [.95, .10, 1.1, 0, { band: BAND.bead }]], { out: () => [0, -1, 0] });
  B.sheet((u, v) => { const a = u * 2 * Math.PI, r = v, [c, s] = sup(a, 3); return [c * r * ex, H.ceil + 1.0 + 1.7 * (1 - r ** 2.4), cyc + s * r * ez]; }, 96, 16, { m: FRESCO, uv: (u, v) => { const [c, s] = sup(u * 2 * Math.PI, 3); return [.5 + c * v * .5, .5 + s * v * .5]; }, out: () => [0, -1, 0] });

  // velvet valance in deep swags across the arch, with a fringe
  const swag = (u, v, z, n, dep, base) => { const x = (u * 2 - 1) * (H.openW + .1), t = (u * n) % 1, k = Math.min(n - 1, Math.floor(u * n)), mid = 1 - Math.abs((k + .5) / n - .5) * 2, sag = Math.sin(Math.PI * t) ** .75; const topY = 15.5, d = base + (dep + mid * -.35) * sag, f = Math.cos(v * 24 * (.6 + .4 * sag)) * .13 * sag; return [x, topY - v * d, z + f + .25 * sag * Math.sin(v * 2.6)]; };
  B.sheet((u, v) => swag(u, v, zF - .75, 7, 1.75, .9), 210, 36, { m: VELVET, uv: (u, v) => [u * 20, v * 2.5], ao: (u, v) => .5 + .5 * Math.cos(v * 20), out: () => [0, 0, 1] });
  B.sheet((u, v) => { const a = swag(u, 1, zF - .73, 7, 1.75, .9); return [a[0], a[1] - v * .26, a[2]]; }, 210, 1, { m: GOLD, layer: 8, uv: (u, v) => [u * 260, v], out: () => [0, 0, 1] });
  return B.geometry();
}

function seatGeometry() {
  const B = new Build(), out = (c) => (u, v, a) => [a[0] - c[0], a[1] - c[1], a[2] - c[2]];
  const back = (y0, y1, m, nv, cap) => B.sheet((u, v) => { const a = u * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), t = cap ? Math.sqrt(Math.max(0, 1 - v * v)) : 1, n = .5; const x = Math.sign(c) * Math.abs(c) ** n * .275 * (cap ? .55 + .45 * t : 1), z = Math.sign(s) * Math.abs(s) ** .7 * .062 * (cap ? Math.max(.02, t) : 1), y = y0 + (y1 - y0) * v - (cap ? .10 * (x / .275) ** 2 * v : 0); return [x, y, z + (y - .42) * .20]; }, 20, nv, { m, uv: (u, v) => [u * 1.2, v * .6], ao: (u, v) => .35 + .65 * smooth(.3, 1.05, y0 + (y1 - y0) * v), out: (u, v, a) => [a[0], cap ? (v > .7 ? 1 : .2) : 0, a[2] - (a[1] - .42) * .20] });
  back(.36, .90, WOOD, 3, false); back(.90, 1.09, VELVET, 5, true);
  B.sheet((u, v) => [(u * 2 - 1) * .25, .46 + v * .46, -.075 - .03 * Math.sin(Math.PI * v) * Math.sin(Math.PI * u) + (.04 + v * .46) * .2], 8, 6, { m: VELVET, out: () => [0, 0, -1] });
  B.sheet((u, v) => { const a = v * Math.PI; return [(u * 2 - 1) * .24, .47 + Math.sin(a) * .05 + .0, -.08 - .42 * (v)]; }, 4, 6, { m: VELVET, ao: () => .6, out: () => [0, 1, 0] });
  for (const s of [-1, 1]) { B.box(s * .305 - .032, .60, -.42, s * .305 + .032, .645, .04, { m: WOOD, ao: () => .9 }); B.box(s * .305 - .02, .0, -.34, s * .305 + .02, .60, .03, { m: WOOD, ao: (u, v) => .15 + .5 * v }); }
  return B.geometry();
}

const ROOM_VERT = COMMON + /* glsl */`
  in vec4 aM; out vec3 vP, vN; out vec2 vT; out vec4 vM; out float vRnd;
  void main(){
    vec3 p=position, n=normal; vRnd=0.;
    #ifdef USE_INSTANCING
      vRnd=fract(sin(dot(instanceMatrix[3].xz,vec2(12.9,78.2)))*4375.5); vec4 q=instanceMatrix*vec4(p,1.); p=q.xyz; n=mat3(instanceMatrix)*n;
    #else
      vec4 q=modelMatrix*vec4(p,1.); p=q.xyz; n=mat3(modelMatrix)*n;
    #endif
    vP=p; vN=n; vT=uv; vM=aM; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`;

const ROOM_FRAG = COMMON + LIGHT + /* glsl */`
  precision highp sampler2DArray;
  in vec3 vP, vN; in vec2 vT; in vec4 vM; in float vRnd; layout(location=0) out vec4 o;
  uniform sampler2DArray uOrn; uniform sampler2D uFresco;
  mat3 frame(vec3 N, vec3 p, vec2 uv){ vec3 d1=dFdx(p), d2=dFdy(p); vec2 u1=dFdx(uv), u2=dFdy(uv); vec3 a=cross(d2,N), b=cross(N,d1); vec3 T=a*u1.x+b*u2.x, B=a*u1.y+b*u2.y; float m=inversesqrt(max(dot(T,T),dot(B,B))+1e-12); return mat3(T*m,B*m,N); }
  void main(){
    if(vP.y<uClipY) discard;
    vec3 N=normalize(vN), V=normalize(uCam-vP); if(dot(N,V)<0.) N=-N;
    int m=int(vM.x+.5); float ao=vM.z, layer=vM.y; vec3 alb=vec3(.2), emit=vec3(0.); float metal=0., rough=.7, sheen=0.;
    float grime=texture(uNoise,vP.xz*.07+vP.y*.09).x, fine=texture(uNoise,vT*.6).x;
    if(m==0||m==8||m==9){
      vec4 t=vec4(.5,.5,.5,1.); if(layer<3.5) t=texture(uOrn,vec3(vT,layer));
      vec3 n=t.xyz*2.-1.; n=vec3(n.xy,sqrt(max(.05,1.-dot(n.xy,n.xy)))); vec3 G=N; float cav=layer<3.5?t.w:1.; float hgt=t.z;
      if(layer<3.5) G=normalize(frame(N,vP,vT)*n);
      vec3 gold=mix(vec3(.62,.36,.12),vec3(1.,.70,.32),sat(hgt*1.1+.15)); gold*=.72+.5*grime;
      if(m==9){ // vault: gilt relief on faded blue-green
        float g=smoothstep(.10,.32,hgt); alb=mix(vec3(.045,.085,.105)*(.7+.6*grime),gold,g); metal=g*.85; rough=mix(.8,.38,g); N=mix(N,G,.9); ao*=mix(1.,cav,.8);
      } else if(m==8){ vec2 q=fract(vT*1.)-.5; float la=min(abs(q.x+q.y),min(abs(q.x-q.y),min(abs(abs(q.x+q.y)-1.),abs(abs(q.x-q.y)-1.)))); float bar=smoothstep(.13,.09,la); alb=gold*bar; metal=.9*bar; rough=.4; ao*=mix(.15,1.,bar); }
      else { alb=gold; metal=.88; rough=.36+.2*grime; N=normalize(mix(N,G,.95)); ao*=cav*(.35+.75*cav); 
        if(layer>7.5&&layer<8.5){ float th=fract(vT.x); alb*=.5+.5*sin(th*6.28); rough=.55; metal=.6; if(vT.y>.9+.1*sin(floor(vT.x)*2.)) discard; } }
    } else if(m==1){ vec4 t=texture(uOrn,vec3(vT,1.)); float g=smoothstep(.16,.24,t.z)*.8; alb=mix(vec3(.20,.040,.030),vec3(.42,.20,.075),g*(.55+.5*fine))*(.65+.6*grime); rough=.62; metal=g*.35; vec3 n=t.xyz*2.-1.; N=normalize(frame(N,vP,vT)*normalize(vec3(n.xy*.35,1.))); }
    else if(m==2){ float w=texture(uNoise,vP.xz*vec2(.9,.06)+vP.y).x; alb=mix(vec3(.05,.022,.012),vec3(.13,.060,.028),w); rough=.28; }
    else if(m==3){ alb=vec3(.40,.018,.022)*(.75+.5*fine)*(.85+.3*vRnd); rough=.9; sheen=1.; if(vM.w>.5){ alb=vec3(.85,.52,.2)*(.6+.4*sin(vT.x*400.)); metal=.6; rough=.5; sheen=0.; } }
    else if(m==4){ vec2 q=vP.xz; float a=smoothstep(.72,.66,abs(abs(q.x)-5.6)); vec4 t=texture(uOrn,vec3(q*.45,1.)); alb=mix(vec3(.10,.018,.018),vec3(.24,.03,.028),a); alb=mix(alb,vec3(.30,.18,.07),a*smoothstep(.2,.3,t.z)*.6); rough=.95; }
    else if(m==5){ alb=pow(texture(uFresco,vec2(vT.x,1.-vT.y)).rgb,vec3(1.15))*.82; rough=.8; emit=alb*vec3(1.,.70,.42)*(.030*uSconce+.24*uHouse); }
    else if(m==6){ emit=vec3(1.,.52,.18)*(2.6*uSconce+1.5*uHouse); alb=vec3(.3); }
    else if(m==7){ alb=vec3(.012); rough=1.; }
    else if(m==10){ float q=texture(uNoise,vP.zy*.23+texture(uNoise,vP.zy*.11).yz*.3).x; alb=mix(vec3(.035,.05,.045),vec3(.20,.17,.13),pow(q,2.)); rough=.16; }
    float nv=sat(dot(N,V));
    vec3 E=picLight(vP,N)*6.5+waterLight(vP,N)*2.1+lamps(vP,N);
    // light that has already been round the room once
    vec3 avg=textureLod(uTiny,vec2(.5),6.).rgb*eyeGain(); vec2 near=max(abs(vec2(vP.x,vP.y-7.4))-vec2(9.6,5.4),0.); float halo=exp(-length(vec3(near,(vP.z-ZS)*.55))*.30);
    E+=avg*uPic*uCurtain*(.09+.85*halo)*(.75+.25*N.z)+avg*uFlood*.14;
    // light hidden behind the cornice washes the vault
    if(vP.y>16.9){ float d=sat((vP.y-17.)/5.); E+=vec3(1.,.55,.24)*(uHouse*.55+uSconce*.10)*exp(-d*2.4)*(m==5?0.:1.); }
    E+=vec3(.010,.0075,.006)*(1.+uHouse*3.);
    vec3 R=reflect(-V,N); vec3 g=picGlint(vP,R,rough);
    vec3 F0=mix(vec3(.04),alb,metal); vec3 F=F0+(1.-F0)*pow(1.-nv,5.)*(1.-rough);
    // lamps glint on the gilding too
    vec3 q=vec3(abs(vP.x),vP.yz); float lz=clamp(round((vP.z-1.5)/6.3),-2.,3.)*6.3+1.5; vec3 Lw=normalize(vec3((HW-1.1)*sign(vP.x+1e-4),8.1,lz)-vP), Lc=normalize(vec3(0.,17.6,-9.)-vP);
    float ex=mix(110.,10.,sqrt(rough)); g+=vec3(1.,.55,.22)*(pow(sat(dot(R,Lw)),ex)*uSconce*1.0/(1.+.12*dot(vP-vec3((HW-1.1)*sign(vP.x),8.1,lz),vP-vec3((HW-1.1)*sign(vP.x),8.1,lz)))+pow(sat(dot(R,Lc)),ex)*uHouse*.9);
    vec3 col=alb*E*mix(1.,.42,metal)*ao+F*(g+E*.35*metal)*ao;
    if(sheen>0.) col+=alb*vec3(1.6,1.2,1.2)*pow(1.-nv,2.2)*E*.9*ao+E*.02*pow(1.-nv,4.)*ao;
    o=vec4(col+emit,1.);
  }`;

export function buildRoom(r, tex) {
  const group = new THREE.Group(), refl = new THREE.Group(); // refl: what the water mirrors
  const orn = ornamentTexture(8);
  const uni = { ...U, uOrn: { value: orn }, uFresco: { value: tex.fresco } };
  const room = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexShader: ROOM_VERT, fragmentShader: ROOM_FRAG, uniforms: uni });
  const arch = new THREE.Mesh(architecture(), room); arch.frustumCulled = false; group.add(arch);

  // seats: rows bend round the stage, crests of the weirs under the backs
  const sg = seatGeometry(), M = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let row = -9; row <= 10; row++) for (let i = -25; i <= 25; i++) {
    const x = i * 0.62 + (row & 1 ? 0.31 : 0); if (Math.abs(x) > 15.2 || Math.abs(Math.abs(x) - 5.6) < 0.95) continue;
    const z = row * 1.15 - rowBend(x); if (z > H.seatZ - .3 || z < -11) continue;
    if (z > 7.6 && Math.abs(x) < 0.0) continue;
    e.set(0, -Math.atan(2 * 0.012 * x), 0); q.setFromEuler(e); m4.compose(new THREE.Vector3(x, floorY(z), z), q, new THREE.Vector3(1, 1, 1)); M.push(m4.clone());
  }
  const seats = new THREE.InstancedMesh(sg, room, M.length); M.forEach((m, i) => seats.setMatrixAt(i, m)); seats.frustumCulled = false; group.add(seats);

  // the travelling curtain
  const cg = new THREE.PlaneGeometry(1, 1, 521, 24); { const I = cg.index.array, u = cg.attributes.uv, K = []; for (let i = 0; i < I.length; i += 3) { const a = [0, 1, 2].map(k => u.getX(I[i + k]) < .5); if (a[0] === a[1] && a[1] === a[2]) K.push(I[i], I[i + 1], I[i + 2]); } cg.setIndex(K); }
  const curtain = new THREE.Mesh(cg, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: uni, fragmentShader: ROOM_FRAG, vertexShader: COMMON + /* glsl */`
    out vec3 vP, vN; out vec2 vT; out vec4 vM; out float vRnd;
    vec3 at(vec2 u){ float s=u.x<.5?-1.:1.; float a=abs(u.x-.5)*2.; // 0 at the middle, 1 at the jamb
      float op=uCurtain; float lag=(1.-u.y)*.0; float e0=mix(-.12,9.72,op); float x=mix(e0,mix(10.75,11.3,op),a);
      float tight=mix(.22,.42,op); float cnt=mix(24.,6.,smoothstep(.55,1.,op)); float k=a*2.*PI*cnt; float f=sin(k+.7*sin(a*31.))+.35*sin(k*.5+2.+u.y*1.2);
      float y=mix(1.24,15.1,u.y); float sway=.10*sin(uT*.7+a*5.+u.y*2.)*(1.-u.y)*(.35+.65*sin(3.14*clamp(op,0.,1.)))+uBass*.05*sin(uT*9.+a*40.)*(1.-u.y);
      return vec3(s*(x+f*.05*(1.-op)+sway*(1.-op)),y,ZS+1.15+f*tight*(.75+.25*(1.-u.y))+sway); }
    void main(){ vec2 u=uv; vec3 p=at(u); vec3 a=at(u+vec2(.0004*(u.x<.5?-1.:1.),0.))-p, b=at(u+vec2(0.,.004))-p; vec3 n=normalize(cross(a,b)); if(n.z<0.) n=-n;
      float ang=abs(u.x-.5)*2.*2.*PI*mix(24.,6.,smoothstep(.55,1.,uCurtain)); float ao=.45+.55*smoothstep(-1.,.8,sin(ang+.7*sin(abs(u.x-.5)*2.*31.)));
      float hem=smoothstep(.055,.05,u.y)*step(.012,u.y); vP=p; vN=n; vT=vec2(u.x*30.,u.y*8.); vM=vec4(3.,0.,ao,hem); vRnd=.5; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }` }));
  curtain.frustumCulled = false; group.add(curtain);

  // the chandelier: gilded crown, three rings of lamps, curtains of cut glass
  const chand = new THREE.Group(); chand.position.set(0, 22.6, -9); const cb = new Build(), yb = v => v - 22.6;
  cb.lathe(0, 0, [[.05, 0], [.05, -2.2], [.2, -2.35], [.08, -2.6], [.3, -2.9], [.12, -3.2], [.16, -4.4], [.42, -4.9], [.2, -5.3], [.05, -5.6], [.12, -5.75], [.01, -5.95]], 20, { layer: ORN.leaf, ru: 1, rv: 3 });
  const bulbs = []; for (const [R, y, n] of [[2.5, -4.35, 20], [1.75, -3.5, 14], [1.0, -2.75, 9]]) {
    cb.run(u => { const a = u * 2 * Math.PI; return { P: [Math.cos(a) * R, y, Math.sin(a) * R], A: [0, 1, 0], B: [Math.cos(a), 0, Math.sin(a)] }; }, 2 * Math.PI * R, 48, [[-.12, 0, .12, .0, { band: BAND.leafrow }], [.12, 0, .12, -.1, { band: BAND.rope }]], { out: (u) => [Math.cos(u * 2 * Math.PI), 0, Math.sin(u * 2 * Math.PI)] });
    for (let k = 0; k < n; k++) { const a = (k + .5) / n * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); if (k % 2 === 0) cb.sheet((u, v) => { const t = u, rr = .12 + (R - .12) * t, yy = y - .5 * Math.sin(Math.PI * t) + .1 * t, b = v * 2 * Math.PI; return [c * rr - s * Math.cos(b) * .03, yy + Math.sin(b) * .03, s * rr + c * Math.cos(b) * .03]; }, 12, 5, { layer: ORN.leaf, uv: (u, v) => [v, u * 3] });
      cb.lathe(c * R, s * R, [[.10, y + .12], [.03, y + .16], [.03, y + .30]], 8, { layer: ORN.leaf }); cb.lathe(c * R, s * R, [[.028, y + .30], [.055, y + .37], [.03, y + .47], [.004, y + .55]], 8, { m: LAMP }); } }
  const frame = new THREE.Mesh(cb.geometry(), room); frame.frustumCulled = false; chand.add(frame);
  const oc = new THREE.OctahedronGeometry(1, 0); oc.computeVertexNormals(); const C = [];
  const add = (x, y, z, s, l) => { m4.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(0, Math.random() * 6, 0)), new THREE.Vector3(s, l, s)); C.push(m4.clone()); };
  for (const [R, y, n, d] of [[2.5, -4.35, 60, 4], [1.75, -3.5, 42, 5], [1.0, -2.75, 26, 5]]) for (let k = 0; k < n; k++) { const a = k / n * 2 * Math.PI; for (let j = 0; j < d; j++) add(Math.cos(a) * (R - j * .015), y - .22 - j * .17, Math.sin(a) * (R - j * .015), .035, .075); add(Math.cos(a) * R, y - .28 - d * .17, Math.sin(a) * R, .05, .13); }
  for (const [R0, y0, R1, y1, n] of [[1.75, -3.6, 2.5, -4.25, 16], [1.0, -2.85, 1.75, -3.4, 14], [.15, -2.0, 1.0, -2.65, 10], [2.5, -4.6, .15, -5.7, 20]]) for (let k = 0; k < n; k++) { const a = (k + .25) / n * 2 * Math.PI; for (let j = 1; j < 12; j++) { const t = j / 12, r = R0 + (R1 - R0) * t; add(Math.cos(a) * r, y0 + (y1 - y0) * t - .28 * Math.sin(Math.PI * t), Math.sin(a) * r, .034, .05); } }
  const glass = new THREE.InstancedMesh(oc, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: uni, vertexShader: COMMON + /* glsl */`
      out vec3 vP, vN; out float vR; void main(){ float r=fract(sin(dot(instanceMatrix[3].xyz,vec3(12.9,78.2,37.7)))*4375.5); vec3 p=(instanceMatrix*vec4(position,1.)).xyz; float hang=.02*sin(uT*(7.+r*5.)+r*40.)*(.15+1.6*uBass);
      float an=hang*6.+uT*(.2+r*.3)+r*6.; mat2 R=mat2(cos(an),-sin(an),sin(an),cos(an)); vec3 c=instanceMatrix[3].xyz; p.xz=c.xz+R*(p.xz-c.xz); p.x+=hang; p.z+=.02*cos(uT*(6.+r*6.)+r*20.)*(.15+1.6*uBass);
      vec4 q=modelMatrix*vec4(p,1.); vP=q.xyz; vec3 n=normalize(normal/vec3(1.,2.,1.)); n.xz=R*n.xz; vN=mat3(modelMatrix)*n; vR=r; gl_Position=projectionMatrix*viewMatrix*q; }`, fragmentShader: COMMON + LIGHT + /* glsl */`
      in vec3 vP, vN; in float vR; layout(location=0) out vec4 o; void main(){ if(vP.y<uClipY) discard; vec3 N=normalize(vN), V=normalize(uCam-vP); vec3 T=refract(-V,N,.66), R=reflect(-V,N);
        vec3 c=textureLod(uTiny,fract(T.xy*1.7+vR*3.),1.5).rgb*(uPic*uCurtain*.8+uFlood*uGlow*1.0)*(.25+.75*sat(T.z*-.5+.5+uFlood*sat(-T.y)));
        float s=pow(sat(.5+.5*sin(dot(T,vec3(23.,31.,17.))+vR*30.)),14.); vec3 warm=vec3(1.,.66,.34)*(uHouse*(.35+5.*s)+uSconce*(.02+.30*s));
        c+=textureLod(uTiny,vec2(.5),5.).rgb*s*2.5*(uPic*uCurtain+uFlood); c+=pow(1.-abs(dot(N,V)),3.)*.15*warm; o=vec4(c+warm,1.); }` }), C.length);
  C.forEach((m, i) => glass.setMatrixAt(i, m)); glass.frustumCulled = false; chand.add(glass); group.add(chand);
  return { group, arch, seats, curtain, chand };
}
