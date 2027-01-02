import * as THREE from 'three';
import * as W from './world.js';
import { G, on, newMatch, tick, clientTick, startReload, spreadOf, eye, aliveN, here, MAXB, MAG, RELOAD, NAMES, wrap } from './sim.js';
import { buildWorld, light, Soldier, FX, ViewModel, TEAM, SUN, MUZZLE } from './render.js';
import * as SND from './audio.js';
import * as NET from './net.js';
const N = NET.N, esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TOUCH = matchMedia('(pointer: coarse)').matches || /[?&]touch/.test(location.search);
document.body.classList.toggle('touch', TOUCH);
const set = Object.assign({ team: 'ct', diff: 'easy', goal: 5, sens: 1, vol: 0.9, auto: false, name: '', own: 4, foe: 5, bct: 4, bt: 4 }, (() => { try { return JSON.parse(localStorage.getItem('aport') || '{}'); } catch (e) { return {}; } })());
const save = () => { try { localStorage.setItem('aport', JSON.stringify(set)); } catch (e) { } };

/* ================= ГРАФИКА ================= */
const cv = $('cv'); let rdr;
try { rdr = new THREE.WebGLRenderer({ canvas: cv, antialias: !TOUCH, powerPreference: 'high-performance' }); } catch (e) { $('load').textContent = 'Браузер не смог включить 3D-графику.'; throw e; }
rdr.outputColorSpace = THREE.LinearSRGBColorSpace; rdr.autoClear = false;
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0xd9a98a, 45, 210);
const cam = new THREE.PerspectiveCamera(70, 1, 0.05, 420); cam.rotation.order = 'YXZ';
scene.add(new THREE.HemisphereLight(0xcfd8ff, 0x8a7460, 2.3)); const sunL = new THREE.DirectionalLight(0xffcf90, 2.4); sunL.position.copy(SUN); scene.add(sunL);
let sold = [], fx, vm, pr = 1; const maxPr = Math.min(window.devicePixelRatio || 1, TOUCH ? 1.75 : 2);
function resize() { const w = innerWidth, h = innerHeight; rdr.setPixelRatio(pr); rdr.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 82 : 68; cam.updateProjectionMatrix(); $('rot').classList.toggle('hide', !(TOUCH && w < h)); }
addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 250));

/* ================= МИНИ-КАРТА ================= */
const MM = 4, mm = [], mmW = (W.BOUNDS.x1 - W.BOUNDS.x0) * MM, mmH = (W.BOUNDS.z1 - W.BOUNDS.z0) * MM;
const floorOf = y => y < -1.2 ? 0 : y > 2.4 ? 2 : 1;
function buildMini() {
  for (const fy of [-3, 0, 3.5]) {
    const c = document.createElement('canvas'); c.width = mmW; c.height = mmH; const g = c.getContext('2d'); if (fy === 0) { g.fillStyle = 'rgba(96,120,70,.75)'; g.fillRect(0, 0, mmW, mmH); } g.fillStyle = fy ? 'rgba(190,160,120,.8)' : 'rgba(205,175,135,.9)'; g.fillRect((-13 - W.BOUNDS.x0) * MM, (-9 - W.BOUNDS.z0) * MM, 26 * MM, 18 * MM);
    for (const b of W.boxes) { if (!b.col || b.y0 > fy + 1.1 || b.y1 < fy + 0.5) continue; if (fy < 0 && (b.x0 < -18 || b.x1 > 14)) continue; if (fy > 0 && (b.x0 < -14 || b.x1 > 16 || b.z0 < -13 || b.z1 > 10)) continue; g.fillStyle = b.y1 > fy + 1.7 ? '#2b2320' : 'rgba(70,50,35,.6)'; g.fillRect((b.x0 - W.BOUNDS.x0) * MM, (b.z0 - W.BOUNDS.z0) * MM, Math.max(1.5, (b.x1 - b.x0) * MM), Math.max(1.5, (b.z1 - b.z0) * MM)); }
    mm.push(c);
  }
}
const mc = $('map'), mg = mc.getContext('2d');
function drawMini(v) {
  const S = mc.width, k = 1.15; mg.setTransform(1, 0, 0, 1, 0, 0); mg.clearRect(0, 0, S, S); mg.save(); mg.translate(S / 2, S / 2); mg.rotate(v.yaw); mg.scale(k, k); mg.translate(-(v.x - W.BOUNDS.x0) * MM, -(v.z - W.BOUNDS.z0) * MM);
  const f = floorOf(v.y); mg.globalAlpha = f === 1 ? 1 : 0.35; mg.drawImage(mm[1], 0, 0); mg.globalAlpha = 1; if (f !== 1) mg.drawImage(mm[f], 0, 0);
  const my = G.me ? G.team : v.team;
  for (const e of G.ents) { if (!e.alive || e === v) continue; const foe = e.team !== my; if (foe && !(G.t2 - e.spot < 2 || (G.hunt && G.left < 30))) continue; mg.save(); mg.translate((e.x - W.BOUNDS.x0) * MM, (e.z - W.BOUNDS.z0) * MM); mg.rotate(-e.yaw); mg.fillStyle = TEAM[e.team].col; mg.globalAlpha = floorOf(e.y) === f ? 1 : 0.5; mg.strokeStyle = '#1a1512'; mg.lineWidth = 1.5; mg.beginPath(); mg.moveTo(0, -7); mg.lineTo(5, 5); mg.lineTo(-5, 5); mg.closePath(); mg.fill(); mg.stroke(); mg.restore(); }
  mg.restore(); mg.fillStyle = '#fff'; mg.strokeStyle = '#1a1512'; mg.lineWidth = 2; mg.beginPath(); mg.moveTo(S / 2, S / 2 - 9); mg.lineTo(S / 2 + 6, S / 2 + 6); mg.lineTo(S / 2, S / 2 + 2); mg.lineTo(S / 2 - 6, S / 2 + 6); mg.closePath(); mg.fill(); mg.stroke();
}

/* ================= СОБЫТИЯ БОЯ ================= */
const listener = () => G.me && G.me.alive ? G.me : view.e || { x: cam.position.x, y: cam.position.y, z: cam.position.z, yaw: cam.rotation.y };
function at(name, e, vol, ref, rate = 1) { // громкость по расстоянию, сторона и глухота за стеной
  const l = listener(); if (e === l) { SND.play(name, vol, 0, 0, rate); return; } const dx = e.x - l.x, dz = e.z - l.z, d = Math.hypot(dx, dz, e.y - l.y), v = vol * Math.min(1, ref / (ref + d) * 1.15) * (d > ref * 7 ? 0 : 1); if (v < 0.012) return;
  const pan = clamp((dx * Math.cos(l.yaw) - dz * Math.sin(l.yaw)) / Math.max(2, d) * 0.85, -0.85, 0.85), open = W.los(l.x, l.y + 1.5, l.z, e.x, (e.y || 0) + 1.3, e.z); SND.play(name, v * (open ? 1 : 0.6), pan, open ? (d > 25 ? 3500 : 0) : 900, rate);
}
const ground = e => { const b = W.overlap(e.x, e.y - 0.1, e.z, 0.1, 0.1)[0]; return !b ? 'hard' : /grass|gravel|carpet/.test(b.m) ? 'soft' : /plank|parquet|wood/.test(b.m) ? 'woodS' : 'hard'; };
const DUST = { grass: 0x8a7a4a, stucco: 0xe0a884, brick: 0xb86a50, crate: 0xc79a5a, hedge: 0x6f9440 };
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
let hitT = 0, hurtT = 0, hurtA = 0, mark = 0, speedup = 1;
const fireEvent = (t, a) => { if (N.role === 'host') NET.relay(t, a); else if (N.role === 'guest' && t === 'shot' && a[0] === G.me) NET.myShot(a); onEvent(t, a); };
on((t, ...a) => fireEvent(t, a));
function onEvent(t, a) {
  if (t === 'shot') {
    const [e, x, y, z, wh, vic, part] = a, me = e === G.me, l = listener(), d = Math.hypot(e.x - l.x, e.z - l.z); if (me) { SND.play('shot', 0.85); vm.shot(); } else { at('shot', e, 0.9, 7); if (d > 22) at('far', e, 0.5, 16); }
    const s = sold[e.id]; s.flashT = 0.045; let m; if (me || (e === view.e && view.first)) { m = v3(0.1, -0.1, -0.75).applyEuler(cam.rotation).add(cam.position); } else { m = s.gun.localToWorld(MUZZLE.clone()); } if (!me || e.ammo % 2) fx.tracer(m, v3(x, y, z));
    if (wh) { fx.hole(x, y, z, wh.nx, wh.ny, wh.nz, DUST[wh.b.m] || 0xcfc4b0); if (Math.hypot(x - l.x, z - l.z) < 14) at('imp', { x, y, z }, 0.35, 4); }
    if (vic) { fx.hitPuff(x, y, z, part === 'head'); if (me) { hitT = 0.14; mark = part === 'head' ? 2 : 1; SND.play(part === 'head' ? 'head' : 'hit', 0.5); } }
    else if (!me && e.team !== l.team) { const q = v3(x, y, z).sub(m), c = v3(l.x, l.y + 1.5, l.z).sub(m), k = clamp(c.dot(q) / q.lengthSq(), 0, 1); if (k > 0.05 && k < 1 && c.addScaledVector(q, -k).length() < 1.6) SND.play('whiz', 0.35, Math.random() - 0.5); }
  } else if (t === 'dry') { if (a[0] === G.me) SND.play('dry', 0.6); }
  else if (t === 'reload') at('reload', a[0], a[0] === G.me ? 0.55 : 0.35, 3);
  else if (t === 'step') at(ground(a[0]), a[0], a[0] === G.me ? 0.2 : 0.55, a[0] === G.me ? 9 : 3.5);
  else if (t === 'land') at('land', a[0], 0.35, 4);
  else if (t === 'hurt') { const [v, e] = a; if (v === G.me) { hurtT = 1; hurtA = Math.atan2(-(e.x - v.x), -(e.z - v.z)); SND.play('hurt', 0.7); } }
  else if (t === 'kill') {
    const [k, v, head] = a; at('fall', v, 0.6, 5); const r = document.createElement('div'); r.className = 'kf' + (k === G.me || v === G.me ? ' me' : ''); const n = (e) => { const b = document.createElement('b'); b.textContent = e.name; b.style.color = TEAM[e.team].col; return b; }; const i = document.createElement('i'); i.innerHTML = '<svg viewBox="0 0 34 12"><path d="M1 4h7l3-1h9v2h13v1.5H20V7h-3l1 5h-3l-1-5h-3l-1 3H8l.6-3H6L2 9z" fill="currentColor"/></svg>' + (head ? '<svg viewBox="0 0 12 12"><circle cx="6" cy="6" r="4.2" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="6" cy="6" r="1.5" fill="currentColor"/></svg>' : ''); r.append(n(k), i, n(v)); $('feed').prepend(r); while ($('feed').children.length > 4) $('feed').lastChild.remove(); setTimeout(() => r.remove(), 5200);
    if (v === G.me) { view.pick(); $('dead').classList.remove('hide'); $('boost').classList.toggle('hide', !!N.role); hud.classList.add('ghost'); inp.fire = inp.duck = false; }
  } else if (t === 'round') { speedup = 1; fx.clear(); $('dead').classList.add('hide'); hud.classList.remove('ghost'); $('boost').classList.remove('on'); banner('Раунд ' + G.round, G.round > 1 && N.role ? '' : G.me ? (G.team === 'ct' ? 'Выбей банду из усадьбы' : 'Не отдавай усадьбу спецназу') : '', G.team, 2); inp.duck = false; $('bDuck').classList.remove('on'); vm.set(G.team); $('bar').classList.remove('hide'); }
  else if (t === 'go') SND.play('start', 0.4);
  else if (t === 'hunt') banner('', 'Все идут искать врага', G.team, 2.2);
  else if (t === 'end') { const [w, why] = a; banner(w ? TEAM[w].name + (w === 'ct' ? ' победил' : ' победили') : 'Ничья', why === 'time' ? 'Время вышло, считаем живых' : why === 'left' ? 'Соперник вышел из игры' : 'Вся команда выбита', w, 3.8); SND.play(w === G.team ? 'win' : 'lose', 0.5); speedup = 1; }
  else if (t === 'over') over();
}
let bt = 0; function banner(h, p, team, sec) { const b = $('ban'); b.querySelector('b').textContent = h; b.querySelector('span').textContent = p; b.style.setProperty('--c', team ? TEAM[team].col : '#fff'); b.classList.add('on'); clearTimeout(bt); bt = setTimeout(() => b.classList.remove('on'), sec * 1000); }

/* ================= ВВОД ================= */
const inp = { x: 0, z: 0, fire: false, jump: false, duck: false, walk: false }, keys = {}; let paused = true, dYaw = 0, dPitch = 0;
function look(dx, dy, k) {
  const e = G.me; if (!e || !e.alive) { view.yaw -= dx * k; return; } let f = set.sens;
  if (TOUCH) { const t = foeAtCross(0.075); if (t) f *= 0.6; } // возле врага палец «вязнет», так проще навести
  e.yaw = wrap(e.yaw - dx * k * f); e.pitch = clamp(e.pitch - dy * k * f, -1.5, 1.5); dYaw -= dx * k; dPitch -= dy * k;
}
function foeAtCross(w) { const m = G.me, yw = m.yaw + m.py, pt = m.pitch + m.pp; for (const q of G.ents) { if (!q.alive || q.team === m.team) continue; const dx = q.x - m.x, dz = q.z - m.z, d = Math.hypot(dx, dz), a = Math.abs(wrap(Math.atan2(-dx, -dz) - yw)); if (a > w + 0.25 / d) continue; const lo = Math.atan2(q.y + 0.2 - eye(m), d), hi = Math.atan2(q.y + q.h - eye(m), d); if (pt < lo - w || pt > hi + w) continue; if (W.los(m.x, eye(m), m.z, q.x, q.y + q.h * 0.7, q.z)) return q; } return null; }
addEventListener('keydown', e => { if (e.repeat) { if (!paused) e.preventDefault(); return; } keys[e.code] = true; if (e.code === 'Escape' && !TOUCH) { if (!paused) pause(); return; } if (paused) return; if (e.code === 'KeyR' && G.me) startReload(G.me); if (e.code === 'Tab') { e.preventDefault(); board(true); } if (['Space', 'ControlLeft', 'KeyC', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); if (e.code === 'KeyF') boost(); });
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'Tab') board(false); }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; inp.fire = false; });
let locked = false; document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === cv; if (!locked && !TOUCH && !paused && G.state !== 'menu') pause(); });
const lock = () => { if (!TOUCH && cv.requestPointerLock) { const p = cv.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } };
addEventListener('mousemove', e => { if (locked && !paused) look(e.movementX, e.movementY, 0.0021); });
cv.addEventListener('mousedown', e => { if (TOUCH || paused) return; if (!locked) { lock(); return; } if (e.button === 0) { inp.fire = true; if (G.me && !G.me.alive) view.pick(1); } }); addEventListener('mouseup', () => { if (!TOUCH) inp.fire = false; });
// касания: слева джойстик, справа обзор; кнопка огня тоже крутит камеру
const tch = new Map(), stick = $('stick'), knob = $('knob');
function tStart(ev) {
  if (paused) return; ev.preventDefault(); SND.unlock();
  for (const t of ev.changedTouches) {
    const b = t.target.closest && t.target.closest('[data-b]'), k = b && b.dataset.b;
    if (k) { b.classList.add('down'); if (k === 'fire') inp.fire = true; if (k === 'jump') inp.jump = true; if (k === 'duck') { inp.duck = !inp.duck; b.classList.toggle('on', inp.duck); } if (k === 'reload' && G.me) startReload(G.me); if (k === 'pause') { pause(); return; } if (k === 'boost') boost(); tch.set(t.identifier, { k: k === 'fire' || k === 'jump' ? 'look' : 'btn', b, name: k, x: t.clientX, y: t.clientY }); }
    else if (t.clientX < innerWidth * 0.45 && ![...tch.values()].some(q => q.k === 'move')) { tch.set(t.identifier, { k: 'move', ox: t.clientX, oy: t.clientY }); stick.style.left = t.clientX + 'px'; stick.style.top = t.clientY + 'px'; stick.classList.add('on'); knob.style.transform = ''; }
    else { tch.set(t.identifier, { k: 'look', x: t.clientX, y: t.clientY, t0: performance.now(), m: 0 }); }
  }
}
function tMove(ev) {
  if (paused) return; ev.preventDefault();
  for (const t of ev.changedTouches) { const q = tch.get(t.identifier); if (!q) continue;
    if (q.k === 'move') { let dx = t.clientX - q.ox, dy = t.clientY - q.oy; const R = 52, l = Math.hypot(dx, dy); if (l > R * 1.5) { q.ox += dx * (1 - R * 1.5 / l); q.oy += dy * (1 - R * 1.5 / l); stick.style.left = q.ox + 'px'; stick.style.top = q.oy + 'px'; } const k = l > R ? R / l : 1; dx *= k; dy *= k; knob.style.transform = `translate(${dx}px,${dy}px)`; const m = Math.hypot(dx, dy) / R; if (m < 0.16) { inp.x = inp.z = 0; } else { const s = m > 0.75 ? 1 : m; inp.x = dx / R / m * s; inp.z = -dy / R / m * s; } }
    else if (q.k === 'look') { const dx = t.clientX - q.x, dy = t.clientY - q.y; q.x = t.clientX; q.y = t.clientY; q.m = (q.m || 0) + Math.abs(dx) + Math.abs(dy); look(dx, dy, 0.0062); } }
}
function tEnd(ev) { for (const t of ev.changedTouches) { const q = tch.get(t.identifier); if (!q) continue; tch.delete(t.identifier); if (q.k === 'move') { inp.x = inp.z = 0; stick.classList.remove('on'); } if (q.b) { q.b.classList.remove('down'); if (q.name === 'fire') inp.fire = false; if (q.name === 'jump') inp.jump = false; } else if (q.k === 'look' && q.m < 10 && G.me && !G.me.alive) view.pick(1); } }
const hud = $('hud'); hud.addEventListener('touchstart', tStart, { passive: false }); hud.addEventListener('touchmove', tMove, { passive: false }); hud.addEventListener('touchend', tEnd); hud.addEventListener('touchcancel', tEnd);
if (!TOUCH) $('boost').textContent = 'F: ускорить ×4';
$('bPause').addEventListener('click', () => pause()); $('boost').addEventListener('click', () => boost());
for (const e of ['contextmenu', 'gesturestart', 'dblclick']) document.addEventListener(e, v => v.preventDefault()); document.addEventListener('touchmove', e => { if (!e.target.closest('.scr')) e.preventDefault(); }, { passive: false });
function boost() { if (!N.role && G.me && !G.me.alive && G.state === 'live') { speedup = speedup > 1 ? 1 : 4; $('boost').classList.toggle('on', speedup > 1); } }

/* ================= КАМЕРА НАБЛЮДЕНИЯ ================= */
const view = { e: null, yaw: 0, first: false, x: 0, y: 2, z: 0, pick(n) { const a = G.ents.filter(e => e.alive && e.team === G.team); if (!a.length) { const b = G.ents.filter(e => e.alive); this.e = b[0] || null; return; } this.e = a[(a.indexOf(this.e) + (n || 0) + a.length) % a.length] || a[0]; this.yaw = this.e.yaw; } };

/* ================= МЕНЮ ================= */
const scr = id => { for (const s of document.querySelectorAll('.scr')) s.classList.toggle('hide', s.id !== id); hud.classList.toggle('hide', !!id); };
const segs = []; function seg(id, key) { const el = $(id); const upd = () => { for (const b of el.children) b.classList.toggle('on', String(set[key]) === b.dataset.v); }; el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const v = b.dataset.v; set[key] = v === 'true' ? true : v === 'false' ? false : isNaN(v) ? v : +v; save(); segs.forEach(f => f()); }); segs.push(upd); upd(); }
seg('teams', 'team'); seg('diffs2', 'diff'); seg('goals2', 'goal'); seg('diffs', 'diff'); seg('goals', 'goal'); seg('autos', 'auto');
for (const [id, k] of [['sens', 'sens'], ['vol', 'vol'], ['sens2', 'sens'], ['vol2', 'vol']]) { const r = $(id); r.value = set[k]; r.addEventListener('input', () => { set[k] = +r.value; for (const j of [id.replace('2', ''), id.replace('2', '') + '2']) $(j).value = r.value; if (k === 'vol') SND.setVol(set.vol); save(); }); }
function go() { SND.unlock(); SND.setVol(set.vol); if (!set.foe) { $('mNote').textContent = 'Добавь хотя бы одного бота против себя'; return; } NET.leave(); const o = set.team === 'ct' ? 't' : 'ct'; newMatch(set.team, set.diff, set.goal, { [set.team]: set.own, [o]: set.foe }); spawnModels(); enterFight(); }
function enterFight() { tags(); $('netBar').classList.toggle('hide', !N.role); scr(null); paused = false; $('feed').textContent = ''; lock(); last = performance.now(); acc = 0; keepAwake(); }
function pause() { if (paused) return; paused = true; inp.fire = inp.jump = false; inp.x = inp.z = 0; tch.clear(); stick.classList.remove('on'); for (const b of document.querySelectorAll('.down')) b.classList.remove('down'); table($('pTab')); $('pNet').classList.toggle('hide', !N.role); $('pNet').textContent = N.role ? `Комната ${N.code}. Бой продолжается, пока открыто это окно.` + (N.role === 'guest' ? ` Задержка ${N.ping} мс.` : '') : ''; $('toMenu').textContent = N.role === 'host' ? 'В комнату' : N.role ? 'Выйти' : 'В меню'; scr('pause'); if (document.pointerLockElement) document.exitPointerLock(); }
function resume() { SND.unlock(); scr(null); paused = false; last = performance.now(); acc = 0; lock(); keepAwake(); }
function menu() { if (N.role === 'host' && N.code && N.started) { NET.toRoom(); return; } NET.leave(); G.state = 'menu'; paused = true; scr('menu'); for (const s of sold) s.root.visible = false; }
function over() { paused = true; const w = G.score.ct > G.score.t ? 'ct' : 't', me = w === G.team; $('oT').textContent = me ? 'Победа!' : 'Поражение'; $('oS').textContent = `${TEAM.ct.name} ${G.score.ct} : ${G.score.t} ${TEAM.t.name}`; $('over').style.setProperty('--c', TEAM[w].col); table($('oTab')); $('again').classList.toggle('hide', N.role === 'guest'); $('oWait').classList.toggle('hide', N.role !== 'guest'); $('toMenu2').textContent = N.role === 'host' ? 'В комнату' : N.role ? 'Выйти' : 'В меню'; scr('over'); if (document.pointerLockElement) document.exitPointerLock(); }
function table(el) { const row = e => `<tr class="${e === G.me ? 'me' : ''}${e.alive ? '' : ' x'}"><td>${esc(e.name)}${N.role && (e.net || e.human || e === G.me) ? ' <s>игрок</s>' : ''}</td><td>${e.kills}</td><td>${e.deaths}</td></tr>`; el.innerHTML = ['ct', 't'].map(t => `<table style="--c:${TEAM[t].col}"><thead><tr><th>${TEAM[t].name} · ${G.score[t]}</th><th>Убил</th><th>Погиб</th></tr></thead><tbody>${G.ents.filter(e => e.team === t && !e.gone).sort((a, b) => b.kills - a.kills || a.deaths - b.deaths).map(row).join('')}</tbody></table>`).join(''); }
function board(s) { if (s) table($('tab')); $('tab').classList.toggle('hide', !s); }
$('play').addEventListener('click', go); $('again').addEventListener('click', () => N.role === 'host' ? netStart() : go()); $('toMenu').addEventListener('click', menu); $('toMenu2').addEventListener('click', menu); $('cont').addEventListener('click', resume);
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (G.state !== 'menu' && G.state !== 'over') pause(); SND.suspend(); } else { NET.wake(); last = performance.now(); } });
let wl = null; function keepAwake() { if (!wl && navigator.wakeLock) navigator.wakeLock.request('screen').then(l => { wl = l; l.addEventListener('release', () => wl = null); }).catch(() => { }); }
function spawnModels() { for (const s of sold) { scene.remove(s.root); s.mat.dispose(); } sold = []; growModels(); }
function growModels() { while (sold.length < G.ents.length) sold.push(new Soldier(scene, G.ents[sold.length].team)); }
function tags() { for (const e of G.ents) if (sold[e.id]) sold[e.id].tag(N.role && e !== G.me && (e.net || e.human) && e.team === G.team ? e.name : '', TEAM[e.team].col); }

/* ================= ИГРА ПО СЕТИ ================= */
// счётчики ботов: своя и чужая команда в одиночной игре, обе команды в комнате
for (const k of ['own', 'foe', 'bct', 'bt']) { const el = $('s_' + k), out = el.querySelector('b'), lim = v => clamp(Math.round(+v) || 0, 0, MAXB), upd = () => { set[k] = lim(set[k]); out.textContent = set[k]; const [a, b] = el.querySelectorAll('button'); a.disabled = set[k] <= 0; b.disabled = set[k] >= MAXB; $('fmt').textContent = (set.own + 1) + '×' + set.foe; $('mNote').textContent = ''; }; el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; set[k] = lim(set[k] + +b.dataset.d); save(); upd(); if (k === 'bct') NET.setBots('ct', set.bct); if (k === 'bt') NET.setBots('t', set.bt); }); upd(); }
const nameIn = $('nName'), codeIn = $('nCode'); nameIn.value = set.name; nameIn.addEventListener('input', () => { set.name = nameIn.value; save(); });
const myName = () => { if (!nameIn.value.trim()) { nameIn.focus(); note('Сначала напиши своё имя'); return null; } return NET.clean(nameIn.value); }, note = t => { $('nNote').textContent = t; };
codeIn.addEventListener('input', () => { codeIn.value = codeIn.value.replace(/\D/g, '').slice(0, 4); });
$('toNet').addEventListener('click', () => { SND.unlock(); note(''); scr('net'); }); $('nBack').addEventListener('click', () => { NET.leave(); scr('menu'); });
$('nHost').addEventListener('click', () => { const n = myName(); if (n) { SND.unlock(); NET.setBots('ct', set.bct); NET.setBots('t', set.bt); NET.host(n, set.team); } });
$('nJoin').addEventListener('click', () => { const n = myName(); if (!n) return; if (codeIn.value.length !== 4) { codeIn.focus(); note('Код состоит из 4 цифр'); return; } SND.unlock(); NET.join(codeIn.value, n, set.team); });
$('lLeave').addEventListener('click', () => { NET.leave(); scr('net'); note(''); }); $('lGo').addEventListener('click', netStart);
for (const t of ['ct', 't']) $('l_' + t).addEventListener('click', () => { set.team = t; save(); segs.forEach(f => f()); NET.myTeam(t); });
const link = () => location.origin + location.pathname + '#' + N.code;
$('lShare').addEventListener('click', async () => { try { if (navigator.share) await navigator.share({ title: 'Апорт 5×5', text: 'Заходи в игру, код ' + N.code, url: link() }); else { await navigator.clipboard.writeText(link()); $('lShare').textContent = 'Ссылка скопирована'; setTimeout(() => $('lShare').textContent = 'Отправить ссылку', 1800); } } catch (e) { } });
function netStart() { SND.unlock(); SND.setVol(set.vol); NET.setBots('ct', set.bct); NET.setBots('t', set.bt); if (!NET.begin(set.diff, set.goal)) { const t = NET.empty(); toast('В команде «' + TEAM[t].name + '» никого нет. Добавь бота или позови игрока'); return; } spawnModels(); $('feed').textContent = ''; enterFight(); }
let qrFor = ''; function showLobby() {
  if (G.state !== 'menu' && N.started) { tags(); return; } const h = N.role === 'host'; $('lCode').textContent = N.code; if (qrFor !== N.code) { qrFor = N.code; $('lQr').innerHTML = NET.qr(link()); }
  for (const t of ['ct', 't']) { const el = $('l_' + t), P = N.players.filter(p => p.team === t); el.innerHTML = `<b>${TEAM[t].name}</b>` + P.map(p => `<span class="${p.me || N.players.indexOf(p) === N.me && !h ? 'me' : ''}">${esc(p.name)}${p.me || p.host ? ' <s>хозяин</s>' : ''}</span>`).join('') + `<small>+ ботов: ${N.bots[t]}, всего ${P.length + N.bots[t]}</small>`; }
  $('lHost').classList.toggle('hide', !h); $('lBots').classList.toggle('hide', !h); $('lWait').classList.toggle('hide', h); paused = true; scr('lobby');
}
let toastT = 0; function toast(t) { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), 2800); }
NET.init({
  wait: t => { note(t); $('net').classList.add('busy'); }, fail: (t) => { $('net').classList.remove('busy'); if (G.state !== 'menu') { G.state = 'menu'; paused = true; for (const s of sold) s.root.visible = false; if (document.pointerLockElement) document.exitPointerLock(); } scr('net'); note(t); },
  lobby: () => { $('net').classList.remove('busy'); showLobby(); }, room: () => { paused = true; for (const s of sold) s.root.visible = false; showLobby(); }, started: () => { SND.setVol(set.vol); spawnModels(); $('feed').textContent = ''; enterFight(); onEvent('round', []); if (!G.me.alive) { view.pick(); $('dead').classList.remove('hide'); $('boost').classList.add('hide'); hud.classList.add('ghost'); } },
  event: (t, a, q) => { if (N.role === 'host') NET.relay(t, a); onEvent(t, a); }, seat: () => tags(), grow: growModels, toast
});
addEventListener('hashchange', fromLink); function fromLink() { const m = /^#(\d{4})$/.exec(location.hash); if (!m || N.role) return; codeIn.value = m[1]; scr('net'); note('Код уже вписан. Напиши имя и жми «Войти».'); }

/* ================= КАДР ================= */
let last = performance.now(), acc = 0, slow = 0, frames = 0, menuT = 0, lampT = 0; const H = {};
const put = (id, v) => { if (H[id] !== v) { H[id] = v; $(id).textContent = v; } };
function hudTick(dt, me) {
  const v = me && me.alive ? me : view.e; if (!v) return; put('hp', Math.ceil(v.hp)); put('am', v.reload > 0 ? '…' : v.ammo); $('hpb').style.transform = `scaleX(${v.hp / 100})`; $('amb').style.transform = `scaleX(${v.reload > 0 ? 1 - v.reload / RELOAD : v.ammo / MAG})`; $('ambx').classList.toggle('low', v.ammo <= 8 && v.reload <= 0);
  put('sCt', G.score.ct); put('sT', G.score.t); const s = Math.max(0, Math.ceil(G.state === 'freeze' ? G.t : G.left)); put('time', G.hold ? '–:––' : G.state === 'freeze' ? '0:0' + s : `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`);
  for (const t of ['ct', 't']) { const n = aliveN(t), c = here(t), id = 'a' + t, k = n + '/' + c; if (H[id] !== k) { H[id] = k; $(id).classList.toggle('many', c > 6); $(id).innerHTML = Array.from({ length: c }, (_, i) => `<i class="${i < n ? '' : 'x'}"></i>`).join(''); } }
  const px = innerHeight / 2 / Math.tan(cam.fov * Math.PI / 360), gap = me && me.alive ? Math.max(4, Math.tan(spreadOf(me)) * px * 0.8) : 6; $('cross').style.setProperty('--g', gap.toFixed(1) + 'px'); $('cross').classList.toggle('hide', !(me && me.alive));
  hitT -= dt; $('hm').className = hitT > 0 ? (mark === 2 ? 'on head' : 'on') : ''; hurtT = Math.max(0, hurtT - dt * 1.3); $('hurt').style.opacity = hurtT * 0.75; if (me) $('dir').style.cssText = `opacity:${hurtT};transform:translate(-50%,-50%) rotate(${-wrap(hurtA - me.yaw)}rad)`; if (me && !me.alive && view.e) put('spec', 'Смотришь за: ' + view.e.name);
}
function frame(now) {
  requestAnimationFrame(frame); let dt = Math.min(0.1, (now - last) / 1000); last = now; if (document.hidden) return; render(dt);
  frames++; slow += dt; if (slow > 1.5) { const f = frames / slow; slow = frames = 0; if (f < 42 && pr > 0.6) { pr = Math.max(0.6, pr * 0.85); resize(); } else if (f > 57 && pr < maxPr) { pr = Math.min(maxPr, pr * 1.08); resize(); } } // подстройка чёткости под телефон
}
const act0 = () => G.state !== 'menu' && G.state !== 'over';
function render(dt) {
  const me = G.me, T = 1 / 60;
  const run = !paused || (N.role && N.started && act0()); if (N.role) NET.interp();
  if (run) {
    if (paused) { inp.x = inp.z = 0; inp.fire = inp.jump = false; } else if (!TOUCH) { inp.x = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0); inp.z = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0); inp.jump = !!keys.Space; inp.duck = !!(keys.ControlLeft || keys.KeyC); inp.walk = !!keys.ShiftLeft; }
    const humans = N.role === 'host' && G.state === 'live' && !G.ents.some(e => !e.bot && e.alive); acc += dt * (humans ? 3 : speedup); let n = 0; while (acc >= T && n++ < 12) { const fire = inp.fire || (!paused && set.auto && me && me.alive && G.state === 'live' && foeAtCross(0.006)); (N.role === 'guest' ? clientTick : tick)(T, fire === inp.fire ? inp : { ...inp, fire: true }); acc -= T; if (paused && !N.role) break; } if (n >= 12) acc = 0;
  }
  if (N.role) { NET.pump(dt); $('lost').classList.toggle('hide', !(N.role === 'guest' && N.started && performance.now() - N.lastSnap > 1500)); $('hold').classList.toggle('hide', !(N.started && G.hold && act0())); }
  const k = clamp(acc / T, 0, 1), L = (a, b) => a + (b - a) * k, act = G.state !== 'menu';
  let first = false;
  if (act && me && me.alive) { first = true; cam.position.set(L(me.ox ?? me.x, me.x), L(me.oy ?? me.y, me.y) + (view.ey = (view.ey ?? 1.62) + ((me.duck ? W.EYE_DUCK : W.EYE_STAND) - (view.ey ?? 1.62)) * Math.min(1, dt * 14)) - me.step, L(me.oz ?? me.z, me.z)); cam.rotation.set(me.pitch + me.pp, me.yaw + me.py, 0); view.e = null; }
  else if (act) { let e = view.e; if (!e || (!e.alive && e.dead > 1.5)) { view.pick(); e = view.e; } if (e) { let d = wrap(e.yaw - view.yaw); view.yaw = wrap(view.yaw + d * Math.min(1, dt * 3)); const tx = e.x, ty = e.y + 1.75, tz = e.z, bx = Math.sin(view.yaw) * 0.96, by = 0.28, bz = Math.cos(view.yaw) * 0.96, r = Math.min(3, W.ray(tx, ty, tz, bx, by, bz, 3.3, true) - 0.3), q = Math.min(1, dt * 12); view.x += (tx + bx * r - view.x) * q; view.y += (ty + by * r - view.y) * q; view.z += (tz + bz * r - view.z) * q; if (Math.hypot(view.x - tx, view.z - tz) > 9) { view.x = tx + bx * r; view.y = ty + by * r; view.z = tz + bz * r; } cam.position.set(view.x, view.y, view.z); cam.rotation.set(-0.16, view.yaw, 0); } }
  else { menuT += dt; const a = 2.5 + Math.sin(menuT * 0.06) * 0.75; cam.position.set(Math.cos(a) * -24 + 1, 5.2, Math.sin(a) * 25 + 2); cam.lookAt(0, 3, 0); }
  // бойцы
  lampT -= dt; const relight = lampT <= 0; if (relight) lampT = 0.12;
  if (act) for (const e of G.ents) { const s = sold[e.id]; s.root.visible = !e.gone && !(e === me && first) && !(e === me && !e.alive && e.dead > 6); if (relight) { const l = light(e.x, e.y + 1.1, e.z, 0, 1, 0), v = (l[0] + l[1] + l[2]) / 3; s.target = clamp(v * 1.05 + 0.12, 0.38, 1.25); } s.tint(s.target || 1); s.flashT = (s.flashT || 0) - dt; s.flash.visible = s.flashT > 0 && e.alive; s.pose(L(e.ox ?? e.x, e.x), L(e.oy ?? e.y, e.y) - e.step, L(e.oz ?? e.z, e.z), e.yaw, e.pitch, e.vx, e.vz, e.duck, !e.ground, paused && !N.role ? 0 : dt * speedup, e.dead, e.deadDir); }
  fx.tick(paused && act && !N.role ? 0 : dt); rdr.clear(); rdr.render(scene, cam);
  if (first) { const s = sold[me.id]; vm.L += ((s.target || 1) - vm.L) * 0.15; vm.tick(paused ? 0 : dt, Math.hypot(me.vx, me.vz), me.ground, dYaw, dPitch, me.reload > 0 ? 1 - me.reload / RELOAD : -1, cam.aspect); rdr.clearDepth(); rdr.render(vm.scene, vm.cam); } dYaw = dPitch = 0;
  if (act) { hudTick(dt, me); if (relight && (first || view.e)) drawMini(first ? me : view.e); }
}

/* ================= ЗАПУСК ================= */
setTimeout(() => {
  const t0 = performance.now(); W.buildNav(); const tris = buildWorld(scene); fx = new FX(scene); vm = new ViewModel(); buildMini(); pr = Math.min(maxPr, TOUCH ? 1.4 : maxPr); resize(); scr('menu'); fromLink(); $('load').remove(); window.__ready = Math.round(performance.now() - t0); window.__tris = tris;
  if (/[?&]debug/.test(location.search)) window.__g = { G, W, view, inp, set, cam, rdr, render, tick, go, pause, newMatch, spawnModels, scene, vm, sold, SND, NET, foeAtCross, get sold2() { return sold; }, auto: () => { newMatch('ct', 'normal', 5, { ct: 5, t: 5 }, []); spawnModels(); scr(null); paused = false; } };
  requestAnimationFrame(frame);
}, 60);
