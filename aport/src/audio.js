// Все звуки синтезируются при запуске, без файлов
let ctx = null, out = null; const B = {}; export const A = { vol: 0.9 };
const R = () => Math.random() * 2 - 1;
function make(sec, fn) { const sr = ctx.sampleRate, n = Math.floor(sec * sr), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0); fn(d, n, sr); let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(d[i])); if (m > 0) for (let i = 0; i < n; i++) d[i] *= 0.95 / m; return b; }
const lp = (d, n, sr, f0, f1) => { let y = 0; for (let i = 0; i < n; i++) { const f = f0 * Math.pow(f1 / f0, i / n), a = 1 - Math.exp(-6.283 * f / sr); y += a * (d[i] - y); d[i] = y; } };
const hp = (d, n, sr, f) => { let y = 0; const a = 1 - Math.exp(-6.283 * f / sr); for (let i = 0; i < n; i++) { y += a * (d[i] - y); d[i] -= y; } };
function add(d, sr, t, sec, fn) { const s = Math.floor(t * sr), n = Math.floor(sec * sr), q = new Float32Array(n); fn(q, n, sr); for (let i = 0; i < n && s + i < d.length; i++) d[s + i] += q[i]; }
const click = (d, sr, t, v, f, len = 0.03) => add(d, sr, t, len, (q, n) => { for (let i = 0; i < n; i++) q[i] = R() * Math.exp(-i / (n * 0.16)) * v; hp(q, n, sr, f); });
const thud = (d, sr, t, v, f = 130) => add(d, sr, t, 0.1, (q, n) => { for (let i = 0; i < n; i++) q[i] = (Math.sin(6.283 * f * i / sr * (1 - i / n * 0.4)) * 0.7 + R() * 0.3) * Math.exp(-i / (n * 0.2)) * v; lp(q, n, sr, 1800, 300); });
const scrape = (d, sr, t, v, len) => add(d, sr, t, len, (q, n) => { for (let i = 0; i < n; i++) q[i] = R() * Math.sin(Math.PI * i / n) * v * (0.6 + 0.4 * Math.sin(i / sr * 900)); hp(q, n, sr, 1800); });
function build() {
  B.shot = [0, 1, 2].map(k => make(0.55, (d, n, sr) => { // выстрел: щелчок, тело, раскат
    add(d, sr, 0, 0.035, (q, m) => { for (let i = 0; i < m; i++) q[i] = R() * Math.exp(-i / (m * 0.22)) * 1.1; });
    add(d, sr, 0.001, 0.22, (q, m) => { for (let i = 0; i < m; i++) q[i] = R() * Math.exp(-i / (m * 0.17)) * 1.5; lp(q, m, sr, 5200 + k * 500, 500); });
    add(d, sr, 0, 0.16, (q, m) => { let p = 0; for (let i = 0; i < m; i++) { p += 6.283 * (175 - 115 * i / m) / sr; q[i] = Math.sin(p) * Math.exp(-i / (m * 0.28)) * 1.1; } });
    add(d, sr, 0.02, 0.5, (q, m) => { for (let i = 0; i < m; i++) q[i] = R() * Math.exp(-i / (m * 0.24)) * 0.55; lp(q, m, sr, 1500, 200); }); for (let i = 0; i < n; i++) d[i] = Math.tanh(d[i] * 1.7);
  }));
  B.far = make(0.8, (d, n, sr) => { for (let i = 0; i < n; i++) d[i] = R() * (Math.exp(-i / (n * 0.07)) + 0.25 * Math.exp(-i / (n * 0.3))); lp(d, n, sr, 1500, 160); });
  B.dry = make(0.08, (d, n, sr) => click(d, sr, 0, 1, 1500, 0.03));
  B.reload = make(2.45, (d, n, sr) => { click(d, sr, 0.3, 0.8, 1400); scrape(d, sr, 0.34, 0.3, 0.12); thud(d, sr, 0.42, 0.35); scrape(d, sr, 1.12, 0.3, 0.1); click(d, sr, 1.3, 1, 900, 0.05); thud(d, sr, 1.3, 0.8, 170); scrape(d, sr, 1.78, 0.45, 0.1); click(d, sr, 1.88, 0.9, 1100, 0.04); click(d, sr, 2.02, 1.1, 800, 0.05); thud(d, sr, 2.02, 0.7, 210); });
  const step = (f, l, v) => [0, 1, 2].map(k => make(0.14, (d, n, sr) => { thud(d, sr, 0, v, f + k * 12); add(d, sr, 0.004, l, (q, m) => { for (let i = 0; i < m; i++) q[i] = R() * Math.sin(Math.PI * Math.min(1, i / m * 1.6)) * Math.exp(-i / (m * 0.5)) * 0.35; lp(q, m, sr, 2600 + k * 300, 900); }); }));
  B.hard = step(150, 0.05, 0.7); B.soft = step(90, 0.1, 0.35); B.woodS = step(105, 0.05, 1);
  B.land = make(0.2, (d, n, sr) => { thud(d, sr, 0, 1, 90); thud(d, sr, 0.03, 0.5, 130); });
  B.hit = make(0.07, (d, n, sr) => { for (let i = 0; i < n; i++) d[i] = (Math.sin(6.283 * 950 * i / sr) * 0.6 + R() * 0.4) * Math.exp(-i / (n * 0.2)); });
  B.head = make(0.5, (d, n, sr) => { for (const [f, a] of [[1870, 1], [2810, 0.6], [4210, 0.35]]) for (let i = 0; i < n; i++) d[i] += Math.sin(6.283 * f * i / sr) * a * Math.exp(-i / (n * 0.16)); click(d, sr, 0, 0.8, 1200); });
  B.hurt = make(0.16, (d, n, sr) => { thud(d, sr, 0, 1.2, 110); for (let i = 0; i < n; i++) d[i] += R() * 0.25 * Math.exp(-i / (n * 0.15)); lp(d, n, sr, 1600, 500); });
  B.fall = make(0.5, (d, n, sr) => { thud(d, sr, 0.18, 1, 80); thud(d, sr, 0.3, 0.6, 110); scrape(d, sr, 0.05, 0.05, 0.3); });
  B.imp = [0, 1].map(k => make(0.16, (d, n, sr) => { click(d, sr, 0, 1, 700 + k * 500, 0.05); for (let i = 0; i < n; i++) d[i] += Math.sin(6.283 * (2600 - 9000 * i / sr + k * 700) * i / sr) * 0.12 * Math.exp(-i / (n * 0.3)); }));
  B.whiz = make(0.14, (d, n, sr) => { for (let i = 0; i < n; i++) d[i] = R() * Math.sin(Math.PI * i / n) ** 2; hp(d, n, sr, 2500); });
  const tune = (notes, w = 0.16) => make(notes.length * w + 0.5, (d, n, sr) => notes.forEach((f, j) => f && add(d, sr, j * w, 0.5, (q, m) => { for (let i = 0; i < m; i++) { const t = i / sr; q[i] = (Math.sin(6.283 * f * t) + 0.5 * Math.sin(6.283 * f * 2.01 * t) * Math.exp(-t * 9) + 0.25 * Math.sin(6.283 * f * 3.98 * t) * Math.exp(-t * 16)) * Math.exp(-t * 7); } })));
  B.start = tune([392, 0, 587], 0.13); B.win = tune([392, 494, 587, 740, 0, 784], 0.11); B.lose = tune([440, 392, 311, 0, 233], 0.15); B.tick = tune([880], 0.05);
}
export function unlock() {
  if (!ctx) { try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ctx = new C(); const c = ctx.createDynamicsCompressor(); c.threshold.value = -12; c.ratio.value = 8; c.attack.value = 0.002; c.release.value = 0.12; out = ctx.createGain(); out.gain.value = A.vol; out.connect(c); c.connect(ctx.destination); build(); }
  if (ctx.state !== 'running') ctx.resume().catch(() => { });
}
export const suspend = () => { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => { }); };
export function setVol(v) { A.vol = v; if (out) out.gain.value = v; }
let live = 0;
export function play(name, vol = 1, pan = 0, cut = 0, rate = 1) {
  if (!ctx || ctx.state !== 'running' || A.vol <= 0 || vol < 0.01 || live > 28) return; let b = B[name]; if (Array.isArray(b)) b = b[Math.random() * b.length | 0];
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.playbackRate.value = rate * (0.97 + Math.random() * 0.06); g.gain.value = vol; let n = s; if (cut) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; n.connect(f); n = f; } n.connect(g); n = g; if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); n.connect(p); n = p; } n.connect(out); live++; s.onended = () => live--; s.start();
}
export const info = () => ctx ? ctx.state + ' ' + Object.keys(B).length : 'off';
