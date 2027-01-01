// Картинка: процедурные текстуры, запечённый свет, декор, бойцы, автомат, эффекты
import * as THREE from 'three';
import { boxes, lamps, decor, ray } from './world.js';
THREE.ColorManagement.enabled = false;

const rnd = (() => { let s = 12345; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; })();
const hex = (h) => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];

/* ================= ТЕКСТУРЫ ================= */
function tex(w, h, fn) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); fn(g, w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t;
}
function noise(g, w, h, a, n = 1) { const d = g.getImageData(0, 0, w, h), p = d.data; for (let i = 0; i < p.length; i += 4) { const v = (rnd() - 0.5) * a; p[i] += v; p[i + 1] += v; p[i + 2] += v * n; } g.putImageData(d, 0, 0); }
function blot(g, w, h, n, col, r0, r1, al) { g.fillStyle = col; for (let i = 0; i < n; i++) { const x = rnd() * w, y = rnd() * h, r = r0 + rnd() * (r1 - r0); g.globalAlpha = al * rnd(); for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { g.beginPath(); g.ellipse(x + dx, y + dy, r, r * (0.5 + rnd() * 0.5), 0, 0, 7); g.fill(); } } g.globalAlpha = 1; }
const fill = (g, w, h, c) => { g.fillStyle = c; g.fillRect(0, 0, w, h); };
function planks(g, w, h, n, cols, vert, gap = 'rgba(0,0,0,.45)') {
  for (let i = 0; i < n; i++) { const s = (vert ? w : h) / n; g.fillStyle = cols[i % cols.length]; vert ? g.fillRect(i * s, 0, s, h) : g.fillRect(0, i * s, w, s); g.strokeStyle = 'rgba(40,20,5,.16)'; g.lineWidth = 1; for (let k = 0; k < 4; k++) { const o = i * s + rnd() * s; g.beginPath(); vert ? (g.moveTo(o, 0), g.lineTo(o, h)) : (g.moveTo(0, o), g.lineTo(w, o)); g.stroke(); } g.fillStyle = gap; vert ? g.fillRect(i * s, 0, 1.6, h) : g.fillRect(0, i * s, w, 1.6); }
}
function bricks(g, w, h, rows, cols, c0, mortar) { fill(g, w, h, mortar); const bh = h / rows, bw = w / cols; for (let r = 0; r < rows; r++) for (let c = -1; c <= cols; c++) { const k = 0.82 + rnd() * 0.3; const [a, b, d] = c0; g.fillStyle = `rgb(${a * k | 0},${b * k | 0},${d * k | 0})`; const x = c * bw + (r % 2 ? bw / 2 : 0); if (c === -1 && !(r % 2)) continue; g.fillRect(x + 1, r * bh + 1, bw - 2, bh - 2); } }
function paper(base, motif) { return [1, (g, w, h) => { fill(g, w, h, base); g.fillStyle = motif; g.globalAlpha = 0.5; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = i * 32 + (j % 2 ? 16 : 0) + 8, y = j * 32 + 12; g.beginPath(); g.arc(x % 128, y, 4, 0, 7); g.fill(); g.beginPath(); g.ellipse(x % 128, y + 9, 2, 6, 0, 0, 7); g.fill(); } g.globalAlpha = 1; noise(g, w, h, 12); }]; }
// [метров на повтор (0 = растянуть на грань), рисунок]
const MATS = {
  grass: [4, (g, w, h) => { fill(g, w, h, '#6d8a3c'); blot(g, w, h, 60, '#4f6b28', 4, 16, 0.5); blot(g, w, h, 40, '#a39a4a', 3, 10, 0.4); noise(g, w, h, 46, 0.6); }],
  pave: [2, (g, w, h) => { bricks(g, w, h, 4, 3, [186, 172, 150], '#85796a'); noise(g, w, h, 20); }],
  gravel: [3, (g, w, h) => { fill(g, w, h, '#a8977c'); blot(g, w, h, 260, '#7d6d55', 1, 3, 0.7); blot(g, w, h, 200, '#cfc2a8', 1, 3, 0.7); noise(g, w, h, 30); }],
  stone: [2.4, (g, w, h) => { fill(g, w, h, '#6b6660'); for (let r = 0; r < 4; r++) { let x = -rnd() * 30; while (x < w) { const s = 22 + rnd() * 26, k = 120 + rnd() * 50; g.fillStyle = `rgb(${k},${k * 0.95 | 0},${k * 0.88 | 0})`; g.beginPath(); g.roundRect(x + 1.5, r * 32 + 1.5, s - 3, 29, 6); g.fill(); x += s; } } noise(g, w, h, 24); }],
  stone2: [1.6, (g, w, h) => { fill(g, w, h, '#cbbfa8'); blot(g, w, h, 40, '#a89a80', 4, 18, 0.25); noise(g, w, h, 18); }],
  concrete: [2.5, (g, w, h) => { fill(g, w, h, '#9a978f'); blot(g, w, h, 40, '#77746c', 5, 20, 0.28); noise(g, w, h, 20); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 0, w, 1.5); g.fillRect(0, 0, 1.5, h); }],
  brick: [1.5, (g, w, h) => { bricks(g, w, h, 8, 4, [158, 84, 62], '#b3a594'); noise(g, w, h, 24); }],
  stucco: [3, (g, w, h) => { fill(g, w, h, '#d99a72'); blot(g, w, h, 50, '#c07f58', 4, 22, 0.22); noise(g, w, h, 16); }],
  plaster: [2, (g, w, h) => { fill(g, w, h, '#ddd2bd'); blot(g, w, h, 20, '#bcae94', 6, 20, 0.2); noise(g, w, h, 12); }],
  paperG: paper('#8fb09a', '#e6dcb4'), paperO: paper('#d8b077', '#8c4a2c'), paperB: paper('#8aa3c4', '#f0e6d0'),
  ceil: [2, (g, w, h) => { fill(g, w, h, '#d8d0c0'); g.strokeStyle = 'rgba(90,75,55,.3)'; g.lineWidth = 3; g.strokeRect(6, 6, w - 12, h - 12); noise(g, w, h, 8); }],
  tile: [1.2, (g, w, h) => { for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#3f7f80' : '#e4dfd0'; g.fillRect(i * 64, j * 64, 64, 64); } g.strokeStyle = 'rgba(0,0,0,.3)'; for (const k of [0, 64]) { g.strokeRect(k, 0, 64, 64); g.strokeRect(k, 64, 64, 64); } noise(g, w, h, 12); }],
  marble: [1.6, (g, w, h) => { fill(g, w, h, '#d6c8b4'); g.strokeStyle = '#9c8a72'; g.globalAlpha = 0.5; for (let i = 0; i < 9; i++) { g.beginPath(); let x = rnd() * w, y = 0; g.moveTo(x, y); while (y < h) { x += (rnd() - 0.5) * 22; y += 10; g.lineTo(x, y); } g.stroke(); } g.globalAlpha = 1; g.fillStyle = '#7a3b2c'; g.beginPath(); g.moveTo(0, 0); g.lineTo(18, 0); g.lineTo(0, 18); g.fill(); g.beginPath(); g.moveTo(w, h); g.lineTo(w - 18, h); g.lineTo(w, h - 18); g.fill(); g.beginPath(); g.moveTo(w, 0); g.lineTo(w - 18, 0); g.lineTo(w, 18); g.fill(); g.beginPath(); g.moveTo(0, h); g.lineTo(18, h); g.lineTo(0, h - 18); g.fill(); g.strokeStyle = 'rgba(60,40,20,.35)'; g.strokeRect(0, 0, w, h); noise(g, w, h, 8); }],
  parquet: [1.6, (g, w, h) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) { const v = 0.8 + rnd() * 0.3; g.fillStyle = `rgb(${168 * v | 0},${112 * v | 0},${62 * v | 0})`; (i + j) % 2 ? g.fillRect(i * 32, j * 32 + k * 8, 31, 7) : g.fillRect(i * 32 + k * 8, j * 32, 7, 31); } noise(g, w, h, 12); }],
  planks: [2, (g, w, h) => { planks(g, w, h, 8, ['#9c6b3f', '#8d5f37', '#a87648', '#936339']); noise(g, w, h, 14); }],
  planksV: [1.6, (g, w, h) => { planks(g, w, h, 8, ['#c0905a', '#b38450', '#caa06a', '#b98a55'], true); noise(g, w, h, 14); }],
  logs: [1.5, (g, w, h) => { for (let i = 0; i < 6; i++) { const y = i * h / 6, s = h / 6, gr = g.createLinearGradient(0, y, 0, y + s); gr.addColorStop(0, '#6e4522'); gr.addColorStop(0.4, '#b27c47'); gr.addColorStop(1, '#4a2c14'); g.fillStyle = gr; g.fillRect(0, y, w, s); } noise(g, w, h, 20); }],
  wood: [1, (g, w, h) => { fill(g, w, h, '#9a6136'); for (let i = 0; i < 22; i++) { g.fillStyle = `rgba(60,30,10,${rnd() * 0.25})`; g.fillRect(0, rnd() * h, w, 1 + rnd() * 2); } noise(g, w, h, 12); }],
  woodD: [1, (g, w, h) => { fill(g, w, h, '#6d3d22'); for (let i = 0; i < 24; i++) { g.fillStyle = `rgba(25,10,3,${rnd() * 0.35})`; g.fillRect(0, rnd() * h, w, 1 + rnd() * 2); } noise(g, w, h, 12); }],
  crate: [0, (g, w, h) => { planks(g, w, h, 6, ['#b98d52', '#a97e46', '#c4995e']); g.fillStyle = '#8c6433'; g.fillRect(0, 0, w, 13); g.fillRect(0, h - 13, w, 13); g.fillRect(0, 0, 13, h); g.fillRect(w - 13, 0, 13, h); g.strokeStyle = 'rgba(40,20,0,.5)'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2); g.strokeRect(13, 13, w - 26, h - 26); g.fillStyle = '#b3261e'; g.beginPath(); g.arc(w / 2, h / 2 + 3, 17, 0, 7); g.fill(); g.fillStyle = '#4f7a2c'; g.beginPath(); g.ellipse(w / 2 + 9, h / 2 - 17, 9, 4, -0.5, 0, 7); g.fill(); noise(g, w, h, 20); }],
  shelf: [0, (g, w, h) => { fill(g, w, h, '#4a2f1c'); for (let r = 0; r < 4; r++) { let x = 6; while (x < w - 12) { const s = 8 + rnd() * 10; g.fillStyle = ['#c9a14a', '#7c9a5a', '#a34f33', '#cfc6b0', '#5c7f92'][rnd() * 5 | 0]; const t = 14 + rnd() * 8; g.fillRect(x, r * 32 + 29 - t, s, t); x += s + 3; } g.fillStyle = '#8a5b34'; g.fillRect(0, r * 32 + 28, w, 4); } noise(g, w, h, 14); }],
  books: [0, (g, w, h) => { fill(g, w, h, '#2e1b10'); for (let r = 0; r < 4; r++) { let x = 3; while (x < w - 5) { const s = 4 + rnd() * 6; g.fillStyle = ['#7d2b25', '#2f5a4a', '#b98b3c', '#31456b', '#6b4a7a', '#c8b894'][rnd() * 6 | 0]; const t = 19 + rnd() * 7; g.fillRect(x, r * 32 + 28 - t, s, t); g.fillStyle = 'rgba(255,230,160,.5)'; g.fillRect(x, r * 32 + 28 - t + 4, s, 1.5); x += s + 1; } g.fillStyle = '#6d3d22'; g.fillRect(0, r * 32 + 28, w, 4); } }],
  sofa: [1, (g, w, h) => { fill(g, w, h, '#8a3038'); g.strokeStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32, h); g.stroke(); } noise(g, w, h, 18); }],
  bed: [1.2, (g, w, h) => { fill(g, w, h, '#d9d4c6'); g.fillStyle = '#3f6f8f'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) g.fillRect(i * 32, j * 32, 32, 32); noise(g, w, h, 12); }],
  billiard: [2, (g, w, h) => { fill(g, w, h, '#2f7d52'); noise(g, w, h, 12); }],
  counter: [0.9, (g, w, h) => { fill(g, w, h, '#b9a98a'); g.strokeStyle = 'rgba(60,40,20,.5)'; g.lineWidth = 3; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = '#5a4630'; g.fillRect(w / 2 - 8, 16, 16, 4); noise(g, w, h, 10); }],
  white: [0, (g, w, h) => { fill(g, w, h, '#dcdedb'); g.fillStyle = '#9aa0a0'; g.fillRect(0, h * 0.34, w, 3); g.fillRect(w * 0.84, h * 0.12, 5, 20); g.fillRect(w * 0.84, h * 0.44, 5, 34); noise(g, w, h, 6); }],
  metal: [1.2, (g, w, h) => { fill(g, w, h, '#59666b'); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.16)'; g.fillRect(i * 16, 0, 8, h); } blot(g, w, h, 14, '#8a5230', 2, 9, 0.5); noise(g, w, h, 14); }],
  hedge: [1.2, (g, w, h) => { fill(g, w, h, '#3d5c28'); blot(g, w, h, 200, '#6f9440', 2, 5, 0.8); blot(g, w, h, 160, '#22380f', 2, 5, 0.8); }],
  carpet: [2.8, (g, w, h) => { fill(g, w, h, '#8f2b26'); g.strokeStyle = '#e3b45a'; g.lineWidth = 4; g.strokeRect(5, 5, w - 10, h - 10); g.fillStyle = '#244d5c'; g.beginPath(); g.moveTo(64, 20); g.lineTo(108, 64); g.lineTo(64, 108); g.lineTo(20, 64); g.fill(); g.lineWidth = 5; for (const [x, y, s] of [[64, 52, 1], [64, 76, -1]]) { g.beginPath(); g.arc(x - 10, y, 9, 0, Math.PI * 1.4, s < 0); g.stroke(); g.beginPath(); g.arc(x + 10, y, 9, Math.PI, Math.PI * 2.4 * 0.7, s > 0); g.stroke(); } noise(g, w, h, 18); }],
  pot: [0, (g, w, h) => { fill(g, w, h, '#3d6f8c'); g.fillStyle = '#e5dcc2'; g.fillRect(0, 30, w, 8); g.fillRect(0, 88, w, 8); blot(g, w, h, 8, '#e5dcc2', 6, 12, 0.9); }],
  roof: [1.6, (g, w, h) => { for (let r = 0; r < 6; r++) for (let c = -1; c < 7; c++) { const k = 0.8 + rnd() * 0.35; g.fillStyle = `rgb(${140 * k | 0},${62 * k | 0},${44 * k | 0})`; g.beginPath(); g.roundRect(c * 21.3 + (r % 2 ? 10.6 : 0), r * 21.3, 20, 22, [0, 0, 9, 9]); g.fill(); } noise(g, w, h, 16); }]
};
MATS.bark = MATS.wood; MATS.none = MATS.plaster;

/* ================= СВЕТ ================= */
export const SUN = new THREE.Vector3(-0.62, 0.46, 0.58).normalize();
const SUNC = [1.0, 0.72, 0.42], SKYC = [0.5, 0.55, 0.72], BASE = [0.2, 0.19, 0.22];
const canopies = decor.filter(d => d.t === 'tree').map(d => ({ x: d.x, y: 3.3 * d.s, z: d.z, r: 1.55 * d.s }));
function sunFree(x, y, z) {
  if (ray(x, y, z, SUN.x, SUN.y, SUN.z, 70, true) < 70) return false;
  for (const c of canopies) { const dx = c.x - x, dy = c.y - y, dz = c.z - z, t = dx * SUN.x + dy * SUN.y + dz * SUN.z; if (t > 0 && dx * dx + dy * dy + dz * dz - t * t < c.r * c.r * 0.75) return false; }
  return true;
}
const HEMI = [[0, 1, 0], [0.8, 0.6, 0], [-0.8, 0.6, 0], [0, 0.6, 0.8], [0, 0.6, -0.8]];
const out3 = [0, 0, 0];
export function light(x, y, z, nx, ny, nz) {
  let sky = 0;
  for (const [a, b, c] of HEMI) { // полусфера вокруг нормали
    let dx, dy, dz; if (Math.abs(ny) > 0.9) { dx = a; dy = b * ny; dz = c; } else { const tx = -nz, tz = nx; dx = nx * b + tx * a; dy = c; dz = nz * b + tz * a; }
    if (dy < -0.5) { sky += 0.12; continue; }
    if (ray(x, y, z, dx, dy, dz, 16, true) >= 16) sky += 0.55 + 0.45 * dy; else sky += 0.05;
  }
  sky /= 5;
  const ns = nx * SUN.x + ny * SUN.y + nz * SUN.z, s = ns > 0.02 && sunFree(x, y, z) ? ns * 1.25 + 0.1 : 0;
  for (let i = 0; i < 3; i++) out3[i] = BASE[i] + SKYC[i] * sky + SUNC[i] * s;
  for (const l of lamps) {
    const dx = l.x - x, dy = l.y - y, dz = l.z - z, d = Math.hypot(dx, dy, dz); if (d > l.r || d < 0.01) continue;
    const nl = (nx * dx + ny * dy + nz * dz) / d; if (nl <= 0) continue;
    if (ray(x, y, z, dx / d, dy / d, dz / d, d - 0.12, true) < d - 0.12) continue;
    const k = (1 - d / l.r) ** 1.5 * (0.35 + 0.65 * nl); for (let i = 0; i < 3; i++) out3[i] += l.c[i] * k;
  }
  return out3;
}

/* ================= СБОРКА МИРА ================= */
const FACES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const inside = (x, y, z) => { for (const b of boxes) if (b.vis && b.x0 < x && b.x1 > x && b.y0 < y && b.y1 > y && b.z0 < z && b.z1 > z && b.m !== 'none') return true; return false; };
export function buildWorld(scene) {
  const by = {};
  const buck = m => by[m] || (by[m] = { p: [], u: [], c: [], i: [] });
  const grid = new Map(); // ускорение проверки «внутри другого блока»
  const key = (x, z) => Math.floor(x / 2) * 1000 + Math.floor(z / 2);
  for (const b of boxes) if (b.vis && b.m !== 'none' && b.shot) for (let x = Math.floor(b.x0 / 2); x <= Math.floor(b.x1 / 2); x++) for (let z = Math.floor(b.z0 / 2); z <= Math.floor(b.z1 / 2); z++) { const k = x * 1000 + z; (grid.get(k) || grid.set(k, []).get(k)).push(b); }
  const buried = (x, y, z) => { for (const b of grid.get(key(x, z)) || []) if (b.x0 < x && b.x1 > x && b.y0 < y && b.y1 > y && b.z0 < z && b.z1 > z) return true; return false; };
  for (const b of boxes) {
    if (!b.vis || b.m === 'none') continue;
    for (let f = 0; f < 6; f++) {
      const [nx, ny, nz] = FACES[f], m = (b.fm && b.fm[f]) || b.m, [scale] = MATS[m], o = buck(m);
      if (!b.shot && f === 3) continue; if (b.y0 <= -0.5 && f === 3) continue;
      const ax = nx ? 'z' : 'x', ay = ny ? 'z' : 'y', c = nx ? (nx > 0 ? b.x1 : b.x0) : ny ? (ny > 0 ? b.y1 : b.y0) : (nz > 0 ? b.z1 : b.z0);
      const a0 = b[ax + '0'], a1 = b[ax + '1'], b0 = b[ay + '0'], b1 = b[ay + '1'];
      const cell = m === 'grass' ? 1.5 : 1, na = Math.max(1, Math.ceil((a1 - a0) / cell - 0.2)), nb = Math.max(1, Math.ceil((b1 - b0) / cell - 0.2));
      for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) {
        const u0 = a0 + (a1 - a0) * i / na, u1 = a0 + (a1 - a0) * (i + 1) / na, v0 = b0 + (b1 - b0) * j / nb, v1 = b0 + (b1 - b0) * (j + 1) / nb, um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
        const P = (u, v, k) => nx ? [c + nx * k, v, u] : ny ? [u, c + ny * k, v] : [u, v, c + nz * k];
        if (b.shot) { const q = (u, v) => buried(...P(um + (u - um) * 0.9, vm + (v - vm) * 0.9, 0.015)); if (q(u0, v0) && q(u1, v1) && q(u0, v1) && q(u1, v0)) continue; }
        const base = o.p.length / 3;
        for (const [u, v] of [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]) {
          const p = P(u, v, 0); o.p.push(...p); scale ? o.u.push(u / scale, v / scale) : o.u.push((u - a0) / (a1 - a0), (v - b0) / (b1 - b0));
          const s = P(um + (u - um) * 0.92, vm + (v - vm) * 0.92, 0.03); o.c.push(...light(s[0], s[1], s[2], nx, ny, nz));
        }
        const flip = nx < 0 || ny > 0 && false || nz < 0; // порядок вершин под нормаль
        const ccw = nx > 0 ? false : nx < 0 ? true : ny > 0 ? false : ny < 0 ? true : nz > 0;
        ccw ? o.i.push(base, base + 1, base + 2, base, base + 2, base + 3) : o.i.push(base, base + 2, base + 1, base, base + 3, base + 2);
      }
    }
  }
  let tris = 0;
  for (const m in by) {
    const o = by[m], g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3)); g.setIndex(o.i); tris += o.i.length / 3;
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex(128, 128, MATS[m][1]), vertexColors: true })); mesh.matrixAutoUpdate = false; scene.add(mesh);
  }
  buildDecor(scene); buildSky(scene); return tris;
}

/* ================= ДЕКОР ================= */
class Bag { // копилка геометрии с цветом вершин
  constructor() { this.p = []; this.c = []; this.n = []; }
  add(geo, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo, m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
    g.applyMatrix4(m); g.computeVertexNormals(); const a = g.attributes.position.array, n = g.attributes.normal.array, c = typeof col === 'number' ? hex(col) : col;
    for (let i = 0; i < a.length; i++) { this.p.push(a[i]); this.n.push(n[i]); } for (let i = 0; i < a.length / 3; i++) this.c.push(...c); return this;
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); return g; }
}
const Bx = (w, h, d) => new THREE.BoxGeometry(w, h, d), Cy = (a, b, h, s = 10) => new THREE.CylinderGeometry(a, b, h, s), Sp = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
function buildDecor(scene) {
  const B = new Bag();
  for (const d of decor) {
    if (d.t === 'tree') {
      const s = d.s; B.add(Cy(0.13 * s, 0.22 * s, 2.4 * s, 7), 0x6b4a30, d.x, 1.2 * s, d.z);
      B.add(Cy(0.06, 0.1, 1.3 * s, 5), 0x6b4a30, d.x + 0.4 * s, 2.5 * s, d.z, 0, 0, -0.8); B.add(Cy(0.06, 0.1, 1.3 * s, 5), 0x6b4a30, d.x - 0.4 * s, 2.5 * s, d.z, 0, 0, 0.8);
      const G = [0x5f8a35, 0x4f7a2c, 0x6f9a3d, 0x587f30];
      [[0, 3.7, 0, 1.25], [0.9, 3, 0.3, 0.95], [-0.85, 3.1, -0.3, 1], [0.15, 3, -0.95, 0.9], [-0.1, 2.95, 0.95, 0.9]].forEach(([x, y, z, r], i) => B.add(Sp(r * s, 1), G[i % 4], d.x + x * s, y * s, d.z + z * s, rnd(), rnd() * 6, 0, 1, 0.8, 1));
      for (let i = 0; i < 9; i++) { const a = rnd() * 6.28, r = (1.25 + rnd() * 0.5) * s; B.add(Sp(0.11, 0), 0xc4281f, d.x + Math.cos(a) * r, (2.35 + rnd() * 1.3) * s, d.z + Math.sin(a) * r); }
    } else if (d.t === 'yurt') {
      B.add(Cy(d.r, d.r, 2, 24), 0xe9dfc9, d.x, 1, d.z); B.add(Cy(d.r + 0.03, d.r + 0.03, 0.3, 24), 0xa8322a, d.x, 1.75, d.z); B.add(Cy(d.r + 0.03, d.r + 0.03, 0.12, 24), 0x2f6a78, d.x, 0.35, d.z);
      B.add(Cy(0.7, d.r + 0.25, 1.5, 24), 0xf2e9d6, d.x, 2.7, d.z); B.add(Cy(0.5, 0.75, 0.25, 16), 0xa8322a, d.x, 3.5, d.z);
      for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; B.add(Bx(0.3, 0.3, 0.06), 0xe3b45a, d.x + Math.sin(a) * (d.r + 0.03), 1.75, d.z + Math.cos(a) * (d.r + 0.03), 0, a, Math.PI / 4, 0.55, 0.55, 1); }
      B.add(Bx(1.3, 1.7, 0.12), 0x2f6a78, d.x - d.r * 0.7, 0.85, d.z + d.r * 0.7, 0, -Math.PI / 4, 0); B.add(Bx(1, 1.4, 0.16), 0xa8322a, d.x - d.r * 0.71, 0.8, d.z + d.r * 0.71, 0, -Math.PI / 4, 0);
    } else if (d.t === 'van') {
      const c = 0x3f8a86, x = d.x, z = d.z; B.add(Bx(2, 1.3, 4.6), c, x, 1.5, z - 0.1); B.add(Bx(2.02, 0.35, 4.62), 0xe6dcc6, x, 0.95, z - 0.1); B.add(Bx(1.96, 0.8, 1), c, x, 0.85, z + 2.7); B.add(Bx(1.7, 0.62, 0.08), 0x1e2d38, x, 1.75, z + 2.21);
      for (const s of [-1, 1]) { B.add(Bx(0.05, 0.55, 0.9), 0x1e2d38, x + s * 1.0, 1.75, z + 1.5); B.add(Cy(0.2, 0.2, 0.08, 10), 0xfff0c0, x + s * 0.65, 0.9, z + 3.22, Math.PI / 2); for (const w of [-1.6, 1.9]) { B.add(Cy(0.4, 0.4, 0.3, 12), 0x26221f, x + s * 0.88, 0.4, z + w, 0, 0, Math.PI / 2); B.add(Cy(0.18, 0.18, 0.32, 8), 0xa9a69c, x + s * 0.88, 0.4, z + w, 0, 0, Math.PI / 2); } }
      B.add(Bx(1.8, 0.16, 0.12), 0xa9a69c, x, 0.52, z + 3.24);
    } else if (d.t === 'apple') {
      B.add(Sp(d.r, 2), 0xb8352a, d.x, d.y, d.z, 0, 0, 0, 1, 0.9, 1); B.add(Cy(0.05, 0.07, 0.5, 6), 0x5b3b22, d.x, d.y + d.r, d.z, 0, 0, 0.15); B.add(Sp(0.3, 1), 0x6f9a3d, d.x + 0.35, d.y + d.r + 0.12, d.z, 0, 0, 0.3, 1.2, 0.2, 0.6);
    } else if (d.t === 'barrel') {
      B.add(Cy(0.34, 0.34, 1.02, 12), 0x8d4a2a, d.x, 0.51, d.z); for (const y of [0.18, 0.84]) B.add(Cy(0.36, 0.36, 0.07, 12), 0x4b4b48, d.x, y, d.z);
    } else if (d.t === 'barrelH') {
      B.add(Cy(0.5, 0.5, 1.3, 14), 0x8f5b33, d.x, d.y, d.z, 0, 0, Math.PI / 2); for (const k of [-0.4, 0.4]) B.add(Cy(0.53, 0.53, 0.08, 14), 0x3f3d3a, d.x + k, d.y, d.z, 0, 0, Math.PI / 2); B.add(Cy(0.42, 0.42, 0.02, 14), 0xb98452, d.x + 0.66, d.y, d.z, 0, 0, Math.PI / 2);
    } else if (d.t === 'boiler') {
      B.add(Cy(0.85, 0.85, 1.9, 16), 0x6f7a78, d.x, d.y + 1, d.z); B.add(Sp(0.85, 2), 0x6f7a78, d.x, d.y + 1.95, d.z, 0, 0, 0, 1, 0.35, 1); B.add(Bx(0.5, 0.45, 0.1), 0xd9642a, d.x - 0.82, d.y + 0.6, d.z, 0, Math.PI / 2, 0); B.add(Cy(0.14, 0.14, 0.8, 8), 0xa9633c, d.x, d.y + 2.5, d.z);
    } else if (d.t === 'lantern') {
      B.add(Cy(0.05, 0.08, 3, 6), 0x33383a, d.x, 1.5, d.z); B.add(Bx(0.3, 0.38, 0.3), [1.9, 1.5, 0.9], d.x, 3.15, d.z); B.add(Cy(0.02, 0.28, 0.2, 4), 0x33383a, d.x, 3.44, d.z, 0, Math.PI / 4, 0);
    }
  }
  const n = B.p.length / 3;
  for (let i = 0; i < n; i++) { const k = i * 3, L = light(B.p[k] + B.n[k] * 0.06, B.p[k + 1] + B.n[k + 1] * 0.06, B.p[k + 2] + B.n[k + 2] * 0.06, B.n[k], B.n[k + 1], B.n[k + 2]); if (B.c[k] > 1.5) continue; for (let j = 0; j < 3; j++) B.c[k + j] *= L[j] * 1.1; }
  scene.add(new THREE.Mesh(B.geo(), new THREE.MeshBasicMaterial({ vertexColors: true })));
  // крыши
  const rt = tex(128, 128, MATS.roof[1]);
  for (const d of decor.filter(d => d.t === 'roof' || d.t === 'gable')) {
    const { x0, x1, z0, z1, y, h } = d, zm = (z0 + z1) / 2, k = d.t === 'roof' ? (z1 - z0) / 2 : 0, R0 = [x0 + k, y + h, zm], R1 = [x1 - k, y + h, zm], a = [x0, y, z1], b = [x1, y, z1], c = [x1, y, z0], e = [x0, y, z0];
    const tris = [[a, b, R1], [a, R1, R0], [c, e, R0], [c, R0, R1], [b, c, R1], [e, a, R0]], p = [], u = [], col = [];
    for (const t of tris) { const A = new THREE.Vector3(...t[0]), N = new THREE.Vector3(...t[1]).sub(A).cross(new THREE.Vector3(...t[2]).sub(A)).normalize(), ax = Math.abs(N.x) > Math.abs(N.z) ? 2 : 0; for (const v of t) { p.push(...v); u.push(v[ax] / 1.6, v[1] / 1.6 / Math.max(0.3, Math.sqrt(1 - N.y * N.y))); const s = Math.max(0, N.dot(SUN)); col.push(...[0, 1, 2].map(i => BASE[i] + SKYC[i] * 0.8 + SUNC[i] * s * 1.2)); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: rt, vertexColors: true, side: THREE.DoubleSide })));
  }
}
function buildSky(scene) {
  const t = tex(2048, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3f5f96'); gr.addColorStop(0.4, '#8f8fb4'); gr.addColorStop(0.68, '#e8a87c'); gr.addColorStop(0.8, '#ffd29a'); gr.addColorStop(1, '#e0b088'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const sx = ((Math.atan2(SUN.z, SUN.x) / (2 * Math.PI) + 1) % 1) * w, sy = h * 0.52, s = g.createRadialGradient(sx, sy, 0, sx, sy, 260); s.addColorStop(0, 'rgba(255,246,214,1)'); s.addColorStop(0.09, 'rgba(255,236,180,.95)'); s.addColorStop(0.14, 'rgba(255,206,130,.5)'); s.addColorStop(1, 'rgba(255,180,110,0)'); g.fillStyle = s; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff'; for (let i = 0; i < 26; i++) { const x = rnd() * w, y = h * (0.2 + rnd() * 0.36), l = 60 + rnd() * 180; g.globalAlpha = 0.05 + rnd() * 0.1; for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(x + (rnd() - 0.5) * l, y + (rnd() - 0.5) * 10, l * 0.5, 4 + rnd() * 7, 0, 0, 7); g.fill(); } } g.globalAlpha = 1;
    const ridge = (base, amp, seed) => { const a = []; for (let x = 0; x <= w; x += 4) { const q = x / w * Math.PI * 2; a.push(base - amp * (0.5 + 0.28 * Math.sin(q * 3 + seed) + 0.2 * Math.sin(q * 7 + seed * 2) + 0.12 * Math.abs(Math.sin(q * 19 + seed)) + 0.07 * Math.sin(q * 41 + seed * 3) + 0.035 * Math.sin(q * 97 + seed))); } return a; };
    const draw = (r, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); r.forEach((y, i) => g.lineTo(i * 4, y)); g.lineTo(w, h); g.fill(); };
    const far = ridge(h * 0.8, 150, 1.3); draw(far, '#7d7fa6'); // снежные пики
    for (const [dy, col] of [[0, '#f4dccf'], [26, '#c9b3c2']]) { g.fillStyle = col; g.beginPath(); g.moveTo(0, h); far.forEach((y, i) => g.lineTo(i * 4, y)); for (let i = far.length - 1; i >= 0; i--) { const q = i / far.length * 6.283, j = 16 * Math.sin(q * 23) + 11 * Math.sin(q * 57 + 1) + 7 * Math.sin(q * 131); g.lineTo(i * 4, Math.max(far[i], far[i] + (h * 0.70 - far[i]) * 0.62 + j - dy)); } g.closePath(); if (!dy) g.fill(); }
    draw(ridge(h * 0.83, 70, 4.1), '#5f6a86'); draw(ridge(h * 0.85, 40, 2.2), '#4a5a52');
  });
  t.wrapT = THREE.ClampToEdgeWrapping; t.repeat.x = -1;
  const m = new THREE.Mesh(new THREE.CylinderGeometry(180, 180, 190, 48, 1, true), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, depthWrite: false })); m.rotation.y = -Math.PI / 2; m.position.y = 58; m.renderOrder = -2; scene.add(m);
  const cap = new THREE.Mesh(new THREE.CircleGeometry(185, 32), new THREE.MeshBasicMaterial({ color: 0x3f5f96, fog: false, side: THREE.DoubleSide, depthWrite: false })); cap.rotation.x = Math.PI / 2; cap.position.y = 152; cap.renderOrder = -2; scene.add(cap);
  const g = new THREE.Mesh(new THREE.RingGeometry(30, 185, 40), new THREE.MeshBasicMaterial({ color: 0x59683f })); g.rotation.x = -Math.PI / 2; g.position.y = -0.6; scene.add(g);
}

/* ================= АВТОМАТ КАЛАШНИКОВА ================= */
const STEEL = 0x34373b, STEEL2 = 0x24262a, WOOD = 0x8e4f2b, WOOD2 = 0x69391f;
export function rifleGeo(withMag = true) { // ствол смотрит в -z, рукоять в начале координат
  const B = new Bag();
  B.add(Bx(0.036, 0.062, 0.26), STEEL, 0, 0.035, -0.06); B.add(Cy(0.019, 0.019, 0.24, 8), 0x3f4347, 0, 0.066, -0.05, Math.PI / 2); // коробка и крышка
  for (let i = 0; i < 5; i++) B.add(Bx(0.04, 0.004, 0.008), STEEL2, 0, 0.082, 0.04 - i * 0.03);
  B.add(Bx(0.045, 0.03, 0.05), STEEL2, 0, 0.075, -0.19); B.add(Bx(0.014, 0.02, 0.05), STEEL2, 0, 0.095, -0.2); // прицельная планка
  B.add(Bx(0.05, 0.042, 0.17), WOOD, 0, 0.028, -0.29); B.add(Cy(0.02, 0.022, 0.15, 8), WOOD, 0, 0.068, -0.285, Math.PI / 2); B.add(Bx(0.052, 0.008, 0.165), WOOD2, 0, 0.022, -0.29); // цевьё
  B.add(Cy(0.0095, 0.0095, 0.34, 8), STEEL2, 0, 0.038, -0.5, Math.PI / 2); B.add(Cy(0.012, 0.012, 0.1, 8), STEEL, 0, 0.066, -0.41, Math.PI / 2); B.add(Bx(0.02, 0.045, 0.03), STEEL, 0, 0.052, -0.455); // ствол, газовая камера
  B.add(Bx(0.018, 0.05, 0.022), STEEL, 0, 0.068, -0.6); B.add(Bx(0.005, 0.03, 0.006), STEEL2, 0, 0.1, -0.6); for (const s of [-1, 1]) B.add(Bx(0.004, 0.034, 0.014), STEEL, s * 0.012, 0.1, -0.6); // мушка
  B.add(Cy(0.014, 0.012, 0.045, 8), STEEL2, 0, 0.038, -0.69, Math.PI / 2); B.add(Cy(0.003, 0.003, 0.3, 5), STEEL, 0, 0.02, -0.5, Math.PI / 2);
  B.add(Bx(0.03, 0.1, 0.04), WOOD2, 0, -0.045, 0.035, 0.3); B.add(Bx(0.012, 0.005, 0.07), STEEL2, 0, -0.035, -0.03); B.add(Bx(0.006, 0.025, 0.008), STEEL2, 0, -0.015, -0.02); // рукоять, спуск
  B.add(Bx(0.034, 0.05, 0.07), WOOD, 0, 0.03, 0.1); B.add(Bx(0.036, 0.075, 0.16), WOOD, 0, 0.008, 0.2, -0.14); B.add(Bx(0.036, 0.112, 0.05), WOOD, 0, -0.01, 0.295, -0.06); B.add(Bx(0.038, 0.118, 0.01), STEEL, 0, -0.012, 0.323, -0.06); // приклад
  B.add(Bx(0.03, 0.01, 0.018), 0x6a6e72, 0.026, 0.055, -0.03); // рукоятка затвора
  if (withMag) magBag(B);
  return B.geo();
}
function magBag(B, oy = 0) { for (let i = 0; i < 6; i++) { const a = i * 0.115; B.add(Bx(0.027, 0.042, 0.062), i % 2 ? 0x3b3f44 : 0x33363b, 0, -0.012 - i * 0.033 + oy, -0.105 - i * i * 0.0033 - i * 0.004, a); } return B; }
export const magGeo = () => magBag(new Bag()).geo();
export const MUZZLE = new THREE.Vector3(0, 0.038, -0.72);

/* ================= БОЙЦЫ ================= */
export const TEAM = {
  ct: { name: 'Спецназ', col: '#5aa2e8', jacket: 0x31568c, jacket2: 0x24406a, pants: 0x2b3547, accent: 0xe8b23a, skin: 0xd9a57e, glove: 0x23262b },
  t: { name: 'Террористы', col: '#f0894a', jacket: 0xb9652c, jacket2: 0x8a4520, pants: 0x4a4436, accent: 0x3f6b4a, skin: 0xcf9a72, glove: 0x6a4a30 }
};
const partCache = {};
function parts(team) {
  if (partCache[team]) return partCache[team]; const c = TEAM[team], ct = team === 'ct', P = {};
  const torso = new Bag(); torso.add(Bx(0.42, 0.34, 0.25), c.jacket, 0, 0.38, 0); torso.add(Bx(0.36, 0.22, 0.22), c.jacket2, 0, 0.12, 0); torso.add(Bx(0.38, 0.06, 0.24), 0x2a211a, 0, 0.02, 0);
  if (ct) { torso.add(Bx(0.36, 0.34, 0.31), 0x1f2f4a, 0, 0.33, 0); for (const x of [-0.11, 0, 0.11]) torso.add(Bx(0.085, 0.12, 0.05), 0x35507c, x, 0.2, -0.17); torso.add(Bx(0.2, 0.05, 0.02), c.accent, 0, 0.43, 0.165); torso.add(Bx(0.26, 0.26, 0.1), 0x1a2740, 0, 0.3, 0.19); }
  else { torso.add(Bx(0.1, 0.34, 0.27), 0xd9c08a, 0, 0.36, 0); torso.add(Bx(0.28, 0.1, 0.27), c.accent, 0, 0.54, 0); torso.add(Bx(0.07, 0.42, 0.28), 0x3a2a1c, -0.1, 0.3, 0, 0, 0, 0.5); torso.add(Bx(0.24, 0.3, 0.14), 0x5a4a30, 0, 0.32, 0.18); }
  const head = new Bag(); head.add(Bx(0.1, 0.08, 0.1), c.skin, 0, 0.02, 0); head.add(Sp(0.115, 1), c.skin, 0, 0.14, 0, 0, 0, 0, 0.92, 1.1, 1);
  if (ct) { head.add(Sp(0.15, 1), 0x27466f, 0, 0.19, 0.01, 0, 0, 0, 1, 0.85, 1.1); head.add(Bx(0.2, 0.07, 0.05), 0xd88a2a, 0, 0.15, -0.115); head.add(Bx(0.18, 0.09, 0.1), 0x1f2937, 0, 0.065, -0.06); }
  else { head.add(Sp(0.128, 1), 0x2f4a36, 0, 0.2, 0.01, 0, 0, 0, 1, 0.75, 1.05); head.add(Bx(0.23, 0.04, 0.24), 0x3f6b4a, 0, 0.175, 0); head.add(Bx(0.17, 0.08, 0.09), 0x4b2f1c, 0, 0.065, -0.07); for (const x of [-0.045, 0.045]) head.add(Bx(0.025, 0.02, 0.02), 0x1a1410, x, 0.15, -0.115); }
  const arms = new Bag(); const limb = (b, x0, y0, z0, x1, y1, z1, w, col) => { const d = new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0), l = d.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), e = new THREE.Euler().setFromQuaternion(q); b.add(Bx(w, l, w), col, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, e.x, e.y, e.z); };
  limb(arms, 0.25, 0.5, 0, 0.27, 0.27, -0.1, 0.12, c.jacket); limb(arms, 0.27, 0.27, -0.1, 0.13, 0.3, -0.27, 0.1, c.jacket2); arms.add(Bx(0.08, 0.09, 0.09), c.glove, 0.12, 0.3, -0.29);
  limb(arms, -0.25, 0.5, 0, -0.2, 0.28, -0.24, 0.12, c.jacket); limb(arms, -0.2, 0.28, -0.24, 0.06, 0.33, -0.52, 0.1, c.jacket2); arms.add(Bx(0.08, 0.08, 0.1), c.glove, 0.08, 0.34, -0.55); arms.add(Bx(0.125, 0.07, 0.125), c.accent, -0.243, 0.44, -0.05); arms.add(Bx(0.125, 0.07, 0.125), c.accent, 0.255, 0.44, -0.03);
  const thigh = new Bag(); thigh.add(Bx(0.155, 0.46, 0.17), c.pants, 0, -0.21, 0); const shin = new Bag(); shin.add(Bx(0.13, 0.36, 0.14), c.pants, 0, -0.18, 0); shin.add(Bx(0.14, 0.12, 0.27), 0x1d1a18, 0, -0.39, -0.045); if (ct) shin.add(Bx(0.14, 0.12, 0.06), 0x1a2740, 0, -0.04, -0.08);
  return partCache[team] = { torso: torso.geo(), head: head.geo(), arms: arms.geo(), thigh: thigh.geo(), shin: shin.geo(), gun: rifleGeo() };
}
const blobTex = () => tex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(0,0,0,.55)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
let blobM = null;
export class Soldier {
  constructor(scene, team) {
    const P = parts(team); this.mat = new THREE.MeshLambertMaterial({ vertexColors: true }); const M = g => new THREE.Mesh(g, this.mat);
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    this.up = new THREE.Group(); this.up.add(M(P.torso), M(P.arms)); this.head = M(P.head); this.head.position.y = 0.58; this.up.add(this.head); this.gun = M(P.gun); this.gun.position.set(0.12, 0.34, -0.3); this.gun.rotation.y = 0.06; this.up.add(this.gun);
    this.legs = [-1, 1].map(s => { const t = M(P.thigh), k = M(P.shin); k.position.y = -0.42; t.add(k); t.position.set(s * 0.1, 0, 0); this.body.add(t); return [t, k]; }); this.body.add(this.up);
    blobM = blobM || new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false }); this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), blobM); this.blob.rotation.x = -Math.PI / 2; this.blob.position.y = 0.035; this.root.add(this.blob);
    this.flash = flashSprite(); this.flash.position.set(0, 0.04, -0.8); this.flash.scale.setScalar(0.55); this.gun.add(this.flash); this.ph = Math.random() * 6; this.duckK = 0; this.L = 1; scene.add(this.root);
  }
  pose(x, y, z, yaw, pitch, vx, vz, duck, air, dt, dead, deadDir) {
    this.root.position.set(x, y, z); this.root.rotation.y = yaw; const sp = Math.hypot(vx, vz), fw = -(vx * Math.sin(yaw) + vz * Math.cos(yaw)), sd = vx * Math.cos(yaw) - vz * Math.sin(yaw);
    this.duckK += ((duck ? 1 : 0) - this.duckK) * Math.min(1, dt * 12); const k = this.duckK; this.ph += sp * dt * 2.1;
    const a = Math.min(1, sp / 4) * (air ? 0.3 : 1) * (1 - k * 0.4), s = Math.sin(this.ph) * 0.75 * a, hip = 0.89 - k * 0.38;
    this.body.position.y = hip + Math.abs(Math.cos(this.ph)) * 0.035 * a; const dir = Math.abs(fw) < 0.5 && Math.abs(sd) > 0.5 ? 0 : Math.sign(fw || 1);
    this.legs.forEach(([t, n], i) => { const w = i ? -s : s; t.rotation.x = w * (dir || 0.3) + k * (i ? 1.5 : 0.55) + (air ? 0.5 : 0); t.rotation.z = dir ? 0 : w * 0.5; n.rotation.x = -Math.max(0, -w * (dir || 1)) * 0.9 - a * 0.25 - k * (i ? 1.5 : 1.9) - (air ? 0.7 : 0); });
    this.up.rotation.x = pitch * 0.75 - 0.05 - k * 0.15; this.head.rotation.x = pitch * 0.25;
    if (dead > 0) { const q = Math.min(1, dead / 0.45), e = q * q; this.body.rotation.x = deadDir * e * 1.5; this.body.position.y = hip * (1 - e) + 0.16 * e; this.up.rotation.x = 0; this.legs.forEach(([t, n], i) => { t.rotation.x = (i ? 0.35 : -0.1) * e; n.rotation.x = -0.4 * e * i; }); this.blob.visible = false; if (this.tg) this.tg.visible = false; }
    else { this.body.rotation.x = 0; this.blob.visible = !air; if (this.tg) this.tg.visible = true; }
  }
  tag(text, col) { // имя живого товарища над головой
    if (this.tg) { this.root.remove(this.tg); this.tg.material.map.dispose(); this.tg.material.dispose(); this.tg = null; } if (!text) return;
    const t = tex(256, 64, g => { g.font = '700 34px Rubik, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 8; g.strokeStyle = 'rgba(30,16,12,.9)'; g.strokeText(text, 128, 32); g.fillStyle = col; g.fillText(text, 128, 32); }); this.tg = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false })); this.tg.scale.set(1.3, 0.325, 1); this.tg.position.y = 2.1; this.root.add(this.tg);
  }
  tint(l) { this.L += (l - this.L) * 0.2; this.mat.color.setScalar(this.L); }
}

/* ================= ЭФФЕКТЫ ================= */
let flashT = null;
function flashSprite() {
  flashT = flashT || tex(64, 64, g => { g.translate(32, 32); g.fillStyle = '#ffdf8a'; for (let i = 0; i < 7; i++) { g.rotate(0.9); g.beginPath(); g.moveTo(-5, 0); g.lineTo(0, -31 + (i % 3) * 7); g.lineTo(5, 0); g.fill(); } const r = g.createRadialGradient(0, 0, 0, 0, 0, 18); r.addColorStop(0, '#fff'); r.addColorStop(1, 'rgba(255,200,90,0)'); g.fillStyle = r; g.beginPath(); g.arc(0, 0, 18, 0, 7); g.fill(); });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); s.visible = false; return s;
}
export class FX {
  constructor(scene) {
    this.tr = []; const tm = new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }); for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 1), tm); m.visible = false; scene.add(m); this.tr.push({ m, t: 0 }); } this.ti = 0;
    const pt = tex(32, 32, g => { const r = g.createRadialGradient(16, 16, 0, 16, 16, 15); r.addColorStop(0, 'rgba(255,255,255,.95)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); });
    this.pf = []; for (let i = 0; i < 48; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: pt, transparent: true, depthWrite: false })); s.visible = false; scene.add(s); this.pf.push({ s, t: 0, l: 1, v: new THREE.Vector3(), g: 0, r: 1 }); } this.pi = 0;
    const ht = tex(32, 32, g => { const r = g.createRadialGradient(16, 16, 1, 16, 16, 14); r.addColorStop(0, 'rgba(15,12,10,1)'); r.addColorStop(0.35, 'rgba(25,20,16,.9)'); r.addColorStop(0.5, 'rgba(120,110,100,.4)'); r.addColorStop(1, 'rgba(120,110,100,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); });
    this.hn = 90; this.hm = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.13, 0.13), new THREE.MeshBasicMaterial({ map: ht, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), this.hn); this.hm.frustumCulled = false; this.hi = 0; this.clear(); scene.add(this.hm); this.o = new THREE.Object3D();
  }
  clear() { const z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < this.hn; i++) this.hm.setMatrixAt(i, z); this.hm.instanceMatrix.needsUpdate = true; }
  tracer(a, b) { const d = a.distanceTo(b); if (d < 3) return; const q = this.tr[this.ti++ % this.tr.length], L = Math.min(5, d * 0.5); q.a = a.clone(); q.d = b.clone().sub(a).normalize(); q.len = d; q.L = L; q.t = 0.0001; q.m.scale.z = L; q.m.lookAt(0, 0, 0); q.m.position.copy(a); q.m.lookAt(b); q.m.visible = true; }
  puff(x, y, z, c, r, l, vx = 0, vy = 0, vz = 0, g = 0) { const p = this.pf[this.pi++ % this.pf.length]; p.s.position.set(x, y, z); p.s.material.color.set(c); p.r = r; p.l = l; p.t = 0; p.v.set(vx, vy, vz); p.g = g; p.s.visible = true; }
  hole(x, y, z, nx, ny, nz, c) {
    this.o.position.set(x + nx * 0.008, y + ny * 0.008, z + nz * 0.008); this.o.lookAt(x + nx, y + ny, z + nz); this.o.rotateZ(Math.random() * 6); this.o.updateMatrix(); this.hm.setMatrixAt(this.hi++ % this.hn, this.o.matrix); this.hm.instanceMatrix.needsUpdate = true;
    this.puff(x + nx * 0.06, y + ny * 0.06, z + nz * 0.06, c, 0.28, 0.45, nx * 0.7, ny * 0.7 + 0.3, nz * 0.7); for (let i = 0; i < 2; i++) this.puff(x, y, z, 0xffe0a0, 0.05, 0.25, nx * 2 + (Math.random() - 0.5) * 3, ny * 2 + Math.random() * 2, nz * 2 + (Math.random() - 0.5) * 3, 9);
  }
  hitPuff(x, y, z, head) { for (let i = 0; i < (head ? 7 : 4); i++) this.puff(x, y, z, head ? 0xffd34a : 0xf2f2f2, 0.09, 0.3, (Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3, 6); } // без крови: искры
  tick(dt) {
    for (const q of this.tr) if (q.m.visible) { q.t += dt; const s = q.t * 190; if (s > q.len) { q.m.visible = false; continue; } q.m.position.copy(q.a).addScaledVector(q.d, Math.min(s + q.L / 2, q.len - q.L / 2)); }
    for (const p of this.pf) if (p.s.visible) { p.t += dt; if (p.t > p.l) { p.s.visible = false; continue; } const k = p.t / p.l; p.v.y -= p.g * dt; p.s.position.addScaledVector(p.v, dt); p.s.scale.setScalar(p.g ? p.r : p.r * (0.6 + k)); p.s.material.opacity = (1 - k) * (p.g ? 1 : 0.6); }
  }
}

/* ================= РУКИ И АВТОМАТ ОТ ПЕРВОГО ЛИЦА ================= */
export class ViewModel {
  constructor() {
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(52, 1, 0.01, 5); this.scene.add(new THREE.HemisphereLight(0xf2ece4, 0x5a4c48, 2.1)); const d = new THREE.DirectionalLight(0xffe0b8, 1.5); d.position.set(-1, 2, 1); this.scene.add(d);
    this.g = new THREE.Group(); this.scene.add(this.g); this.mat = new THREE.MeshLambertMaterial({ vertexColors: true }); this.gun = new THREE.Mesh(rifleGeo(false), this.mat); this.mag = new THREE.Mesh(magGeo(), this.mat); this.g.add(this.gun, this.mag);
    this.arms = { ct: this.mkArms('ct'), t: this.mkArms('t') }; this.flash = flashSprite(); this.flash.position.copy(MUZZLE); this.flash.scale.setScalar(0.3); this.g.add(this.flash);
    this.kick = 0; this.bob = 0; this.lag = [0, 0]; this.L = 1; this.raise = 0;
  }
  mkArms(team) {
    const c = TEAM[team], g = new THREE.Group(); const mk = (fn) => { const b = new Bag(); fn(b); return new THREE.Mesh(b.geo(), this.mat); };
    const r = mk(b => { b.add(Bx(0.055, 0.075, 0.06), c.glove, 0.004, -0.045, 0.04, 0.3); b.add(Bx(0.016, 0.018, 0.06), c.glove, 0.022, -0.018, -0.01); b.add(Bx(0.07, 0.07, 0.1), c.glove, 0.018, -0.085, 0.09, 0.55); b.add(Bx(0.09, 0.09, 0.36), c.jacket, 0.06, -0.2, 0.27, 0.55, 0.22); b.add(Bx(0.096, 0.096, 0.05), c.accent, 0.032, -0.118, 0.145, 0.55, 0.22); });
    const l = mk(b => { b.add(Bx(0.075, 0.04, 0.09), c.glove, 0, -0.012, -0.29); for (let i = 0; i < 4; i++) b.add(Bx(0.018, 0.04, 0.018), c.glove, 0.032, 0.015, -0.325 + i * 0.022, 0, 0, 0.2); b.add(Bx(0.018, 0.036, 0.04), c.glove, -0.034, 0.016, -0.285, 0, 0, -0.25); b.add(Bx(0.07, 0.07, 0.09), c.glove, -0.035, -0.055, -0.235, 0.5, -0.5); b.add(Bx(0.09, 0.09, 0.4), c.jacket, -0.145, -0.17, -0.06, 0.5, -0.5); b.add(Bx(0.096, 0.096, 0.05), c.accent, -0.066, -0.085, -0.195, 0.5, -0.5); });
    g.add(r, l); g.userData.l = l; g.visible = false; this.g.add(g); return g;
  }
  set(team) { this.arms.ct.visible = team === 'ct'; this.arms.t.visible = team === 't'; this.left = this.arms[team].userData.l; this.raise = 1; }
  shot() { this.kick = Math.min(1.5, this.kick + 1); this.flash.material.rotation = Math.random() * 6; this.flash.scale.setScalar(0.22 + Math.random() * 0.14); this.ft = 0.045; }
  tick(dt, speed, ground, dyaw, dpitch, reload, aspect) { // reload: 0..1 или -1
    this.kick *= Math.exp(-dt * 16); this.raise *= Math.exp(-dt * 7); this.bob += dt * (ground ? speed * 1.75 : 0); const b = Math.min(1, speed / 5) * (ground ? 1 : 0.2);
    this.lag[0] += (Math.max(-0.05, Math.min(0.05, dyaw * 0.5)) - this.lag[0]) * Math.min(1, dt * 10); this.lag[1] += (Math.max(-0.05, Math.min(0.05, dpitch * 0.5)) - this.lag[1]) * Math.min(1, dt * 10);
    const nar = Math.min(1, aspect / 1.5); let x = 0.07 + 0.1 * nar, y = -0.18, z = -0.52, rx = 0.03, ry = 0.075, rz = -0.02;
    x += Math.sin(this.bob) * 0.007 * b + this.lag[0] * 0.5; y += -Math.abs(Math.cos(this.bob)) * 0.007 * b - this.lag[1] * 0.4 - this.raise * 0.22; z += this.kick * 0.028; rx += this.kick * 0.022 + this.raise * 0.5; ry += this.lag[0];
    this.mag.position.set(0, 0, 0); this.mag.rotation.set(0, 0, 0); this.mag.visible = true; this.left.position.set(0, 0, 0);
    if (reload >= 0) { // наклонить, вынуть магазин, вставить, передёрнуть
      const s = (a, c) => Math.max(0, Math.min(1, (reload - a) / (c - a))), e = Math.min(s(0, 0.15), 1 - s(0.85, 1)); rz += e * 0.45; rx += e * 0.16; y -= e * 0.015; ry += e * 0.25;
      const o = s(0.14, 0.3), i = s(0.42, 0.6), m = o * (1 - i); this.mag.position.set(-m * 0.05, -m * 0.3, m * 0.06); this.mag.rotation.x = -m * 0.6; if (reload > 0.32 && reload < 0.42) this.mag.visible = false;
      const hand = Math.min(s(0.04, 0.14), 1 - s(0.62, 0.72)); this.left.position.set(hand * 0.01 + this.mag.position.x, -hand * 0.12 + this.mag.position.y, hand * 0.14 + this.mag.position.z); const bolt = Math.sin(Math.PI * s(0.72, 0.86)); this.left.position.x += bolt * 0.05; this.left.position.z += bolt * 0.22; this.left.position.y += bolt * 0.04; rz -= bolt * 0.15;
    }
    this.g.position.set(x, y, z); this.g.rotation.set(rx, ry, rz); this.ft -= dt; this.flash.visible = this.ft > 0; this.mat.color.setScalar(this.L);
    this.cam.aspect = aspect; this.cam.fov = aspect < 1 ? 62 : 52; this.cam.updateProjectionMatrix();
  }
}
