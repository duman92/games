// Игра по сети: телефон хозяина считает бой, гости соединяются с ним напрямую (WebRTC через PeerJS)
import { Peer } from 'peerjs';
import qrcode from 'qrcode-generator';
import { G, netShot, newMatch, clientMatch, clientRound, clientAdd, brain, botName, vanish, appear, addEnt, here, wrap, RELOAD, MAXH } from './sim.js';
import { H_DUCK, H_STAND } from './world.js';

const PRE = 'aport-5x5-v1-', VER = 2, r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
const num = (v, lo, hi, d = 0) => typeof v === 'number' && isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d;
export const clean = s => String(s ?? '').replace(/[<>&"'\u0000-\u001f]/g, '').trim().slice(0, 12) || 'Игрок';
// для проверки на одном компьютере: ?sig=9000 — свой сервис знакомства на этом же компьютере
const sig = /[?&]sig=(\d+)/.exec(location.search), opts = sig ? { host: 'localhost', port: +sig[1], path: '/', secure: false, config: { iceServers: [] } } : {};
export const N = { role: null, code: '', players: [], bots: { ct: 4, t: 4 }, ping: 0, lastSnap: 0, started: false };
let peer = null, conn = null, cb = {}, me = null, tSnap = 0, tPos = 0, timer = 0;
export const init = c => cb = c;
const send = (c, m) => { try { if (c && c.open) c.send(m); } catch (e) { } };
const all = (m, but) => { for (const p of N.players) if (p.c && p !== but) send(p.c, m); };
const live = (m, but) => { for (const p of N.players) if (p.c && p.in && p !== but) send(p.c, m); };
const count = t => N.players.filter(p => p.team === t).length;
const fail = t => { const was = N.role; leave(); cb.fail(t, was); };
const ERR = e => e.type === 'peer-unavailable' ? 'Комнаты с таким кодом нет. Проверь цифры и что хозяин не закрыл игру.' : e.type === 'browser-incompatible' ? 'Этот браузер не умеет соединяться напрямую.' : ['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type) ? 'Не отвечает сервис, который знакомит телефоны. Проверь интернет и попробуй ещё раз.' : 'Не получилось соединиться (' + e.type + ').';

export function leave() { clearTimeout(timer); const p = peer; peer = conn = null; N.role = null; N.code = ''; N.players = []; N.started = false; G.client = false; if (p) try { p.destroy(); } catch (e) { } }
export function wake() { if (peer && peer.disconnected && !peer.destroyed) try { peer.reconnect(); } catch (e) { } }
export const qr = text => { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 4, margin: 8, scalable: true }); };

/* ================= ХОЗЯИН ================= */
export function host(name, team, tries = 0) {
  leave(); N.role = 'host'; const code = String(1000 + Math.random() * 9000 | 0), p = peer = new Peer(PRE + code, opts); me = { name: clean(name), team, me: true }; N.players = [me]; cb.wait('Создаю комнату…');
  timer = setTimeout(() => peer === p && !N.code && fail('Не отвечает сервис, который знакомит телефоны. Проверь интернет и попробуй ещё раз.'), 12000);
  p.on('open', () => { if (peer !== p) return; clearTimeout(timer); if (!N.code) { N.code = code; cb.lobby(); } });
  p.on('error', e => { if (peer !== p) return; if (e.type === 'unavailable-id' && !N.code && tries < 5) host(name, team, tries + 1); else if (!N.code) fail(ERR(e)); });
  p.on('disconnected', () => { if (peer === p && N.code) setTimeout(wake, 1500); });
  p.on('connection', c => { const q = { c, name: '', team: 'ct', in: false, last: performance.now() }; c.on('data', d => { if (peer === p) try { fromGuest(q, d); } catch (e) { console.warn(e); } }); const bye = () => { if (q.gone) return; q.gone = true; if (peer === p) drop(q); }; c.on('close', bye); c.on('error', bye); });
}
function fromGuest(q, d) {
  if (!d || typeof d !== 'object') return; q.last = performance.now();
  if (d.t === 'hi') {
    if (N.players.includes(q)) return; if (d.v !== VER) { send(q.c, { t: 'no', why: 'У вас разные версии игры. Обновите страницу на обоих телефонах.' }); return; } if (N.players.length >= 10) { send(q.c, { t: 'no', why: 'В комнате уже 10 игроков.' }); return; }
    q.name = clean(d.name); q.team = d.team === 't' ? 't' : 'ct'; if (count(q.team) >= MAXH) q.team = q.team === 't' ? 'ct' : 't'; N.players.push(q); cb.toast(q.name + ' в игре'); lobby(); if (N.started) enter(q);
  } else if (!N.players.includes(q)) return;
  else if (d.t === 'team') { if (!N.started && (d.team === 'ct' || d.team === 't') && count(d.team) < MAXH) { q.team = d.team; lobby(); } }
  else if (d.t === 'i') send(q.c, { t: 'i', a: d.a });
  else if (d.t === 'p') { q.lp = q.last;
    let e = G.ents[q.eid]; if (!N.started || !q.in || d.r !== G.round) return; if (!e || e.net !== q) { if (q.away) { q.away = false; enter(q); } return; }
    const a = d.a; if (!Array.isArray(a) || !e.alive) return; const f = num(a[7], 0, 255); e.nt = { x: num(a[0], -30, 30), y: num(a[1], -4, 12), z: num(a[2], -25, 33), vx: num(a[3], -15, 15), vz: num(a[4], -15, 15), yaw: wrap(num(a[5], -9, 9)), pitch: num(a[6], -1.6, 1.6) };
    e.duck = !!(f & 1); e.h = e.duck ? H_DUCK : H_STAND; e.ground = !!(f & 2); const rel = f & 4 ? 1 : 0; if (rel && !e.reload) { e.reload = RELOAD; cb.event('reload', [e], q); } if (!rel) e.reload = 0; e.ammo = num(a[8], 0, 30) | 0;
  } else if (d.t === 's') { const e = G.ents[q.eid]; if (!N.started || !e || e.net !== q || d.r !== G.round) return; const a = d.a, v = d.v === null ? null : G.ents[d.v] || null; from = q; netShot(e, num(a[0], -200, 200), num(a[1], -90, 200), num(a[2], -200, 200), d.w ? { nx: num(d.w[0], -1, 1), ny: num(d.w[1], -1, 1), nz: num(d.w[2], -1, 1), b: { m: String(d.w[3]).slice(0, 12) } } : null, v, ['head', 'legs'].includes(d.p) ? d.p : 'body'); from = null; }
}
let from = null; // чей выстрел сейчас разбираем: самому стрелку его не повторяем
function drop(q) { const i = N.players.indexOf(q); if (i < 0) return; N.players.splice(i, 1); unseat(q); cb.toast(q.name + ' выходит, играет бот'); lobby(); }
function unseat(q) { // место достаётся боту, а если ботов в команде ноль — пустует
  const e = G.ents[q.eid]; if (!N.started || !e || e.net !== q) return; if (G.bots[e.team] > 0) { e.net = null; e.nt = null; e.name = ''; e.name = botName(e.team); e.bot = true; e.B = brain(e); e.B.first = false; e.reload = 0; live({ t: 'name', id: e.id, n: e.name, h: 0 }); } else { e.owner = N.players.includes(q) ? q : null; vanish(e); } cb.seat(e);
}
function enter(q) { // посреди матча: на своё прежнее место, вместо бота, на пустое место или новым бойцом
  const ok = e => e && e.team === q.team && (e.bot || e.gone && (!e.owner || e.owner === q || !N.players.includes(e.owner))), L = G.ents.filter(ok); let e = ok(G.ents[q.eid]) ? G.ents[q.eid] : L.filter(x => x.bot).sort((a, b) => b.alive - a.alive)[0] || L[0], neu = !e;
  if (neu) e = addEnt(q.team, q.name); else if (e.gone) appear(e); q.eid = e.id; e.bot = false; e.B = null; e.net = q; e.owner = null; e.nt = null; e.name = q.name; e.ammo = 30; e.reload = 0;
  if (neu) { cb.grow(); live({ t: 'add', id: e.id, team: e.team, n: e.name, w: state()[e.id] }, q); } else live({ t: 'name', id: e.id, n: e.name, h: 1 }, q); start(q); cb.seat(e);
}
const lobby = () => { all({ t: 'lobby', code: N.code, p: N.players.map(p => [p.name, p.team, p.me ? 1 : 0]), b: [N.bots.ct, N.bots.t], on: N.started }); for (const p of N.players) if (p.c) send(p.c, { t: 'who', i: N.players.indexOf(p) }); cb.lobby(); };
export function myTeam(t) { if (N.role === 'host') { if (me.team !== t && count(t) < MAXH) { me.team = t; lobby(); } } else send(conn, { t: 'team', team: t }); }
export function setBots(t, v) { N.bots[t] = v; if (N.role === 'host') lobby(); }
export const empty = () => ['ct', 't'].find(t => !count(t) && !N.bots[t]); // команда, в которой никого нет
export function begin(diff, goal) { if (empty()) return false; N.started = false; N.diff = diff; newMatch(me.team, diff, goal, { ...N.bots }, N.players); N.started = true; for (const p of N.players) if (p.c) { p.away = false; start(p); } return true; }
export function toRoom() { N.started = false; for (const p of N.players) p.in = false; G.state = 'menu'; all({ t: 'room' }); lobby(); }
const FL = e => (e.duck ? 1 : 0) | (e.ground ? 2 : 0) | (e.reload > 0 ? 4 : 0) | (e.alive ? 8 : 0) | (G.t2 - e.spot < 2 ? 16 : 0) | (e.gone ? 32 : 0);
const state = () => G.ents.map(e => [r2(e.x), r2(e.y), r2(e.z), r2(e.vx), r2(e.vz), r3(e.yaw), r2(e.pitch), FL(e), Math.ceil(e.hp), e.ammo, e.kills, e.deaths]);
function start(q) { q.in = true; q.lp = performance.now(); send(q.c, { t: 'start', id: q.eid, ents: G.ents.map(e => [e.team, e.name, e.bot ? 0 : 1]), goal: G.goal, diff: N.diff, round: G.round, score: [G.score.ct, G.score.t], st: G.state, left: r2(G.left), tt: r2(G.t), w: state() }); }
// события боя расходятся гостям
export function relay(t, a) {
  if (N.role !== 'host' || !N.started) return; const E = e => e ? e.id : null;
  if (t === 'shot') { const w = a[4]; live({ t: 'shot', e: E(a[0]), a: [r2(a[1]), r2(a[2]), r2(a[3])], w: w ? [w.nx, w.ny, w.nz, w.b.m] : 0, v: E(a[5]), p: a[6] }, from); }
  else if (t === 'reload') live({ t: 'rel', e: E(a[0]) }, a[0].net);
  else if (t === 'hurt') { if (a[0].net) send(a[0].net.c, { t: 'hurt', e: E(a[1]), hp: Math.max(0, Math.ceil(a[0].hp)) }); }
  else if (t === 'kill') live({ t: 'kill', k: E(a[0]), v: E(a[1]), h: a[2] ? 1 : 0, d: a[1].deadDir });
  else if (t === 'round') live({ t: 'round', r: G.round, s: G.ents.map(e => e.gone ? 0 : [r2(e.x), r2(e.z), r3(e.yaw)]) });
  else if (t === 'end') live({ t: 'end', w: a[0], y: a[1], s: [G.score.ct, G.score.t] }); else if (t === 'go' || t === 'hunt' || t === 'over') live({ t });
}

/* ================= ГОСТЬ ================= */
export function join(code, name, team) {
  leave(); N.role = 'guest'; N.code = code; N.code = ''; cb.wait('Ищу комнату ' + code + '…'); const p = peer = new Peer(opts); let ok = false;
  timer = setTimeout(() => peer === p && !ok && fail('Телефоны не смогли соединиться. Проверь, что оба в одном Wi-Fi и это не гостевая сеть.'), 18000);
  p.on('open', () => { if (peer !== p) return; const c = conn = p.connect(PRE + code, { reliable: true, serialization: 'json' }); c.on('open', () => { ok = true; clearTimeout(timer); N.code = code; N.lastSnap = performance.now(); send(c, { t: 'hi', v: VER, name: clean(name), team }); }); c.on('data', d => { if (peer === p) try { fromHost(d); } catch (e) { console.warn(e); } }); const bye = () => { if (peer === p) fail(ok ? 'Хозяин закрыл игру, или связь пропала.' : 'Не получилось соединиться с хозяином.'); }; c.on('close', bye); c.on('error', bye); });
  p.on('error', e => { if (peer === p && !ok) fail(ERR(e)); });
}
const buf = []; let off = null;
function fromHost(d) {
  const E = i => i === null || i === undefined ? null : G.ents[i]; N.lastSnap = performance.now();
  if (d.t === 'w') { if (!N.started) return; const now = performance.now(), o = now - d.a; off = off === null ? o : Math.min(off + 0.4, o); buf.push(d); if (buf.length > 24) buf.shift(); stat(d); }
  else if (d.t === 'i') N.ping = Math.round(performance.now() - d.a);
  else if (d.t === 'no') fail(d.why); else if (d.t === 'who') { N.me = d.i; cb.lobby(); }
  else if (d.t === 'lobby') { N.players = d.p.map(([name, team, h]) => ({ name: clean(name), team: team === 't' ? 't' : 'ct', host: !!h })); if (d.b) N.bots = { ct: num(d.b[0], 0, 7), t: num(d.b[1], 0, 7) }; if (!d.on) cb.lobby(); }
  else if (d.t === 'room') { N.started = false; G.state = 'menu'; cb.room(); }
  else if (d.t === 'start') { buf.length = 0; off = null; clientMatch({ id: d.id, ents: d.ents.map(([t, n]) => [t === 't' ? 't' : 'ct', clean(n)]), goal: d.goal, diff: d.diff, round: d.round, score: d.score, st: d.st, left: d.left, t: d.tt }); G.ents.forEach((e, i) => { put(e, d.w[i]); e.ox = e.x; e.oy = e.y; e.oz = e.z; e.human = !!d.ents[i][2]; }); stat({ e: d.w }); N.started = true; cb.started(); }
  else if (!N.started) return;
  else if (d.t === 'round') { buf.length = 0; clientRound(d.r, d.s); }
  else if (d.t === 'add') { if (d.id === G.ents.length) { const e = clientAdd(d.team === 't' ? 't' : 'ct', clean(d.n)); e.human = true; buf.length = 0; put(e, d.w); cb.grow(); cb.seat(e); } }
  else if (d.t === 'name') { const e = E(d.id); if (e) { e.name = clean(d.n); e.human = !!d.h; cb.seat(e); } }
  else if (d.t === 'shot') { const e = E(d.e); if (e && e !== G.me) { e.ammo = Math.max(0, e.ammo - 1); cb.event('shot', [e, ...d.a, d.w ? { nx: d.w[0], ny: d.w[1], nz: d.w[2], b: { m: d.w[3] } } : null, E(d.v), d.p]); } }
  else if (d.t === 'rel') { const e = E(d.e); if (e && e !== G.me) cb.event('reload', [e]); }
  else if (d.t === 'hurt') { const m = G.me; m.hp = d.hp; m.vx *= 0.6; m.vz *= 0.6; m.pp += 0.012; cb.event('hurt', [m, E(d.e)]); }
  else if (d.t === 'kill') { const v = E(d.v), k = E(d.k); if (!v || !v.alive) return; v.alive = false; v.hp = 0; v.dead = 0.001; v.deadDir = d.d; cb.event('kill', [k, v, !!d.h]); }
  else if (d.t === 'go') { G.state = 'live'; cb.event('go', []); } else if (d.t === 'hunt') { G.hunt = true; cb.event('hunt', []); }
  else if (d.t === 'end') { G.state = 'end'; G.t = 4; G.score = { ct: d.s[0], t: d.s[1] }; cb.event('end', [d.w, d.y]); } else if (d.t === 'over') { G.state = 'over'; cb.event('over', []); }
}
function stat(d) { if (d.l !== undefined) { if (G.state === 'live') G.left = d.l; else G.t = d.l; G.hold = !!d.h; } d.e.forEach((a, i) => { const e = G.ents[i]; if (!e) return; if (e !== G.me) { const g = !!(a[7] & 32); if (g !== e.gone) { e.gone = g; cb.seat(e); } if (g) { e.alive = false; e.hp = 0; } else if (a[7] & 8 && !e.alive) { e.alive = true; e.dead = 0; } } e.kills = a[10]; e.deaths = a[11]; if (e.alive) e.hp = a[8]; if (a[7] & 16) e.spot = G.t2; if (e !== G.me) { e.ammo = a[9]; e.reload = a[7] & 4 ? Math.max(0.01, e.reload || RELOAD) : 0; } }); }
function put(e, a) { e.x = a[0]; e.y = a[1]; e.z = a[2]; e.vx = a[3]; e.vz = a[4]; e.yaw = a[5]; e.pitch = a[6]; e.duck = !!(a[7] & 1); e.h = e.duck ? H_DUCK : H_STAND; e.ground = !!(a[7] & 2); e.gone = !!(a[7] & 32); if (!(a[7] & 8) && e.alive) { e.alive = false; e.hp = 0; e.dead = 9; } }
export function interp() { // остальных показываем на 90 мс позже, зато без рывков
  if (N.role !== 'guest' || !buf.length || off === null) return; const t = performance.now() - off - 90; let i = buf.length - 1; while (i > 0 && buf[i].a > t) i--; const A = buf[i], B = buf[Math.min(i + 1, buf.length - 1)], k = B === A ? 0 : Math.max(0, Math.min(1, (t - A.a) / (B.a - A.a)));
  G.ents.forEach((e, j) => { if (e === G.me || !A.e[j] || !B.e[j]) return; const a = A.e[j], b = B.e[j], far = Math.hypot(a[0] - b[0], a[2] - b[2]) > 3, q = far ? 1 : k; e.x = a[0] + (b[0] - a[0]) * q; e.y = a[1] + (b[1] - a[1]) * q; e.z = a[2] + (b[2] - a[2]) * q; e.ox = e.x; e.oy = e.y; e.oz = e.z; e.vx = b[3]; e.vz = b[4]; e.yaw = wrap(a[5] + wrap(b[5] - a[5]) * q); e.pitch = a[6] + (b[6] - a[6]) * q; e.duck = !!(b[7] & 1); e.h = e.duck ? H_DUCK : H_STAND; e.ground = !!(b[7] & 2); });
}
export function myShot(a) { const w = a[4]; send(conn, { t: 's', r: G.round, a: [r2(a[1]), r2(a[2]), r2(a[3])], w: w ? [w.nx, w.ny, w.nz, w.b.m] : 0, v: a[5] ? a[5].id : null, p: a[6] }); }

// пульс: гость подаёт голос раз в 2 с, хозяин убирает тех, кто молчит минуту
setInterval(() => { const now = performance.now(); if (N.role === 'guest') send(conn, { t: 'i', a: now }); else if (N.role === 'host' && !document.hidden) for (const p of [...N.players]) if (p.c && now - p.last > 60000) { const c = p.c; p.gone = true; drop(p); try { c.close(); } catch (e) { } } }, 2000);

/* ================= КАЖДЫЙ КАДР ================= */
export function pump(dt) {
  if (!N.role || !N.started) return; const now = performance.now();
  if (N.role === 'host') {
    tSnap += dt; if (tSnap >= 0.045) { tSnap = 0; const m = { t: 'w', a: Math.round(now), l: r2(G.state === 'live' ? G.left : G.t), h: G.hold ? 1 : 0, e: state() }; for (const p of N.players) if (p.c && p.in) { const dc = p.c.dataChannel; if (!dc || dc.bufferedAmount < 24000) send(p.c, m); if (!p.away && now - p.lp > 6000) { p.away = true; unseat(p); cb.toast(p.name + ' не отвечает, играет бот'); } } }
  } else {
    tPos += dt; const e = G.me; if (tPos >= 0.03 && e) { tPos = 0; send(conn, { t: 'p', r: G.round, a: [r2(e.x), r2(e.y), r2(e.z), r2(e.vx), r2(e.vz), r3(e.yaw + e.py), r3(e.pitch + e.pp), FL(e), e.ammo] }); }
  }
}
