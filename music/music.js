/* /music/: the page script. It reads the radio's catalogue and the video channels live and draws the page.
   Nothing here names a song, a video or an album: link.js (window.ASMusic) does the matching.
   Drawings (the valley, the sleeves, the traces) are made here from the data, on canvas 2D, once. */
(function () {
  'use strict';
  var A = window.ASMusic;
  var $ = function (id) { return document.getElementById(id); };
  var MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  var reduceMQ = matchMedia('(prefers-reduced-motion: reduce)');
  var D = null, idxOk = false, chOk = false, resolveReady, gen = 0, settled = false;
  var ready = new Promise(function (r) { resolveReady = r; });
  window.__music = { ready: ready, get data() { return D; }, rebuild: function (i, c) { idxOk = !!i; chOk = !!c; D = A.build(i || {}, c || {}); shown = 12; pairsOpen = false; render(); }, beat: function (b) { PL.running = false; if (PL.raf) { cancelAnimationFrame(PL.raf); PL.raf = 0; } PL.hold = true; if (PL.ctx) drawPulse(b); } };
  var fontsReady = (document.fonts && document.fonts.ready) ? document.fonts.ready.catch(function () {}) : Promise.resolve();
  var GAMEP = 'greytide';

  // ---------- helpers ----------
  function h(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function pad(n) { return String(n).padStart(2, '0'); }
  function clock(sec) { var t = Math.round(sec || 0), hh = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60; return hh ? hh + ':' + pad(m) + ':' + pad(s) : m + ':' + pad(s); }
  function dm(d) { var p = String(d || '').split('-'); return p.length === 3 && MONTHS[+p[1] - 1] ? pad(+p[2]) + ' ' + MONTHS[+p[1] - 1] : ''; }
  function dmy(d) { var p = String(d || '').split('-'); return p.length === 3 && MONTHS[+p[1] - 1] ? pad(+p[2]) + ' ' + MONTHS[+p[1] - 1] + ' ' + p[0] : ''; }
  function fnv(s) { var x = 0x811c9dc5; s = String(s); for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 0x01000193) >>> 0; } return x >>> 0; }
  function ext(a) { a.target = '_blank'; a.rel = 'noopener'; return a; }
  function clear(e) { while (e.firstChild) e.removeChild(e.firstChild); return e; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function isPhone() { return innerWidth <= 760; }
  function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }
  var ICONS = {
    out: '<svg class="ic out" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13 13 3M5 3h8v8"/></svg>',
    tri: '<svg class="ic tri" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 1.5 14 8 3 14.5z"/></svg>',
    right: '<svg class="ic" viewBox="0 0 32 32" aria-hidden="true"><path d="M3 16h26M19 6l10 10-10 10"/></svg>',
    close: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4l16 16M20 4 4 20"/></svg>',
    down: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v12M3 9l5 5 5-5"/></svg>'
  };
  function icon(n) { var s = document.createElement('span'); s.innerHTML = ICONS[n]; return s.firstChild; }
  function say(msg) { var l = $('live'); if (l) l.textContent = msg; }
  function lazy(el, fn) {
    if (!('IntersectionObserver' in window)) { fn(); return; }
    var io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); fn(); } }, { rootMargin: '500px 0px' });
    io.observe(el);
  }

  // ---------- noise (design recipe: seed 9) ----------
  var seedN = 9;
  function rand9() { return (seedN = (Math.imul(seedN, 1664525) + 1013904223) >>> 0) / 4294967296; }
  var TABLE = (function () { var t = new Array(8192); for (var i = 0; i < 8192; i++) t[i] = rand9(); return t; })();
  function noise(x) { var i = Math.floor(x), t = x - i, a = TABLE[i & 8191]; return a + (TABLE[(i + 1) & 8191] - a) * t * t * (3 - 2 * t) - 0.5; }
  function fb(x, o) { var s = 0, b = 1; o = o || 7; while (o--) { s += b * noise(x); x = 2.13 * x + 51.7; b *= 0.57; } return s; }
  function lcg(seed) { var s = seed >>> 0; return function () { return (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; }; }
  function ridge(u, t, phone, Y, S) {
    var z = (u - 0.5) * (phone ? 0.74 : 1), sin = Math.sin, cos = Math.cos, exp = Math.exp;
    var bell = function (d, w) { return exp(-d * d / w); };
    var mt = 0.45 * bell(z + 0.316 + 0.055 * sin(6 * t), 0.006) + 0.68 * bell(z - 0.334 + 0.13 * t, 0.005) + 0.35 * bell(z + 0.5, 0.024) + 0.46 * bell(z - 0.51, 0.02);
    return Y + S * (1.33 * t - mt * (0.73 + 0.35 * sin(8 * t + 1)) - 0.22 * fb(6 * u + 1.9 * t + 29, 8) - 0.13 * fb(17 * u - 4 * t + 81, 6)
      - 0.033 * fb(30 * u + 27 * t, 5) + 0.035 * sin(21 * u + 11 * t) - 0.13 * bell(z, 0.002) * cos(12 * t));
  }

  // ---------- grain ----------
  (function () {
    var c = document.createElement('canvas'); c.width = c.height = 256; var x = c.getContext('2d'), im = x.createImageData(256, 256), r = lcg(77);
    for (var i = 0; i < 65536; i++) { var white = r() < 0.5 ? 255 : 0, a = 0.04 * (r() + r()) / 2; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = white; im.data[i * 4 + 3] = Math.round(a * 255 * 2); }
    x.putImageData(im, 0, 0);
    document.documentElement.style.setProperty('--grain', 'url(' + c.toDataURL('image/png') + ')');
  })();

  // ---------- the mast (shared by the hero, the jackets and the end credits) ----------
  // local units: 100 tall, drawn with its foot at (x, y)
  function drawMast(c, x, y, ht, o) {
    o = o || {};
    var s = ht / 100;
    c.save(); c.translate(x, y); c.scale(s, s);
    c.fillStyle = '#120706';
    c.beginPath(); c.moveTo(-5, 0); c.lineTo(-0.9, -95); c.lineTo(0.9, -95); c.lineTo(5, 0); c.closePath(); c.fill();
    c.strokeStyle = '#ff8a3c'; c.lineWidth = 0.8 / s * s; c.beginPath(); c.moveTo(-5, 0); c.lineTo(-0.9, -95); c.moveTo(5, 0); c.lineTo(0.9, -95); c.stroke();
    c.strokeStyle = '#7a3a1c'; c.lineWidth = 0.6;
    for (var i = 0; i < 9; i++) { var yy = -10 - i * 9.4, w = 4.6 - (4.6 - 1) * (-yy / 95); c.beginPath(); c.moveTo(-w, yy); c.lineTo(w, yy - 4.6); c.moveTo(w, yy); c.lineTo(-w, yy - 4.6); c.stroke(); }
    c.strokeStyle = '#b36a3c'; c.lineWidth = 0.6;
    [[-78, 57], [-55, 32]].forEach(function (g) { [-1, 1].forEach(function (sd) { c.beginPath(); c.moveTo(0, g[0]); c.lineTo(sd * g[1], 0); c.stroke(); }); });
    c.fillStyle = '#ff9d55'; [-61, -69, -77].forEach(function (yy) { c.fillRect(-3, yy, 6, 1.2); });
    if (!o.noPin) {
      c.fillStyle = '#fff'; c.beginPath(); c.arc(0, -100, 1.8, 0, 6.2832); c.fill();
    }
    c.restore();
  }

  // ---------- jackets (generated prints) ----------
  var PAL = [['#180c10', '#ed2c0d', '#ffc466', '#fff3c1'], ['#081419', '#176665', '#8edfd2', '#fde7b9'], ['#100e1a', '#3e3a8e', '#ce97f8', '#ffdfa1'],
    ['#1c080f', '#ad1953', '#ff8c85', '#ffd8ac'], ['#161305', '#bd4a12', '#edb318', '#fcfad3'], ['#100c13', '#235897', '#64b9ea', '#f4eee1']];
  var GPAL = ['#091319', '#344856', '#8da4b2', '#f1e9d5'];
  function titleLines(t) {
    t = String(t || '').toUpperCase();
    if (t.length <= 29) return [t];
    var words = t.split(' '), a = '', i = 0;
    while (i < words.length && (a ? a + ' ' + words[i] : words[i]).length <= 29) { a = a ? a + ' ' + words[i] : words[i]; i++; }
    return [a || words[0], words.slice(a ? i : 1).join(' ')];
  }
  function drawJacket(cv, px, o) {
    var dpr = Math.min(2, window.devicePixelRatio || 1), S = Math.max(16, Math.round(px * dpr));
    cv.width = cv.height = S;
    var c = cv.getContext('2d'); if (!c) return;
    var u = S / 400; c.setTransform(u, 0, 0, u, 0, 0);
    var P = o.game ? GPAL : PAL[o.idx % 6], TOP = P[0], HOR = P[1], LIG = P[2], SUN = P[3];
    if (o.game) { P = GPAL; TOP = P[0]; HOR = P[1]; LIG = P[2]; SUN = P[3]; }
    var rnd = lcg(fnv(o.slug));
    var g = c.createLinearGradient(0, 0, 0, 400); g.addColorStop(0, TOP); g.addColorStop(170 / 400, HOR); g.addColorStop(340 / 400, LIG); g.addColorStop(1, LIG);
    c.fillStyle = g; c.fillRect(0, 0, 400, 400);
    c.save(); c.translate(190, 243); c.scale(250, 201);
    var gl = c.createRadialGradient(0, 0, 0, 0, 0, 1); gl.addColorStop(0, hexA(LIG, 0.7)); gl.addColorStop(1, hexA(LIG, 0));
    c.fillStyle = gl; c.beginPath(); c.arc(0, 0, 1, 0, 6.2832); c.fill(); c.restore();
    for (var i = 0; i < 410; i++) { var sx = rnd() * 400, sy = rnd() * 280, sr = 0.3 + Math.pow(rnd(), 3) * 1.1; c.fillStyle = hexA(SUN, 0.25 + rnd() * 0.6); c.beginPath(); c.arc(sx, sy, sr, 0, 6.2832); c.fill(); }
    var shape = o.idx % 4;
    function sunG(cx, cy, r) { var q = c.createLinearGradient(0, cy - r, 0, cy + r); q.addColorStop(0, SUN); q.addColorStop(1, LIG); return q; }
    function disc(cx, cy, r, f) { c.fillStyle = f; c.beginPath(); c.arc(cx, cy, r, 0, 6.2832); c.fill(); }
    if (shape === 0) disc(200, 200, 105, sunG(200, 200, 105));
    else if (shape === 1) { disc(265, 183, 90, sunG(265, 183, 90)); disc(282, 167, 87, TOP); }
    else if (shape === 2) {
      disc(172, 207, 129, sunG(172, 207, 129));
      c.save(); c.translate(172, 207); c.rotate(-0.4);
      for (var j = 0; j < 13; j++) { c.strokeStyle = j % 2 ? SUN : TOP; c.lineWidth = 1.3; c.beginPath(); c.ellipse(0, 0, 188 + 5 * j, 23 + j, 0, 0, Math.PI); c.stroke(); }
      c.restore();
    } else {
      disc(225, 184, 112, sunG(225, 184, 112));
      c.fillStyle = HOR; for (var k2 = 0; k2 < 27; k2++) c.fillRect(100, 168 + 5 * k2, 250, k2 / 7);
    }
    var q = (fnv(o.slug) % 771) / 11;
    for (var k = 0; k < 6; k++) {
      var y0 = 195 + 21 * k, y1 = 310 + 22 * k, f;
      if (k === 5) f = TOP; else { f = c.createLinearGradient(0, y0, 0, y1); f.addColorStop(0, TOP); f.addColorStop(1, HOR); }
      c.beginPath(); c.moveTo(0, 410);
      var ys = [];
      for (var x = 0; x <= 400; x++) { var y = 286 + 24 * k - 85 * Math.abs(x - 200) / 200 + 76 * fb(q + x / 96 + 5 * k) + 14 * fb(q + x / 23 + 9 * k); ys.push(y); c.lineTo(x, y); }
      c.lineTo(400, 410); c.closePath(); c.fillStyle = f; c.fill();
      c.strokeStyle = LIG; c.lineWidth = 1.7; c.beginPath(); for (var x2 = 0; x2 <= 400; x2++) { if (x2) c.lineTo(x2, ys[x2]); else c.moveTo(0, ys[0]); } c.stroke();
    }
    if (shape === 0 && !o.game || (shape === 0 && o.game)) {
      drawMast(c, 201, 309, 95, {});
      var gg = c.createRadialGradient(201, 214, 0, 201, 214, 22); gg.addColorStop(0, 'rgba(255,170,90,.7)'); gg.addColorStop(1, 'rgba(255,100,40,0)'); c.fillStyle = gg; c.fillRect(150, 170, 100, 90);
    }
    if (o.letters) {
      var lines = titleLines(o.title), fs = 49;
      c.fillStyle = SUN; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      lines.forEach(function (ln, li) {
        var size = lines.length > 1 ? 36 : fs; c.font = size + 'px Anton, Impact, sans-serif';
        var w = c.measureText(ln).width; if (w > 354) size = size * 354 / w;
        c.font = size + 'px Anton, Impact, sans-serif'; c.fillText(ln, 200, 64 + li * 44);
      });
      c.font = '19px VT323, monospace'; c.fillStyle = hexA(SUN, 0.85);
      c.textAlign = 'left'; c.fillText('N O B O D Y   F M', 70, 378);
      c.textAlign = 'center'; c.fillText('/', 270, 378);
      c.textAlign = 'right'; c.fillText(pad((o.ord != null ? o.ord : o.idx) + (o.ord != null ? 0 : 1)), 330, 378);
    }
  }
  function hexA(hex, a) { var n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }
  // an element that shows a cover or, if it is missing or fails, a generated print
  function artEl(o, px, cover, cls) {
    var wrap = h('div', cls || 'artw'); wrap.style.width = '100%'; wrap.style.height = '100%';
    function gen() { var cv = h('canvas'); cv.setAttribute('aria-hidden', 'true'); cv.className = 'gen'; clear(wrap); wrap.appendChild(cv); lazy(wrap, function () { fontsReady.then(function () { drawJacket(cv, px, o); }); }); }
    if (cover) {
      var im = new Image(); im.alt = ''; im.decoding = 'async'; im.loading = 'lazy'; im.width = 400; im.height = 400; im.src = A.coverUrl(cover);
      im.onerror = gen; wrap.appendChild(im);
    } else gen();
    return wrap;
  }

  // ---------- the hero: the valley ----------
  var HG = null, PL = { raf: 0, last: 0, t0: 0, vis: true, running: false, bpm: 118 };
  function geom() {
    var hero = $('hero'), W = hero.clientWidth, H = hero.clientHeight, phone = W <= 760;
    var sy = H / (phone ? 788 : 1008), kW = phone ? 1 : clamp(W / 1920, 0.76, 1), tk = phone ? 1 : Math.min(kW, sy);
    return { W: W, H: H, phone: phone, sy: sy, tk: tk, cx: W / 2, Y: (phone ? 317 : 440) * sy, S: (phone ? 142 : 261) * sy, mb: (phone ? 327 : 447) * sy, mh: (phone ? 70 : 114) * sy, fade: (phone ? 163 : 260) * sy, base: (phone ? 285 : 462) * sy };
  }
  function sizeCanvas(cv, W, H, maxd) {
    var d = Math.min(maxd, window.devicePixelRatio || 1, Math.sqrt(4e6 / (W * H)));
    cv.width = Math.round(W * d); cv.height = Math.round(H * d); var c = cv.getContext('2d'); if (!c) return null; c.setTransform(d, 0, 0, d, 0, 0); return c;
  }
  function paintSky(g) {
    var c = sizeCanvas($('cv-sky'), g.W, g.H, 2); if (!c) return;
    c.fillStyle = '#0c0909'; c.fillRect(0, 0, g.W, g.H);
    var gl = [[0.68 * g.W, (g.phone ? 287 : 505), [159, 27, 6, 0.53]], [0.63 * g.W, (g.phone ? 160 : 325), [255, 55, 0, 0.77]], [0.48 * g.W, (g.phone ? 90 : 184), [255, 106, 38, 1]]];
    gl.forEach(function (e) {
      c.save(); c.translate(g.cx, g.Y); c.scale(e[0], e[1] * g.sy);
      var r = c.createRadialGradient(0, 0, 0, 0, 0, 1), k = e[2];
      r.addColorStop(0, 'rgba(' + k[0] + ',' + k[1] + ',' + k[2] + ',' + k[3] + ')'); r.addColorStop(1, 'rgba(' + k[0] + ',' + k[1] + ',' + k[2] + ',0)');
      c.fillStyle = r; c.beginPath(); c.arc(0, 0, 1, 0, 6.2832); c.fill(); c.restore();
    });
    var rn = lcg(62), n = g.phone ? 480 : 2000;
    for (var i = 0; i < n; i++) { var x = rn() * g.W, y = rn() * g.Y, r2 = 0.25 + Math.pow(rn(), 4), a = rn() * 0.72; c.fillStyle = 'rgba(255,207,152,' + a.toFixed(3) + ')'; c.beginPath(); c.arc(x, y, r2, 0, 6.2832); c.fill(); }
  }
  function paintTerrain(g, cv) {
    var c = sizeCanvas(cv, g.W, g.H, 2); if (!c) return false;
    c.clearRect(0, 0, g.W, g.H);
    if (g.fin) {
      c.fillStyle = '#0c0909'; c.fillRect(0, 0, g.W, g.H);
      [[0.66 * g.W, 160, 'rgba(255,56,0,.73)'], [0.47 * g.W, 71, 'rgba(255,106,42,.86)']].forEach(function (e) {
        c.save(); c.translate(g.cx, g.Y); c.scale(e[0], e[1] * g.sy); var r = c.createRadialGradient(0, 0, 0, 0, 0, 1); r.addColorStop(0, e[2]); r.addColorStop(1, 'rgba(255,56,0,0)'); c.fillStyle = r; c.beginPath(); c.arc(0, 0, 1, 0, 6.2832); c.fill(); c.restore();
      });
    }
    var songs = (D && D.songs) || [], cnt = songs.length, n = cnt ? clamp(cnt, 160, 320) : 223, step = g.phone ? 1 : 2, pts = Math.floor(g.W / step) + 2;
    var wf = g.phone ? 0.76 : 1, rn = lcg(62); for (var burn = 0; burn < (g.phone ? 480 : 2000) * 3; burn++) rn();
    for (var i = 0; i < n; i++) {
      var t = n > 1 ? i / (n - 1) : 0, s = cnt ? songs[Math.floor(i * cnt / n)] : null, nb = s && s.numbers || {};
      var v = clamp(num(nb.onsets_per_s, 3) / 6, 0, 1), hot = Math.pow(0.5 + 0.5 * Math.cos(31 * t - 0.6), 3);
      var op = clamp((0.28 + 0.7 * hot + 0.2 * v) * clamp(1.35 - 1.48 * t, 0, 1), 0, 1);
      var ys = new Float32Array(pts), p = new Path2D();
      for (var j = 0; j < pts; j++) { var x = Math.min(j * step, g.W), y = ridge(x / g.W, t, g.phone, g.Y, g.S); ys[j] = y; if (j) p.lineTo(x, y); else p.moveTo(x, y); }
      var q = new Path2D(p); q.lineTo(g.W, g.H + 2); q.lineTo(0, g.H + 2); q.closePath();
      c.globalAlpha = 1; c.fillStyle = '#100607'; c.fill(q);
      var col, lw; if (i % 12 === 0) { col = '#ffae65'; lw = 2; } else if (i % 4 === 0) { col = '#ff662c'; lw = 1; } else { col = '#ff481b'; lw = 1; }
      c.globalAlpha = op; c.strokeStyle = col; c.lineWidth = lw * wf; c.stroke(p);
      if (t < 0.61 && op > 0.02) {
        var nf = g.phone ? 76 : 320; c.fillStyle = '#ff9560';
        for (var f = 0; f < nf; f++) { var fx = rn() * g.W, fi = fx / step, i0 = Math.floor(fi), fy = ys[i0] + (ys[Math.min(pts - 1, i0 + 1)] - ys[i0]) * (fi - i0); fy -= Math.pow(rn(), 6) * 0.16 * g.S; c.globalAlpha = rn() * op; c.fillRect(fx, fy, rn() * 1.9, 0.5 + rn() * 1.3); }
      }
    }
    c.globalAlpha = 1;
    c.save(); c.globalCompositeOperation = 'lighter';
    [[0.27 * g.W, 128 * g.sy, 'rgba(255,58,0,.333)'], [100, 32 * g.sy, 'rgba(255,67,17,.353)']].forEach(function (e) {
      c.save(); c.translate(g.cx, g.mb); c.scale(e[0], e[1]); var r = c.createRadialGradient(0, 0, 0, 0, 0, 1); r.addColorStop(0, e[2]); r.addColorStop(1, 'rgba(255,58,0,0)'); c.fillStyle = r; c.beginPath(); c.arc(0, 0, 1, 0, 6.2832); c.fill(); c.restore();
    });
    c.restore();
    drawMast(c, g.cx, g.mb, g.mh, { noPin: true });
    // pin + glint (the pulse layer adds the breathing glow)
    c.save(); c.fillStyle = '#fff'; c.beginPath(); c.arc(g.cx, g.mb - g.mh * 1.0, 1.8 * g.mh / 100, 0, 6.2832); c.fill(); c.restore();
    var fd = c.createLinearGradient(0, g.mb, 0, g.mb + g.fade); fd.addColorStop(0, 'rgba(12,9,9,0)'); fd.addColorStop(1, 'rgba(12,9,9,1)');
    c.fillStyle = fd; c.fillRect(0, g.mb, g.W, g.H - g.mb);
    c.fillStyle = '#0c0909'; c.fillRect(0, g.mb + g.fade, g.W, g.H);
    if (g.fin) {
      var tip = g.mb - g.mh; c.save(); c.globalCompositeOperation = 'lighter';
      [[7, 'rgba(255,60,30,.9)'], [30, 'rgba(255,60,20,.45)']].forEach(function (e) { var R = e[0] * g.mh / 100, rr = c.createRadialGradient(g.cx, tip, 0, g.cx, tip, R); rr.addColorStop(0, e[1]); rr.addColorStop(1, 'rgba(255,60,20,0)'); c.fillStyle = rr; c.beginPath(); c.arc(g.cx, tip, R, 0, 6.2832); c.fill(); });
      c.restore();
    }
    return true;
  }
  function paintStatic(g) {
    if (!paintTerrain(g, $('cv-front'))) {   // no 2D canvas: the same horizon in CSS
      $('hero').style.background = 'radial-gradient(ellipse 68% 50% at 50% 44%,#ff6a26,#9f1b06 45%,#0c0909 80%)';
    }
  }
  // station signature + pulse overlay
  function drawSig(ph) {
    var cv = $('cv-sig'), c = cv.getContext('2d'); if (!c) return; var phone = isPhone(), W = phone ? 74 : 116, Hh = phone ? 30 : 40, pitch = phone ? 3 : 5;
    if (cv.width !== W * 2) { cv.width = W * 2; cv.height = Hh * 2; }
    c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, W, Hh); c.fillStyle = '#ff492b';
    var half = phone ? 13 : 19;
    for (var i = -7; i <= 7; i++) { var hh = half * (0.4 + 0.6 * Math.pow(Math.cos(1.1 * i + ph), 2)) * (1 - Math.abs(i) / 10); c.fillRect(W / 2 + i * pitch - 1, Hh / 2 - hh, 2, hh * 2); }
  }
  function sizePulse(g) {
    var cv = $('cv-pulse'); var c = sizeCanvas(cv, g.W, g.H, 1); PL.ctx = c; PL.g = g;
    var m = 'linear-gradient(to bottom,#000 0,#000 ' + Math.round(g.mb) + 'px,transparent ' + Math.round(g.mb + g.fade) + 'px)';
    cv.style.webkitMaskImage = cv.style.maskImage = m;
  }
  function drawPulse(b) {
    var g = PL.g, c = PL.ctx; if (!c) return; var W = g.W; c.clearRect(0, 0, W, g.H);
    var ph = b / 4, env = b < 0.6 ? b / 0.6 : (b < 12 ? 1 : clamp(1 - (b - 12) / 4, 0, 1));
    c.globalCompositeOperation = 'lighter';
    var tip = g.mb - g.mh * 1.0;
    if (env > 0.002) {
      var r0 = 0.15 * W * ph;
      for (var i = 0; i < 4; i++) {
        var r = r0 + i * (g.phone ? 5 : 11); c.strokeStyle = 'rgba(255,136,83,' + (0.56 * (1 - 0.23 * i) * env).toFixed(3) + ')'; c.lineWidth = i === 0 ? 1.55 : 1;
        c.beginPath(); c.ellipse(g.cx, tip, Math.max(r, 0.1), Math.max(r, 0.1) * 0.68, 0, 0, 6.2832); c.stroke();
      }
      [[g.Y - 25 * g.sy, 0.22 * W, (g.phone ? 122 : 245), 'rgba(255,67,0,.31)'], [g.Y - 40 * g.sy, 0.085 * W, (g.phone ? 102 : 160), 'rgba(255,153,39,.153)']].forEach(function (e) {
        [-1, 1].forEach(function (sd) {
          c.save(); c.translate(g.cx + sd * r0, e[0]); c.scale(e[1], e[2] * g.sy); var rr = c.createRadialGradient(0, 0, 0, 0, 0, 1); rr.addColorStop(0, e[3].replace(/[\d.]+\)$/, function (m) { return (parseFloat(m) * env).toFixed(3) + ')'; })); rr.addColorStop(1, 'rgba(255,67,0,0)'); c.fillStyle = rr; c.beginPath(); c.arc(0, 0, 1, 0, 6.2832); c.fill(); c.restore();
        });
      });
    }
    var pr = 1 + 0.26 * Math.sin(3 * ph), s2 = g.mh / 100;
    [[7, 'rgba(255,60,30,.85)'], [30, 'rgba(255,60,20,.28)']].forEach(function (e) {
      var R = e[0] * pr * s2 * (g.phone ? 1 : 1); var rr = c.createRadialGradient(g.cx, tip, 0, g.cx, tip, R); rr.addColorStop(0, e[1]); rr.addColorStop(1, 'rgba(255,60,20,0)'); c.fillStyle = rr; c.beginPath(); c.arc(g.cx, tip, R, 0, 6.2832); c.fill();
    });
    c.fillStyle = 'rgba(255,140,100,.22)'; c.fillRect(g.cx - 75 * s2, tip - 1, 150 * s2, 2);
    drawSig(ph);
  }
  function pulseLoop(now) {
    PL.raf = 0; if (!PL.running) return;
    if (now - PL.last >= 33) { PL.last = now; var beat = 60 / clamp(PL.bpm, 70, 180); var b = (((now - PL.t0) / 1000) / beat) % 16; drawPulse(b); }
    PL.raf = requestAnimationFrame(pulseLoop);
  }
  function pulseSync() {
    var go = !reduceMQ.matches && PL.vis && !document.hidden && PL.ctx && !PL.hold;
    if (go && !PL.running) { PL.running = true; PL.t0 = performance.now(); PL.last = 0; if (!PL.raf) PL.raf = requestAnimationFrame(pulseLoop); }
    else if (!go) { PL.running = false; if (PL.raf) { cancelAnimationFrame(PL.raf); PL.raf = 0; } if (PL.ctx) drawPulse(0); }
  }
  function fitH1() {
    var g = geom(), h1 = $('h1'), hero = $('hero'), fs = g.phone ? 199 : 413 * g.tk, ls = g.phone ? -4 : -9 * g.tk;
    h1.style.transform = 'translateX(-50%)'; h1.style.top = '0px'; h1.style.fontSize = fs + 'px'; h1.style.letterSpacing = ls + 'px';
    var cx = document.createElement('canvas').getContext('2d'); cx.font = fs + 'px Anton'; try { cx.letterSpacing = ls + 'px'; } catch (e) {}
    var m = cx.measureText('MUSIC'), inkW = m.actualBoundingBoxRight + m.actualBoundingBoxLeft;
    var box = $('h1t').getBoundingClientRect(), hr = hero.getBoundingClientRect(), adv = box.width, boxLeft = (g.W - adv) / 2;
    var inkCentre = boxLeft + (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2, c0 = inkCentre - g.W / 2;
    var sc = g.phone ? (g.W - 38) / inkW : Math.min(1, 0.92 * g.W / inkW), shift = -c0 * sc + (g.phone ? 0 : 8 * g.tk);
    h1.style.transform = 'translateX(calc(-50% + ' + shift.toFixed(2) + 'px)) scaleX(' + sc.toFixed(4) + ')';
    var bl = h1.querySelector('.bl').getBoundingClientRect(); h1.style.top = (g.base - (bl.bottom - hr.top)) + 'px';
    $('sig').style.setProperty('--sigtop', ((g.phone ? 42 : 31.5) * Math.min(1, g.sy)) + 'px');
  }
  function layoutLatest(g) {
    var ph = g.phone, jh = ph ? 66 : 76, hv = !!$('latest-video') && ph, up = hv ? 10 : 0;
    var set = function (id, b) { $(id).style.bottom = b + 'px'; };
    // bottom offsets from the bottom of the hero, taken from the design frames (see build-1.md)
    if (!ph) { set('l-kick', 325); set('l-title', 216); set('l-meta', 180); set('l-acts', jh + 20); }
    else { set('l-kick', 298 + up); set('l-title', 226 + up); set('l-meta', 191 + up); set('l-acts', hv ? jh + 8 : 111); }
    if (D && idxOk && D.songs[0]) {
      fitLatestTitle(); var t = $('l-title'), fs = parseFloat(getComputedStyle(t).fontSize) || 60, extra = Math.max(0, Math.round(t.offsetHeight - fs));
      if (extra > 2) $('l-kick').style.bottom = (parseFloat($('l-kick').style.bottom) + extra) + 'px';
    }
  }
  function heroAll() {
    var g = geom(); HG = g;
    $('l-kick').style.top = $('l-title').style.top = $('l-meta').style.top = $('l-acts').style.top = 'auto';
    paintSky(g); paintStatic(g); sizePulse(g); fitH1(); layoutLatest(g); pulseSync(); if (!PL.running && PL.ctx) drawPulse(0);
  }
  var heroTimer = 0;
  function onResize() { clearTimeout(heroTimer); heroTimer = setTimeout(function () { heroAll(); relayAlbums(); fitShelf(); finPaint(); }, 140); }

  // ---------- skeletons, failures ----------
  function tints(box, n, cls) { clear(box); for (var i = 0; i < n; i++) { var d = h('li', 'tint ' + cls); box.appendChild(d); } }
  function failBlock(msg) {
    var f = h('div', 'fail'); f.appendChild(h('span', null, msg));
    var b = h('button', null); b.type = 'button'; b.appendChild(h('span', null, 'Try again')); b.addEventListener('click', retry); f.appendChild(b); return f;
  }
  function skeleton() {
    var sl = $('song-list'); clear(sl); for (var i = 0; i < 12; i++) { var li = h('li', 'song tint'); li.style.height = '98px'; sl.appendChild(li); }
    clear($('songs-more'));
    var ag = $('album-grid'); clear(ag); for (var j = 0; j < 8; j++) { var a = h('li', 'album'); var art = h('div', 'art tint'); a.appendChild(art); var sp = h('div'); sp.style.height = '200px'; a.appendChild(sp); ag.appendChild(a); }
    layoutSpans();
    var vf = $('video-feature'); clear(vf); var vb = h('div', 'vbig tint'); vf.appendChild(vb);
    var pl = $('pair-list'); clear(pl); for (var k = 0; k < 3; k++) { var p = h('li', 'pair'); var st = h('div', 'stage tint'); p.appendChild(st); var sp2 = h('div'); sp2.style.height = '160px'; p.appendChild(sp2); pl.appendChild(p); } setPairS();
    clear($('pairs-more'));
    var gs = $('game-shelf'); clear(gs); for (var m = 0; m < 6; m++) { var g = h('li'); var cv = h('div', 'cov tint'); g.appendChild(cv); gs.appendChild(g); }
  }

  // ---------- latest ----------
  function fitLatestTitle() {
    var t = $('l-title'), ph = isPhone(), max = ph ? 64 : 99, min = ph ? 40 : 60, w = t.clientWidth; t.style.whiteSpace = 'nowrap'; t.style.lineHeight = '1';
    var fs = max; t.style.fontSize = fs + 'px';
    while (t.scrollWidth > w + 1 && fs > min) { fs -= 2; t.style.fontSize = fs + 'px'; }
    if (t.scrollWidth > w + 1) { t.style.whiteSpace = 'normal'; t.style.lineHeight = '1.02'; }
  }
  function renderLatest() {
    var kick = clear($('l-kick')), ttl = clear($('l-title')), meta = clear($('l-meta')), acts = clear($('l-acts'));
    if (!idxOk) {
      var sg = h('span', null); sg.id = 'ro-signal'; sg.appendChild(document.createTextNode('No signal  ')); var b = h('button', null, 'Try again'); b.type = 'button'; b.addEventListener('click', retry); sg.appendChild(b); kick.appendChild(sg); return;
    }
    var t = D.songs[0];
    if (!t) { kick.textContent = 'No songs yet'; return; }
    kick.appendChild(document.createTextNode('Latest song')); kick.appendChild(h('b', null, '/')); kick.appendChild(document.createTextNode(dmy(t.date)));
    ttl.textContent = t.title;
    var parts = []; if (num(t.bpm, 0)) parts.push(t.bpm + ' BPM'); if (t.key) parts.push(String(t.key)); if (num(t.duration, 0)) parts.push(clock(t.duration));
    parts.forEach(function (p, i) { if (i) meta.appendChild(h('i', null, '·')); meta.appendChild(document.createTextNode(p)); });
    var a = ext(h('a', 'btn')); a.id = 'latest-play'; a.href = A.trackUrl(t.slug); a.dataset.slug = t.slug;
    a.setAttribute('aria-label', 'Play ' + t.title + ' on Nobody FM' + (t.album ? ', from ' + t.album.title : '') + ', opens in a new tab');
    a.appendChild(icon('tri')); a.appendChild(h('span', null, 'Play on Nobody FM')); a.appendChild(icon('out')); acts.appendChild(a);
    var v = D.byTrack.get(t.slug);
    if (v) { var w = h('a', 'btn chip-video'); w.id = 'latest-video'; w.href = A.videoUrl(v.id); w.dataset.video = v.id; w.setAttribute('aria-label', 'Watch the video for ' + t.title); w.appendChild(icon('tri')); w.appendChild(h('span', null, 'Watch')); acts.appendChild(w); }
    PL.bpm = num(t.bpm, 120) || 120; if (HG) layoutLatest(HG); else fitLatestTitle();
  }
  function renderJumps() {
    var c = D ? [idxOk ? D.songs.length : '', idxOk ? D.albums.length : '', chOk ? D.videos.length : '', (idxOk && chOk) ? pairList().length : '', idxOk ? D.game.tracks.length : ''] : ['', '', '', '', ''];
    var names = ['Songs', 'Albums', 'Videos', 'Pairs', 'Game music'];
    Array.prototype.forEach.call($('jumps').querySelectorAll('a'), function (a, i) { a.querySelector('b').textContent = c[i] === '' ? '' : String(c[i]); a.setAttribute('aria-label', names[i] + (c[i] === '' ? '' : ', ' + c[i])); });
    $('c-songs').textContent = idxOk ? '/ ' + D.songs.length : ''; $('c-albums').textContent = idxOk ? '/ ' + D.albums.length : '';
    $('c-videos').textContent = chOk ? '/ ' + D.videos.length : ''; $('c-pairs').textContent = (idxOk && chOk) ? '/ ' + pairList().length : '';
    mastCounts();
  }
  function mastCounts() {   // slash and count sit just beyond the last cap of each title
    ['songs', 'albums', 'videos', 'pairs'].forEach(function (id) {
      var sec = $(id), hh = sec.querySelector('h2'), cn = sec.querySelector('.cnt'), r = document.createRange(); r.selectNodeContents(hh);
      var rects = r.getBoundingClientRect(), s = sec.querySelector('.mast').getBoundingClientRect();
      cn.style.left = (rects.right - s.left + 6) + 'px'; cn.style.top = (hh.offsetTop + (isPhone() ? 4 : 15 * (parseFloat(getComputedStyle(hh).fontSize) / 154))) + 'px';
    });
  }

  // ---------- songs ----------
  var shown = 12, traces = [];
  function songMeta(s) { var bits = []; bits.push(s.album ? s.album.title : 'Single'); var d = dm(s.date); if (d) bits.push(d); return bits; }
  function drawTrace(cv, s) {
    var cell = cv.parentNode, w = Math.round(cell.clientWidth), hh = Math.round(cell.clientHeight) || 98; if (!w) return;
    var d = Math.min(2, window.devicePixelRatio || 1), phone = isPhone(); cv.width = Math.round(w * d); cv.height = Math.round(hh * d);
    var c = cv.getContext('2d'); if (!c) return; c.setTransform(d, 0, 0, d, 0, 0);
    var nb = s.numbers || {}, k = fnv(s.slug) % 577, mood = String(s.mood || '').trim().toLowerCase(); if (mood) k += fnv(mood) % 37;
    var r = 1 + 1.1 * num(nb.onsets_per_s, 3), a = num(nb.boominess_pct, 25) / 75, bpm = num(s.bpm, 0) || 110, amp = phone ? 26 : 37, J = phone ? 7 : 13, ctr = hh / 2;
    var mult = nb.brightness_pct != null ? 0.94 + 0.12 * clamp(num(nb.brightness_pct, 0) / 10, 0, 1) : 1;
    c.strokeStyle = 'rgba(188,44,18,.55)'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(0, ctr); c.lineTo(w, ctr); c.stroke();
    for (var j = 0; j < J; j++) {
      c.beginPath();
      for (var x = 0; x <= w; x++) {
        var u = x / w, p = bpm * u / 4 + 0.25 * j + 4 * fb(k + u * r, 3) + 0.12 * a * j;
        var v = Math.sin(p) * (0.54 + 0.5 * fb(k + 5 * u, 4)) + 0.28 * fb(k + 5 * u * r + 0.014 * j, 5);
        var y = ctr + amp * Math.pow(Math.sin(Math.PI * u), 0.55) * v; if (x) c.lineTo(x, y); else c.moveTo(x, y);
      }
      c.strokeStyle = '#bc2c12'; c.globalAlpha = j === 0 ? 1 : 0.61 * mult; c.lineWidth = j === 0 ? (phone ? 0.8 : 0.95) : 0.8; c.stroke();
    }
    c.globalAlpha = 1;
  }
  function songRow(s, i) {
    var li = h('li', 'song'), v = D.byTrack.get(s.slug); li.dataset.slug = s.slug; if (v) li.classList.add('hasv');
    var meta = songMeta(s);
    var a = ext(h('a', 'row-play')); a.href = A.trackUrl(s.slug); a.dataset.slug = s.slug;
    a.setAttribute('aria-label', 'Play ' + s.title + ' on Nobody FM, ' + meta.join(', ') + (s.key ? ', ' + s.key : '') + (s.mood ? ', ' + s.mood : '') + ', opens in a new tab'); li.appendChild(a);
    li.appendChild(h('span', 'no', pad(i + 1)));
    var th = h('span', 'thumb'); th.setAttribute('aria-hidden', 'true'); th.appendChild(artEl({ slug: s.slug, idx: i, game: false, letters: false }, 68, s.album && s.album.cover_400 || null)); li.appendChild(th);
    var tt = h('span', 'tt'); tt.setAttribute('aria-hidden', 'true'); tt.appendChild(h('span', 'nm', s.title));
    var sub = h('span', 'sub'); meta.forEach(function (m, j) { if (j) sub.appendChild(h('i', null, '/')); sub.appendChild(document.createTextNode(m)); }); tt.appendChild(sub);
    var grp = h('span', 'sub grp', (num(s.bpm, 0) ? s.bpm + ' BPM · ' : '') + clock(s.duration)); tt.appendChild(grp); li.appendChild(tt);
    var plot = h('span', 'plot'); plot.setAttribute('aria-hidden', 'true'); var cv = h('canvas'); plot.appendChild(cv); li.appendChild(plot);
    li.appendChild(h('span', 'bpm', num(s.bpm, 0) ? s.bpm + ' BPM' : '')); li.appendChild(h('span', 'dur', clock(s.duration)));
    var aw = h('span', 'act-w');
    if (v) { var vl = h('a', 'vid chip-video'); vl.href = A.videoUrl(v.id); vl.dataset.video = v.id; vl.setAttribute('aria-label', 'Watch the video for ' + s.title); vl.appendChild(icon('tri')); vl.appendChild(document.createTextNode('Video')); aw.appendChild(vl); }
    var act = h('span', 'act'); act.setAttribute('aria-hidden', 'true'); act.appendChild(h('span', 'w', 'Play')); act.appendChild(icon('out')); aw.appendChild(act); li.appendChild(aw);
    traces.push({ cv: cv, s: s, done: false }); var tr = traces[traces.length - 1]; lazy(li, function () { tr.done = true; drawTrace(cv, s); });
    li.addEventListener('touchstart', function () { li.classList.add('press'); }, { passive: true });
    ['touchend', 'touchcancel'].forEach(function (e) { li.addEventListener(e, function () { setTimeout(function () { li.classList.remove('press'); }, 160); }, { passive: true }); });
    return li;
  }
  function moreRow() {
    var box = clear($('songs-more')), n = D.songs.length;
    if (shown < n) {
      var nx = Math.min(12, n - shown), b = h('button', 'more-row'); b.id = 'more-songs'; b.type = 'button'; b.appendChild(h('span', null, 'Show ' + nx + ' more')); b.insertAdjacentHTML('beforeend', '<svg class="ic" viewBox="0 0 22 22" aria-hidden="true"><path d="M11 3v16M3 11h16"/></svg>');
      b.addEventListener('click', function () {
        var first = $('song-list').children.length, nn = Math.min(shown + 12, n), ol = $('song-list'), f = document.createDocumentFragment();
        for (var i = shown; i < nn; i++) f.appendChild(songRow(D.songs[i], i)); shown = nn; ol.appendChild(f); gridPos();
        say(nx + ' more songs shown, ' + shown + ' of ' + n); moreRow(); var l = ol.children[first] && ol.children[first].querySelector('.row-play'); focusSafe(l);
      }); box.appendChild(b);
    } else if (n) {
      var a = ext(h('a', 'more-row')); a.href = A.radioHome; a.id = 'all-songs'; a.appendChild(h('span', null, 'All ' + n + ' songs on Nobody FM')); a.appendChild(icon('out')); a.firstChild.nextSibling.style.width = '22px'; box.appendChild(a);
    }
  }
  function gridPos() {
    var led = $('ledger'), old = led.querySelector('.ledgrid'); if (old) old.remove();
    var first = $('song-list').querySelector('.plot'); if (!first || !D) return;
    var lr = led.getBoundingClientRect(), pr = first.getBoundingClientRect(); if (!pr.width) return;
    var g = h('div', 'ledgrid'); g.setAttribute('aria-hidden', 'true'); var ph = isPhone();
    g.style.left = (pr.left - lr.left) + 'px'; g.style.width = pr.width + 'px'; g.style.backgroundSize = (ph ? 12 : 20) + 'px 16px'; g.style.backgroundPosition = '50% 0'; led.appendChild(g);
  }
  function renderSongs() {
    var ol = clear($('song-list')), more = clear($('songs-more')); traces = [];
    if (!idxOk) { secFail($('ledger'), "The radio's catalogue did not load."); return; }
    if (!D.songs.length) { secNote($('ledger'), 'No songs yet'); return; }
    var f = document.createDocumentFragment(); for (var i = 0; i < Math.min(shown, D.songs.length); i++) f.appendChild(songRow(D.songs[i], i)); ol.appendChild(f); moreRow();
    requestAnimationFrame(gridPos);
  }
  function repaintTraces() { traces.forEach(function (t) { if (t.done) drawTrace(t.cv, t.s); }); gridPos(); }

  // ---------- albums ----------
  function layoutSpans() {
    var items = Array.prototype.filter.call($('album-grid').children, function (e) { return !e.classList.contains('spread'); }), n = items.length, W = innerWidth, sp = [], i;
    if (W >= 1280) {
      var a = Math.floor(n / 4); while (a > 0 && (n - 4 * a) % 3) a--; if (a === 0 && n % 3) { a = 0; }
      var b = a ? (n - 4 * a) / 3 : Math.ceil(n / 3);
      for (i = 0; i < n; i++) sp.push(i < 4 * a ? 3 : 4);
      if (!a && n % 3) { var rem = n % 3; for (i = n - rem; i < n; i++) sp[i] = 12 / rem > 6 ? 4 : 6; }
    } else if (W > 760) { for (i = 0; i < n; i++) sp.push(4); var r = n % 3; if (r === 1 && n >= 4) { for (i = n - 4; i < n; i++) sp[i] = 6; } else if (r === 2) { sp[n - 1] = 6; sp[n - 2] = 6; } }
    items.forEach(function (li, j) { li.style.gridColumn = 'span ' + (sp[j] || 3); });
  }
  function albumTile(al, i) {
    var li = h('li', 'album'); li.dataset.album = al.slug;
    var box = h('div', 'artbox'); box.style.position = 'relative'; var art = h('div', 'art'); art.setAttribute('aria-hidden', 'true');
    art.appendChild(artEl({ slug: al.slug, idx: i, title: al.title, letters: true, ord: i + 1 }, 400, al.cover_400 || null)); box.appendChild(art);
    var vf = D.byAlbum.get(al.slug);
    if (vf) { var fl = h('a', 'chip-film'); fl.href = A.videoUrl(vf.id); fl.dataset.video = vf.id; fl.setAttribute('aria-label', 'Watch the full film for ' + al.title); fl.appendChild(icon('tri')); fl.appendChild(document.createTextNode('Full film')); box.appendChild(fl); }
    li.appendChild(box);
    var ok = albumOk(al);
    if (ok) { var ap = ext(h('a', 'album-play')); ap.href = A.albumUrl(al); ap.dataset.album = al.slug; ap.setAttribute('aria-label', 'Play ' + al.title + ' on Nobody FM, opens in a new tab'); li.appendChild(ap); }
    li.appendChild(h('h3', 'an', al.title));
    var acts = h('div', 'acts'), n = al.items ? al.items.length : 0;
    if (!n) { li.classList.add('empty'); var em = h('span', 'none', 'No tracks yet'); acts.appendChild(em); li.appendChild(acts); return li; }
    var tb = h('button', 'tr'); tb.type = 'button'; tb.id = 'tr-' + al.slug; tb.setAttribute('aria-expanded', 'false'); tb.setAttribute('aria-controls', 'panel-' + al.slug);
    tb.setAttribute('aria-label', n + ' tracks, ' + al.title + (vf ? ', has a full film' : '') + (al.items && al.items.length ? ', ' + my(al) : ''));
    var cs = h('span', null, String(n)); cs.appendChild(h('span', 'w', ' tracks')); tb.appendChild(cs); tb.appendChild(h('span', 'pl')); tb.addEventListener('click', function () { toggleAlbum(al, li, tb); });
    acts.appendChild(tb); if (ok) { var pp = h('span', 'pp'); pp.setAttribute('aria-hidden', 'true'); pp.appendChild(document.createTextNode('Play')); pp.appendChild(icon('out')); acts.appendChild(pp); } li.appendChild(acts);
    return li;
  }
  function albumOk(al) { return !!(al && al.tracks && al.tracks.length && al.items && al.items.length && al.items[0] && al.items[0].slug === al.tracks[0]); }
  function focusSafe(el) {
    if (!el) return; el.focus({ preventScroll: true });
    var r = el.getBoundingClientRect(), bar = isPhone() ? 56 : 72;
    if (r.top < bar + 8 || r.bottom > innerHeight - 8) scrollTo({ top: Math.max(0, scrollY + r.top - Math.max(bar + 16, (innerHeight - r.height) / 2)), behavior: 'instant' });
  }
  function my(al) { var m = al.items && al.items.length ? al.items[0].date : ''; var p = String(m || '').split('-'); return p.length === 3 && MONTHS[+p[1] - 1] ? 'released ' + MONTHS[+p[1] - 1] + ' ' + p[0] : ''; }
  var openPanel = null;
  function relayAlbums() {
    layoutSpans();
    if (openPanel) placePanel(openPanel.li, openPanel.panel);
  }
  function lastInRow(li) { var grid = $('album-grid'), items = Array.prototype.filter.call(grid.children, function (e) { return !e.classList.contains('spread'); }), top = li.offsetTop, last = li; items.forEach(function (e) { if (e.offsetTop === top) last = e; }); return last; }
  function placePanel(li, panel) { var last = lastInRow(li); if (last.nextSibling !== panel) last.parentNode.insertBefore(panel, last.nextSibling); sizePanel(panel); }
  function sizePanel(panel) {
    var sr = panel.querySelector('.sr'), w = sr ? sr.clientWidth : 0, n = +panel.dataset.n, two = n > 8 && w >= 980;
    panel.classList.toggle('two', two); panel.classList.toggle('cmp', !!w && (two ? (w - 46) / 2 : w) < 460);
    panel.style.setProperty('--half', Math.ceil(n / 2));
  }
  function closeAlbum(restore) {
    if (!openPanel) return; var p = openPanel; openPanel = null; p.btn.setAttribute('aria-expanded', 'false'); p.panel.remove(); if (restore) focusSafe(p.btn);
  }
  function toggleAlbum(al, li, btn) {
    if (openPanel && openPanel.al === al) { closeAlbum(true); return; }
    closeAlbum(false);
    var panel = buildPanel(al); btn.setAttribute('aria-expanded', 'true'); openPanel = { al: al, li: li, btn: btn, panel: panel };
    placePanel(li, panel);
    var top = panel.getBoundingClientRect().top + scrollY - (isPhone() ? 56 : 72); scrollTo({ top: top, behavior: reduceMQ.matches ? 'auto' : 'smooth' });
    var hd = panel.querySelector('h3'); hd.focus({ preventScroll: true });
    if (!reduceMQ.matches && panel.animate) track(panel.animate([{ clipPath: 'inset(0 0 8% 0)', opacity: 0.75 }, { clipPath: 'inset(0 0 0% 0)', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.75,.25,1)' }));
  }
  function buildPanel(al) {
    var idx = D.albums.indexOf(al), items = al.items || [], panel = h('li', 'spread'); panel.id = 'panel-' + al.slug; panel.dataset.album = al.slug; panel.dataset.n = items.length;
    panel.setAttribute('role', 'region'); panel.setAttribute('aria-label', al.title + ', tracks');
    var pa = '#6431b57a'; if (!al.cover_1400 && !al.cover_400) { var pl = PAL[idx % 6][1]; pa = hexA(pl, 0.35); } panel.style.setProperty('--pa', pa);
    var cl = h('button', 'cl'); cl.type = 'button'; cl.setAttribute('aria-label', 'Close the track list'); cl.appendChild(icon('close')); cl.addEventListener('click', function () { closeAlbum(true); }); panel.appendChild(cl);
    var sp = h('div', 'sp'), sl = h('div', 'sl'), sr = h('div', 'sr');
    var big = h('div', 'big'); big.setAttribute('aria-hidden', 'true'); big.appendChild(artEl({ slug: al.slug, idx: idx, title: al.title, letters: true, ord: idx + 1 }, 560, al.cover_1400 || al.cover_400 || null)); sl.appendChild(big);
    var sb = h('div', 'sbtn'), first = items[0] || null;
    if (albumOk(al)) { var pa2 = ext(h('a', 'btn amb')); pa2.href = A.albumUrl(al); pa2.setAttribute('aria-label', 'Play the album ' + al.title + ' on Nobody FM, opens in a new tab'); pa2.appendChild(icon('tri')); pa2.appendChild(h('span', null, 'Play album')); pa2.appendChild(icon('out')); pa2.dataset.album = al.slug; sb.appendChild(pa2); }
    var vf = D.byAlbum.get(al.slug);
    if (vf) { var f = h('a', 'btn pk chip-film-p'); f.href = A.videoUrl(vf.id); f.dataset.video = vf.id; f.setAttribute('aria-label', 'Watch the full film for ' + al.title); f.appendChild(icon('tri')); f.appendChild(h('span', null, 'Full film')); sb.appendChild(f); }
    var hd = h('div', 'hd'); var eb = h('p', 'eyebrow vt'); eb.appendChild(document.createTextNode('Album')); eb.appendChild(h('i', null, '/')); eb.appendChild(document.createTextNode(items.length + ' tracks')); hd.appendChild(eb);
    var h3 = h('h3', 'an'); h3.tabIndex = -1; var pt = String(al.title).split(/\s+·\s+/);
    if (pt.length === 2) { h3.appendChild(h('span', 'sp1', pt[0])); h3.appendChild(h('span', 'sep', ' · ')); h3.appendChild(h('span', 'sp2', pt[1])); } else h3.textContent = al.title; hd.appendChild(h3);
    var desc = al.description ? h('p', 'desc it', String(al.description).replace(/^./, function (m) { return m.toUpperCase(); })) : null;
    var ol = h('ol');
    items.forEach(function (t, j) {
      var r = h('li', 'trk'); r.dataset.slug = t.slug; var a = ext(h('a', 'row-play')); a.href = A.trackUrl(t.slug); a.dataset.slug = t.slug; a.setAttribute('aria-label', 'Play ' + t.title + ' on Nobody FM, track ' + (j + 1) + ', opens in a new tab'); r.appendChild(a);
      var n = h('span', 'n', pad(j + 1)); r.appendChild(n);
      var tx = h('span', 'tx'); tx.appendChild(h('span', 't', t.title)); tx.appendChild(h('span', 'bd', (num(t.bpm, 0) ? t.bpm + ' BPM · ' : '') + clock(t.duration))); r.appendChild(tx);
      var d = h('span', 'd', clock(t.duration)); r.appendChild(d);
      var v = D.byTrack.get(t.slug);
      if (v) { var tv = h('a', 'tv chip-video'); tv.href = A.videoUrl(v.id); tv.dataset.video = v.id; tv.setAttribute('aria-label', 'Watch the video for ' + t.title); tv.appendChild(icon('tri')); tv.appendChild(document.createTextNode('Video')); r.appendChild(tv); }
      var go = h('span', 'go'); go.setAttribute('aria-hidden', 'true'); go.appendChild(icon('out')); r.appendChild(go);
      ol.appendChild(r);
    });
    sr.appendChild(hd); if (desc) sr.appendChild(desc); sr.appendChild(ol);
    sp.appendChild(sl); sp.appendChild(sr); panel.appendChild(sp);
    // phone: the heading sits beside the small jacket, the buttons under the description
    sp.dataset.parts = '1'; sl.appendChild(sb); sizePanel(panel);
    return panel;
  }
  function renderAlbums() {
    var g = clear($('album-grid')); openPanel = null;
    if (!idxOk) { secFail(g, "The radio's catalogue did not load."); return; }
    if (!D.albums.length) { secNote(g, 'No albums yet'); return; }
    var f = document.createDocumentFragment(); D.albums.forEach(function (al, i) { f.appendChild(albumTile(al, i)); }); g.appendChild(f); layoutSpans();
  }

  function secFail(container, msg) { var f = failBlock(msg); f.setAttribute('data-f', '1'); container.style.display = 'none'; container.parentNode.insertBefore(f, container); }
  function secNote(container, msg) { var f = h('p', 'fail', msg); f.setAttribute('data-f', '1'); container.style.display = 'none'; container.parentNode.insertBefore(f, container); }
  function resetFails() { Array.prototype.forEach.call(document.querySelectorAll('[data-f]'), function (e) { e.remove(); }); ['album-grid', 'video-feature', 'pair-list', 'game-shelf', 'ledger'].forEach(function (id) { $(id).style.display = ''; }); }

  // ---------- videos ----------
  function isReady(v) { return v.ready !== false && !!v.id; }
  function featureList() {
    var out = [], seen = {}, chans = (D.videos.length ? D.videos : []);
    var byCh = []; chans.forEach(function (v) { if (!isReady(v)) return; var i = v.num - 1; (byCh[i] = byCh[i] || []).push(v); });
    byCh.forEach(function (list) { if (list && list[0] && out.length < 5) { out.push(list[0]); seen[list[0].id] = 1; } });
    var first = byCh.filter(Boolean)[0] || [];
    first.forEach(function (v) { if (out.length < 5 && !seen[v.id]) { out.push(v); seen[v.id] = 1; } });
    chans.forEach(function (v) { if (out.length < 5 && isReady(v) && !seen[v.id]) { out.push(v); seen[v.id] = 1; } });
    return out;
  }
  function vlabel(v) { return 'Watch ' + v.title + ', channel ' + pad(v.num) + (v.duration ? ', ' + clock(v.duration) : '') + (v.warning ? ', warning: ' + v.warning : ''); }
  function stillFor(v) { var d = h('div', 'stillimg', pad(v.num)); d.setAttribute('aria-hidden', 'true'); return d; }
  function posterImg(v, host, cropFor) {
    var im = new Image(); im.alt = ''; im.decoding = 'async'; im.loading = cropFor ? 'eager' : 'lazy'; im.width = 640; im.height = 360; im.src = A.posterUrl(v.id);
    im.onerror = function () { if (im.parentNode) im.parentNode.replaceChild(stillFor(v), im); };
    host.appendChild(im);
    if (cropFor) probeBars(v, im);
    return im;
  }
  function probeBars(v, im) {   // some posters carry black bars; crop them off symmetrically (up to 13% a side)
    try {
      var pr = new Image(); pr.crossOrigin = 'anonymous';
      pr.onload = function () {
        try {
          var c = document.createElement('canvas'); c.width = 96; c.height = 54; var x = c.getContext('2d'); x.drawImage(pr, 0, 0, 96, 54); var d = x.getImageData(0, 0, 96, 54).data, bars = 0;
          for (var col = 0; col < Math.floor(96 * 0.13); col++) { var dark = true; for (var row = 0; row < 54; row++) { var o = (row * 96 + col) * 4, o2 = (row * 96 + (95 - col)) * 4; if (d[o] + d[o + 1] + d[o + 2] > 40 || d[o2] + d[o2 + 1] + d[o2 + 2] > 40) { dark = false; break; } } if (dark) bars = col + 1; else break; }
          if (bars > 1) { var f = Math.min(0.13, bars / 96); im.style.setProperty('--c', (1 / (1 - 2 * f)).toFixed(3)); }
        } catch (e) { }
      };
      pr.src = A.posterUrl(v.id);
    } catch (e) { }
  }
  function radioLinkFor(v) {
    var m = v.match; if (!m) return null;
    var isA = m.type === 'album'; if (isA && !albumOk(m.album)) return null; var href = isA ? A.albumUrl(m.album) : A.trackUrl(m.track.slug), a = ext(h('a', 'chip-radio')); a.href = href; a.dataset.video = v.id; a.dataset.radio = isA ? m.album.slug : m.track.slug;
    a.setAttribute('aria-label', (isA ? 'Play the album for ' : 'Play ') + v.title + ' on Nobody FM, opens in a new tab'); return a;
  }
  function bigCard(v) {
    var box = h('div', 'vbig'); box.dataset.video = v.id;
    var img = h('div', 'img'); img.setAttribute('aria-hidden', 'true'); posterImg(v, img, true); box.appendChild(img); box.appendChild(h('div', 'shade'));
    var a = h('a', 'open vcard-open'); a.href = A.videoUrl(v.id); a.dataset.video = v.id; a.setAttribute('aria-label', vlabel(v)); box.appendChild(a);
    var tx = h('div', 'tx'); tx.setAttribute('aria-hidden', 'true');
    var top = h('div', 'top vt'); var l = h('span'); l.appendChild(document.createTextNode('CH ' + pad(v.num))); l.appendChild(h('i', null, '/')); l.appendChild(document.createTextNode(String(v.channel.name || '')));
    top.appendChild(l); top.appendChild(h('span', null, v.duration ? clock(v.duration) : '')); tx.appendChild(top);
    var ttl = h('h3', 'ttl an'); ttl.style.marginTop = 'auto'; if (v.warning) { var w = h('span', 'warn', String(v.warning)); w.style.display = 'block'; w.style.marginBottom = '8px'; tx.appendChild(w); }
    ttl.textContent = v.title; tx.appendChild(ttl);
    var ar = h('p', 'art2 vt'); ar.appendChild(document.createTextNode(String(v.artist || ''))); if (v.album) { ar.appendChild(h('i', null, '/')); ar.appendChild(document.createTextNode(String(v.album))); } tx.appendChild(ar);
    if (v.concept) tx.appendChild(h('p', 'cn it', String(v.concept).split(/[:;]\s|[.!?]\s/)[0].replace(/\.$/, '') + '…'));
    box.appendChild(tx);
    var wm = h('div', 'wm'); wm.setAttribute('aria-hidden', 'true'); wm.appendChild(icon('tri')); box.appendChild(wm);
    return box;
  }
  function smallCard(v) {
    var li = h('li', 'vcard'); li.dataset.video = v.id; var fr = h('div', 'fr'), img = h('div', 'img'); img.setAttribute('aria-hidden', 'true'); posterImg(v, img, false); fr.appendChild(img);
    fr.appendChild(h('span', 'tab', 'CH ' + pad(v.num)));
    var a = h('a', 'open vcard-open'); a.href = A.videoUrl(v.id); a.dataset.video = v.id; a.setAttribute('aria-label', vlabel(v)); li.appendChild(fr); li.appendChild(a);
    var ttl = h('h3', 'ttl'); ttl.setAttribute('aria-hidden', 'true'); if (v.warning) ttl.appendChild(h('span', 'warn', String(v.warning))); ttl.appendChild(document.createTextNode(String(v.title).replace(/\s+\(/, '\n('))); li.appendChild(ttl);
    var ft = h('div', 'ft'); ft.appendChild(h('span', null, v.duration ? clock(v.duration) : '')); var rl = radioLinkFor(v); if (rl) { rl.appendChild(document.createTextNode('Radio')); rl.appendChild(icon('out')); ft.appendChild(rl); } li.appendChild(ft);
    return li;
  }
  function renderVideos() {
    var box = clear($('video-feature'));
    if (!chOk) { secFail(box, 'The video list did not load.'); $('v-ch').textContent = ''; return; }
    var F = featureList(); $('v-ch').textContent = (D.videos.length ? new Set(D.videos.map(function (v) { return v.channel; })).size : 0) + ' channels';
    if (!F.length) { secNote(box, 'No videos yet'); return; }
    box.appendChild(h('div', 'spr')); box.lastChild.setAttribute('aria-hidden', 'true');
    box.appendChild(bigCard(F[0]));
    var rl = radioLinkFor(F[0]); if (rl) { rl.classList.add('vrow'); rl.style.cssText = 'display:inline-flex;align-items:center;gap:8px;min-height:44px;margin-top:10px;color:var(--amber);text-decoration:none;font:400 22px/1 VT323,monospace;letter-spacing:1px;text-transform:uppercase'; rl.appendChild(document.createTextNode('Radio')); rl.appendChild(icon('out')); rl.firstChild.nextSibling && 0; box.appendChild(rl); }
    var sb = h('div', 'spr b'); sb.setAttribute('aria-hidden', 'true'); box.appendChild(sb);
    var ul = h('ul', 'vgrid'); F.slice(1).forEach(function (v) { ul.appendChild(smallCard(v)); }); box.appendChild(ul);
    var end = h('a', 'vend'); end.href = '/music-videos/'; end.appendChild(h('span', null, 'All ' + D.videos.length + ' videos')); end.appendChild(icon('right')); box.appendChild(end);
  }

  // ---------- pairs ----------
  var pairsOpen = false;
  function pairList() { return D ? D.videos.filter(function (v) { return v.match && v.match.type === 'track'; }) : []; }
  function setPairS() { Array.prototype.forEach.call($('pair-list').children, function (li) { li.style.setProperty('--s', li.clientWidth + 'px'); }); }
  var ANIMS = [];
  function track(a) { if (a) { ANIMS.push(a); a.onfinish = a.oncancel = function () { var k = ANIMS.indexOf(a); if (k >= 0) ANIMS.splice(k, 1); }; } return a; }
  function pairItem(v, i) {
    var t = v.match.track, li = h('li', 'pair pre'); li.dataset.video = v.id; li.dataset.slug = t.slug;
    var stage = h('div', 'stage'), rec = h('div', 'rec'), disc = h('div', 'disc'); disc.setAttribute('aria-hidden', 'true'); var lbl = h('div', 'lbl'); var al = v.match.album, ai = al ? D.albums.indexOf(al) : -1;
    lbl.appendChild(artEl({ slug: al ? al.slug : t.slug, idx: ai >= 0 ? ai : i, letters: false }, 120, al && al.cover_400 || null)); disc.appendChild(lbl); disc.appendChild(h('div', 'hole')); rec.appendChild(disc); stage.appendChild(rec);
    var poster = h('div', 'poster'); poster.setAttribute('aria-hidden', 'true'); posterImg(v, poster, false); poster.appendChild(h('span', 'tabn', pad(i + 1))); stage.appendChild(poster); li.appendChild(stage);
    var nm = h('div', 'nm'); nm.appendChild(h('span', 't', v.title)); nm.appendChild(h('span', 'd', v.duration ? clock(v.duration) : (t.duration ? clock(t.duration) : ''))); li.appendChild(nm);
    if (v.warning) li.appendChild(h('span', 'warn', String(v.warning)));
    var ar = h('div', 'ar'), w = h('a', 'watch pair-watch'); w.href = A.videoUrl(v.id); w.dataset.video = v.id; w.setAttribute('aria-label', 'Watch the video for ' + v.title + (v.warning ? ', warning: ' + v.warning : ''));
    w.appendChild(icon('tri')); w.appendChild(h('span', null, 'Watch')); w.appendChild(h('span', 'hit w')); ar.appendChild(w);
    var p = ext(h('a', 'pp pair-play')); p.href = A.trackUrl(t.slug); p.dataset.slug = t.slug; p.setAttribute('aria-label', 'Play ' + t.title + ' on Nobody FM, opens in a new tab');
    p.appendChild(h('span', 'lb', 'Play')); p.appendChild(icon('out')); p.appendChild(h('span', 'hit p')); ar.appendChild(p); li.appendChild(ar);
    return li;
  }
  function pairVis() {
    var ph = isPhone(), items = $('pair-list').children, n = items.length;
    Array.prototype.forEach.call(items, function (li, i) { li.hidden = ph && !pairsOpen && i >= 8; });
    var box = clear($('pairs-more'));
    if (ph && !pairsOpen && n > 8) {
      var b = h('button', 'more-row'); b.type = 'button'; b.id = 'more-pairs'; b.appendChild(h('span', null, 'Show all ' + n)); b.insertAdjacentHTML('beforeend', '<svg class="ic" viewBox="0 0 22 22" aria-hidden="true"><path d="M11 3v16M3 11h16"/></svg>');
      b.addEventListener('click', function () { pairsOpen = true; pairVis(); say('All ' + n + ' pairs shown'); var l = items[8] && items[8].querySelector('a'); focusSafe(l); }); box.appendChild(b);
    }
    setPairS();
  }
  var pairIO = null;
  function renderPairs() {
    var ol = clear($('pair-list')); clear($('pairs-more'));
    if (!idxOk || !chOk) { secFail(ol, !idxOk ? "The radio's catalogue did not load." : 'The video list did not load.'); return; }
    var L = pairList(); if (!L.length) { secNote(ol, 'No pairs yet'); return; }
    var f = document.createDocumentFragment(); L.forEach(function (v, i) { f.appendChild(pairItem(v, i)); }); ol.appendChild(f); pairVis();
    if (pairIO) pairIO.disconnect();
    var go = function (li) { li.classList.remove('pre'); var rec = li.querySelector('.rec'), s = li.clientWidth; if (reduceMQ.matches || !rec.animate) return; track(rec.animate([{ transform: 'translateX(' + (-0.238 * s) + 'px)' }, { transform: 'translateX(' + (-0.119 * s) + 'px)', offset: 0.5 }, { transform: 'translateX(0)' }], { duration: 480, easing: 'ease-in-out' })); };
    if (reduceMQ.matches || !('IntersectionObserver' in window)) { Array.prototype.forEach.call(ol.children, function (li) { li.classList.remove('pre'); }); }
    else { pairIO = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { pairIO.unobserve(e.target); go(e.target); } }); }, { threshold: 0.25 }); Array.prototype.forEach.call(ol.children, function (li) { pairIO.observe(li); }); }
  }

  // ---------- game shelf ----------
  function shortTitle(t) { var s = String(t).replace(/^greytide\s*[·\-–:]\s*/i, ''); return s.trim() ? s : String(t); }
  function renderGame() {
    var sh = clear($('game-shelf'));
    if (!idxOk) { $('g-n').textContent = ''; $('g-na').textContent = ''; var f = failBlock("The radio's catalogue did not load."); f.setAttribute('data-f', '1'); f.style.cssText = 'position:absolute;left:0;top:calc(526px*var(--k) + 93px);color:var(--bone);padding:0'; sh.style.display = 'none'; sh.parentNode.insertBefore(f, sh); return; }
    var G = D.game; $('g-n').textContent = G.tracks.length; $('g-na').textContent = G.albums.length + ' albums';
    if (!G.albums.length) { var ge = h('li', 'gempty', 'No game music yet'); sh.appendChild(ge); $('g-bg').style.backgroundImage = 'none'; fitShelf(); return; }
    var covered = G.albums.filter(function (a) { return a.cover_1400 || a.cover_400; }), last = covered[covered.length - 1];
    $('g-bg').style.backgroundImage = last ? 'url("' + A.coverUrl(last.cover_1400 || last.cover_400) + '")' : 'none';
    G.albums.forEach(function (al, i) {
      var li = h('li'), n = al.items ? al.items.length : 0, playable = albumOk(al), a = playable ? ext(h('a', 'sl')) : h('div', 'sl');
      if (playable) { a.href = A.albumUrl(al); a.dataset.album = al.slug; }
      a.setAttribute('aria-label', (playable ? 'Play ' : '') + al.title + ' on Nobody FM, ' + n + ' tracks' + (playable ? ', opens in a new tab' : ''));
      var cov = h('div', 'cov'); cov.setAttribute('aria-hidden', 'true'); cov.appendChild(artEl({ slug: al.slug, idx: i, title: al.title, letters: true, game: true, ord: i + 1 }, 237, al.cover_400 || null)); a.appendChild(cov);
      var st = h('div', 'st'); st.setAttribute('aria-hidden', 'true'); st.appendChild(h('span', null, shortTitle(al.title))); if (playable) st.appendChild(icon('out')); a.appendChild(st);
      var c2 = h('div', 'cn2', n ? n + ' tracks' : 'No tracks yet'); c2.setAttribute('aria-hidden', 'true'); a.appendChild(c2); li.appendChild(a); sh.appendChild(li);
    });
    fitShelf();
  }
  function fitShelf() {
    var sh = $('game-shelf'), pv = $('g-prev'), nx = $('g-next'), fd = $('g-fade'); if (!sh) return;
    var upd = function () { var max = sh.scrollWidth - sh.clientWidth - 1; pv.disabled = sh.scrollLeft <= 1; nx.disabled = sh.scrollLeft >= max; fd.style.opacity = sh.scrollLeft >= max ? '0' : '1'; };
    sh._upd = upd; upd();
    var gm = $('game-music'); gm.style.height = ''; var need = sh.offsetTop + sh.offsetHeight + 44;
    if (need > gm.clientHeight) gm.style.height = need + 'px';
    fd.style.height = sh.offsetHeight + 'px';
  }
  function shelfStep(dir) {
    var sh = $('game-shelf'), li = sh.querySelector('li'); if (!li) return; var w = li.offsetWidth + parseFloat(getComputedStyle(sh).columnGap || 21), vis = Math.floor((sh.querySelector('li').parentNode.clientWidth - parseFloat(getComputedStyle(sh).paddingRight)) / w) || 1;
    var vw = $('game-shelf').parentNode.clientWidth, per = Math.max(1, Math.floor(vw / w));
    sh.scrollTo({ left: sh.scrollLeft + dir * per * w, behavior: reduceMQ.matches ? 'auto' : 'smooth' });
  }

  // ---------- end credits ----------
  var finG = null;
  function finPaint() {
    var box = document.querySelector('.dfin'), cv = $('cv-fin'); if (!box) return;
    var W = box.clientWidth, H = box.clientHeight, phone = W <= 760, kk = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--k')) || 1;
    var g = { W: W, H: H, phone: phone, sy: kk, cx: W / 2, Y: (phone ? 181 : 231) * kk, S: (phone ? 91 : 141) * kk, mb: ((phone ? 181 : 231) + 9) * kk, mh: (phone ? 79 : 115) * kk, fade: (phone ? 115 : 170) * kk, fin: true };
    finG = g; paintTerrain(g, cv); var bc = $('fin-beacon'); if (bc) { bc.style.left = g.cx + 'px'; bc.style.top = (g.mb - g.mh) + 'px'; }
  }

  // ---------- footer ----------
  function renderFoot() {
    var up = $('f-up'), d = D && D.written ? new Date(D.written) : null;
    var ds = d && !isNaN(d) ? pad(d.getDate()) + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear() : '';
    up.textContent = (ds ? 'Updated ' + ds + ' · ' : '') + 'No ads';
    var linked = D ? D.videos.filter(function (v) { return v.match; }).length : 0;
    $('foot').setAttribute('aria-label', 'Sources: the Nobody FM catalogue and Music Video Adventures. ' + (D && chOk && idxOk ? linked + ' videos link to their song on the radio. ' : '') + 'The catalogue credits are on the radio. Nothing here is for sale.');
  }

  // ---------- load ----------
  function getJSON(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  function render() {
    resetFails(); renderJumps(); renderLatest(); renderSongs(); renderAlbums(); renderVideos(); renderPairs(); renderGame(); renderFoot();
    paintStatic(HG || geom()); mastCounts(); relayAlbums(); finPaint(); fitH1();
  }
  function load(isRetry) {
    var my = ++gen; if (isRetry) { skeleton(); $('l-kick').textContent = 'Loading catalogue'; }
    var p1 = getJSON(A.indexUrl).then(function (j) { return (j && Array.isArray(j.tracks)) ? j : null; }, function () { return null; });
    var p2 = getJSON(A.channelsUrl).then(function (j) { return (j && Array.isArray(j.channels)) ? j : null; }, function () { return null; });
    Promise.all([p1, p2]).then(function (r) {
      if (my !== gen) return;
      idxOk = !!r[0]; chOk = !!r[1]; D = A.build(r[0] || {}, r[1] || {}); shown = 12; pairsOpen = false;
      fontsReady.then(function () {
        if (my !== gen) return;
        render(); if (isRetry) say(idxOk && chOk ? 'The catalogue loaded.' : 'Still unable to load everything.');
        if (!settled) { settled = true; resolveReady(); }
      });
    });
  }
  function retry() { load(true); }

  // ---------- events ----------
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && openPanel) closeAlbum(true); });
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('#to-top'); if (a) { e.preventDefault(); scrollTo({ top: 0, behavior: reduceMQ.matches ? 'auto' : 'smooth' }); var s = document.querySelector('.skip'); if (s) { s.focus({ preventScroll: true }); s.blur(); } }
  });
  addEventListener('resize', function () { clearTimeout(heroTimer); heroTimer = setTimeout(function () { heroAll(); relayAlbums(); fitShelf(); finPaint(); repaintTraces(); setPairS(); pairVis(); mastCounts(); if (D && idxOk) fitLatestTitle(); }, 140); });
  reduceMQ.addEventListener && reduceMQ.addEventListener('change', function () { if (reduceMQ.matches) { ANIMS.slice().forEach(function (a) { try { a.cancel(); } catch (e) { } }); ANIMS.length = 0; Array.prototype.forEach.call(document.querySelectorAll('.pair.pre'), function (li) { li.classList.remove('pre'); }); } pulseSync(); });
  document.addEventListener('visibilitychange', pulseSync);
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { PL.vis = es[0].isIntersecting; pulseSync(); }).observe($('hero'));
  $('g-prev').addEventListener('click', function () { shelfStep(-1); });
  $('g-next').addEventListener('click', function () { shelfStep(1); });
  $('game-shelf').addEventListener('scroll', function () { if (this._upd) this._upd(); }, { passive: true });
  (function () { var fin = document.querySelector('.dfin'); if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { if (es[0].isIntersecting) finPaint(); }, { rootMargin: '500px 0px' }).observe(fin);
    var inView = false; new IntersectionObserver(function (es) { var on = es[0].isIntersecting; if (on && !inView) beaconSwell(); inView = on; }, { threshold: 0.35 }).observe(fin);
  } else finPaint(); })();
  function beaconSwell() {
    if (reduceMQ.matches || !finG) return; var sw = document.getElementById('fin-beacon'); if (!sw || !sw.animate) return;
    track(sw.animate([{ transform: 'translate(-50%,-50%) scale(1)' }, { transform: 'translate(-50%,-50%) scale(1.3)', offset: 0.5 }, { transform: 'translate(-50%,-50%) scale(1)' }], { duration: 900, easing: 'ease-in-out' }));
  }

  // ---------- go ----------
  fontsReady.then(function () { heroAll(); });
  heroAll(); skeleton(); load(false);
})();
