// Усадьба «Апорт»: блоки карты, столкновения, лучи, навигационная сетка. Без three.js — можно гонять в node.
export const STEP = 0.46, R = 0.36, H_STAND = 1.8, H_DUCK = 1.3, EYE_STAND = 1.62, EYE_DUCK = 1.1;
export const boxes = [];   // {x0,y0,z0,x1,y1,z1,m,fm,vis,col,shot}
export const lamps = [];   // {x,y,z,r,c:[r,g,b]}
export const decor = [];   // нестандартные модели: {t, ...}

function box(x0, x1, y0, y1, z0, z1, m, o = {}) {
  const b = { x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0: Math.min(y0, y1), y1: Math.max(y0, y1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), m, fm: o.fm || null, vis: o.vis !== false, col: o.col !== false, shot: o.shot !== false };
  boxes.push(b); return b;
}
const clip = (x0, x1, y0, y1, z0, z1) => box(x0, x1, y0, y1, z0, z1, 'none', { vis: false, shot: false });
// стена с проёмами: вдоль оси a ('x' или 'z'); op: [центр, ширина, низ, верх]
function wall(a, s0, s1, c0, c1, y0, y1, m, ops = [], fm) {
  const put = (a0, a1, b0, b1, mm) => { if (a1 - a0 < 0.01 || b1 - b0 < 0.01) return; a === 'x' ? box(a0, a1, b0, b1, c0, c1, mm || m, { fm }) : box(c0, c1, b0, b1, a0, a1, mm || m, { fm }); };
  const o = ops.map(([c, w, b, t]) => [c - w / 2, c + w / 2, b, t]).sort((p, q) => p[0] - q[0]);
  let s = s0;
  for (const [l, r, b, t] of o) { put(s, l, y0, y1); put(l, r, y0, b); put(l, r, t, y1); s = r; }
  put(s, s1, y0, y1);
}
function cut(rect, holes) { // прямоугольник минус дырки
  let rs = [rect];
  for (const [hx0, hx1, hz0, hz1] of holes) {
    const out = [];
    for (const [x0, x1, z0, z1] of rs) {
      if (hx1 <= x0 || hx0 >= x1 || hz1 <= z0 || hz0 >= z1) { out.push([x0, x1, z0, z1]); continue; }
      const a0 = Math.max(x0, hx0), a1 = Math.min(x1, hx1);
      if (hz0 > z0) out.push([x0, x1, z0, hz0]);
      if (hz1 < z1) out.push([x0, x1, hz1, z1]);
      const b0 = Math.max(z0, hz0), b1 = Math.min(z1, hz1);
      if (a0 > x0) out.push([x0, a0, b0, b1]);
      if (a1 < x1) out.push([a1, x1, b0, b1]);
    }
    rs = out;
  }
  return rs;
}
function slab(rects, y0, y1, holes, fm) { for (const [x0, x1, z0, z1, m] of rects) for (const r of cut([x0, x1, z0, z1], holes)) box(r[0], r[1], y0, y1, r[2], r[3], m, { fm }); }
// лестница: dir '+x','-x','+z','-z' — куда поднимается; s — начало, n ступеней
function stairs(dir, s, run, n, c0, c1, yb, rise, m, base) {
  const sg = dir[0] === '+' ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const a = s + sg * run * i, b = s + sg * run * (i + 1), t = yb + rise * (i + 1);
    dir[1] === 'x' ? box(a, b, base, t, c0, c1, m) : box(c0, c1, base, t, a, b, m);
  }
}
function rail(a, s0, s1, c, y, m = 'wood') { // перила: видимые стойки, невидимый блок, пули пролетают
  const t = 0.05;
  const put = (a0, a1, b0, b1, w) => a === 'x' ? box(a0, a1, b0, b1, c - w, c + w, m, { col: false, shot: false }) : box(c - w, c + w, b0, b1, a0, a1, m, { col: false, shot: false });
  put(s0, s1, y + 0.92, y + 1.02, 0.06);
  const n = Math.max(1, Math.round(Math.abs(s1 - s0) / 0.45));
  for (let i = 0; i <= n; i++) { const p = s0 + (s1 - s0) * i / n; put(p - 0.03, p + 0.03, y, y + 0.92, 0.03); }
  a === 'x' ? clip(s0, s1, y, y + 1.02, c - t, c + t) : clip(c - t, c + t, y, y + 1.02, s0, s1);
}
const lamp = (x, y, z, r, c, i = 1) => lamps.push({ x, y, z, r, c: c.map(v => v * i) });
const WARM = [1.15, 0.85, 0.52], COLD = [0.6, 0.78, 0.95], ROSE = [1.1, 0.7, 0.55];

/* ===================== КАРТА ===================== */
export const BOUNDS = { x0: -30, x1: 30, z0: -25, z1: 33 };
(function build() {
  // ---- земля (с дыркой под подвал и уличный спуск)
  const G = { 0: 'stone', 1: 'stone', 4: 'stone', 5: 'stone' };
  slab([[-30, 30, -25, -9, 'grass'], [-30, 30, 9, 33, 'grass'], [13, 30, -9, 9, 'grass'], [-30, -13, -9, 9, 'grass']], -0.5, 0, [[-17.4, -13, 3.8, 6.2]], G);
  const flat = (x0, x1, z0, z1, m) => box(x0, x1, 0, 0.02, z0, z1, m, { col: false, shot: false });
  flat(-2, 2, 9, 32.6, 'pave'); flat(-20, -14, 9.5, 32.6, 'gravel'); flat(-14, -2, 24, 28, 'gravel');
  flat(-12, 12, -14, -9, 'pave'); flat(-19, -12, -17.5, -14.5, 'gravel'); flat(2, 16, 24, 26, 'gravel');
  // ---- забор и ворота
  const F = 3.4;
  box(-30.5, -30, 0, F, -25.5, 33.5, 'stone'); box(30, 30.5, 0, F, -25.5, 33.5, 'stone');
  box(-30, 30, 0, F, -25.5, -25, 'stone'); wall('x', -30, 30, 33, 33.5, 0, F, 'stone', [[0, 6, 0, F]]);
  box(-3, 3, 0, 3, 33.1, 33.3, 'metal'); box(-3.4, -3, 0, 3.9, 32.9, 33.6, 'stone2'); box(3, 3.4, 0, 3.9, 32.9, 33.6, 'stone2');
  for (let x = -24; x <= 24; x += 8) if (Math.abs(x) > 4) { box(x - 0.3, x + 0.3, 0, 3.7, 32.75, 33, 'stone2'); box(x - 0.3, x + 0.3, 0, 3.7, -25, -24.75, 'stone2'); }
  for (let z = -18; z <= 28; z += 8) { box(-30, -29.75, 0, 3.7, z - 0.3, z + 0.3, 'stone2'); box(29.75, 30, 0, 3.7, z - 0.3, z + 0.3, 'stone2'); }

  // ---- уличный спуск в подвал (запад)
  stairs('-x', -13.4, 4 / 12, 12, 3.8, 6.2, -3, 0.25, 'concrete', -3.3);
  box(-17.4, -13, -3.3, -0.5, 3.4, 3.8, 'brick'); box(-17.4, -13, -3.3, -0.5, 6.2, 6.6, 'brick');
  box(-17.4, -13, 0, 0.6, 3.5, 3.8, 'stone2'); box(-17.4, -13, 0, 0.6, 6.2, 6.5, 'stone2');

  // ---- подвал
  const B0 = -3, B1 = -0.3;
  box(-13.4, 13.3, -3.3, B0, -9.3, 9.3, 'concrete');
  wall('z', -9, 9, -13, -12.6, B0, B1, 'brick', [[5, 1.9, B0, -0.75]]);
  wall('z', -9, 9, 12.6, 13, B0, B1, 'brick'); wall('x', -12.6, 12.6, -9, -8.6, B0, B1, 'brick'); wall('x', -12.6, 12.6, 8.6, 9, B0, B1, 'brick');
  wall('x', -12.6, 2, -0.15, 0.15, B0, B1, 'brick', [[-9, 1.8, B0, -0.75], [-1, 1.8, B0, -0.75]]);
  wall('z', -8.6, 8.6, 2, 2.3, B0, B1, 'brick', [[-6, 1.8, B0, -0.75], [5, 1.8, B0, -0.75]]);
  for (const [x, z] of [[-8, -4.5], [-8, 4.5], [-3, 4.5], [7, 0], [7, 5]]) box(x - 0.25, x + 0.25, B0, B1, z - 0.25, z + 0.25, 'concrete');
  for (let i = 0; i < 4; i++) decor.push({ t: 'barrelH', x: -12, y: B0 + 0.55, z: -7.9 + i * 1.25 }), box(-12.6, -11.3, B0, B0 + 1.15, -8.5 + i * 1.25, -7.35 + i * 1.25, 'wood', { vis: false });
  box(-6.5, -5.3, B0, B0 + 1.2, -8.5, -7.3, 'crate'); box(-1, 1.9, B0, B0 + 2, -8.5, -8, 'shelf');
  box(-12.4, -11.2, B0, B0 + 1.2, 7.3, 8.5, 'crate'); box(-11.2, -10, B0, B0 + 1.2, 7.3, 8.5, 'crate'); box(-11.9, -10.7, B0 + 1.2, B0 + 2.3, 7.4, 8.5, 'crate');
  box(-5, -3.8, B0, B0 + 1.2, 7.2, 8.4, 'crate'); box(-0.6, 0.6, B0, B0 + 1.2, 2.3, 3.5, 'crate');
  decor.push({ t: 'boiler', x: 11.4, y: B0, z: 6.9 }); box(10.5, 12.3, B0, B0 + 2.2, 6, 7.8, 'metal', { vis: false });
  box(4.2, 5.4, B0, B0 + 1.2, 7.2, 8.4, 'crate'); box(4.3, 5.5, B0, B0 + 1.2, -3.2, -2, 'crate'); box(9.2, 10.4, B0, B0 + 1.2, 1.6, 2.8, 'crate');
  lamp(-9, -0.6, -4.5, 9, WARM); lamp(-3.5, -0.6, 2.5, 9, WARM); lamp(-9.5, -0.6, 4, 8, WARM, 0.9); lamp(7, -0.6, -5, 9, WARM); lamp(7.5, -0.6, 3, 9, ROSE, 1.1);
  // лестницы из подвала
  const H1 = [-3.4, -1.5, -7.6, -3.6], H2 = [10.7, 12.6, -4.6, -0.6];
  stairs('+z', -7.6, 4 / 12, 12, H1[0], H1[1], B0, 0.25, 'concrete', -3.05);
  stairs('+z', -4.6, 4 / 12, 12, H2[0], H2[1], B0, 0.25, 'concrete', -3.05);

  // ---- первый этаж: полы
  const C = { 3: 'ceil', 0: 'wood', 1: 'wood', 4: 'wood', 5: 'wood' };
  slab([[-13, -5, -9, 0, 'tile'], [-13, -5, 0, 9, 'parquet'], [-5, 5, -9, -3, 'planks'], [-5, 5, -3, 9, 'marble'], [5, 13, -9, 1, 'planks'], [5, 13, 1, 9, 'parquet']], -0.3, 0, [H1, H2], C);
  rail('z', -7.6, -4.3, H1[0], 0); rail('z', -7.6, -4.3, H1[1], 0); rail('x', H1[0], H1[1], -7.6, 0);
  rail('z', -4.6, -1.3, H2[0], 0); rail('x', H2[0], H2[1], -4.6, 0);
  // ---- первый этаж: стены
  const E = (o) => o, y1 = 3.2;
  wall('x', -13, 13, 8.6, 9, 0, y1, 'plaster', E([[0, 2.4, 0, 2.5], [-9.5, 1.7, 0.85, 2.5], [9, 1.7, 0.85, 2.5], [-3.6, 0.9, 1, 2.5], [3.6, 0.9, 1, 2.5]]), { 4: 'stucco' });
  wall('x', -13, 13, -9, -8.6, 0, y1, 'plaster', E([[2, 1.7, 0, 2.3], [8, 2, 0, 2.4], [-9, 1.7, 0.85, 2.5]]), { 5: 'stucco' });
  wall('z', -8.6, 8.6, -13, -12.6, 0, y1, 'plaster', E([[-4, 1.5, 0, 2.3], [7.5, 1.2, 1, 2.4]]), { 1: 'stucco' });
  wall('z', -8.6, 8.6, 12.6, 13, 0, y1, 'plaster', E([[-6.5, 1.7, 0.85, 2.5], [7.3, 1.7, 0.85, 2.5]]), { 0: 'stucco' });
  const T = 0.125;
  wall('z', -8.6, 8.6, -5 - T, -5 + T, 0, y1, 'plaster', [[7.55, 1.4, 0, 2.3], [-5, 1.5, 0, 2.3]], { 1: 'paperO', 0: 'paperG' });
  wall('z', -8.6, 8.6, 5 - T, 5 + T, 0, y1, 'plaster', [[5.5, 1.7, 0, 2.3], [-6, 1.7, 0, 2.3]], { 1: 'paperG', 0: 'paperO' });
  wall('x', -5 + T, 5 - T, -3 - T, -3 + T, 0, y1, 'plaster', [[1, 2.2, 0, 2.4]], { 4: 'paperG' });
  wall('x', -12.6, -5 - T, -T, T, 0, y1, 'plaster', [[-9, 1.7, 0, 2.3]], { 4: 'paperO' });
  wall('x', 5 + T, 12.6, 1 - T, 1 + T, 0, y1, 'plaster', [[7.5, 1.7, 0, 2.3]], { 4: 'paperO', 5: 'paperO' });
  // парадная лестница
  stairs('-z', 6.6, 0.32, 14, -5 + T, -2.9, 0, 0.25, 'woodD', 0);
  for (let i = 1; i < 14; i++) { const z = 6.6 - 0.32 * i, y = 0.25 * (i + 1); if (i % 2) box(-2.98, -2.92, y, y + 0.9, z - 0.2, z - 0.14, 'wood', { col: false, shot: false }); box(-3, -2.9, y + 0.86, y + 0.96, z - 0.34, z + 0.02, 'wood', { col: false, shot: false }); }
  // мебель первого этажа
  box(-12.6, -11.8, 0, 0.95, -8.6, -5.2, 'counter'); box(-11.8, -8, 0, 0.95, -8.6, -7.9, 'counter'); box(-10.4, -8.2, 0, 0.9, -4.4, -3.2, 'counter');
  box(-12.6, -11.8, 0, 2.1, -2.2, -1, 'white');
  box(-10.6, -7.2, 0.72, 0.85, 3.6, 5.2, 'woodD'); box(-10.4, -10.2, 0, 0.72, 3.8, 5, 'woodD'); box(-7.6, -7.4, 0, 0.72, 3.8, 5, 'woodD');
  box(-12.6, -12, 0, 2, 1, 3.4, 'shelf');
  box(6.2, 9.4, 0, 0.45, -4.4, -3.5, 'sofa'); box(6.2, 9.4, 0.45, 1, -3.8, -3.5, 'sofa'); box(7, 8.6, 0, 0.42, -6.2, -5.3, 'woodD');
  box(5 + T, 5.55, 0, 2.3, -3.2, -0.6, 'books');
  box(12, 12.6, 0, 2.3, 1.8, 5.4, 'books'); box(8.3, 10.3, 0, 0.8, 4.2, 5.3, 'woodD'); box(5 + T, 5.6, 0, 2.3, 1.6, 3.6, 'books');
  box(2.9, 4.1, 0, 0.9, -0.9, 0.3, 'woodD'); box(3.1, 3.9, 0.9, 1.5, -0.7, 0.1, 'pot');
  flat(-1.4, 1.4, 0.2, 8.2, 'carpet'); flat(6, 10, -7.4, -3.4, 'carpet'); flat(-11, -6.8, 2.6, 6.2, 'carpet');
  lamp(0, 5.6, 5, 12, WARM, 1.35); lamp(0, 2.8, -1, 8, WARM); lamp(-9, 2.8, -4.5, 9, WARM); lamp(-9, 2.8, 4.5, 9, WARM); lamp(9, 2.8, -4, 9, WARM); lamp(9, 2.8, 5, 8, WARM); lamp(1, 2.8, -6, 7, WARM, 0.9);

  // ---- второй этаж
  const Y = 3.5, Y1 = 6.5, V = [-5 + T, 3.4, 2.12, 8.6];
  slab([[-12.6, -5, -8.6, 1.5, 'planks'], [-12.6, -5, 1.5, 8.6, 'parquet'], [-5, 5, -8.6, -3, 'parquet'], [-5, 5, -3, 8.6, 'planks'], [5, 12.6, -8.6, 1, 'parquet'], [5, 12.6, 1, 8.6, 'planks']], 3.2, Y, [V], C);
  rail('x', -2.9, 3.4, 2.16, Y); rail('z', 2.12, 8.6, 3.44, Y);
  wall('x', -13, 13, 8.6, 9, 3.2, Y1, 'plaster', [[-9, 1.7, 4.35, 5.95], [9, 1.7, 4.35, 5.95], [-0.6, 3.4, 4.3, 6]], { 4: 'stucco' });
  wall('x', -13, 13, -9, -8.6, 3.2, Y1, 'plaster', [[0, 1.8, Y, 5.8], [-9, 1.7, 4.35, 5.95], [9, 1.7, 4.35, 5.95]], { 5: 'stucco' });
  wall('z', -8.6, 8.6, -13, -12.6, 3.2, Y1, 'plaster', [[-4, 1.5, 4.35, 5.95], [5, 1.5, 4.35, 5.95]], { 1: 'stucco' });
  wall('z', -8.6, 8.6, 12.6, 13, 3.2, Y1, 'plaster', [[-1, 1.6, Y, 5.8], [5, 1.5, 4.35, 5.95]], { 0: 'stucco' });
  wall('z', -8.6, 8.6, -5 - T, -5 + T, Y, Y1, 'plaster', [[-0.6, 1.6, Y, 5.8]], { 0: 'paperG', 1: 'paperB' });
  wall('z', -8.6, 8.6, 5 - T, 5 + T, Y, Y1, 'plaster', [[-1, 1.6, Y, 5.8], [6, 1.6, Y, 5.8]], { 1: 'paperG', 0: 'paperB' });
  wall('x', -5 + T, 5 - T, -3 - T, -3 + T, Y, Y1, 'plaster', [[-1, 1.8, Y, 5.8]], { 4: 'paperG', 5: 'paperO' });
  wall('x', -12.6, -5 - T, 1.5 - T, 1.5 + T, Y, Y1, 'plaster', [[-9, 1.6, Y, 5.8]], { 4: 'paperB', 5: 'paperB' });
  wall('x', 5 + T, 12.6, 1 - T, 1 + T, Y, Y1, 'plaster', [[9, 1.6, Y, 5.8]], { 4: 'paperB', 5: 'paperB' });
  // мебель второго этажа
  box(-12.5, -10.3, Y, Y + 0.6, -8, -6, 'bed'); box(-12.6, -12.4, Y, Y + 1.2, -8, -6, 'woodD'); box(-7.4, -5.2, Y, Y + 2.1, -8.6, -8, 'woodD');
  box(-12.5, -10.3, Y, Y + 0.6, 4, 6, 'bed'); box(-7, -5.2, Y, Y + 2.1, 8, 8.6, 'woodD'); box(-8, -6.6, Y, Y + 0.8, 3.4, 4.4, 'woodD');
  box(1.2, 4, Y, Y + 0.85, -6.9, -5.4, 'billiard');
  box(10.8, 12.5, Y, Y + 0.6, -8.4, -6.2, 'bed'); box(5.2, 5.8, Y, Y + 2.1, -8.4, -6, 'books'); box(8.6, 10.6, Y, Y + 0.8, -4.6, -3.6, 'woodD');
  box(7.6, 9.8, Y, Y + 0.8, 4.6, 5.8, 'woodD'); box(12, 12.6, Y, Y + 2.1, 1.6, 3.8, 'books');
  lamp(0, 6.1, -0.5, 9, WARM); lamp(-9, 6.1, -4, 9, WARM); lamp(-9, 6.1, 5, 8, WARM); lamp(9, 6.1, -4, 9, WARM); lamp(8.5, 6.1, 5, 8, WARM); lamp(0, 6.1, -6, 7, COLD, 1.1);
  // балкон над террасой
  box(-6, 6, 3.25, Y, -12, -9, 'pave', { fm: { 3: 'ceil', 0: 'stone2', 1: 'stone2', 4: 'stone2', 5: 'stone2' } });
  wall('x', -6, 6, -12, -11.8, Y, Y + 0.95, 'stone2', [[-3, 0.5, Y + 0.25, Y + 0.95], [3, 0.5, Y + 0.25, Y + 0.95]]); box(-6, -5.8, Y, Y + 0.95, -11.8, -9, 'stone2'); box(5.8, 6, Y, Y + 0.95, -11.8, -9, 'stone2');
  for (const x of [-5.6, 0, 5.6]) box(x - 0.2, x + 0.2, 0, 3.25, -11.9, -11.5, 'stone2');
  // восточный балкон и уличная лестница
  box(13, 15.2, 3.25, Y, -3, 1.5, 'pave', { fm: { 3: 'ceil', 0: 'stone2', 4: 'stone2', 5: 'stone2' } });
  box(15, 15.2, Y, Y + 0.95, -3, 1.5, 'stone2'); box(13, 15, Y, Y + 0.95, -3, -2.8, 'stone2');
  stairs('-z', 1.5 + 0.32 * 14, 0.32, 14, 13, 15, 0, 0.25, 'concrete', 0);
  for (let i = 0; i < 14; i++) { const z = 1.5 + 0.32 * (14 - i); box(15, 15.2, 0, 0.25 * (i + 1) + 0.8, z - 0.32, z, 'stone2'); }
  box(14.7, 15.1, 0, 3.25, -2.9, -2.5, 'stone2');
  // крыша
  box(-13.6, 13.6, Y1, 6.8, -9.6, 9.6, 'stone2', { fm: { 3: 'ceil' } });
  decor.push({ t: 'roof', x0: -13.9, x1: 13.9, z0: -9.9, z1: 9.9, y: 6.8, h: 3.6 });
  box(7, 8.2, 6.8, 11, -3.6, -2.4, 'brick');
  // крыльцо
  box(-2.6, -2.2, 0, 3.2, 10.9, 11.3, 'stone2'); box(2.2, 2.6, 0, 3.2, 10.9, 11.3, 'stone2'); box(-3, 3, 3.2, 3.5, 9, 11.6, 'stone2', { fm: { 3: 'ceil' } });
  lamp(0, 2.9, 10.3, 7, WARM, 1.1); lamp(0, 2.9, -10.4, 8, WARM);

  // ---- гараж (северо-запад)
  wall('z', -20, -12, -19.3, -19, 0, 3.2, 'plaster', [[-16, 3.2, 0, 2.6]], { 0: 'brick' }); wall('z', -20, -12, -28, -27.7, 0, 3.2, 'plaster', [], { 1: 'brick' });
  wall('x', -27.7, -19.3, -20, -19.7, 0, 3.2, 'plaster', [[-23.5, 1.6, 1, 2.4]], { 5: 'brick' }); wall('x', -27.7, -19.3, -12.3, -12, 0, 3.2, 'plaster', [[-25, 1.6, 0, 2.3]], { 4: 'brick' });
  box(-28.3, -18.7, 3.2, 3.5, -20.3, -11.7, 'metal', { fm: { 3: 'ceil' } }); flat(-27.7, -19.3, -19.7, -12.3, 'gravel');
  box(-27.6, -26.9, 0, 2, -19.4, -16, 'shelf'); box(-22.4, -21.2, 0, 1.2, -19.6, -18.4, 'crate'); box(-21.2, -20, 0, 1.2, -19.6, -18.4, 'crate'); box(-22, -20.8, 1.2, 2.2, -19.5, -18.5, 'crate'); box(-24.5, -23.3, 0, 1.2, -16.2, -15, 'crate');
  lamp(-23.5, 2.8, -16, 10, COLD, 1.2);
  // ---- баня (северо-восток)
  wall('z', -21, -13, 18, 18.25, 0, 2.9, 'planksV', [[-17, 1.6, 0, 2.2]], { 1: 'logs' }); wall('z', -21, -13, 26.75, 27, 0, 2.9, 'planksV', [], { 0: 'logs' });
  wall('x', 18.25, 26.75, -21, -20.75, 0, 2.9, 'planksV', [], { 5: 'logs' }); wall('x', 18.25, 26.75, -13.25, -13, 0, 2.9, 'planksV', [[22.5, 1.6, 0, 2.2]], { 4: 'logs' });
  box(17.6, 27.4, 2.9, 3.15, -21.4, -12.6, 'woodD', { fm: { 3: 'planksV' } }); flat(18.25, 26.75, -20.75, -13.25, 'planks');
  box(25.4, 26.75, 0, 0.5, -20.7, -14, 'planksV'); box(19, 20.4, 0, 1.3, -20.7, -19.4, 'brick'); box(22, 23.2, 0, 0.9, -18.2, -17, 'crate');
  lamp(22.5, 2.6, -17, 9, ROSE, 1.25);
  decor.push({ t: 'gable', x0: 17.5, x1: 27.5, z0: -21.5, z1: -12.5, y: 3.15, h: 1.8 });

  // ---- двор
  // памятник яблоку
  box(-1.5, 1.5, 0, 0.5, 18.5, 21.5, 'stone2'); box(-0.9, 0.9, 0.5, 1.1, 19.1, 20.9, 'marble'); box(-0.75, 0.75, 1.1, 2.6, 19.25, 20.75, 'none', { vis: false }); decor.push({ t: 'apple', x: 0, y: 1.95, z: 20, r: 0.95 });
  for (const s of [-1, 1]) { box(s * 4, s * 10, 0, 1.15, 15.8, 16.6, 'hedge'); box(s * 4, s * 4.8, 0, 1.15, 12.6, 15.8, 'hedge'); box(s * 5, s * 9, 0, 0.9, 23, 23.5, 'stone2'); }
  box(-12, -5, 0, 0.9, -14.4, -14, 'stone2'); box(5, 12, 0, 0.9, -14.4, -14, 'stone2'); box(-1.8, 1.8, 0, 0.95, -18, -17.4, 'stone2');
  // юрта
  decor.push({ t: 'yurt', x: 20, z: 20, r: 3.3 }); box(17.6, 22.4, 0, 2.2, 17.6, 22.4, 'none', { vis: false }); box(16.9, 23.1, 0, 2.2, 18.7, 21.3, 'none', { vis: false }); box(18.7, 21.3, 0, 2.2, 16.9, 23.1, 'none', { vis: false }); box(18.5, 21.5, 2.2, 3.3, 18.5, 21.5, 'none', { vis: false });
  // фургон
  decor.push({ t: 'van', x: -17, z: 19 }); box(-18, -16, 0.35, 2.2, 16.6, 21.2, 'none', { vis: false }); box(-18, -16, 0.35, 1.25, 21.2, 22.2, 'none', { vis: false });
  // ящики, дрова, бочки
  for (const [x, z, h] of [[-24, 11, 1.2], [-22.8, 11, 1.2], [-23.4, 11, 2.3], [-10, 28.5, 1.2], [11, 28.5, 1.2], [12.2, 28.5, 1.2], [-9, -20.5, 1.2], [9.5, -20, 1.2], [9.5, -18.8, 1.2], [16.8, 9.5, 1.2], [-21, -6, 1.2], [26, 27, 1.2], [-26.5, 26, 1.2], [-26.5, 24.8, 1.2], [16, -9, 1.2]]) { const y = h > 2 ? 1.2 : 0; box(x - 0.6, x + 0.6, y, h, z - 0.6, z + 0.6, 'crate'); }
  box(-25, -21, 0, 1.5, -1, 0.3, 'logs'); box(22, 23.3, 0, 1.3, -6, -2, 'logs');
  for (const [x, z] of [[-27, 4], [-26.2, 4.5], [15.8, -5], [24.5, 12.5], [-14.6, -7.6]]) { decor.push({ t: 'barrel', x, z }); box(x - 0.36, x + 0.36, 0, 1.05, z - 0.36, z + 0.36, 'none', { vis: false }); }
  // яблони
  for (const [x, z, s] of [[19, -8, 1], [26, -9, 1.1], [18.5, 1.5, 0.95], [25.5, 1, 1.15], [19.5, 8, 1.05], [27, 8, 1], [-7, 20, 1.1], [8.5, 19.5, 1], [-26, 18, 1.1], [-27, -5, 1], [-8, 30, 0.95], [25, 30, 1.1], [-15.5, -21, 1.05], [14, -21, 1], [14, 15, 1]]) { decor.push({ t: 'tree', x, z, s }); box(x - 0.22, x + 0.22, 0, 2.3 * s, z - 0.22, z + 0.22, 'bark', { vis: false }); }
  lamp(-17, 3, 27, 9, WARM, 0.8); lamp(9, 3, 28, 9, WARM, 0.7); decor.push({ t: 'lantern', x: -12.5, z: 27.5 }, { t: 'lantern', x: 5.5, z: 27.5 }, { t: 'lantern', x: -14.5, z: -12.5 }, { t: 'lantern', x: 14.5, z: -12.5 });
  lamp(-14.5, 3.2, -12.8, 8, WARM, 0.9); lamp(14.5, 3.2, -12.8, 8, WARM, 0.9); lamp(-12.5, 3.2, 27.2, 7, WARM, 0.8); lamp(5.5, 3.2, 27.2, 7, WARM, 0.8);
  for (const [x, z] of [[-12.5, 27.5], [5.5, 27.5], [-14.5, -12.5], [14.5, -12.5]]) box(x - 0.09, x + 0.09, 0, 3, z - 0.09, z + 0.09, 'metal', { vis: false });
})();

export const SPAWN = { // первые пять мест — как раньше, остальные для больших команд (до 7 ботов и 5 живых игроков)
  ct: [[-5, 30], [-2.5, 31], [0, 30], [2.5, 31], [5, 30], [-3.8, 28.2], [-1.3, 28.2], [1.3, 28.2], [3.8, 28.2], [7.5, 30.8], [0, 26.3], [2.6, 26.3]],
  t: [[-5, -22], [-2.5, -23], [0, -22], [2.5, -23], [5, -22], [-6, -20], [-3.6, -20], [-1.2, -20], [1.2, -20], [3.6, -20], [6, -20], [7.5, -22.8]]
};
// точки, куда ходят боты: x, y, z
export const POI = {
  inside: [[0, 0, 1], [0, 0, 6], [-9, 0, 6.8], [-7.5, 0, -6], [9, 0, 2.4], [10.5, 0, -7.5], [3.5, 0, -7], [-9, -3, -3], [-9, -3, 3], [8, -3, -4], [5, -3, 3], [0, 3.5, 0], [4.2, 3.5, 7], [-9, 3.5, -3], [-9, 3.5, 7], [9, 3.5, -2], [9.5, 3.5, 7], [-3.5, 3.5, -6], [0, 3.5, -10.5]],
  front: [[0, 0, 14], [-7, 0, 14], [7, 0, 14], [-14.5, 0, 12], [16, 0, 13], [-21, 0, 22], [13, 0, 22]],
  back: [[0, 0, -12], [-9, 0, -12], [10, 0, -12], [-22, 0, -14], [21, 0, -15], [-16, 0, -6], [17, 0, -2]],
  sides: [[-18.5, 0, 1], [-24, 0, 7], [16.8, 0, 4], [22, 0, 4], [-22, 0, -9], [24, 0, -10]]
};

/* ===================== СЕТКА ДЛЯ БЫСТРЫХ ЗАПРОСОВ ===================== */
const CS = 3, GX0 = -36, GZ0 = -30, GW = 24, GH = 23;
const cellsCol = [], cellsShot = [];
for (let i = 0; i < GW * GH; i++) { cellsCol.push([]); cellsShot.push([]); }
const ci = (v, o, n) => Math.max(0, Math.min(n - 1, Math.floor((v - o) / CS)));
boxes.forEach((b, i) => { b.i = i; for (let gx = ci(b.x0 - 0.01, GX0, GW); gx <= ci(b.x1 + 0.01, GX0, GW); gx++) for (let gz = ci(b.z0 - 0.01, GZ0, GH); gz <= ci(b.z1 + 0.01, GZ0, GH); gz++) { if (b.col) cellsCol[gz * GW + gx].push(b); if (b.shot) cellsShot[gz * GW + gx].push(b); } });

const hits = [];
export function overlap(x, y, z, h, r = R) { // все твёрдые блоки, пересекающие коробку игрока
  hits.length = 0;
  const x0 = x - r, x1 = x + r, z0 = z - r, z1 = z + r, y1 = y + h;
  for (let gx = ci(x0, GX0, GW); gx <= ci(x1, GX0, GW); gx++) for (let gz = ci(z0, GZ0, GH); gz <= ci(z1, GZ0, GH); gz++) {
    const c = cellsCol[gz * GW + gx];
    for (let k = 0; k < c.length; k++) { const b = c[k]; if (b.x0 < x1 && b.x1 > x0 && b.z0 < z1 && b.z1 > z0 && b.y0 < y1 && b.y1 > y && !hits.includes(b)) hits.push(b); }
  }
  return hits;
}
export const free = (x, y, z, h, r) => overlap(x, y, z, h, r).length === 0;

const stamp = new Int32Array(boxes.length); let stampN = 0;
export const hit = { t: 0, nx: 0, ny: 0, nz: 0, b: null };
// луч по миру: вернёт расстояние или maxT; подробности в hit
export function ray(ox, oy, oz, dx, dy, dz, maxT, any) {
  stampN++; let best = maxT; hit.b = null;
  const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
  let gx = Math.floor((ox - GX0) / CS), gz = Math.floor((oz - GZ0) / CS);
  const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, ddx = Math.abs(CS * ix), ddz = Math.abs(CS * iz);
  let tx = ((gx + (sx > 0 ? 1 : 0)) * CS + GX0 - ox) * ix, tz = ((gz + (sz > 0 ? 1 : 0)) * CS + GZ0 - oz) * iz, t = 0;
  while (t <= best) {
    if (gx >= 0 && gz >= 0 && gx < GW && gz < GH) {
      const c = cellsShot[gz * GW + gx];
      for (let k = 0; k < c.length; k++) {
        const b = c[k]; if (stamp[b.i] === stampN) continue; stamp[b.i] = stampN;
        let a0 = (b.x0 - ox) * ix, a1 = (b.x1 - ox) * ix; if (a0 > a1) { const q = a0; a0 = a1; a1 = q; }
        let b0 = (b.y0 - oy) * iy, b1 = (b.y1 - oy) * iy; if (b0 > b1) { const q = b0; b0 = b1; b1 = q; }
        let c0 = (b.z0 - oz) * iz, c1 = (b.z1 - oz) * iz; if (c0 > c1) { const q = c0; c0 = c1; c1 = q; }
        const n = Math.max(a0, b0, c0), f = Math.min(a1, b1, c1);
        if (n > f || f < 0 || n < 0 || n >= best) continue;
        if (any) return n;
        best = n; hit.b = b; hit.nx = hit.ny = hit.nz = 0;
        if (n === a0) hit.nx = -sx; else if (n === b0) hit.ny = dy > 0 ? -1 : 1; else hit.nz = -sz;
      }
    } else if ((gx < 0 && sx < 0) || (gx >= GW && sx > 0) || (gz < 0 && sz < 0) || (gz >= GH && sz > 0)) break;
    if (tx < tz) { t = tx; tx += ddx; gx += sx; } else { t = tz; tz += ddz; gz += sz; }
  }
  hit.t = best; return best;
}
export function los(ax, ay, az, bx, by, bz) { const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz); return d < 0.01 || ray(ax, ay, az, dx / d, dy / d, dz / d, d, true) >= d; }

/* ===================== ДВИЖЕНИЕ ===================== */
export const SPEED = 5.5, SPEED_WALK = 2.9, SPEED_DUCK = 1.9, GRAV = 20, JUMP = 6.7;
const FRICTION = 4.2, ACCEL = 5.6, AIR_ACCEL = 9, AIR_CAP = 0.75, STOP = 1.9;
// e: {x,y,z,vx,vy,vz,h,ground,duck}; wish: направление (длина 0..1) и скорость
export function move(e, wx, wz, speed, jump, duck, dt) {
  // присед
  if (duck && !e.duck) { e.duck = true; if (!e.ground) { if (free(e.x, e.y + 0.4, e.z, H_DUCK)) e.y += 0.4; } e.h = H_DUCK; }
  else if (!duck && e.duck) {
    if (e.ground ? free(e.x, e.y, e.z, H_STAND) : free(e.x, e.y - 0.4, e.z, H_STAND) || free(e.x, e.y, e.z, H_STAND)) { if (!e.ground && free(e.x, e.y - 0.4, e.z, H_STAND)) e.y -= 0.4; e.duck = false; e.h = H_STAND; }
  }
  const wl = Math.hypot(wx, wz), ws = Math.min(1, wl) * (e.duck && e.ground ? SPEED_DUCK : speed);
  if (wl > 0) { wx /= wl; wz /= wl; }
  let jumped = false;
  if (e.ground && jump) { e.vy = JUMP; e.ground = false; jumped = true; }
  if (e.ground) {
    const sp = Math.hypot(e.vx, e.vz);
    if (sp > 0) { const k = Math.max(0, sp - Math.max(sp, STOP) * FRICTION * dt) / sp; e.vx *= k; e.vz *= k; }
  }
  if (ws > 0) { // разгон только до нужной проекции скорости — отсюда «старошкольное» ощущение стрейфов
    const cur = e.vx * wx + e.vz * wz, cap = e.ground ? ws : Math.min(ws, AIR_CAP), add = cap - cur;
    if (add > 0) { const a = Math.min(add, (e.ground ? ACCEL : AIR_ACCEL) * ws * dt); e.vx += a * wx; e.vz += a * wz; }
  }
  const was = e.ground;
  axis(e, 'x', e.vx * dt, was); axis(e, 'z', e.vz * dt, was);
  // вертикаль
  if (!was) e.vy -= GRAV * dt;
  const fall = e.vy;
  if (was && !jumped) { // прижать к ступеньке вниз
    const d = floorBelow(e.x, e.y, e.z, STEP + 0.02);
    if (d !== null) { if (e.y - d > 0.03) e.step = (e.step || 0) - (e.y - d); e.y = d; e.vy = 0; } else { e.ground = false; e.vy = 0; }
  } else {
    const ny = e.y + e.vy * dt, hs = overlap(e.x, ny, e.z, e.h);
    if (hs.length) {
      if (e.vy <= 0) { let top = -1e9; for (const b of hs) top = Math.max(top, b.y1); e.y = top; e.ground = true; e.vy = 0; e.land = -fall; }
      else { let bot = 1e9; for (const b of hs) bot = Math.min(bot, b.y0); e.y = Math.min(e.y, bot - e.h - 0.001); e.vy = 0; }
    } else e.y = ny;
  }
  return jumped;
}
function axis(e, a, d, grounded) {
  if (!d) return;
  const nx = a === 'x' ? e.x + d : e.x, nz = a === 'z' ? e.z + d : e.z;
  const hs = overlap(nx, e.y + 0.001, nz, e.h - 0.002);
  if (!hs.length) { e[a] += d; return; }
  let top = -1e9, lim = d > 0 ? 1e9 : -1e9;
  for (const b of hs) { top = Math.max(top, b.y1); lim = d > 0 ? Math.min(lim, b[a + '0']) : Math.max(lim, b[a + '1']); }
  const rise = top - e.y;
  if ((grounded || e.vy <= 0) && rise <= STEP && free(nx, top + 0.001, nz, e.h - 0.002)) { e[a] += d; e.y = top; e.step = (e.step || 0) + rise; return; }
  const c = d > 0 ? lim - R - 0.001 : lim + R + 0.001;
  if (d > 0 ? c > e[a] : c < e[a]) e[a] = c;
  e['v' + a] = 0;
}
export function floorBelow(x, y, z, depth, r = R) { // верх самого высокого блока под ногами
  const hs = overlap(x, y - depth, z, depth + 0.001, r); let top = null;
  for (const b of hs) if (b.y1 <= y + 0.002 && (top === null || b.y1 > top)) top = b.y1;
  return top;
}

/* ===================== НАВИГАЦИЯ ===================== */
export const nav = { n: [], e: [] };
const NC = 0.9, NX = Math.floor(59.4 / NC), NZ = Math.floor(57.6 / NC), NX0 = -29.55, NZ0 = -24.5;
const colN = new Map();
export function buildNav() {
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
    const x = NX0 + i * NC, z = NZ0 + j * NC, tops = new Set();
    for (const b of overlap(x, -5, z, 12, 0.02)) tops.add(b.y1);
    const list = [];
    for (const y of [...tops].sort((a, b) => a - b)) {
      if (y > 4 || y < -3.01) continue;
      if (!free(x, y + 0.5, z, 1.3, R)) continue;
      const f = floorBelow(x, y + 0.5, z, 1, R); if (f === null || f - y > 0.5) continue;
      list.push(nav.n.length); nav.n.push({ x, y: f, z, i, j }); nav.e.push([]);
    }
    if (list.length) colN.set(i * 1000 + j, list);
  }
  for (let a = 0; a < nav.n.length; a++) {
    const p = nav.n[a];
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      if (!di && !dj) continue;
      for (const b of colN.get((p.i + di) * 1000 + p.j + dj) || []) { const q = nav.n[b]; if (Math.abs(q.y - p.y) < 1.5 && walkable(p, q)) nav.e[a].push([b, Math.hypot(q.x - p.x, q.z - p.z) + Math.abs(q.y - p.y) * 0.6]); }
    }
  }
  // оставить только то, куда можно дойти от старта
  const s = nearest(0, 0, 30), seen = new Set([s]), st = [s];
  while (st.length) for (const [b] of nav.e[st.pop()]) if (!seen.has(b)) { seen.add(b); st.push(b); }
  nav.ok = seen; return seen.size;
}
export function walkable(p, q) { // шагаем мелко и проверяем пол и стены
  const d = Math.hypot(q.x - p.x, q.z - p.z), n = Math.max(1, Math.ceil(d / 0.15)); let y = p.y;
  for (let k = 1; k <= n; k++) {
    const x = p.x + (q.x - p.x) * k / n, z = p.z + (q.z - p.z) * k / n;
    const f = floorBelow(x, y + STEP, z, STEP * 2 + 0.02, 0.34); if (f === null) return false;
    if (!free(x, f + STEP, z, H_STAND - STEP - 0.05, 0.38)) return false;
    y = f;
  }
  return Math.abs(y - q.y) < 0.3;
}
export function nearest(x, y, z) {
  let best = -1, bd = 1e9; const i = Math.round((x - NX0) / NC), j = Math.round((z - NZ0) / NC);
  for (let r = 0; r <= 4 && bd > 2; r++) for (let a = i - r; a <= i + r; a++) for (let b = j - r; b <= j + r; b++) for (const k of colN.get(a * 1000 + b) || []) {
    if (nav.ok && !nav.ok.has(k)) continue;
    const n = nav.n[k], d = Math.hypot(n.x - x, n.z - z) + Math.abs(n.y - y) * 3; if (d < bd) { bd = d; best = k; }
  }
  return best;
}
const gS = [], from = [], mark = []; let run = 0;
export function path(a, b, bias) { // A*; bias(node) — множитель цены, чтобы боты ходили разными путями
  if (a < 0 || b < 0) return null; run++;
  const heap = [], t = nav.n[b], hh = k => { const n = nav.n[k]; return Math.hypot(n.x - t.x, n.z - t.z) + Math.abs(n.y - t.y); };
  const push = (k, f) => { let i = heap.length; heap.push([f, k]); while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return r; };
  gS[a] = 0; mark[a] = run; from[a] = -1; push(a, hh(a)); const done = new Set();
  while (heap.length) {
    const k = pop()[1]; if (k === b) break; if (done.has(k)) continue; done.add(k);
    for (const [m, w] of nav.e[k]) { const g = gS[k] + w * (bias ? bias(nav.n[m]) : 1); if (mark[m] !== run || g < gS[m]) { mark[m] = run; gS[m] = g; from[m] = k; push(m, g + hh(m)); } }
  }
  if (mark[b] !== run) return null;
  const out = []; for (let k = b; k >= 0; k = from[k]) out.push(nav.n[k]); return out.reverse();
}
