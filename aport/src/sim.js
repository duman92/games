// Правила боя: бойцы, стрельба, боты, раунды. Без картинки и звука — они подписываются на события через on()
import * as W from './world.js';
const { R } = W, rand = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };
export const NAMES = { ct: ['Барс', 'Беркут', 'Тулпар', 'Сункар', 'Гранит', 'Кремень', 'Вихрь', 'Компас'], t: ['Филин', 'Кактус', 'Борода', 'Хмурый', 'Сапог', 'Шуруп', 'Лопух', 'Батон'] };
export const botName = t => NAMES[t].find(n => !G.ents.some(e => e.team === t && e.name === n)) || NAMES[t][0];
export const MAXB = 7, MAXH = 5;
export const DIFF = {
  easy: { react: [0.75, 1.25], turn: 3.2, err: 0.085, settle: 1.1, head: 0, dmg: 0.5, pause: [0.5, 0.95], name: 'Легко' },
  normal: { react: [0.4, 0.7], turn: 5.5, err: 0.055, settle: 1.9, head: 0.12, dmg: 0.8, pause: [0.3, 0.6], name: 'Нормально' },
  hard: { react: [0.2, 0.36], turn: 8.5, err: 0.034, settle: 3, head: 0.3, dmg: 1, pause: [0.16, 0.34], name: 'Сложно' }
};
export const MAG = 30, RELOAD = 2.45, RATE = 0.1;
export const G = { state: 'menu', ents: [], me: null, score: { ct: 0, t: 0 }, round: 0, t: 0, left: 0, goal: 5, diff: DIFF.normal, team: 'ct', roundTime: 120, hunt: false, hist: [] };
let emit = () => { }; export const on = f => emit = f;

function ent(id, team, name, bot) { return { id, team, name, bot, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, h: W.H_STAND, duck: false, ground: true, hp: 100, alive: true, ammo: MAG, reload: 0, next: 0, shots: 0, lastShot: -9, pp: 0, py: 0, kills: 0, deaths: 0, stride: 0, dead: 0, deadDir: 1, step: 0, spot: 0, B: null, net: null, nt: null, gone: false, pinY: Math.random() * 6 }; }
export const eye = e => e.y + (e.duck ? W.EYE_DUCK : W.EYE_STAND);
// humans: [{team, name, me}] — живые игроки; bots: {ct, t} — сколько ботов добавить каждой команде. net у бойца — запись о госте по сети
export function newMatch(team, diff, goal, bots, humans) {
  G.client = false; G.me = null; G.bots = bots; G.hold = false; const hs = humans || [{ team, name: 'Ты', me: true }]; G.ents = []; G.team = team; G.diff = DIFF[diff]; G.goal = goal; G.score = { ct: 0, t: 0 }; G.round = 0; G.hist = [];
  for (const tm of ['ct', 't']) { for (const h of hs) if (h.team === tm) { const e = ent(G.ents.length, tm, h.name, false); G.ents.push(e); h.eid = e.id; if (h.me) G.me = e; else e.net = h; } for (let i = 0; i < bots[tm]; i++) G.ents.push(ent(G.ents.length, tm, botName(tm), true)); }
  newRound();
}
export function brain(e) { return { path: null, pi: 0, think: Math.random() * 0.12, wait: 0, tgt: null, see: 0, react: 0, burst: 0, hold: 0, ex: 0, ey: 0, ext: 0, eyt: 0, on: 0, last: null, strafe: 0, strafeT: 0, crouch: false, stuck: 0, bx: e.x, bz: e.z, look: null, lookT: 0, jump: false, w: [rand(1, 2.6), rand(1, 2.6), rand(1, 2.2), rand(1, 2.2), rand(1, 1.6)], first: true, role: Math.random() }; }
const fresh = (x, z, yaw) => ({ x, y: 0, z, ox: x, oy: 0, oz: z, vx: 0, vy: 0, vz: 0, yaw, pitch: 0, h: W.H_STAND, duck: false, ground: true, hp: 100, alive: true, ammo: MAG, reload: 0, next: 0, shots: 0, pp: 0, py: 0, dead: 0, step: 0, spot: 0, nt: null });
export function newRound() {
  G.round++; G.state = 'freeze'; G.t = 2.2; G.left = G.roundTime; G.hunt = false; G.hold = !here('ct') || !here('t');
  for (const t of ['ct', 't']) { const L = G.ents.filter(e => e.team === t && !e.gone), P = W.SPAWN[t].slice(0, Math.max(5, L.length)).sort(() => Math.random() - 0.5); L.forEach((e, i) => { Object.assign(e, fresh(...P[i % P.length], t === 'ct' ? 0 : Math.PI)); if (e.bot) e.B = brain(e); }); }
  emit('round');
}
export const here = t => G.ents.filter(e => e.team === t && !e.gone).length; // сколько бойцов в команде, считая погибших
// живой игрок вышел, а ботов в его команде ноль: место пустует
export function vanish(e) { e.gone = true; e.alive = false; e.hp = 0; e.net = e.nt = null; e.dead = 9; for (const q of G.ents) if (q.B && q.B.tgt === e) { q.B.tgt = null; q.B.see = 0; } check('left'); }
export function appear(e) { const P = W.SPAWN[e.team], free = P.filter(p => !G.ents.some(q => q !== e && q.alive && Math.hypot(q.x - p[0], q.z - p[1]) < 1)); e.gone = false; Object.assign(e, fresh(...pick(free.length ? free : P), e.team === 'ct' ? 0 : Math.PI)); }
export function addEnt(team, name) { const e = ent(G.ents.length, team, name, false); G.ents.push(e); appear(e); return e; }
const alive = t => G.ents.filter(e => e.team === t && e.alive).length; export const aliveN = alive;
function endRound(win, why) { G.state = 'end'; G.t = 4; G.win = win; G.why = why; if (win) { G.score[win]++; } G.hist.push(win || '-'); emit('end', win, why); }

/* ============ СТРЕЛЬБА ============ */
export function spreadOf(e) { const sp = Math.hypot(e.vx, e.vz); return ((0.0035 + Math.min(1, sp / W.SPEED) ** 1.5 * 0.05 + Math.min(e.shots, 10) * 0.0011) * (e.duck && e.ground ? 0.65 : 1)) + (e.ground ? 0 : 0.085); }
export const dirOf = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
export function startReload(e) { if (e.reload > 0 || e.ammo >= MAG || !e.alive) return; e.reload = RELOAD; e.shots = 0; emit('reload', e); }
// хитбокс: голова — шар, тело и ноги — вертикальные цилиндры
function hitEnt(e, ox, oy, oz, dx, dy, dz, maxT) {
  const H = e.h, hy = e.y + H - 0.13; const fx = -Math.sin(e.yaw) * 0.05, fz = -Math.cos(e.yaw) * 0.05; let lx = ox - e.x - fx, ly = oy - hy, lz = oz - e.z - fz, b = lx * dx + ly * dy + lz * dz, c = lx * lx + ly * ly + lz * lz - 0.155 * 0.155, D = b * b - c; let best = null;
  if (D > 0) { const t = -b - Math.sqrt(D); if (t > 0 && t < maxT) best = [t, 'head']; }
  const r = 0.25, px = ox - e.x, pz = oz - e.z, a = dx * dx + dz * dz; if (a > 1e-8) { b = px * dx + pz * dz; c = px * px + pz * pz - r * r; D = b * b - a * c; if (D > 0) { const t = (-b - Math.sqrt(D)) / a, y = oy + dy * t; if (t > 0 && t < maxT && y > e.y && y < e.y + H - 0.25 && (!best || t < best[0])) best = [t, y < e.y + H * 0.42 ? 'legs' : 'body']; } }
  return best;
}
export function fire(e) {
  if (!e.alive || e.reload > 0 || G.t2 < e.next) return false;
  if (e.ammo <= 0) { e.next = G.t2 + 0.3; emit('dry', e); startReload(e); return false; }
  e.next = Math.max(e.next + RATE, G.t2 + RATE - 0.02); e.ammo--; const sp = spreadOf(e), ang = Math.random() * 6.283, rr = Math.sqrt(Math.random()) * sp, yaw = e.yaw + e.py + Math.cos(ang) * rr, pitch = e.pitch + e.pp + Math.sin(ang) * rr;
  const [dx, dy, dz] = dirOf(yaw, pitch), ox = e.x, oy = eye(e), oz = e.z; let t = W.ray(ox, oy, oz, dx, dy, dz, 120), wh = W.hit.b ? { ...W.hit } : null, vic = null, part = '';
  for (const q of G.ents) { if (!q.alive || q.team === e.team) continue; const h = hitEnt(q, ox, oy, oz, dx, dy, dz, t); if (h) { t = h[0]; vic = q; part = h[1]; wh = null; } }
  // отдача: сперва вверх, потом начинает водить
  const k = e.duck ? 0.75 : 1; e.pp += 0.0175 * k * Math.max(0, 1 - e.pp / 0.125); e.py = clamp(e.py + (Math.sin(e.shots * 0.62 + e.pinY) * 0.011 * Math.min(1, e.shots / 5) + rand(-0.003, 0.003)) * k, -0.06, 0.06); e.shots++; e.lastShot = G.t2;
  const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t; emit('shot', e, x, y, z, wh, vic, part);
  alertBots(e);
  if (vic && !G.client) damage(vic, e, dmgOf(e, part, t), part === 'head', dx, dz);
  return true;
}
const dmgOf = (e, part, t) => (part === 'head' ? (e.bot && G.diff.head < 0.3 ? 62 : 122) : part === 'legs' ? 26 : 34) * Math.pow(0.985, t / 3);
function alertBots(e) {
  for (const q of G.ents) if (q.bot && q.alive && q.team !== e.team && !q.B.tgt) { const d = Math.hypot(q.x - e.x, q.z - e.z); if (d < 24 && Math.random() < 0.1) { q.B.last = { x: e.x + rand(-2, 2), y: e.y, z: e.z + rand(-2, 2), t: G.t2 }; if (d < 16) { q.B.look = Math.atan2(-(e.x - q.x), -(e.z - q.z)); q.B.lookT = 0.8; } } }
}
// выстрел гостя: он сам считает попадание по своей картинке, хозяин проверяет, что оно возможно
export function netShot(e, x, y, z, wh, vic, part) {
  if (!e.alive || G.state !== 'live' && G.state !== 'end') return false; e.tok = Math.min(4, (e.tok ?? 4) + (G.t2 - (e.tokT || 0)) / (RATE * 0.9)); e.tokT = G.t2; if (e.tok < 1) return false; e.tok--;
  if (vic && (!vic.alive || vic.team === e.team || Math.hypot(vic.x - x, vic.z - z) > 3.5)) vic = null; const d = Math.hypot(x - e.x, z - e.z) || 1;
  e.lastShot = G.t2; emit('shot', e, x, y, z, wh, vic, part); alertBots(e); if (vic) damage(vic, e, dmgOf(e, part, d), part === 'head', (x - e.x) / d, (z - e.z) / d); return true;
}

function damage(v, a, dmg, head, dx, dz) {
  if (G.state !== 'live') return; if (!v.bot && a.bot) dmg *= G.diff.dmg; v.hp -= dmg; v.vx *= 0.6; v.vz *= 0.6; v.pp += 0.012; emit('hurt', v, a, head);
  if (v.bot && v.hp > 0 && !v.B.tgt) { v.B.look = Math.atan2(-(a.x - v.x), -(a.z - v.z)); v.B.lookT = 1; v.B.last = { x: a.x, y: a.y, z: a.z, t: G.t2 }; v.B.wait = 0; v.B.path = null; }
  if (v.hp <= 0) { v.hp = 0; v.alive = false; v.dead = 0.001; v.deaths++; a.kills++; v.deadDir = (dx * -Math.sin(v.yaw) + dz * -Math.cos(v.yaw)) > 0 ? -1 : 1; for (const q of G.ents) if (q.B && q.B.tgt === v) { q.B.tgt = null; q.B.see = 0; } emit('kill', a, v, head); check(); }
}
function check(why = 'kill') { if (G.state !== 'live') return; const c = alive('ct'), t = alive('t'); if (!c || !t) endRound(c ? 'ct' : t ? 't' : null, why); }

/* ============ БОТЫ ============ */
const zone = n => n.y < -0.4 ? 0 : n.y > 2.8 ? 1 : n.x < -13 ? 2 : n.x > 13 ? 3 : 4;
function goTo(e, x, y, z) { const b = e.B, a = W.nearest(e.x, e.y, e.z), q = W.nearest(x, y, z); b.path = W.path(a, q, n => b.w[zone(n)]); b.pi = 0; b.stuck = 0; return !!b.path; }
function newGoal(e) {
  const b = e.B; if (G.hunt || (b.last && G.t2 - b.last.t < 9 && Math.random() < 0.7)) { let p = b.last; if (G.hunt) { let bd = 1e9; for (const q of G.ents) if (q.alive && q.team !== e.team) { const d = Math.hypot(q.x - e.x, q.z - e.z) + Math.abs(q.y - e.y) * 4; if (d < bd) { bd = d; p = q; } } } if (p) { b.last = null; if (goTo(e, p.x, p.y, p.z)) return; } }
  const P = W.POI; let set; const r = b.first ? b.role : Math.random(); if (e.team === 't') set = r < 0.68 ? P.inside : r < 0.82 ? P.sides : r < 0.95 || b.first ? P.back : P.front; else set = r < (b.first ? 0.3 : 0.55) ? P.inside : r < (b.first ? 0.6 : 0.75) ? P.sides : r < 0.95 || b.first ? P.front : P.back;
  b.first = false; const p = pick(set); goTo(e, p[0], p[1], p[2]);
}
function think(e) {
  const b = e.B, ey = eye(e), D = G.diff; // кого вижу
  let best = null, bs = 1e9;
  for (const q of G.ents) { if (!q.alive || q.team === e.team) continue; const dx = q.x - e.x, dz = q.z - e.z, d = Math.hypot(dx, dz, q.y - e.y); if (d > 46) continue; const off = Math.abs(wrap(Math.atan2(-dx, -dz) - e.yaw)); if (off > 1.05 && !(d < 3.5 && off < 2.2) && q !== b.tgt) continue; const s = d * (1 + off * 0.5) * (q === b.tgt ? 0.6 : 1); if (s >= bs) continue; if (W.los(e.x, ey, e.z, q.x, q.y + q.h - 0.15, q.z) || W.los(e.x, ey, e.z, q.x, q.y + q.h * 0.55, q.z)) { best = q; bs = s; } }
  if (best) { best.spot = G.t2; if (b.tgt !== best) { b.tgt = best; b.see = 0; b.on = 0; b.react = rand(...D.react) * (0.8 + Math.hypot(best.x - e.x, best.z - e.z) / 30); b.burst = 0; b.hold = 0; b.head = Math.random() < D.head; b.ext = rand(-1, 1); b.eyt = rand(-0.6, 0.8); } b.lost = 0; b.last = { x: best.x, y: best.y, z: best.z, t: G.t2 }; b.vis = true; }
  else if (b.tgt) { b.vis = false; b.lost = (b.lost || 0) + 0.125; if (b.lost > 0.7) { b.tgt = null; b.path = null; b.wait = rand(0, 0.8); } }
  if (!b.tgt) { // спрямить путь
    if (b.path) for (let k = Math.min(b.path.length - 1, b.pi + 5); k > b.pi; k--) { const n = b.path[k]; if (Math.abs(n.y - e.y) < 1.2 && W.walkable({ x: e.x, y: e.y, z: e.z }, n)) { b.pi = k; break; } }
  }
}
function botTick(e, dt) {
  const b = e.B, D = G.diff; let wx = 0, wz = 0, speed = W.SPEED, duck = false, shoot = false, jump = false, ty = e.yaw, tp = 0, turn = D.turn;
  b.think -= dt; if (b.think <= 0) { b.think = 0.125; think(e); }
  const q = b.tgt;
  if (q) {
    b.see += dt; const dx = q.x - e.x, dz = q.z - e.z, d = Math.hypot(dx, dz), ay = b.head ? q.y + q.h - 0.15 : q.y + q.h * 0.66;
    if (b.see > b.react * 0.5) b.on += dt; const k = D.err * Math.exp(-b.on * D.settle * 0.45) + D.err * 0.16; b.ex += (b.ext - b.ex) * Math.min(1, dt * 5); b.ey += (b.eyt - b.ey) * Math.min(1, dt * 5); if (Math.random() < dt * 2.2) { b.ext = rand(-1, 1); b.eyt = rand(-0.8, 0.8); }
    ty = Math.atan2(-dx, -dz) + b.ex * k - e.py * 0.6; tp = Math.atan2(ay - eye(e), d) + b.ey * k * 0.6 - e.pp * (D.head > 0.2 ? 0.85 : 0.65);
    const aim = Math.abs(wrap(ty - e.yaw)) + Math.abs(tp - e.pitch);
    if (b.vis && b.see > b.react && aim < Math.max(0.05, 0.3 / Math.max(1, d))) { b.hold -= dt; if (b.hold <= 0) { if (b.burst <= 0) b.burst = d < 8 ? 9 + Math.random() * 6 : d < 20 ? 4 + Math.random() * 3 : 2 + Math.random() * 2; shoot = true; } }
    // манёвр: вблизи стрейф, издалека остановиться и присесть
    b.strafeT -= dt; if (b.strafeT <= 0) { b.strafeT = rand(0.35, 0.95); b.strafe = d < 9 ? pick([-1, 1, 1, -1, 0]) : pick([-1, 1, 0, 0, 0]); b.crouch = d > 11 && Math.random() < 0.45; }
    if (b.strafe) { const sx = Math.cos(e.yaw) * b.strafe, sz = -Math.sin(e.yaw) * b.strafe, f = W.floorBelow(e.x + sx * 0.8, e.y + 0.3, e.z + sz * 0.8, 1); if (f === null || Math.abs(f - e.y) > 0.6 || !W.free(e.x + sx * 0.5, e.y + 0.5, e.z + sz * 0.5, 1)) b.strafe = -b.strafe; else { wx = sx; wz = sz; if (d > 9) speed = W.SPEED_WALK; } }
    if (!b.vis && d > 3) { wx = dx / d * 0.7; wz = dz / d * 0.7; } duck = b.crouch && !b.strafe;
  } else {
    if (b.wait > 0) { b.wait -= dt; if (b.lookT <= 0 && b.guard != null && Math.random() < 0.65) { b.look = b.guard + rand(-0.25, 0.25); b.lookT = rand(1.2, 3); } else if (b.lookT <= 0) { let by = e.yaw, bl = 0; for (let i = 0; i < 5; i++) { const a = Math.random() * 6.283, r = W.ray(e.x, eye(e), e.z, -Math.sin(a), 0, -Math.cos(a), 30, true); if (r > bl) { bl = r; by = a; } } b.look = by; b.lookT = rand(0.9, 2); } }
    else if (!b.path) { newGoal(e); if (!b.path) b.wait = 0.5; }
    if (b.path && b.wait <= 0) {
      let n = b.path[b.pi]; if (n && Math.hypot(n.x - e.x, n.z - e.z) < 0.45 && Math.abs(n.y - e.y) < 1) { b.pi++; n = b.path[b.pi]; }
      if (!n) { b.guard = null; const sp = W.SPAWN[e.team === 't' ? 'ct' : 't'][2], g = W.path(W.nearest(e.x, e.y, e.z), W.nearest(sp[0], 0, sp[1]), q => b.w[zone(q)]); if (g && g.length > 7) b.guard = Math.atan2(-(g[6].x - e.x), -(g[6].z - e.z)); b.path = null; b.wait = G.hunt ? rand(0, 0.6) : e.team === 't' ? rand(4, 13) : rand(2, 9); }
      else { wx = n.x - e.x; wz = n.z - e.z; const l = Math.hypot(wx, wz) || 1; wx /= l; wz /= l; const m = b.path[Math.min(b.path.length - 1, b.pi + 3)]; ty = Math.atan2(-(m.x - e.x), -(m.z - e.z)); tp = clamp((m.y - e.y) * 0.12, -0.4, 0.4); turn = 4.5; if (!G.hunt && Math.abs(e.x) < 14 && Math.abs(e.z) < 12) speed = 3.3; else speed = G.hunt ? 5.1 : 4.5;
        if (G.state !== 'freeze') b.stuck += dt; if (b.stuck > 0.5) { const mv = Math.hypot(e.x - b.bx, e.z - b.bz); b.bx = e.x; b.bz = e.z; b.stuck = 0; if (mv < 0.35) { b.fail = (b.fail || 0) + 1; if (b.fail === 1) jump = true; else if (b.fail === 2) { b.side = pick([-1, 1]); b.sideT = 0.4; } else { b.fail = 0; const c = W.nav.n[W.nearest(e.x, e.y, e.z)]; if (c) { b.path = [c]; b.pi = 0; } G.stuckN = (G.stuckN || 0) + 1; if (G.dbg) G.dbg(e, n); } } else b.fail = 0; }
        if (b.sideT > 0) { b.sideT -= dt; const ox = wx; wx = -wz * b.side; wz = ox * b.side; } }
    }
    if (b.lookT > 0) { b.lookT -= dt; ty = b.look; tp = 0; turn = 5; } if (e.ammo < 12 && e.reload <= 0) startReload(e);
  }
  for (const o of G.ents) if (o !== e && o.alive && Math.abs(o.y - e.y) < 1.5) { const dx = e.x - o.x, dz = e.z - o.z, d = Math.hypot(dx, dz); if (d < 0.8 && d > 0.001) { wx += dx / d * (0.8 - d) * 2; wz += dz / d * (0.8 - d) * 2; } }
  const dy = wrap(ty - e.yaw), mt = turn * dt; e.yaw = wrap(e.yaw + clamp(dy * Math.min(1, dt * 14), -mt, mt)); e.pitch += clamp((tp - e.pitch) * Math.min(1, dt * 14), -mt, mt);
  if (G.state !== 'live' && G.state !== 'end') { wx = wz = 0; shoot = false; }
  if (shoot && G.state === 'live' && fire(e)) { b.burst--; if (b.burst <= 0) b.hold = rand(...D.pause); }
  phys(e, wx, wz, speed, jump, duck, dt);
}
function phys(e, wx, wz, speed, jump, duck, dt) {
  e.land = 0; if (W.move(e, wx, wz, speed, jump, duck, dt)) emit('jump', e); if (e.land > 4) emit('land', e, e.land); e.step *= Math.exp(-dt * 13);
  stride(e, dt);
  if (e.y < -8) { e.y = 1; e.vy = 0; }
}
function stride(e, dt) {
  const sp = Math.hypot(e.vx, e.vz); if (e.ground && sp > 3.3) { e.stride += sp * dt; if (e.stride > 2.05) { e.stride = 0; emit('step', e); if (!e.bot) for (const q of G.ents) if (q.bot && q.alive && q.team !== e.team && !q.B.tgt && Math.abs(q.y - e.y) < 2 && Math.hypot(q.x - e.x, q.z - e.z) < 8 && Math.random() < 0.25) { q.B.look = Math.atan2(-(e.x - q.x), -(e.z - q.z)); q.B.lookT = 0.9; } } }
}
/* ============ ШАГ ИГРЫ ============ */
export function tick(dt, inp) { // inp: {x, z (вбок/вперёд -1..1), fire, jump, duck, walk}
  G.t2 = (G.t2 || 0) + dt; if (G.state === 'menu' || G.state === 'over') return;
  if (G.state === 'freeze' && G.hold) { if (here('ct') && here('t')) { G.round--; newRound(); } }
  else if (G.state === 'freeze') { G.t -= dt; if (G.t <= 0) { G.state = 'live'; emit('go'); } }
  else if (G.state === 'end') { G.t -= dt; if (G.t <= 0) { if (Math.max(G.score.ct, G.score.t) >= G.goal) { G.state = 'over'; emit('over'); return; } newRound(); } }
  else { G.left -= dt; if (!G.hunt && G.left < G.roundTime - 65) { G.hunt = true; emit('hunt'); for (const e of G.ents) if (e.B) e.B.wait = 0; } if (G.left <= 0) { const c = alive('ct'), t = alive('t'); endRound(c > t ? 'ct' : t > c ? 't' : null, 'time'); } }
  for (const e of G.ents) {
    e.ox = e.x; e.oy = e.y; e.oz = e.z;
    if (!e.alive) { e.dead += dt; if (!e.ground) { const f = W.floorBelow(e.x, e.y + 0.3, e.z, 8); if (f !== null) { e.vy -= W.GRAV * dt; e.y = Math.max(f, e.y + e.vy * dt); if (e.y <= f) e.ground = true; } } continue; }
    if (e.net) { follow(e, dt); continue; }
    if (e.bot) { guns(e, dt); botTick(e, dt); } else if (inp) own(e, dt, inp);
  }
}
function guns(e, dt) {
  if (e.reload > 0) { e.reload -= dt; if (e.reload <= 0) { e.reload = 0; e.ammo = MAG; } }
  if (G.t2 - e.lastShot > 0.13) { const k = Math.hypot(e.pp, e.py), n = Math.max(0, k - (0.12 + k * 5.5) * dt); if (k > 0) { e.pp *= n / k; e.py *= n / k; } e.shots = Math.max(0, e.shots - dt * 22); }
}
function own(e, dt, inp) { guns(e, dt); const s = Math.sin(e.yaw), c = Math.cos(e.yaw), fr = G.state === 'freeze', wx = fr ? 0 : inp.x * c - inp.z * s, wz = fr ? 0 : -inp.x * s - inp.z * c; if (inp.fire && !fr) fire(e); phys(e, wx, wz, inp.walk ? W.SPEED_WALK : W.SPEED, inp.jump && !fr, inp.duck, dt); }
function follow(e, dt) { // гость у хозяина: плавно тянем к присланному месту
  const n = e.nt; if (!n) return; const d = Math.hypot(n.x - e.x, n.z - e.z), k = d > 4 ? 1 : Math.min(1, dt * 20); e.x += (n.x - e.x) * k; e.y += (n.y - e.y) * k; e.z += (n.z - e.z) * k; e.yaw = wrap(e.yaw + wrap(n.yaw - e.yaw) * Math.min(1, dt * 25)); e.pitch += (n.pitch - e.pitch) * Math.min(1, dt * 25); e.vx = n.vx; e.vz = n.vz; e.step = 0; stride(e, dt);
}
/* ============ ГОСТЬ: считает только себя, остальных показывает по данным хозяина ============ */
export function clientTick(dt, inp) {
  G.t2 = (G.t2 || 0) + dt; if (G.state === 'menu' || G.state === 'over') return; if (G.state === 'live') G.left = Math.max(0, G.left - dt); else if (!G.hold) G.t = Math.max(0, G.t - dt);
  for (const e of G.ents) { if (e === G.me) { e.ox = e.x; e.oy = e.y; e.oz = e.z; } if (!e.alive) { e.dead += dt; continue; } if (e === G.me) own(e, dt, inp); else stride(e, dt); }
}
export function clientMatch(m) { // m: {id, ents:[[team,name]], goal, diff, round, score, st, left, t}
  G.client = true; G.ents = m.ents.map(([t, n], i) => ent(i, t, n, false)); G.me = G.ents[m.id]; G.team = G.me.team; G.goal = m.goal; G.diff = DIFF[m.diff] || DIFF.normal; G.round = m.round; G.score = { ct: m.score[0], t: m.score[1] }; G.state = m.st; G.left = m.left; G.t = m.t; G.hunt = false; G.hold = false;
}
export function clientRound(r, sp) { G.round = r; G.state = 'freeze'; G.t = 2.2; G.left = G.roundTime; G.hunt = false; G.ents.forEach((e, i) => { if (sp[i]) { Object.assign(e, fresh(...sp[i])); e.gone = false; } else { e.gone = true; e.alive = false; } }); emit('round'); }
export function clientAdd(team, name) { const e = ent(G.ents.length, team, name, false); G.ents.push(e); return e; }
