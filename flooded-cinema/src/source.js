// Where picture and sound come from: a shared tab.
export async function shareTab() {
  const ctl = typeof CaptureController !== 'undefined' ? new CaptureController() : undefined;
  const s = await navigator.mediaDevices.getDisplayMedia({
    video: { displaySurface: 'browser', frameRate: { ideal: 60 }, width: { ideal: 2560 }, height: { ideal: 1440 }, cursor: 'never' },
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false },
    preferCurrentTab: false, selfBrowserSurface: 'exclude', surfaceSwitching: 'exclude', systemAudio: 'exclude', monitorTypeSurfaces: 'exclude', ...(ctl ? { controller: ctl } : {}),
  });
  try { ctl?.setFocusBehavior('no-focus-change'); } catch {}
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.srcObject = new MediaStream(s.getVideoTracks()); await v.play().catch(() => {});
  return { video: v, stream: s, live: true, hasSound: s.getAudioTracks().length > 0 };
}
export async function listen(src, onFrame) {
  const ac = new AudioContext({ latencyHint: 'interactive' }); await ac.audioWorklet.addModule(new URL('./worklet.js?v=1a114aa', import.meta.url));
  const n = src.live ? ac.createMediaStreamSource(new MediaStream(src.stream.getAudioTracks())) : ac.createMediaElementSource(src.video);
  const w = new AudioWorkletNode(ac, 'ear', { numberOfOutputs: 1 }), g = ac.createGain(); g.gain.value = 0; n.connect(w); w.connect(g); g.connect(ac.destination);
  w.port.onmessage = e => onFrame(e.data); if (ac.state !== 'running') await ac.resume();
  return ac;
}

// A shared tab shows a whole page. Find the picture in it: the part that moves,
// or, when nothing moves, the one big block that is not page background.
export class Finder {
  constructor() { this.W = 320; this.H = 180; this.c = new OffscreenCanvas(this.W, this.H).getContext('2d', { willReadFrequently: true }); this.act = new Float32Array(this.W * this.H); this.prev = null; this.n = 0; this.rect = [0, 0, 1, 1]; this.cand = null; this.same = 0; this.still = true; this.dark = false; }
  look(video) {
    const { W, H } = this; if (!video.videoWidth) return null; this.c.drawImage(video, 0, 0, W, H); const d = this.c.getImageData(0, 0, W, H).data, L = new Float32Array(W * H * 3);
    let max = 0; for (let i = 0, k = 0; i < d.length; i += 4) { L[k++] = d[i]; L[k++] = d[i + 1]; L[k++] = d[i + 2]; max = Math.max(max, d[i] + d[i + 1] + d[i + 2]); }
    this.dark = max < 40;
    if (this.prev) { let ch = 0; for (let i = 0; i < W * H; i++) { const q = Math.abs(L[i * 3] - this.prev[i * 3]) + Math.abs(L[i * 3 + 1] - this.prev[i * 3 + 1]) + Math.abs(L[i * 3 + 2] - this.prev[i * 3 + 2]); this.act[i] = this.act[i] * 0.985 + (q > 14 ? 1 : 0); if (q > 14) ch++; } if (ch > W * H * 0.002) this.moved = this.n; }
    this.prev = L; this.n++; if (this.n < 8) return null;
    const moving = this.moved !== undefined && this.n - this.moved < 40; this.still = !moving; if (moving) this.film = true; else if (this.film && this.settled) return null; // a still image after a film: keep the frame we have
    const mask = new Uint8Array(W * H);
    if (moving) { for (let i = 0; i < W * H; i++) mask[i] = this.act[i] > 0.9 ? 1 : 0; }
    else { const bg = this.background(L); for (let i = 0; i < W * H; i++) mask[i] = Math.abs(L[i * 3] - bg[0]) + Math.abs(L[i * 3 + 1] - bg[1]) + Math.abs(L[i * 3 + 2] - bg[2]) > 24 ? 1 : 0; }
    const r = this.box(mask, moving ? 6 : 2); if (!r) return null;
    // small jitter does not move the frame; a real change must hold for a while
    const far = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
    if (far(r, this.rect) < 0.012) { this.same = 0; return null; }
    if (this.cand && far(r, this.cand) < 0.012) { if (++this.same >= (this.settled ? 14 : 3)) { this.rect = r; this.cand = null; this.same = 0; this.settled = true; return r; } } else { this.cand = r; this.same = 0; }
    return null;
  }
  background(L) { const m = new Map(); for (let i = 0; i < L.length; i += 9) { const k = (L[i] >> 3) << 10 | (L[i + 1] >> 3) << 5 | L[i + 2] >> 3; const e = m.get(k) ?? [0, L[i], L[i + 1], L[i + 2]]; e[0]++; m.set(k, e); } let b = [0]; for (const e of m.values()) if (e[0] > b[0]) b = e; return b.slice(1); }
  box(mask, hole = 6) { // rows and columns that are mostly alive, largest run, then grown to the film's own edge
    const { W, H } = this, run = (a, th) => { let best = [0, -1], s = -1, gap = 0; for (let i = 0; i <= a.length; i++) { if (i < a.length && a[i] >= th) { if (s < 0) s = i; gap = 0; } else if (s >= 0 && (++gap > hole || i === a.length)) { const e = i - gap; if (e - s > best[1] - best[0]) best = [s, e]; s = -1; gap = 0; } } return best; };
    let x0 = 0, x1 = W - 1, y0 = 0, y1 = H - 1;
    for (let k = 0; k < 3; k++) {
      const col = new Float32Array(W), row = new Float32Array(H);
      for (let y = y0; y <= y1; y++) for (let x = 0; x < W; x++) if (mask[y * W + x]) col[x]++;
      const cm = [...col].sort((a, b) => b - a)[Math.floor(W * 0.12)]; const c = run(col, Math.max(2, cm * 0.22)); if (c[1] - c[0] < W * 0.2) return null; [x0, x1] = c;
      for (let y = 0; y < H; y++) for (let x = x0; x <= x1; x++) if (mask[y * W + x]) row[y]++;
      const rm = [...row].sort((a, b) => b - a)[Math.floor(H * 0.12)]; const r = run(row, Math.max(2, rm * 0.22)); if (r[1] - r[0] < H * 0.2) return null; [y0, y1] = r;
    }
    const R = [x0 / W, y0 / H, (x1 + 1) / W, (y1 + 1) / H]; return R.map((v, i) => v < 0.015 ? 0 : v > 0.985 ? 1 : v);
  }
}
