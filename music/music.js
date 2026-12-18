/* /music/: the page script. It reads the radio's catalogue and the video channels live and draws the page.
   Nothing here names a song, a video or an album: link.js (window.ASMusic) does the matching. */
(function () {
  'use strict';
  var A = window.ASMusic;
  var $ = function (id) { return document.getElementById(id); };
  var MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  var reduce = matchMedia('(prefers-reduced-motion: reduce)');
  var phoneMQ = matchMedia('(max-width: 760px)');
  var D = null, idxOk = false, chOk = false, resolveReady, firstDone = false;
  var ready = new Promise(function (r) { resolveReady = r; });
  window.__music = { ready: ready, get data() { return D; } };

  // ---------- small helpers ----------
  function h(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function clock(sec) {
    var t = Math.round(sec || 0), hh = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    return hh ? hh + ':' + pad(m) + ':' + pad(s) : m + ':' + pad(s);
  }
  function dmy(d) { var p = String(d || '').split('-'); return p.length === 3 ? (+p[2]) + ' ' + MONTHS[+p[1] - 1] + ' ' + p[0] : ''; }
  function dm(d) { var p = String(d || '').split('-'); return p.length === 3 ? (+p[2]) + ' ' + MONTHS[+p[1] - 1] : ''; }
  function my(d) { var p = String(d || '').split('-'); return p.length === 3 ? MONTHS[+p[1] - 1] + ' ' + p[0] : ''; }
  function fnv(s) { var x = 0x811c9dc5; for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 0x01000193) >>> 0; } return x >>> 0; }
  function ext(a) { a.target = '_blank'; a.rel = 'noopener'; return a; }
  function clear(e) { while (e.firstChild) e.removeChild(e.firstChild); return e; }

  // ---------- 3.5 the sleeve ----------
  var PAL = [['#151012', '#ff4f3d'], ['#10151a', '#7fe6f7'], ['#17111c', '#c7b4ff'], ['#1a140c', '#ffb347'], ['#0f1713', '#9fd6bf']];
  function wrapTitle(t) {
    var w = String(t || '').toUpperCase().split(/\s+/).filter(Boolean), l1 = '', i = 0;
    while (i < w.length && (l1 ? l1 + ' ' + w[i] : w[i]).length <= 18) { l1 = l1 ? l1 + ' ' + w[i] : w[i]; i++; }
    if (!l1 && w.length) { l1 = w[0].slice(0, 17) + '…'; i = 1; }
    var l2 = w.slice(i).join(' ');
    if (l2.length > 18) l2 = l2.slice(0, 17) + '…';
    return l2 ? [l1, l2] : [l1];
  }
  function gen(seed, title, lg) {
    var hs = fnv(seed), pal = PAL[hs % 5], bg = pal[0], fg = pal[1], pat = (hs >>> 3) % 4, g = '', i;
    if (pat === 0) {
      var cx = 120 + (hs >>> 5) % 160, cy = 110 + (hs >>> 9) % 140;
      for (i = 0; i < 14; i++) g += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (22 * (i + 1)) + '" fill="none" stroke="' + fg + '" stroke-width="2" opacity="' + (0.9 - i * (0.75 / 13)).toFixed(3) + '"/>';
    } else if (pat === 1) {
      var a = (hs >>> 5) % 7, b = (hs >>> 8) % 5;
      for (i = 0; i < 32; i++) { var ht = 24 + 200 * Math.abs(Math.sin(i * 0.41 + a) * Math.sin(i * 0.13 + b)); g += '<rect x="' + (14 + i * 11.7).toFixed(1) + '" y="' + (180 - ht / 2).toFixed(1) + '" width="7" height="' + ht.toFixed(1) + '" fill="' + fg + '"/>'; }
    } else if (pat === 2) {
      var r1 = (hs >>> 5) % 40 - 20;
      [r1, r1 + 7].forEach(function (rot) {
        g += '<g transform="rotate(' + rot + ' 200 200)" stroke="' + fg + '" stroke-width="1.5" opacity=".7">';
        for (var k = 0; k < 30; k++) { var y = -10 + 14 * k; g += '<line x1="-200" y1="' + y + '" x2="600" y2="' + y + '"/>'; }
        g += '</g>';
      });
    } else {
      g += '<circle cx="200" cy="168" r="112" fill="' + fg + '"/>';
      [176, 194, 211, 227, 242, 256, 269, 281].forEach(function (y, k) { g += '<rect x="80" y="' + y + '" width="240" height="' + (3 + k) + '" fill="' + bg + '"/>'; });
    }
    var lines = wrapTitle(title), base = 368, first = base - (lines.length - 1) * 38;
    var tx = '<rect class="tbg" x="12" y="' + (first - 34) + '" width="376" height="' + (base - first + 52) + '" fill="' + bg + '" opacity=".7"/>' +
      '<text x="24" y="42" fill="' + fg + '" style="font:22px VT323,monospace;letter-spacing:.08em">NOBODY FM</text>';
    lines.forEach(function (ln, k) { tx += '<text x="24" y="' + (first + k * 38) + '" fill="#f3ead9" style="font:34px Anton,Impact,sans-serif">' + esc(ln) + '</text>'; });
    var ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 400 400'); svg.setAttribute('class', 'sleeve sleeve-gen' + (lg ? ' sleeve-lg' : '')); svg.setAttribute('aria-hidden', 'true');
    if (!lg) svg.dataset.fit = '1';
    svg.innerHTML = '<rect width="400" height="400" fill="' + bg + '"/>' + g + tx;
    return svg;
  }
  function sleeve(album, track, size, eager, byTrack) {
    // byTrack: a song row whose album has no real cover gets its own generated sleeve, seeded by the track
    var own = byTrack && !(album && album.cover_400);
    var seed = own || !album ? track.slug : album.slug, title = own || !album ? track.title : album.title;
    if (album && album.cover_400) {
      var img = new Image(); img.className = 'sleeve'; img.loading = eager ? 'eager' : 'lazy'; img.decoding = 'async'; img.width = 400; img.height = 400; img.alt = '';
      img.onerror = function () { var s = gen(seed, title, size >= 160); img.replaceWith(s); fitSleeves(); };
      img.src = A.coverUrl(album.cover_400);
      return img;
    }
    return gen(seed, title, size >= 160);
  }
  function fitSleeves() {
    document.querySelectorAll('svg.sleeve-gen[data-fit]').forEach(function (s) { s.classList.toggle('sleeve-lg', s.getBoundingClientRect().width >= 160); });
  }

  // ---------- reveal ----------
  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { threshold: 0.12 }) : null;
  function reveal(root) {
    var n = 0;
    (root || document).querySelectorAll('.rv:not(.in):not([data-seen])').forEach(function (e) {
      e.dataset.seen = '1';
      if (e.tagName === 'LI') e.style.setProperty('--d', Math.min(n++ * 40, 400) + 'ms');
      if (io) io.observe(e); else e.classList.add('in');
    });
  }

  // ---------- skeletons and failures ----------
  function skeletons() {
    var i, li;
    var sl = clear($('song-list')); sl.className = 'rows'; sl.style.removeProperty('--rr');
    for (i = 0; i < 12; i++) { li = h('li', 'row'); li.style.display = 'block'; li.appendChild(h('div', 'sk')).style.cssText = 'height:64px'; sl.appendChild(li); }
    var ag = clear($('album-grid')); ag.className = 'albums';
    for (i = 0; i < 6; i++) { li = h('li', 'album'); var sq = h('div', 'sk'); sq.style.aspectRatio = '1'; li.appendChild(sq); ag.appendChild(li); }
    var vf = clear($('video-feature')); vf.className = 'vfeat';
    for (i = 0; i < 5; i++) { li = h('li'); var sk = h('div', 'sk'); sk.style.cssText = 'aspect-ratio:16/9;height:100%;min-height:120px'; li.appendChild(sk); vf.appendChild(li); }
    var pl = clear($('pair-list')); pl.className = 'pairs';
    for (i = 0; i < 3; i++) { li = h('li'); li.appendChild(h('div', 'sk')).style.cssText = 'height:132px'; pl.appendChild(li); }
    var gs = clear($('game-shelf'));
    for (i = 0; i < 6; i++) { li = h('li'); var g = h('div', 'sk'); g.style.aspectRatio = '1'; li.appendChild(g); gs.appendChild(li); }
    ['songs-more', 'videos-more', 'pairs-more'].forEach(function (id) { clear($(id)); });
  }
  function failLine(list, text) {
    clear(list); list.className = list.className.replace(/\bfailed\b/g, '') + ' failed'; list.style.display = 'block'; list.style.minHeight = '0';
    var li = h('li', 'fail'); li.appendChild(h('p', '', text));
    var b = h('button', '', 'Try again'); b.type = 'button'; b.addEventListener('click', load); li.appendChild(b);
    list.appendChild(li);
  }
  function unfail(list) { list.classList.remove('failed'); list.style.display = ''; list.style.minHeight = ''; }

  // ---------- rows ----------
  function songRow(t, o) {
    o = o || {};
    var li = h('li', 'row rv'); li.dataset.slug = t.slug;
    li.appendChild(o.num ? h('span', 'num vt', String(o.num)) : sleeve(t.album, t, 64, false, true));
    var tx = h('div', 'tx');
    var a = ext(h('a', 'row-play', t.title)); a.href = A.trackUrl(t.slug); a.setAttribute('aria-label', 'Play ' + t.title + ' on Nobody FM');
    var meta = h('div', 'meta vt'), parts = [];
    if (t.bpm) parts.push(t.bpm + ' BPM');
    if (o.num && t.key) parts.push(t.key);
    if (t.duration) parts.push(clock(t.duration));
    if (!o.num) meta.appendChild(h('span', 'ma', (t.album ? t.album.title : 'Single') + (parts.length ? ' · ' : '')));
    meta.appendChild(document.createTextNode(parts.join(' · ')));
    tx.append(a, meta);
    var when = (!o.num && t.date) ? h('span', 'when vt', dm(t.date)) : null;
    var acts = h('div', 'acts'), v = D.byTrack.get(t.slug);
    if (v) { var c = h('a', 'chip chip-video', '▶ Video'); c.href = A.videoUrl(v.id); c.dataset.video = v.id; c.setAttribute('aria-label', 'Watch the video for ' + t.title); acts.appendChild(c); }
    var pm = h('span', 'pm', '♪'); pm.setAttribute('aria-hidden', 'true'); acts.appendChild(pm);
    if (when) li.append(tx, when, acts); else li.append(tx, acts);
    return li;
  }

  // ---------- 5.3 songs ----------
  var shown = 0;
  function renderSongs() {
    var list = $('song-list'), more = clear($('songs-more'));
    if (!idxOk) { failLine(list, "The radio's catalogue did not load."); return; }
    unfail(list); clear(list); shown = 0;
    addSongs(12);
  }
  function addSongs(n) {
    var list = $('song-list'), more = clear($('songs-more')), s = D.songs;
    var end = Math.min(shown + n, s.length), frag = document.createDocumentFragment();
    for (var i = shown; i < end; i++) frag.appendChild(songRow(s[i]));
    list.appendChild(frag); shown = end;
    list.style.setProperty('--rr', Math.max(6, Math.ceil(shown / 2)));
    reveal(list);
    if (shown < s.length) {
      var b = h('button', 'btn btn-ghost', 'Show 12 more'); b.type = 'button'; b.id = 'more-songs';
      b.addEventListener('click', function () { addSongs(12); });
      more.appendChild(b);
    } else {
      var a = ext(h('a', 'btn btn-ghost', '♪ All ' + s.length + ' songs are on Nobody FM ↗')); a.href = A.radioHome; a.style.color = 'var(--radio)'; more.appendChild(a);
    }
  }

  // ---------- 5.4 albums ----------
  var openPanel = null;
  function closePanel(back) {
    if (!openPanel) return;
    var p = openPanel; openPanel = null;
    var btn = p.card.querySelector('.album-open'); btn.setAttribute('aria-expanded', 'false'); btn.textContent = 'Tracks ▾';
    p.el.remove(); if (back) btn.focus();
  }
  function openAlbum(al, card) {
    closePanel(false);
    var li = h('li', 'panel'); li.id = 'panel-' + al.slug;
    var pl = h('div', 'pl'), art = sleeve(al, null, 300); pl.appendChild(art);
    var play = ext(h('a', 'btn btn-play', '♪ Play the album on Nobody FM ↗')); play.href = A.albumUrl(al.slug); pl.appendChild(play);
    var film = D.byAlbum.get(al.slug);
    if (film) { var w = h('a', 'btn btn-watch', '▶ Watch the full film'); w.href = A.videoUrl(film.id); w.dataset.video = film.id; pl.appendChild(w); }
    var pr = h('div', 'pr'), t = h('h3', '', al.title); t.tabIndex = -1; pr.appendChild(t);
    if (al.description) pr.appendChild(h('p', 'desc it', al.description));
    var ol = h('ol', 'rows' + (al.items.length > 8 ? ' two' : '')); ol.style.setProperty('--rr', Math.ceil(al.items.length / 2));
    al.items.forEach(function (tr, i) { var r = songRow(tr, { num: i + 1 }); r.classList.remove('rv'); ol.appendChild(r); });
    pr.appendChild(ol);
    var x = h('button', 'panel-close', '✕'); x.type = 'button'; x.setAttribute('aria-label', 'Close ' + al.title); x.addEventListener('click', function () { closePanel(true); });
    li.append(pl, pr, x);
    card.after(li);
    openPanel = { el: li, card: card };
    var btn = card.querySelector('.album-open'); btn.setAttribute('aria-expanded', 'true'); btn.textContent = 'Close ▴';
    li.scrollIntoView({ block: 'nearest', behavior: reduce.matches ? 'auto' : 'smooth' });
    t.focus({ preventScroll: true });
    fitSleeves();
  }
  function renderAlbums() {
    var grid = $('album-grid');
    openPanel = null;
    if (!idxOk) { failLine(grid, "The radio's catalogue did not load."); $('albums-kick').textContent = 'Albums · newest first'; return; }
    unfail(grid); clear(grid);
    $('albums-kick').textContent = D.albums.length + ' albums · newest first';
    D.albums.forEach(function (al) {
      var li = h('li', 'album rv'); li.dataset.album = al.slug;
      var art = h('div', 'album-art'), a = ext(h('a', 'album-play')); a.href = A.albumUrl(al.slug); a.setAttribute('aria-label', 'Play ' + al.title + ' on Nobody FM');
      var s = sleeve(al, null, 0); a.appendChild(s); var pm = h('span', 'pm2', '♪'); pm.setAttribute('aria-hidden', 'true'); a.appendChild(pm); art.appendChild(a);
      var film = D.byAlbum.get(al.slug);
      if (film) { var c = h('a', 'chip chip-video chip-solid', '▶ Full film'); c.href = A.videoUrl(film.id); c.dataset.video = film.id; c.setAttribute('aria-label', 'Watch the full film for ' + al.title); art.appendChild(c); }
      var ttl = h('h3', '', al.title);
      var meta = h('p', 'meta vt'), newest = al.items.slice().sort(function (x, y) { return y._ts - x._ts; })[0];
      meta.appendChild(h('span', 'mt', al.items.length + ' tracks' + (newest ? ' · ' + my(newest.date) : '')));
      var vk = al.items.filter(function (t) { return D.byTrack.has(t.slug); }).length;
      meta.appendChild(h('span', 'vids', vk ? vk + (vk === 1 ? ' video' : ' videos') : ''));
      var open = h('button', 'album-open', 'Tracks ▾'); open.type = 'button'; open.setAttribute('aria-expanded', 'false'); open.setAttribute('aria-controls', 'panel-' + al.slug);
      open.addEventListener('click', function () { if (openPanel && openPanel.card === li) closePanel(true); else openAlbum(al, li); });
      li.append(art, ttl, meta, open); grid.appendChild(li);
    });
    reveal(grid); fitSleeves();
  }

  // ---------- 5.5 featured videos ----------
  function featured() {
    var byCh = [], seen = new Map();
    D.videos.forEach(function (v) { if (!seen.has(v.channel)) { seen.set(v.channel, []); byCh.push(v.channel); } seen.get(v.channel).push(v); });
    var take = [];
    byCh.forEach(function (ch) { var f = seen.get(ch).filter(function (v) { return v.ready; })[0]; if (f && take.indexOf(f) < 0) take.push(f); });
    if (byCh.length) seen.get(byCh[0]).forEach(function (v) { if (take.length < 5 && v.ready && take.indexOf(v) < 0) take.push(v); });
    return take.slice(0, 5);
  }
  function renderVideos() {
    var ul = $('video-feature'), more = clear($('videos-more'));
    if (!chOk) { failLine(ul, 'The video list did not load.'); return; }
    unfail(ul); clear(ul);
    var chs = []; D.videos.forEach(function (v) { if (chs.indexOf(v.channel) < 0) chs.push(v.channel); });
    $('videos-kick').textContent = 'From Music Video Adventures · ' + D.videos.length + ' videos on ' + chs.length + ' channels';
    var first = false;
    featured().forEach(function (v) {
      var li = h('li', 'vcard rv' + (v.match ? ' has-chip' : '')); li.dataset.video = v.id;
      var a = h('a', 'vcard-open'); a.href = A.videoUrl(v.id); a.setAttribute('aria-label', 'Watch ' + v.title);
      var fr = h('div', 'frame'), img = new Image(); img.loading = 'lazy'; img.alt = ''; img.src = A.posterUrl(v.id); fr.appendChild(img);
      var tag = h('span', 'vtag vt', 'CH ' + pad(v.num)); tag.appendChild(h('span', 'cn', ' · ' + (v.channel.name || ''))); fr.appendChild(tag);
      if (v.warning) fr.appendChild(h('span', 'vwarn vt', '⚠ ' + v.warning));
      if (!first) { first = true; var pb = h('span', 'vplay', '▶'); pb.setAttribute('aria-hidden', 'true'); fr.appendChild(pb); }
      var cap = h('div', 'vcap'); cap.appendChild(h('h3', '', v.title));
      var vm = h('p', 'vt'); vm.appendChild(h('span', 'va', (v.album ? 'On ' + v.album : 'By ' + v.artist) + (v.duration ? ' · ' : '')));
      if (v.duration) vm.appendChild(document.createTextNode(clock(v.duration)));
      cap.appendChild(vm);
      fr.appendChild(cap); a.appendChild(fr); li.appendChild(a);
      if (v.match) {
        var isA = v.match.type === 'album', slug = isA ? v.match.album.slug : v.match.track.slug;
        var c = ext(h('a', 'chip chip-radio', '♪ Radio ↗')); c.dataset.radio = slug; c.href = isA ? A.albumUrl(slug) : A.trackUrl(slug);
        c.setAttribute('aria-label', (isA ? 'Play the album for ' : 'Play ') + v.title + ' on Nobody FM'); li.appendChild(c);
      }
      ul.appendChild(li);
    });
    var all = h('a', 'btn btn-ghost pink'); all.href = '/music-videos/'; all.append('▶ All ' + D.videos.length + ' videos', h('span', 'lg', ' on Music Video Adventures')); more.appendChild(all);
    reveal(ul);
  }

  // ---------- 5.6 pairs ----------
  var allPairs = false;
  function renderPairs() {
    var ol = $('pair-list'), more = clear($('pairs-more'));
    if (!idxOk || !chOk) { failLine(ol, idxOk ? 'The video list did not load.' : "The radio's catalogue did not load."); $('pairs-kick').textContent = 'Songs with a video'; return; }
    unfail(ol); clear(ol);
    var ps = D.videos.filter(function (v) { return v.match && v.match.type === 'track'; });
    $('pairs-kick').textContent = 'Songs with a video · ' + ps.length + ' pairs';
    var cap = phoneMQ.matches && !allPairs ? 8 : ps.length;
    ps.slice(0, cap).forEach(function (v) {
      var t = v.match.track, li = h('li', 'pair rv'); li.dataset.video = v.id; li.dataset.slug = t.slug;
      var im = h('div', 'pimg');
      if (v.ready) { var img = new Image(); img.loading = 'lazy'; img.alt = ''; img.src = A.posterUrl(v.id); im.appendChild(img); }
      var body = h('div', 'pbody'), top = h('div', 'ptop');
      var sl = sleeve(t.album, t, 44); top.appendChild(sl); top.appendChild(h('h3', '', t.title)); body.appendChild(top);
      body.appendChild(h('p', 'meta vt', t.album ? t.album.title : 'Single'));
      var pa = h('div', 'pa');
      var w = h('a', 'pair-watch', '▶ Watch'); w.href = A.videoUrl(v.id); w.setAttribute('aria-label', 'Watch the video for ' + t.title);
      var p = ext(h('a', 'pair-play', '♪ Play ↗')); p.href = A.trackUrl(t.slug); p.setAttribute('aria-label', 'Play ' + t.title + ' on Nobody FM');
      pa.append(w, p); body.appendChild(pa); li.append(im, body); ol.appendChild(li);
    });
    if (cap < ps.length) {
      var b = h('button', 'btn btn-ghost', 'Show all ' + ps.length); b.type = 'button'; b.id = 'more-pairs';
      b.addEventListener('click', function () { allPairs = true; renderPairs(); }); more.appendChild(b);
    }
    reveal(ol); fitSleeves();
  }

  // ---------- 5.7 game music ----------
  function renderGame() {
    var ul = $('game-shelf');
    if (!idxOk) { failLine(ul, "The radio's catalogue did not load."); return; }
    unfail(ul); clear(ul);
    $('game-n').textContent = D.game.tracks.length;
    D.game.albums.forEach(function (al) {
      var li = h('li'), a = ext(h('a')); a.href = A.albumUrl(al.slug); a.setAttribute('aria-label', 'Play ' + al.title + ' on Nobody FM');
      a.append(sleeve(al, null, 128, true), h('b', '', al.title), h('small', '', (al.tracks || []).length + ' tracks'));
      li.appendChild(a); ul.appendChild(li);
    });
    fitSleeves();
  }

  // ---------- hero: latest card and readout ----------
  function renderHero() {
    var box = clear($('latest'));
    var ro = { s: $('ro-songs'), v: $('ro-videos'), g: $('ro-game'), sig: $('ro-signal') };
    if (!idxOk) {
      box.style.display = 'none';
      ro.s.textContent = 'no catalogue'; ro.g.textContent = 'no catalogue';
      ro.sig.className = 'bad'; clear(ro.sig).append('no signal · ');
      var b = h('button', '', 'try again'); b.type = 'button'; b.addEventListener('click', load); ro.sig.appendChild(b);
    } else {
      box.style.display = '';
      var t = D.songs[0];
      var row = h('div', 'lrow'); row.appendChild(sleeve(t.album, t, 96));
      var tx = h('div', 'ltx');
      tx.appendChild(h('p', 'lk vt', 'Latest song · ' + dmy(t.date)));
      tx.appendChild(h('h3', 'lt an', t.title));
      var m = []; if (t.album) m.push(t.album.title); if (t.bpm) m.push(t.bpm + ' BPM'); if (t.key) m.push(t.key); if (t.duration) m.push(clock(t.duration));
      var lm = h('p', 'lm vt'); m.forEach(function (x, i) { if (i) lm.appendChild(document.createTextNode(' · ')); var sp = h('span', '', x); sp.style.whiteSpace = 'nowrap'; lm.appendChild(sp); }); tx.appendChild(lm); row.appendChild(tx); box.appendChild(row);
      var p = ext(h('a', 'btn btn-play', '♪ Play it on Nobody FM ↗')); p.id = 'latest-play'; p.href = A.trackUrl(t.slug); box.appendChild(p);
      var v = D.byTrack.get(t.slug);
      if (v) { var w = h('a', 'btn btn-watch', '▶ Watch the video'); w.href = A.videoUrl(v.id); w.dataset.video = v.id; box.appendChild(w); }
      ro.s.textContent = D.songs.length + ' songs · ' + D.albums.length + ' albums';
      ro.g.textContent = D.game.tracks.length + ' tracks on their own shelf';
      ro.sig.className = ''; var wr = String(D.written || '').slice(0, 10);
      ro.sig.textContent = 'live · catalogue written ' + (dmy(wr) ? dmy(wr).replace(/([A-Z]{3})/, function (m3) { return m3.charAt(0) + m3.slice(1).toLowerCase(); }) : 'just now');
    }
    if (!chOk) ro.v.textContent = 'no video list';
    else ro.v.textContent = D.videos.length + ' videos · ' + D.videos.filter(function (v) { return v.match; }).length + ' linked to the radio';
  }

  // ---------- the record ----------
  var disc = { angle: -0.35, last: 0, raf: 0, visible: true, fonts: false, base: null, spin: null, sheen: null, D: 0, dpr: 1, ctx: null };
  function mk(S, dpr) { var c = document.createElement('canvas'); c.width = c.height = Math.round(S * dpr); var x = c.getContext('2d'); x.scale(dpr, dpr); return [c, x]; }
  function layout() {
    var hero = $('top'), W = hero.clientWidth, H = hero.clientHeight, D2, cx, cy;
    if (phoneMQ.matches) { D2 = 560; cx = W - 70; cy = 210; }
    else { D2 = Math.min(0.96 * innerHeight, 0.62 * W, 1000, H - 24); cx = W / 2 + Math.min(0.34 * W, 452); cy = H / 2; }
    var box = $('disc-box'); box.style.cssText = 'left:' + (cx - D2 / 2) + 'px;top:' + (cy - D2 / 2) + 'px;width:' + D2 + 'px;height:' + D2 + 'px';
    var co = $('corona'), cs = D2 * 1.16; co.style.cssText = 'width:' + cs + 'px;height:' + cs + 'px;left:' + (-(cs - D2) / 2) + 'px;top:' + (-(cs - D2) / 2) + 'px';
    var cv = $('disc'); disc.dpr = Math.min(window.devicePixelRatio || 1, 2); disc.D = D2;
    cv.width = cv.height = Math.round(D2 * disc.dpr); cv.style.width = cv.style.height = D2 + 'px';
    disc.ctx = cv.getContext('2d');
  }
  function fitText(ctx, txt, fam, size, minSize, maxW) {
    ctx.font = size + 'px ' + fam;
    while (ctx.measureText(txt).width > maxW && size > minSize) { size = Math.max(minSize, size * 0.96); ctx.font = size + 'px ' + fam; }
    if (ctx.measureText(txt).width > maxW) { while (txt.length > 1 && ctx.measureText(txt + '…').width > maxW) txt = txt.slice(0, -1); txt += '…'; }
    return txt;
  }
  function buildLayers() {
    var D2 = disc.D, R = D2 / 2, dpr = disc.dpr, i, k;
    var b = mk(D2, dpr), bc = b[1];
    var gr = bc.createRadialGradient(R, R, 0, R, R, R); gr.addColorStop(0, '#1c1416'); gr.addColorStop(1, '#070506');
    bc.fillStyle = gr; bc.beginPath(); bc.arc(R, R, R, 0, Math.PI * 2); bc.fill();
    bc.strokeStyle = 'rgba(243,234,217,.22)'; bc.lineWidth = 1.5; bc.beginPath(); bc.arc(R, R, R - 0.75, 0, Math.PI * 2); bc.stroke();
    disc.base = b[0];
    var s = mk(D2, dpr), c = s[1], songs = D ? D.songs.slice(0, 25) : [];
    for (i = 0; i < 150; i++) {
      var rr = (0.37 + i * (0.975 - 0.37) / 149) * R, song = songs.length ? songs[Math.floor(i / 6) % songs.length] : null;
      var first = i % 6 === 0, A0 = first || !song ? 0 : 0.0028 * R, k1 = song && song.bpm ? Math.round(song.bpm / 10) : 12, hs = song ? fnv(song.slug) : 0;
      var k2 = 3 + hs % 5, ph = (hs % 628) / 100;
      c.beginPath();
      for (k = 0; k <= 240; k++) {
        var th = k / 240 * Math.PI * 2, r = rr + A0 * Math.sin(th * k1 + ph) * Math.sin(th * k2);
        var px = R + r * Math.cos(th), py = R + r * Math.sin(th);
        if (k) c.lineTo(px, py); else c.moveTo(px, py);
      }
      c.closePath(); c.lineWidth = 1;
      if (song && Math.floor(i / 6) === 0) { c.strokeStyle = 'rgba(255,79,61,.75)'; }
      else c.strokeStyle = 'rgba(243,234,217,' + (first ? 0.34 : 0.13) + ')';
      c.stroke();
    }
    // label
    c.save(); c.beginPath(); c.arc(R, R, 0.33 * R, 0, Math.PI * 2); c.clip();
    c.fillStyle = '#efe6d6'; c.fillRect(0, 0, D2, D2);
    c.fillStyle = '#ff4f3d'; c.fillRect(0, R + 0.07 * R, D2, D2);
    if (disc.fonts) {
      c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.fillStyle = '#1a1213'; c.font = (0.085 * R) + 'px Anton'; c.fillText('NOBODY FM', R, R - 0.13 * R);
      c.fillStyle = '#54463f'; c.font = (0.05 * R) + 'px VT323'; c.fillText('88.8 MHZ · SIDE A', R, R - 0.06 * R);
      if (songs.length) {
        var t = songs[0]; c.fillStyle = '#0b0809';
        var ttl = fitText(c, t.title.toUpperCase(), 'Anton', 0.062 * R, 0.04 * R, 0.5 * R);
        c.fillText(ttl, R, R + 0.165 * R);
        c.font = (0.045 * R) + 'px VT323'; c.fillText([t.bpm ? t.bpm + ' BPM' : '', t.key ? t.key.toUpperCase() : ''].filter(Boolean).join(' · '), R, R + 0.225 * R);
      }
    }
    c.restore();
    c.fillStyle = '#0b0809'; c.beginPath(); c.arc(R, R, 0.02 * R, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#54463f'; c.lineWidth = 1; c.stroke();
    disc.spin = s[0];
    // the sheen does not turn
    var sh = mk(D2, dpr), x = sh[1];
    if (x.createConicGradient) {
      var cg = x.createConicGradient(-35 * Math.PI / 180, R, R);
      [[0, 0], [0.06, 0.13], [0.12, 0], [0.5, 0], [0.56, 0.09], [0.62, 0], [1, 0]].forEach(function (st) { cg.addColorStop(st[0], 'rgba(255,255,255,' + st[1] + ')'); });
      x.beginPath(); x.arc(R, R, 0.98 * R, 0, Math.PI * 2); x.arc(R, R, 0.36 * R, 0, Math.PI * 2, true); x.fillStyle = cg; x.fill('evenodd');
    }
    disc.sheen = sh[0];
  }
  function frame() {
    var ctx = disc.ctx, D2 = disc.D, R = D2 / 2; if (!ctx || !disc.base) return;
    ctx.setTransform(disc.dpr, 0, 0, disc.dpr, 0, 0); ctx.clearRect(0, 0, D2, D2);
    ctx.drawImage(disc.base, 0, 0, D2, D2);
    ctx.save(); ctx.translate(R, R); ctx.rotate(disc.angle); ctx.drawImage(disc.spin, -R, -R, D2, D2); ctx.restore();
    ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(disc.sheen, 0, 0, D2, D2); ctx.globalCompositeOperation = 'source-over';
  }
  function discGo() {
    if (disc.raf || reduce.matches || !disc.visible || document.hidden) return;
    disc.last = 0;
    var tick = function (ts) {
      disc.raf = 0;
      if (reduce.matches || !disc.visible || document.hidden) return;
      if (!disc.last) disc.last = ts;
      var dt = ts - disc.last;
      if (dt >= 33) { disc.angle += Math.min(dt, 100) / 1000 * Math.PI * 2 / 40; disc.last = ts; frame(); }
      disc.raf = requestAnimationFrame(tick);
    };
    disc.raf = requestAnimationFrame(tick);
  }
  function discDraw() { layout(); buildLayers(); if (reduce.matches) disc.angle = -0.35; frame(); discGo(); }
  function discInit() {
    discDraw();
    Promise.all([document.fonts.load('10px Anton'), document.fonts.load('10px VT323')]).then(function () { disc.fonts = true; discDraw(); }, function () {});
    var t = 0; addEventListener('resize', function () { clearTimeout(t); t = setTimeout(function () { discDraw(); fitSleeves(); }, 150); });
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { disc.visible = es[0].isIntersecting; if (disc.visible) discGo(); }).observe($('top'));
    document.addEventListener('visibilitychange', discGo);
    reduce.addEventListener && reduce.addEventListener('change', discDraw);
  }

  // ---------- load ----------
  function get(u) { return fetch(u, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  var gen2 = 0;
  function load() {
    var me = ++gen2;
    skeletons();
    return Promise.allSettled([get(A.indexUrl), get(A.channelsUrl)]).then(function (res) {
      if (me !== gen2) return;
      idxOk = res[0].status === 'fulfilled'; chOk = res[1].status === 'fulfilled';
      D = A.build(idxOk ? res[0].value : null, chOk ? res[1].value : null);
      closePanel(false);
      renderHero(); renderSongs(); renderAlbums(); renderVideos(); renderPairs(); renderGame();
      reveal(document); fitSleeves(); discDraw();
      if (!firstDone) { firstDone = true; resolveReady(); }
    });
  }

  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && openPanel) closePanel(true); });
  var wasPhone = phoneMQ.matches;
  phoneMQ.addEventListener && phoneMQ.addEventListener('change', function () { if (wasPhone !== phoneMQ.matches) { wasPhone = phoneMQ.matches; if (D && idxOk && chOk) renderPairs(); } });
  discInit();
  load();
})();
