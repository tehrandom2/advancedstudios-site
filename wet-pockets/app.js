/* CHANNEL 55 COMMUNITY ACCESS. The schedule, the tape and the numbers all come from show.json; nothing here names a segment.
   The picture streams from the shows media host. hls.js where MediaSource exists, the phone's own HLS where
   it does not (iPhone). No control is ever drawn over the picture while it plays. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const screen = $('screen'), vid = $('vid'), seek = $('seek'), pp = $('pp'), osd = $('osd');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const lan = /^(localhost|127\.)/.test(location.hostname);
  const HOST = lan ? '/_showmedia' : 'https://shows.advancedstudios.net';
  const HLS_JS = '../music-videos/vendor/hls.light.min.js';   // hls.js 1.6.13, vendored with the music videos page
  const SPEED = { 1080: 'SP', 720: 'LP', 480: 'EP' };          // tape speeds, by picture height

  let show = null, hls = null, started = false, ready = false, pending = 0, wantPlay = false, failed = false, osdT = 0, trkT = 0, dragging = false;
  const pad = (n) => String(n).padStart(2, '0');
  const clock = (s) => { s = Math.max(0, Math.floor(s || 0)); const m = Math.floor(s / 60); return (m >= 60 ? Math.floor(m / 60) + ':' + pad(m % 60) : m) + ':' + pad(s % 60); };
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };

  // ---------- the listing ----------
  function segAt(t) { const a = show.segments.filter((s) => s.start !== null && s.start <= t + 0.05); return a[a.length - 1]; }
  function buildList() {
    const ol = $('list');
    ol.textContent = '';
    show.segments.forEach((s) => {
      const li = el('li'), guest = s.start === null;
      const row = el(guest ? 'a' : 'button', 'row' + (guest || s.link ? ' guest' : ''));
      if (guest) { row.href = s.link; } else { row.type = 'button'; row.dataset.id = s.id; }
      row.append(el('span', 't', guest ? '—' : clock(s.start)), el('span', 'ti', s.title), el('span', 'st', guest ? 'Watch the video' : ''), el('span', 'ln', s.line));
      if (guest) row.setAttribute('aria-label', s.title + '. Watch the band’s video on the music videos page');
      else row.setAttribute('aria-label', s.title + ', at ' + clock(s.start) + '. ' + s.line);
      if (!guest) row.addEventListener('click', () => jump(s));
      li.append(row);
      if (!guest && s.link) { const a = el('a', 'row guest', ''); a.href = s.link; a.append(el('span', 't', ''), el('span', 'ti', 'The band’s own video'), el('span', 'st', 'Watch')); li.append(a); }
      ol.append(li);
    });
  }
  function mark() {
    const s = started ? segAt(vid.currentTime) : null;
    document.querySelectorAll('.row[data-id]').forEach((r) => {
      const on = !!s && r.dataset.id === s.id;
      if (r.getAttribute('aria-current') !== (on ? 'true' : 'false')) { r.setAttribute('aria-current', on ? 'true' : 'false'); r.querySelector('.st').textContent = on ? 'ON NOW' : ''; }
    });
    if (s) { const n = $('now'); if (n.dataset.id !== s.id) { n.dataset.id = s.id; n.textContent = 'Now: '; n.append(el('b', '', s.title)); } }
  }

  // ---------- the tape ----------
  const url = () => `${HOST}/${show.id}/${show.media}/master.m3u8`;
  function cls(name, on) { screen.classList.toggle(name, on); }
  function standby(on, line) { if (line) $('sbs').textContent = line; cls('standing', on); }
  function fail(line) {
    failed = true; wantPlay = false;
    $('sbs').textContent = line; $('sbt').textContent = 'TECHNICAL DIFFICULTIES';
    cls('failed', true); cls('standing', true); cls('playing', false); pp.textContent = '▶ PLAY';
  }
  function unfail() { failed = false; $('sbt').classList.remove('late'); $('sbt').textContent = 'PLEASE STAND BY'; $('sbs').textContent = 'Our volunteer is rewinding the tape.'; cls('failed', false); cls('standing', false); }
  function tracking() { if (reduce.matches) return; cls('tracking', false); void screen.offsetWidth; cls('tracking', true); clearTimeout(trkT); trkT = setTimeout(() => cls('tracking', false), 820); }
  function showOsd(text, ms) {
    $('osdl').textContent = text;
    osd.classList.add('on'); clearTimeout(osdT);
    osdT = setTimeout(() => { if (!vid.paused) osd.classList.remove('on'); }, ms || 2600);
  }

  function loadHls() {
    if (window.Hls) return Promise.resolve(window.Hls);
    return new Promise((ok, no) => { const s = el('script'); s.src = HLS_JS; s.onload = () => ok(window.Hls); s.onerror = no; document.head.append(s); });
  }
  // Attach before the first tap, so the first tap is the one that plays. Nothing is downloaded until then
  // apart from the script and the playlist.
  async function arm() {
    unfail();
    const native = !window.MediaSource && vid.canPlayType('application/vnd.apple.mpegurl');
    if (native) {
      vid.preload = 'metadata'; vid.src = url(); ready = true;
      vid.addEventListener('error', () => fail('The tape would not play. Try it again in a minute.'));
      return;
    }
    try {
      const Hls = await loadHls();
      if (!Hls || !Hls.isSupported()) { fail('This set cannot play our tapes. Try another browser.'); return; }
      hls = new Hls({ autoStartLoad: false, capLevelToPlayerSize: matchMedia('(max-width: 900px)').matches, maxBufferLength: 20, maxMaxBufferLength: 30, startLevel: -1 });
      hls.on(Hls.Events.ERROR, (e, d) => {
        if (!d.fatal) return;
        if (d.type === Hls.ErrorTypes.MEDIA_ERROR && !hls.recovered) { hls.recovered = true; hls.recoverMediaError(); return; }
        fail('The tape did not load. Try it again in a minute.');
      });
      hls.on(Hls.Events.LEVEL_SWITCHED, (e, d) => {
        const l = hls.levels[d.level];
        vid.dataset.height = l.height; vid.dataset.bitrate = l.bitrate;
        $('tape').textContent = 'TAPE ' + (SPEED[l.height] || l.height) + ' · ' + l.height + ' LINES';
      });
      hls.loadSource(url()); hls.attachMedia(vid);
      ready = true;
      if (wantPlay) play();
    } catch (e) { fail('The tape machine did not start. Try it again.'); }
  }

  function play() {
    if (!show) return;                 // no show yet: the stand-by card from the page itself stays up
    if (failed) { retry(); return; }
    wantPlay = true;
    if (!ready) { standby(true, 'Our volunteer is finding the tape.'); return; }
    if (!started) {
      started = true;
      if (hls) { hls.startLoad(pending > 0 ? pending : -1); }
      const at = pending;
      if (at > 0) { const set = () => { vid.currentTime = at; }; if (vid.readyState >= 1) set(); else vid.addEventListener('loadedmetadata', set, { once: true }); }
    }
    const p = vid.play();
    if (p) p.catch((e) => { if (e && (e.name === 'NotAllowedError' || e.name === 'NotSupportedError')) { wantPlay = false; standby(false); cls('playing', false); } });
    tracking();
  }
  function pause() { wantPlay = false; vid.pause(); }
  function toggle() { if (vid.paused) play(); else pause(); }
  function retry() { if (hls) { hls.destroy(); hls = null; } started = false; ready = false; pending = vid.currentTime || 0; unfail(); wantPlay = true; arm(); }
  function goTo(t) {
    if (!show) return;
    t = Math.max(0, Math.min(t, (show.duration || 0) - 0.5));
    if (!started) { pending = t; play(); return; }
    vid.currentTime = t; tracking();
    if (vid.paused) play();
  }
  function jump(s) {
    const r = screen.getBoundingClientRect();
    if (r.top < 0 || r.bottom > innerHeight) screen.scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth', block: 'center' });
    goTo(s.start);
    showOsd('GO TO ' + clock(s.start));
  }

  // ---------- the deck ----------
  function wire() {
    $('big').addEventListener('click', play);
    $('retry').addEventListener('click', () => { retry(); });
    pp.addEventListener('click', toggle);
    vid.addEventListener('click', toggle);
    $('back').addEventListener('click', () => { if (started) { goTo(vid.currentTime - 10); showOsd('REW ◀◀'); } });
    $('fwd').addEventListener('click', () => { if (started) { goTo(vid.currentTime + 10); showOsd('FF ▶▶'); } });
    seek.addEventListener('pointerdown', () => { dragging = true; });
    const end = () => { dragging = false; };
    seek.addEventListener('pointerup', end); seek.addEventListener('pointercancel', end);
    seek.addEventListener('input', () => { $('cur').textContent = clock(+seek.value); });
    seek.addEventListener('change', () => { dragging = false; goTo(+seek.value); });
    $('mute').addEventListener('click', () => { vid.muted = !vid.muted; showOsd(vid.muted ? 'MUTE' : 'SOUND ON'); });
    $('vol').addEventListener('input', () => { vid.volume = +$('vol').value; if (vid.volume > 0) vid.muted = false; });
    vid.addEventListener('volumechange', () => { const m = vid.muted || vid.volume === 0; $('mute').textContent = m ? 'MUTED' : 'SOUND'; $('mute').setAttribute('aria-label', m ? 'Turn the sound on' : 'Mute'); });
    $('full').addEventListener('click', () => {
      if (document.fullscreenElement) { document.exitFullscreen(); return; }
      if (vid.requestFullscreen) vid.requestFullscreen().catch(() => {});
      else if (vid.webkitEnterFullscreen) { try { vid.webkitEnterFullscreen(); } catch (e) {} }
    });
    document.addEventListener('fullscreenchange', () => { vid.controls = document.fullscreenElement === vid; });
    vid.addEventListener('playing', () => { standby(false); cls('playing', true); pp.textContent = '❚❚ PAUSE'; showOsd('PLAY ▶'); mark(); });
    vid.addEventListener('play', () => { pp.textContent = '❚❚ PAUSE'; });
    vid.addEventListener('pause', () => { pp.textContent = '▶ PLAY'; cls('playing', false); if (!vid.ended) showOsd('PAUSE ❚❚', 1e9); });
    let waitT = 0;
    vid.addEventListener('waiting', () => { clearTimeout(waitT); waitT = setTimeout(() => { if (wantPlay && !vid.paused && vid.readyState < 3) standby(true, 'The tape is catching up.'); }, 900); });
    vid.addEventListener('canplay', () => { clearTimeout(waitT); if (!failed) standby(false); });
    vid.addEventListener('ended', () => { wantPlay = false; cls('playing', false); showOsd('END OF TAPE', 1e9); $('now').textContent = 'End of tape. Please be kind.'; delete $('now').dataset.id; });
    vid.addEventListener('timeupdate', () => {
      const t = vid.currentTime;
      $('osdr').textContent = clock(t);
      if (!dragging) { seek.value = t; $('cur').textContent = clock(t); }
      mark();
    });
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|BUTTON|A|SELECT|TEXTAREA)$/.test((e.target.tagName || ''))) return;
      if (e.key === ' ' || e.key === 'k') { e.preventDefault(); toggle(); }
      else if (e.key === 'ArrowLeft' && started) goTo(vid.currentTime - 10);
      else if (e.key === 'ArrowRight' && started) goTo(vid.currentTime + 10);
      else if (e.key === 'm') vid.muted = !vid.muted;
    });
    // the phone
    const said = ['You are caller number one.', 'Please hold. The host has gone to look for a pen.', 'You are still caller number one. You are doing great.', 'The host is back. The host does not have a pen.', 'Your call is important to the musical guest.', 'The line is open. The line has always been open.'];
    let n = 0;
    $('call').addEventListener('click', () => { $('callout').textContent = said[n % said.length]; n++; });
  }

  // ---------- the station's lettering ----------
  // Each [data-px] line is drawn small in Liberation Mono Bold and enlarged with hard pixels, as the episode's own
  // lower thirds are. The text stays for readers and for when the font does not come; the drawing is decoration.
  async function lettering() {
    try { await document.fonts.load('700 24px LibMono'); } catch (e) { return; }
    document.querySelectorAll('[data-px]').forEach((n) => {
      const size = +n.dataset.px, text = n.textContent, lines = (n.dataset.lines || text).split('|'), fg = (n.dataset.fg || '#eeeeee').split('|');
      const c = document.createElement('canvas'), x = c.getContext('2d'); if (!x) return;
      const font = `700 ${size}px LibMono`, lh = Math.ceil(size * 1.3);
      x.font = font;
      c.width = Math.ceil(Math.max(...lines.map((l) => x.measureText(l).width))) + 3; c.height = lh * lines.length + 2;
      x.font = font; x.textBaseline = 'top';
      lines.forEach((l, i) => { x.fillStyle = '#000'; x.fillText(l, 2, i * lh + 2); x.fillStyle = fg[Math.min(i, fg.length - 1)]; x.fillText(l, 1, i * lh + 1); });
      c.setAttribute('aria-hidden', 'true');
      n.style.setProperty('--w', c.width); n.style.setProperty('--h', c.height);
      const sr = el('span', 'vh', text); n.textContent = ''; n.append(sr, c);
    });
  }

  async function boot() {
    wire();
    lettering();
    // Without a show there is nothing to run: the page's own card and its line stay as they are.
    let got = null;
    try { const r = await fetch('show.json', { cache: 'no-cache' }); if (r.ok) got = await r.json(); } catch (e) {}
    if (!got || !got.media || !Array.isArray(got.segments)) return;
    show = got;
    if (show.picture) { const [w, h] = show.picture.split(':').map(Number); if (w && h) screen.style.aspectRatio = w + ' / ' + h; }
    $('dur').textContent = clock(show.duration); seek.max = show.duration;
    const runs = show.segments.filter((s) => s.start !== null).length;
    const sub = $('sub');
    sub.textContent = `${show.episode} · ${clock(show.duration)} · ${runs} items. Call in: `;
    sub.append(el('span', 'nw', '555-0155'), '. Pick a line and the tape goes there.');
    buildList();
    $('now').textContent = 'Press PLAY. Nobody here will judge you.';
    arm();
  }
  boot();
})();
