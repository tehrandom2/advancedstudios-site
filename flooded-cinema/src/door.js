// The door: can this browser share a tab with its sound, and the box for a link. The hall itself is only loaded where it can play.
const $ = s => document.querySelector(s), say = t => { $('#say').textContent = t; }, ua = navigator.userAgentData;
const shares = navigator.mediaDevices?.getDisplayMedia && ua && !ua.mobile && ua.brands.some(b => b.brand === 'Chromium');
const cannot = t => { document.body.classList.add('cannot'); say(t); };

// only http and https; a bare address such as example.com/film gets https
function address(t) {
  t = t.trim(); if (/^[\w-]+(\.[\w-]+)+([/?#:]|$)/.test(t)) t = 'https://' + t;
  try { const u = new URL(t); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; }
}
$('#link').onsubmit = e => {
  e.preventDefault(); const u = address($('#url').value);
  if (!u) { say($('#url').value.trim() ? 'That is not a web link. It should begin with https://' : 'Paste a link to a video first.'); $('#url').focus(); return; }
  window.open(u, '_blank', 'noopener,noreferrer'); say('Once it plays, come back here, press “Choose the tab”, pick it, and share with audio.');
};

if (!shares) cannot('Needs Chrome or Edge on a computer.');
else if (!document.createElement('canvas').getContext('webgl2')) cannot('This browser has its 3D graphics switched off, and the hall needs them.');
else import('./main.js?v=1a114aa').catch(e => { console.error(e); cannot('The hall could not be opened. Please reload the page.'); });
