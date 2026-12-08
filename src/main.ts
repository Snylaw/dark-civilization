import './style.css';
import { audio } from './audio';
import { Bot, DIFFICULTY, Difficulty } from './game/ai';
import {
  ABILITIES, AGES, DUSK_T, duskDrain, HERO, HERO_RESPAWN, HERO_SPELLS, heroScale, PEOPLE_PICK_TIME, QUEUE_MAX, RITUAL_BONUS,
  RITUAL_MAX, SLOT_COSTS, SPECIAL_COOLDOWN, Stance, STANCES, UNIT_BY_ID, UnitDef, WORLD_W, ritualCost, unitsOfAge,
} from './game/data';
import {
  applyCommand, Command, createGame, DT, frontLine, GameEvent, GameState, inVision, isHero, Owner, peopleNow, rosterOf, step, visionOf,
} from './game/sim';
import { Net, NetMsg, SeasonInfo } from './net';
import { PublicProfile, tierOf, TIERS } from './rank';
import { Renderer } from './render/renderer';
import { drawPortrait, drawTurretIcon, fitCanvas } from './ui/preview';

type Mode = 'menu' | 'solo' | 'online'; // online: the server simulates, we only render its snapshots

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const $$ = <T extends HTMLElement = HTMLElement>(sel: string) => Array.from(document.querySelectorAll(sel)) as T[];
const bind = (name: string) => $(`[data-bind="${name}"]`);

const canvas = $<HTMLCanvasElement>('#stage');
const renderer = new Renderer(canvas);
const net = new Net();

let mode: Mode = 'menu';
let state: GameState = createGame(7, [1.7, 1.7]);
let local: Owner = 0;
let bots: Bot[] = [new Bot(0, 'normal'), new Bot(1, 'normal')];
let acc = 0;
let paused = false;
let lastSnap = performance.now();
let ended = false;
let difficulty: Difficulty = 'normal';
let rematch = { me: false, them: false };
let userCamUntil = 0;
let ranked = false;
let foeLabel = 'Rival';
let vision: [number, number][] | null = null;
let foeSeen = { age: 0, people: 0, known: false };

// ════════════════════════════════════════════════════════════
//  Loop
// ════════════════════════════════════════════════════════════

// Simulation is clocked separately from rendering (rAF is suspended in background tabs).
let simLast = performance.now();
function simTick() {
  const now = performance.now();
  const dt = Math.min(2, (now - simLast) / 1000);
  simLast = now;
  if (mode === 'online' || paused) { acc = 0; return; }
  acc += dt;
  const maxSteps = 6;
  let n = 0;
  while (acc >= DT && n < maxSteps) {
    for (const b of bots) b.update(state, DT);
    step(state);
    acc -= DT;
    n++;
    flushEvents();
  }
  if (n === maxSteps) acc = 0;
}
setInterval(simTick, 1000 / 60);

let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  simTick();

  updateCamera(dt);
  vision = mode === 'menu' ? null : visionOf(state, local);
  renderer.fog = vision;
  const extrap = mode === 'online' ? (now - lastSnap) / 1000 : paused ? 0 : acc;
  renderer.render(state, paused ? 0 : dt, extrap);

  if (mode === 'menu') menuTick();
  else hudTick(now / 1000);
  if (codexOpen) codexTick(now / 1000);

  requestAnimationFrame(frame);
}

function flushEvents() {
  const ev = state.events;
  if (!ev.length) return;
  state.events = [];
  handleEvents(ev);
}

function handleEvents(ev: GameEvent[]) {
  renderer.consume(ev);
  if (mode !== 'menu') audio.handle(ev, local, panOf);
  for (const e of ev) {
    if (e.k === 'evolve' && e.o === local && mode !== 'menu') onLocalEvolve(e.age);
    if (e.k === 'people' && e.o === local && mode !== 'menu') { buildUnitCards(); closeLineage(); }
    if (e.k === 'shrine' && mode !== 'menu') {
      const name = ['Sanctuaire des Saules', 'Pierre du Milieu', 'Sanctuaire des Corbeaux'][e.i];
      if (e.o === local) toast(`${name} conquis`);
      else if (e.o !== -1) toast(`${name} perdu`);
    }
    if (e.k === 'death' && e.type === 'hero' && mode !== 'menu') toast(e.o === local ? `Ton héritier est tombé — retour dans ${HERO_RESPAWN} s` : 'L’héritier ennemi est tombé');
    if (e.k === 'baseHit') {
      const el = $(e.o === local ? '.plaque.me .hpbar' : '.plaque.foe .hpbar');
      el.classList.remove('hurt'); void el.offsetWidth; el.classList.add('hurt');
    }
    if (e.k === 'end' && mode !== 'menu') showEnd(e.winner);
    if (e.k === 'end' && mode === 'menu') setTimeout(() => { if (mode === 'menu') startAttract(); }, 3500);
  }
}

function panOf(x: number) {
  const vx = renderer.vx(x);
  return Math.max(-1, Math.min(1, ((vx - renderer.camX) / renderer.viewW) * 2 - 1)) * 0.7;
}

// ════════════════════════════════════════════════════════════
//  Camera & input
// ════════════════════════════════════════════════════════════

const keys = new Set<string>();
let drag: { x: number; cam: number } | null = null;
let mouse = { x: -1, y: -1 };

function updateCamera(dt: number) {
  let v = 0;
  if (keys.has('a') || keys.has('arrowleft') || keys.has('q')) v -= 1;
  if (keys.has('d') || keys.has('arrowright')) v += 1;
  if (mode !== 'menu' && !drag && mouse.y > 120 && mouse.y < innerHeight - 220) {
    if (mouse.x >= 0 && mouse.x < 24) v -= 1;
    if (mouse.x > innerWidth - 24) v += 1;
  }
  if (v) { renderer.camTarget += v * 900 * dt; userCamUntil = performance.now() + 4000; }
  if (mode === 'menu' && performance.now() > userCamUntil) {
    // follow the clash
    const mid = (frontLine(state, 0) + frontLine(state, 1)) / 2;
    renderer.camTarget += (renderer.vx(mid) - renderer.viewW / 2 - renderer.camTarget) * Math.min(1, dt * 0.6);
  }
  renderer.clampCam();
}

canvas.addEventListener('pointerdown', (e) => {
  if (e.button === 2) return;
  drag = { x: e.clientX, cam: renderer.camTarget };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  mouse = { x: e.clientX, y: e.clientY };
  if (!drag) return;
  renderer.camTarget = drag.cam - ((e.clientX - drag.x) * renderer.dpr) / renderer.scale;
  userCamUntil = performance.now() + 5000;
});
canvas.addEventListener('pointerup', () => { drag = null; });
canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (mode === 'menu' || ended || paused) return;
  const x = renderer.screenToWorldX(e.clientX);
  if (issue({ c: 'hero', x }, true)) audio.ui('click');
});
canvas.addEventListener('pointerleave', () => { mouse = { x: -1, y: -1 }; });
window.addEventListener('wheel', (e) => {
  if ((e.target as HTMLElement).closest('.panel')) return;
  renderer.camTarget += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * 1.2;
  userCamUntil = performance.now() + 5000;
}, { passive: true });
window.addEventListener('resize', () => renderer.resize());

window.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  keys.add(k);
  if (lineageOpen && !e.repeat && (k === '1' || k === '2')) { pickLineage(+k - 1); return; }
  if (k === 'escape') {
    if (lineageOpen && state.players[local].line[state.players[local].age] !== -1) closeLineage();
    else if (openPanel) closePanels();
    else if (mode !== 'menu' && !ended) setPause(!paused);
    return;
  }
  if (mode === 'menu' || paused || ended || e.repeat) return;
  const roster = rosterOf(state.players[local]);
  if (k === '1' || k === '2' || k === '3') { trainUnit(roster[+k - 1]); }
  else if (k === 't') turretAction();
  else if (k === 'e') openEvolve();
  else if (k === 'c' || k === 'v' || k === 'b') setStance(({ c: 0, v: 1, b: 2 } as const)[k]);
  else if (k === 'f' || k === 'g') castSpell(k === 'f' ? 0 : 1);
  else if (k === 'h') { if (issue({ c: 'hero', x: -1 }, true)) toast('L’héritier suit l’armée'); }
  else if (k === 'r') ritual();
  else if (k === ' ') { e.preventDefault(); issue({ c: 'special' }); }
  else if (k === 'x' || k === 'backspace') issue({ c: 'cancel' });
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());

// ════════════════════════════════════════════════════════════
//  Commands
// ════════════════════════════════════════════════════════════

function issue(cmd: Command, quiet = false): boolean {
  if (ended || mode === 'menu') return false;
  audio.init();
  if (mode === 'online') {
    // optimistic validation for feedback only — the server decides
    const probe = structuredClone(state);
    probe.events = [];
    const ok = applyCommand(probe, local, cmd);
    if (ok) {
      net.send({ t: 'cmd', cmd });
      // mirror cheap, cosmetic orders locally so the UI answers at once
      if (cmd.c === 'stance' || cmd.c === 'hero') applyCommand(state, local, cmd);
    }
    if (!quiet || !ok) audio.ui(ok ? 'buy' : 'deny');
    if (!ok) denyHint(cmd);
    return ok;
  }
  const ok = applyCommand(state, local, cmd);
  if (!quiet || !ok) audio.ui(ok ? 'buy' : 'deny');
  if (!ok) denyHint(cmd);
  flushEvents();
  return ok;
}

function denyHint(cmd: Command) {
  const p = state.players[local];
  if (cmd.c === 'train') toast(p.queue.length >= QUEUE_MAX ? 'File de recrutement pleine' : 'Pas assez d’or');
  else if (cmd.c === 'evolve') toast(p.age >= AGES.length - 1 ? 'Âge ultime atteint' : `Encore ${Math.ceil(AGES[p.age].xpToNext - p.xp)} XP`);
  else if (cmd.c === 'special') toast(`Pouvoir prêt dans ${Math.ceil(p.specialCd)} s`);
  else if (cmd.c === 'turret' || cmd.c === 'slot') toast('Pas assez d’or');
  else if (cmd.c === 'ritual') toast(p.ritual >= RITUAL_MAX ? 'Rituel à son apogée' : `Il faut ${ritualCost(p.ritual)} or`);
  else if (cmd.c === 'spell') {
    const hero = state.units.find((u) => u.owner === local && isHero(u));
    toast(!hero ? `L’héritier renaît dans ${Math.ceil(p.heroCd)} s` : p.spellCd[cmd.n] > 0 ? `${HERO_SPELLS[cmd.n].name} : ${Math.ceil(p.spellCd[cmd.n])} s` : 'L’héritier est entravé');
  }
}

function setStance(st: Stance) {
  if (state.players[local].stance === st) return;
  if (issue({ c: 'stance', s: st }, true)) { audio.ui('click'); toast(STANCES[st].name); }
}

function castSpell(n: number) {
  if (issue({ c: 'spell', n }, true)) {
    const b = $(`#spell-${n}`);
    b.classList.remove('cast'); void b.offsetWidth; b.classList.add('cast');
  }
}

// ── Lineage choice: the first people (match start) and each evolution ──
let lineageOpen = false;
let lineageForEvolve = false;
function openLineage(age: number, evolve: boolean) {
  lineageOpen = true;
  lineageForEvolve = evolve;
  const a = AGES[age];
  bind('lineageOver').textContent = evolve ? `Vers l’âge ${a.numeral} · ${a.name}` : `Âge ${a.numeral} · ${a.name}`;
  bind('lineageTitle').innerHTML = evolve ? 'Quel sang <em>portera</em> ta lignée ?' : 'Choisis ton <em>sang</em>';
  bind('lineageHint').textContent = evolve ? '1 · 2 pour choisir — Échap pour attendre' : `1 · 2 pour choisir — ${a.peoples[0].name} par défaut`;
  $('.lineage-timer').style.display = evolve ? 'none' : '';
  const wrap = $('.lineage-cards');
  wrap.innerHTML = a.peoples.map((pp, i) => `
    <button class="lcard" data-alt="${i}">
      <kbd class="lk mono">${i + 1}</kbd>
      <div class="trio">${unitsOfAge(age, i).map((u) => `<canvas data-unit="${u.id}"></canvas>`).join('')}</div>
      <h3>${pp.name}</h3>
      <p class="tg">« ${pp.tagline} »</p>
      <span class="st mono">${pp.style}</span>
      <p class="names mono">${unitsOfAge(age, i).map((u) => u.name).join(' · ')}</p>
    </button>`).join('');
  wrap.querySelectorAll<HTMLButtonElement>('.lcard').forEach((b) => {
    b.addEventListener('click', () => pickLineage(+b.dataset.alt!));
    b.addEventListener('mouseenter', () => audio.ui('hover'));
  });
  $('#lineage').hidden = false;
}
function closeLineage() {
  lineageOpen = false;
  $('#lineage').hidden = true;
}
function pickLineage(alt: number) {
  const ok = lineageForEvolve ? issue({ c: 'evolve', alt }) : issue({ c: 'people', alt });
  if (ok) {
    closeLineage();
    if (!lineageForEvolve) buildUnitCards();
  } else if (lineageForEvolve) closeLineage();
}
function openEvolve() {
  const p = state.players[local];
  if (p.age >= AGES.length - 1 || p.xp < AGES[p.age].xpToNext) { issue({ c: 'evolve' }); return; } // shows the hint
  openLineage(p.age + 1, true);
}
function lineageTick(t: number) {
  if (!lineageOpen) return;
  const p = state.players[local];
  if (!lineageForEvolve) {
    if (p.line[0] !== -1) { closeLineage(); buildUnitCards(); return; }
    bind('lineageTimer').style.transform = `scaleX(${Math.max(0, 1 - state.t / PEOPLE_PICK_TIME)})`;
  } else if (p.xp < AGES[p.age].xpToNext || p.age >= AGES.length - 1) { closeLineage(); return; }
  for (const c of $$<HTMLCanvasElement>('.lcard canvas')) {
    fitCanvas(c);
    drawPortrait(c, UNIT_BY_ID[c.dataset.unit!], t + c.dataset.unit!.length, { attack: !!c.closest('.lcard:hover') });
  }
}

function ritual() {
  if (issue({ c: 'ritual' })) {
    const b = $('#btn-ritual');
    b.classList.remove('pulse'); void b.offsetWidth; b.classList.add('pulse');
  }
}

function trainUnit(def: UnitDef) {
  if (issue({ c: 'train', unit: def.id })) {
    const card = $(`.ucard[data-unit="${def.id}"]`);
    card?.classList.remove('fired'); void card?.offsetWidth; card?.classList.add('fired');
  }
}

function turretAction(slot?: number) {
  const p = state.players[local];
  if (slot === undefined) {
    slot = p.turrets.findIndex((t, i) => i < p.slots && !t);
    if (slot < 0) {
      let oldest = -1;
      for (let i = 0; i < p.slots; i++) if (p.turrets[i] && p.turrets[i]!.age < p.age && (oldest < 0 || p.turrets[i]!.age < p.turrets[oldest]!.age)) oldest = i;
      slot = oldest;
    }
    if (slot < 0) {
      if (p.slots < 3) { issue({ c: 'slot' }); return; }
      toast('Toutes les tourelles sont à jour');
      audio.ui('deny');
      return;
    }
  }
  if (slot >= p.slots) { issue({ c: 'slot' }); return; }
  issue({ c: 'turret', slot });
}

// ════════════════════════════════════════════════════════════
//  Game lifecycle
// ════════════════════════════════════════════════════════════

function startAttract() {
  mode = 'menu';
  state = createGame((Math.random() * 1e9) | 0, [1.8, 1.8]);
  bots = [new Bot(0, 'normal'), new Bot(1, 'normal')];
  local = 0;
  renderer.local = 0;
  renderer.mirror = false;
  renderer.setAge(0, true);
  ended = false;
}

function beginMatch(m: Mode, role: Owner, seed: number, opts: { ranked?: boolean; foe?: string } = {}) {
  mode = m; // set before closing panels: closing the multiplayer panel in menu mode leaves the room
  closePanels();
  local = role;
  ended = false;
  paused = false;
  rematch = { me: false, them: false };
  acc = 0;
  const inc: [number, number] = m === 'solo' ? [1, DIFFICULTY[difficulty].income] : [1, 1];
  state = createGame(seed, inc);
  bots = m === 'solo' ? [new Bot(1, difficulty)] : [];
  renderer.local = role;
  renderer.mirror = role === 1;
  renderer.setAge(0, true);
  ranked = !!opts.ranked;
  foeLabel = opts.foe ?? 'Rival';
  foeSeen = { age: 0, people: 0, known: false };
  renderer.camTarget = role === 0 ? -40 : 0;
  renderer.camX = renderer.camTarget;
  $('#menu').classList.add('out');
  $('#hud').hidden = false;
  requestAnimationFrame(() => $('#hud').classList.add('on'));
  $('#end').hidden = true;
  $('#pause').hidden = true;
  bind('foeName').textContent = m === 'solo' ? `Ombre · ${DIFFICULTY[difficulty].label}` : foeLabel;
  bind('endElo').hidden = true;
  audio.init();
  audio.setDrone(0);
  buildUnitCards();
  setAccent(0);
  showAgeCard(0);
  setTimeout(() => { if (mode !== 'menu' && state.players[local].line[0] === -1) openLineage(0, false); }, 900);
}

function backToMenu() {
  if (mode === 'online') { net.send({ t: 'leave' }); net.close(); }
  $('#hud').classList.remove('on');
  $('#hud').hidden = true;
  $('#end').hidden = true;
  $('#pause').hidden = true;
  $('#menu').classList.remove('out');
  closeLineage();
  paused = false;
  ranked = false;
  audio.stopDrone();
  setAccent(0);
  startAttract();
}

function setPause(v: boolean) {
  paused = v && mode === 'solo';
  $('#pause').hidden = !v;
  audio.ui('click');
}

function showEnd(winner: Owner) {
  if (ended) return;
  ended = true;
  const win = winner === local;
  const p = state.players[local];
  const t = bind('endTitle');
  t.textContent = win ? 'Victoire' : 'Défaite';
  t.className = 'end-title ' + (win ? 'win' : 'lose');
  bind('endOver').textContent = win ? 'La lignée perdure' : 'La lignée s’éteint';
  bind('endSub').textContent = win ? 'Leur citadelle n’est plus que cendres et légendes.' : 'Tes ruines nourriront les racines d’un autre peuple.';
  bind('endStats').innerHTML = `
    <div><dt>Durée</dt><dd>${fmtTime(state.t)}</dd></div>
    <div><dt>Âge atteint</dt><dd>${AGES[p.age].numeral}</dd></div>
    <div><dt>Victimes</dt><dd>${p.kills}</dd></div>
    <div><dt>Or investi</dt><dd>${Math.round(p.spent)}</dd></div>
    <div><dt>Sanctuaires</dt><dd>${fmtTime(p.shrineT)}</dd></div>
    <div><dt>Lignée</dt><dd>${p.line.slice(0, p.age + 1).map((l, a) => AGES[a].peoples[Math.max(0, l)].name.split(' ')[0]).join(' › ')}</dd></div>`;
  bind('againLabel').textContent = mode === 'solo' ? 'Rejouer' : ranked ? 'Nouvelle partie classée' : 'Revanche';
  if (ranked) {
    const el = bind('endElo');
    el.innerHTML = '<span class="r">Calcul du classement…</span>';
    el.hidden = false;
  }
  closeLineage();
  setTimeout(() => { $('#end').hidden = false; }, 1200);
}

// ════════════════════════════════════════════════════════════
//  Networking
// ════════════════════════════════════════════════════════════

net.onMsg = (m: NetMsg) => {
  switch (m.t) {
    case 'room':
      mpStatus(`<span class="pulse"></span>Salon créé — partage ce code :<span class="code">${m.code}</span>En attente d’un rival…`);
      break;
    case 'waiting':
      if (m.ranked) {
        const w = m.wait ?? 0;
        const span = w > 90 ? 'tous niveaux' : `±${Math.round(Math.min(400, 100 + w * 10))} Elo`;
        mpStatus(`<span class="pulse"></span>Partie classée — recherche d’un rival de ton rang (${span})<br><span class="dim">${fmtTime(w)} · ${m.queue ?? 1} en file</span>`);
      } else mpStatus('<span class="pulse"></span>Recherche d’un rival dans les ténèbres…');
      break;
    case 'profile':
      profile = m.profile;
      season = m.season;
      localStorage.setItem('dc-id', m.profile.id);
      localStorage.setItem('dc-token', m.token);
      if (!$<HTMLInputElement>('#mp-name').value) $<HTMLInputElement>('#mp-name').value = m.profile.name;
      renderProfile();
      break;
    case 'leaderboard':
      season = m.season;
      renderLadder(m.top, m.me, m.players);
      break;
    case 'elo': {
      const el = bind('endElo');
      el.hidden = false;
      if (m.void) el.innerHTML = '<span class="r">Résultats contradictoires — partie non comptée</span>';
      else {
        const d = m.delta ?? 0;
        const t = tierOf(m.after ?? 0);
        el.innerHTML = `<span class="d ${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '+' : ''}${d}</span><span class="r">${m.before} → <b>${m.after}</b> Elo</span><span class="tier-badge" style="color:${t.color}">${t.name}</span>`;
      }
      break;
    }
    case 'error':
      mpStatus(m.msg);
      break;
    case 'start':
      mpStatus('');
      beginMatch('online', m.role, m.seed, {
        ranked: m.ranked,
        foe: m.foe ? `${m.foe.name}${m.ranked && m.foe.rating ? ` · ${m.foe.rating}` : ''}` : 'Rival',
      });
      break;
    case 'left':
      if (mode === 'online') {
        toast('Ton rival a quitté le duel');
        if (!ended) { state.winner = local; showEnd(local); }
      }
      break;
    case 'snap':
      if (mode === 'online') {
        state = { ...m.s, events: [] };
        lastSnap = performance.now();
        handleEvents(m.ev);
      }
      break;
    case 'rematch':
      if (ranked) break;
      rematch.them = true;
      tryRematch();
      break;
  }
};
net.onClose = () => {
  // the server counts a disconnection as a forfeit
  if (mode === 'online' && !ended) { toast('Connexion perdue'); const w = (1 - local) as Owner; state.winner = w; showEnd(w); }
};

function tryRematch() {
  if (!(rematch.me && rematch.them)) {
    if (rematch.them && !rematch.me) toast('Ton rival demande une revanche');
    return;
  }
  // both agreed: the server sends a fresh 'start'
}

let profile: PublicProfile | null = null;
let season: SeasonInfo | null = null;
let helloSent = false;

async function mpConnect(quiet = false) {
  try {
    if (!quiet) mpStatus('<span class="pulse"></span>Connexion au serveur…');
    const fresh = !net.ws;
    await net.connect();
    if (fresh || !helloSent) sendHello();
    if (!quiet) mpStatus('');
    return true;
  } catch {
    if (!quiet) mpStatus('Serveur multijoueur injoignable. Lance <b>npm run dev</b> (ou <b>npm start</b>).');
    return false;
  }
}
function sendHello() {
  helloSent = true;
  net.send({ t: 'hello', id: localStorage.getItem('dc-id'), token: localStorage.getItem('dc-token'), name: $<HTMLInputElement>('#mp-name').value || localStorage.getItem('dc-name') || '' });
}
const nameInput = $<HTMLInputElement>('#mp-name');
nameInput.value = localStorage.getItem('dc-name') ?? '';
nameInput.addEventListener('change', () => {
  localStorage.setItem('dc-name', nameInput.value.trim());
  if (net.ws) sendHello();
});

function daysLeft() { return season ? Math.max(0, Math.ceil((season.end - Date.now()) / 86400000)) : 0; }
function renderProfile() {
  if (!profile) return;
  const t = tierOf(profile.rating);
  bind('mpRank').innerHTML = profile.placement > 0
    ? `<span class="tier-badge" style="color:var(--bone-3)">Placement</span><span>${profile.placement} partie${profile.placement > 1 ? 's' : ''} avant ton rang · <b>${profile.rating}</b></span>`
    : `<span class="tier-badge" style="color:${t.color}">${t.name}</span><b>${profile.rating}</b><span>Elo${profile.rank ? ` · #${profile.rank}` : ''} · ${profile.wins}V ${profile.losses}D</span>`;
  if (season) bind('menuSeason').textContent = `${season.name} · J-${daysLeft()}`;
}
function renderLadder(top: { rank: number; name: string; rating: number; games: number; wins: number; me?: boolean }[], me: { rank: number; rating: number; games: number; wins: number; name: string } | null, players: number) {
  if (season) {
    bind('ladderSeason').innerHTML = `${season.name.replace(/(\d{4})$/, '<em>$1</em>')}`;
    bind('ladderSub').textContent = `Fin de saison dans ${daysLeft()} jours · ${players} lignée${players > 1 ? 's' : ''} classée${players > 1 ? 's' : ''} · réinitialisation douce vers 1200`;
  }
  bind('tiers').innerHTML = TIERS.map((t, i) => `<span style="color:${t.color}"><b>${t.name}</b> ${i === 0 ? `< ${TIERS[1].min}` : `${t.min}+`}</span>`).join('');
  const row = (r: { rank: number; name: string; rating: number; games: number; wins: number }, cls = '') => {
    const t = tierOf(r.rating);
    return `<li class="${cls}"><span class="rk">${r.rank ? `#${r.rank}` : '—'}</span><span class="nm">${esc(r.name)}</span><span class="tier-badge" style="color:${t.color}">${t.name}</span><span>${r.wins}V · ${r.games - r.wins}D</span><span class="rt">${r.rating}</span></li>`;
  };
  bind('ladder').innerHTML = top.length ? top.map((r) => row(r, r.me ? 'me' : '')).join('') : '<li class="empty">Personne n’a encore terminé ses parties de placement cette saison. La légende reste à écrire.</li>';
  bind('ladderMe').innerHTML = me && !top.some((r) => r.me)
    ? `<div class="row"><span class="rk">${me.rank ? `#${me.rank}` : '—'}</span><span class="nm">${esc(me.name)}</span><span class="tier-badge" style="color:${tierOf(me.rating).color}">${me.games < 10 ? 'Placement' : tierOf(me.rating).name}</span><span>${me.wins}V · ${me.games - me.wins}D</span><span class="rt">${me.rating}</span></div>`
    : '';
}
function esc(t: string) { return t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`); }

$('#mp-ranked').addEventListener('click', async () => {
  audio.ui('click');
  if (await mpConnect()) net.send({ t: 'ranked' });
});
function mpStatus(html: string) { $('#mp-status').innerHTML = html; }

$('#mp-quick').addEventListener('click', async () => { audio.ui('click'); if (await mpConnect()) net.send({ t: 'quick' }); });
$('#mp-create').addEventListener('click', async () => { audio.ui('click'); if (await mpConnect()) net.send({ t: 'create' }); });
$('#mp-join').addEventListener('click', async () => {
  audio.ui('click');
  const code = $<HTMLInputElement>('#mp-code').value.trim().toUpperCase();
  if (code.length < 5) { mpStatus('Le code fait 5 caractères.'); return; }
  if (await mpConnect()) net.send({ t: 'join', code });
});
$<HTMLInputElement>('#mp-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#mp-join').click(); });

// ════════════════════════════════════════════════════════════
//  Menu & panels
// ════════════════════════════════════════════════════════════

let openPanel: string | null = null;
let codexOpen = false;

function openPanelById(id: string) {
  audio.init();
  audio.ui('click');
  closePanels(true);
  openPanel = id;
  $(`#panel-${id}`).classList.add('on');
  $('#panel-backdrop').classList.add('on');
  if (id === 'codex') { codexOpen = true; renderCodex(codexAge); }
  if (id === 'multi') { renderProfile(); void mpConnect(true); }
  if (id === 'ladder') {
    bind('ladder').innerHTML = '<li class="empty">Les chroniqueurs consultent leurs registres…</li>';
    void mpConnect(true).then((ok) => {
      if (ok) net.send({ t: 'leaderboard' });
      else bind('ladder').innerHTML = '<li class="empty">Serveur injoignable — le classement vit sur le serveur multijoueur.</li>';
    });
  }
}
function closePanels(silent = false) {
  if (!openPanel) return;
  if (!silent) audio.ui('click');
  $$('.panel').forEach((p) => p.classList.remove('on'));
  $('#panel-backdrop').classList.remove('on');
  if (openPanel === 'multi' && mode === 'menu') { net.send({ t: 'leave' }); mpStatus(''); }
  openPanel = null;
  codexOpen = false;
}

$$('[data-panel]').forEach((b) => b.addEventListener('click', () => openPanelById(b.dataset.panel!)));
$$('[data-panel], .menu-list button, .diff, .cta, .ucard, .tool-btn').forEach((b) => b.addEventListener('mouseenter', () => audio.ui('hover')));
$$('.panel-close').forEach((b) => b.addEventListener('click', () => closePanels()));
$('#panel-backdrop').addEventListener('click', () => closePanels());
$$<HTMLButtonElement>('.diff').forEach((b) => b.addEventListener('click', () => {
  difficulty = b.dataset.diff as Difficulty;
  audio.ui('click');
  beginMatch('solo', 0, (Math.random() * 1e9) | 0);
}));

$$('.sound-toggle').forEach((b) => b.addEventListener('click', () => {
  audio.init();
  const muted = audio.toggleMute();
  document.body.classList.toggle('muted', muted);
}));
document.body.classList.toggle('muted', audio.muted);

$('#btn-pause').addEventListener('click', () => setPause(true));
$('#btn-resume').addEventListener('click', () => setPause(false));
$('#btn-quit').addEventListener('click', () => { audio.ui('click'); backToMenu(); });
$('#btn-menu').addEventListener('click', () => { audio.ui('click'); backToMenu(); });
$('#btn-again').addEventListener('click', () => {
  audio.ui('click');
  if (mode === 'solo') beginMatch('solo', 0, (Math.random() * 1e9) | 0);
  else if (ranked) {
    net.send({ t: 'leave' });
    backToMenu();
    openPanelById('multi');
    void mpConnect().then((ok) => { if (ok) net.send({ t: 'ranked' }); });
  } else {
    rematch.me = true;
    net.send({ t: 'rematch' });
    bind('againLabel').textContent = 'En attente du rival…';
    tryRematch();
  }
});

function menuTick() {
  const age = state.players[0].age;
  $$('.rail-item').forEach((el, i) => el.classList.toggle('on', i === age));
}

// Codex ------------------------------------------------------
let codexAge = 0;
const codexTabs = $('.codex-tabs');
AGES.forEach((a, i) => {
  const b = document.createElement('button');
  b.textContent = `${a.numeral} · ${a.peoples[0].name.split(' ')[0]} / ${a.peoples[1].name.split(' ')[0]}`;
  b.addEventListener('click', () => { audio.ui('click'); renderCodex(i); });
  codexTabs.appendChild(b);
});

const TAG_LABEL = { passif: 'Passif', impact: 'À l’impact', mort: 'À la mort', faiblesse: 'Faiblesse', aura: 'Aura' } as const;
function abilityList(u: UnitDef) {
  return u.abilities.map((id) => {
    const a = ABILITIES[id];
    const desc = id === 'armor' ? `${a.desc} (−${u.armor} par coup)` : a.desc;
    return `<li class="${a.tag}"><b>${a.name}</b><span class="tag mono">${TAG_LABEL[a.tag]}</span><em>${desc}</em></li>`;
  }).join('');
}

function renderCodex(age: number) {
  codexAge = age;
  const a = AGES[age];
  $('#panel-codex').style.setProperty('--accent', a.palette.accent);
  Array.from(codexTabs.children).forEach((b, i) => b.classList.toggle('on', i === age));
  $('.codex-age').innerHTML = `<span class="n">${a.numeral}</span><span class="t">${a.name}</span><span class="q">« ${a.tagline} »</span>`;
  const kindLabel = { melee: 'Mêlée', ranged: 'Distance', heavy: 'Colosse' } as const;
  const card = (u: UnitDef) => `
    <article class="codex-card" data-unit="${u.id}">
      <canvas></canvas>
      <h4>${u.name}</h4>
      <span class="role mono">${kindLabel[u.kind]}</span>
      <p>${u.desc}</p>
      <ul class="abil">${abilityList(u)}</ul>
      <dl class="mono">
        <div><dt>Or</dt><dd>${u.cost}</dd></div>
        <div><dt>Vie</dt><dd>${u.hp}</dd></div>
        <div><dt>Dégâts</dt><dd>${u.dmg}</dd></div>
        <div><dt>Portée</dt><dd>${u.range > 30 ? u.range : '—'}</dd></div>
      </dl>
    </article>`;
  $('.codex-grid').innerHTML = a.peoples.map((pp, i) => `
    <div class="codex-people"><h3>${pp.name}</h3><span class="tg">« ${pp.tagline} »</span><span class="st mono">${pp.style}</span></div>
    <div class="codex-grid-inner">${unitsOfAge(age, i).map(card).join('')}</div>`).join('');
  $$('.codex-card').forEach((c) => {
    c.addEventListener('mouseenter', () => c.classList.add('hover'));
    c.addEventListener('mouseleave', () => c.classList.remove('hover'));
  });
}

function codexTick(t: number) {
  for (const card of $$('.codex-card')) {
    const c = card.querySelector('canvas')!;
    fitCanvas(c);
    drawPortrait(c, UNIT_BY_ID[card.dataset.unit!], t, { attack: card.classList.contains('hover'), big: true });
  }
}

// ════════════════════════════════════════════════════════════
//  HUD
// ════════════════════════════════════════════════════════════

const kindShort = { melee: 'Mêlée', ranged: 'Tir', heavy: 'Colosse' } as const;

function buildUnitCards() {
  const wrap = $('#unit-cards');
  wrap.innerHTML = rosterOf(state.players[local]).map((u, i) => `
    <button class="ucard" data-unit="${u.id}" data-tip="unit">
      <span class="kind mono">${kindShort[u.kind]}</span>
      <kbd>${i + 1}</kbd>
      <canvas></canvas>
      <span class="nm">${u.name}</span>
      <span class="cost mono">${u.cost}</span>
      <span class="flash"></span>
    </button>`).join('');
  $$('.ucard').forEach((c) => {
    c.addEventListener('click', () => trainUnit(UNIT_BY_ID[c.dataset.unit!]));
    c.addEventListener('mouseenter', () => audio.ui('hover'));
    attachTip(c);
  });
}

function setAccent(age: number) {
  document.documentElement.style.setProperty('--accent', AGES[age].palette.accent);
}

let ageCardTimer = 0;
function showAgeCard(age: number) {
  const a = AGES[age];
  $('.ac-num').textContent = `Âge ${a.numeral}`;
  $('.ac-name').textContent = a.name;
  $('.ac-people').textContent = a.peoples[Math.max(0, state.players[local]?.line[age] ?? 0)].name;
  $('.ac-tag').textContent = `« ${a.tagline} »`;
  const card = $('#agecard');
  card.classList.add('on');
  clearTimeout(ageCardTimer);
  ageCardTimer = window.setTimeout(() => card.classList.remove('on'), 3200);
}

function onLocalEvolve(age: number) {
  buildUnitCards();
  setAccent(age);
  showAgeCard(age);
}

const cache: Record<string, string> = {};
function setText(name: string, v: string) {
  if (cache[name] === v) return;
  cache[name] = v;
  bind(name).textContent = v;
}
let lastGold = 0;

function hudTick(t: number) {
  const me = state.players[local];
  const foe = state.players[(1 - local) as Owner];

  setText('meAge', `${AGES[me.age].numeral} · ${AGES[me.age].peoples[peopleNow(me)].name}`);
  // fog of war: the enemy's age is only known once one of its creatures has been seen
  if (vision) {
    for (const u of state.units) {
      if (u.owner === local || isHero(u) || !inVision(vision, u.x)) continue;
      const d = UNIT_BY_ID[u.type];
      if (d.hidden) continue;
      if (!foeSeen.known || d.age >= foeSeen.age) foeSeen = { age: d.age, people: d.people ?? 0, known: true };
    }
  }
  setText('foeAge', foeSeen.known ? `${AGES[foeSeen.age].numeral} · ${AGES[foeSeen.age].peoples[foeSeen.people].name}${foeSeen.age < foe.age ? ' ?' : ''}` : 'Âge inconnu');
  bind('meHp').style.transform = `scaleX(${me.hp / me.maxHp})`;
  bind('foeHp').style.transform = `scaleX(${foe.hp / foe.maxHp})`;
  setText('meHpText', `${Math.ceil(me.hp)} / ${me.maxHp}`);
  setText('foeHpText', `${Math.ceil(foe.hp)} / ${foe.maxHp}`);
  setText('clock', fmtTime(state.t));
  const drain = duskDrain(state.t);
  setText('dusk', state.t > DUSK_T ? `Crépuscule · ${(drain * 100).toFixed(2)} %/s par sanctuaire` : state.t > DUSK_T - 60 ? `Crépuscule dans ${Math.ceil(DUSK_T - state.t)} s` : '');

  const gold = Math.floor(me.gold);
  setText('gold', String(gold));
  if (gold > lastGold + 10) { const g = $('.gold'); g.classList.remove('bump'); void g.offsetWidth; g.classList.add('bump'); }
  lastGold = gold;

  const maxAge = me.age >= AGES.length - 1;
  const need = AGES[me.age].xpToNext;
  const prev = me.age > 0 ? AGES[me.age - 1].xpToNext : 0;
  const xpK = maxAge ? 1 : Math.min(1, (me.xp - prev) / (need - prev));
  bind('xpBar').style.transform = `scaleX(${Math.max(0, xpK)})`;
  setText('xpText', maxAge ? `${Math.floor(me.xp)} · ultime` : `${Math.floor(me.xp)} / ${need}`);

  // queue
  const qDef = me.queue.length ? UNIT_BY_ID[me.queue[0]] : null;
  bind('queueBar').style.transform = `scaleX(${qDef ? Math.min(1, me.trainT / qDef.train) : 0})`;
  const dots = Array.from({ length: QUEUE_MAX }, (_, i) => `<i class="${i < me.queue.length ? 'on' : ''}"></i>`).join('');
  if (cache.qd !== dots) { cache.qd = dots; bind('queueDots').innerHTML = dots; }

  // unit cards
  for (const c of $$('.ucard')) {
    const def = UNIT_BY_ID[c.dataset.unit!];
    if (!def) continue;
    c.classList.toggle('poor', me.gold < def.cost);
    const cv = c.querySelector('canvas')!;
    fitCanvas(cv);
    drawPortrait(cv, def, t + def.cost * 0.01, { attack: c.matches(':hover') });
  }

  // turret
  const tDef = AGES[me.age].turret;
  setText('turretCost', `${tDef.cost}`);
  const tb = $('#btn-turret');
  tb.classList.toggle('poor', me.gold < tDef.cost);
  const tc = tb.querySelector('canvas')!;
  fitCanvas(tc);
  drawTurretIcon(tc, me.age, t);
  const pips = [0, 1, 2].map((i) => {
    if (i >= me.slots) return `<button class="locked" data-slot="${i}" title="Débloquer : ${SLOT_COSTS[i]} or">${i === me.slots ? '+' : '·'}</button>`;
    const tr = me.turrets[i];
    if (!tr) return `<button data-slot="${i}" title="Emplacement libre">○</button>`;
    return `<button class="built ${tr.age < me.age ? 'old' : ''}" data-slot="${i}" title="${AGES[tr.age].turret.name} — clic droit pour vendre">${AGES[tr.age].numeral}</button>`;
  }).join('');
  if (cache.pips !== pips) {
    cache.pips = pips;
    const wrap = $('#slot-pips');
    wrap.innerHTML = pips;
    wrap.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
      const i = +b.dataset.slot!;
      b.addEventListener('click', () => turretAction(i));
      b.addEventListener('contextmenu', (e) => { e.preventDefault(); if (state.players[local].turrets[i]) issue({ c: 'sell', slot: i }); });
    });
  }

  // special
  const sp = $('#btn-special');
  const spK = 1 - me.specialCd / SPECIAL_COOLDOWN;
  (sp.querySelector('.prog') as SVGCircleElement).style.strokeDashoffset = String(113.1 * (1 - spK));
  sp.classList.toggle('ready', me.specialCd <= 0);
  setText('specialText', me.specialCd <= 0 ? 'Prêt' : `${Math.ceil(me.specialCd)} s`);

  // evolve
  const ev = $('#btn-evolve');
  (ev.querySelector('.prog') as SVGCircleElement).style.strokeDashoffset = String(113.1 * (1 - Math.max(0, xpK)));
  ev.classList.toggle('ready', !maxAge && me.xp >= need);
  setText('nextNumeral', maxAge ? '✦' : AGES[me.age + 1].numeral);
  setText('evolveText', maxAge ? 'Ultime' : me.xp >= need ? 'Évoluer' : `${Math.round(xpK * 100)} %`);

  // ritual
  const rMax = me.ritual >= RITUAL_MAX;
  setText('ritualLvl', `Niv. ${me.ritual}`);
  setText('ritualCost', rMax ? 'Apogée' : `${ritualCost(me.ritual)}`);
  $('#btn-ritual').classList.toggle('poor', !rMax && me.gold < ritualCost(me.ritual));

  // hero, spells, stances
  const hero = state.units.find((u) => u.owner === local && isHero(u));
  const hc = $('.hero-card');
  hc.classList.toggle('dead', !hero);
  bind('heroHp').style.transform = `scaleX(${hero ? hero.hp / hero.mhp : 0})`;
  setText('heroState', hero
    ? (me.heroTarget >= 0 ? 'Ordre reçu · H pour rappeler' : `Suit l’armée · ${STANCES[me.stance].name}`)
    : `Renaît dans ${Math.ceil(me.heroCd)} s`);
  const hcv = hc.querySelector('canvas')!;
  fitCanvas(hcv);
  drawPortrait(hcv, HERO, t, { attack: !!hero && hero.state === 1 });
  for (const n of [0, 1]) {
    const b = $(`#spell-${n}`);
    const cd = me.spellCd[n];
    (b.querySelector('.prog') as SVGCircleElement).style.strokeDashoffset = String(113.1 * (cd / HERO_SPELLS[n].cd));
    b.classList.toggle('ready', !!hero && cd <= 0);
    b.classList.toggle('off', !hero);
  }
  $$('.stances button').forEach((b) => b.classList.toggle('on', +b.dataset.stance! === me.stance));

  lineageTick(t);
  drawMinimap();
  updateTip();
}

$$<HTMLButtonElement>('.stances button').forEach((b) => b.addEventListener('click', () => setStance(+b.dataset.stance! as Stance)));
$('#spell-0').addEventListener('click', () => castSpell(0));
$('#spell-1').addEventListener('click', () => castSpell(1));

$('#btn-special').addEventListener('click', () => issue({ c: 'special' }));
$('#btn-evolve').addEventListener('click', () => openEvolve());
$('#btn-turret').addEventListener('click', () => turretAction());
$('#btn-ritual').addEventListener('click', () => ritual());

// Minimap
const mm = $<HTMLCanvasElement>('#minimap');
function drawMinimap() {
  const dpr = fitCanvas(mm);
  const ctx = mm.getContext('2d')!;
  const W = mm.width, H = mm.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(236,229,214,0.12)';
  ctx.fillRect(0, H / 2, W, 1 * dpr);
  const toX = (x: number) => (renderer.vx(x) / WORLD_W) * W;
  // view window
  const vx0 = (renderer.camX / WORLD_W) * W, vw = (renderer.viewW / WORLD_W) * W;
  ctx.strokeStyle = 'rgba(236,229,214,0.35)';
  ctx.lineWidth = dpr;
  ctx.strokeRect(vx0, 1, vw, H - 2);
  // fog
  if (vision) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    let cur = 0;
    for (const [a, b] of [...vision, [WORLD_W + 1, WORLD_W + 1] as [number, number]]) {
      if (a > cur) { const x0 = toX(cur), x1 = toX(Math.min(a, WORLD_W)); ctx.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), H); }
      cur = Math.max(cur, b);
    }
  }
  // sanctuaries
  state.shrines?.forEach((sh) => {
    ctx.fillStyle = sh.owner === -1 ? 'rgba(236,229,214,0.5)' : sh.owner === local ? '#ffc46b' : '#86dcff';
    const x = toX(sh.x), r = 3.5 * dpr;
    ctx.beginPath(); ctx.moveTo(x, H / 2 - r); ctx.lineTo(x + r, H / 2); ctx.lineTo(x, H / 2 + r); ctx.lineTo(x - r, H / 2); ctx.fill();
  });
  for (const u of state.units) {
    if (u.owner !== local && vision && !inVision(vision, u.x)) continue;
    const def = UNIT_BY_ID[u.type];
    ctx.fillStyle = u.owner === local ? '#ffc46b' : '#86dcff';
    const r = (isHero(u) ? 4 : def.kind === 'heavy' ? 3 : 2) * dpr;
    ctx.fillRect(toX(u.x) - r / 2, H / 2 - r / 2 - (isHero(u) ? 3 * dpr : 0), r, r);
  }
  for (const o of [0, 1] as Owner[]) {
    ctx.fillStyle = o === local ? '#ffc46b' : '#86dcff';
    const x = toX(o === 0 ? 60 : WORLD_W - 60);
    ctx.fillRect(x - 2 * dpr, 2 * dpr, 4 * dpr, H - 4 * dpr);
  }
}
mm.addEventListener('pointerdown', (e) => {
  const r = mm.getBoundingClientRect();
  renderer.camTarget = ((e.clientX - r.left) / r.width) * WORLD_W - renderer.viewW / 2;
  userCamUntil = performance.now() + 5000;
});

// Tooltip
let tipTarget: HTMLElement | null = null;
const tip = $('#tooltip');
function attachTip(el: HTMLElement) {
  el.addEventListener('mouseenter', () => { tipTarget = el; tip.dataset.key = ''; updateTip(); });
  el.addEventListener('mouseleave', () => { if (tipTarget === el) { tipTarget = null; tip.classList.remove('on'); } });
}
$$<HTMLElement>('[data-tip]').forEach(attachTip);

function updateTip() {
  if (!tipTarget || !document.body.contains(tipTarget)) { tip.classList.remove('on'); return; }
  const me = state.players[local];
  const kind = tipTarget.dataset.tip;
  let html = '';
  if (kind === 'unit') {
    const u = UNIT_BY_ID[tipTarget.dataset.unit!];
    html = `<h5>${u.name}</h5><span class="k mono">${kindShort[u.kind]} · ${u.cost} or · ${AGES[u.age].peoples[u.people ?? 0].name}</span><p>${u.desc}</p>
      <dl><dt>Vie</dt><dd>${u.hp}</dd><dt>Dégâts</dt><dd>${u.dmg}</dd><dt>Cadence</dt><dd>${u.rate}s</dd><dt>Portée</dt><dd>${u.range > 30 ? u.range : 'contact'}</dd><dt>Formation</dt><dd>${u.train}s</dd><dt>Vitesse</dt><dd>${u.speed}</dd>${u.armor ? `<dt>Armure</dt><dd>${u.armor}</dd>` : ''}</dl><ul class="abil">${abilityList(u)}</ul>`;
  } else if (kind === 'turret') {
    const t = AGES[me.age].turret;
    html = `<h5>${t.name}</h5><span class="k mono">Tourelle · ${t.cost} or</span><p>Se dresse sur une corniche de ta base. Remplace une tourelle d’un âge passé (remboursée à moitié).</p>
      <dl><dt>Dégâts</dt><dd>${t.dmg}</dd><dt>Cadence</dt><dd>${t.rate}s</dd><dt>Portée</dt><dd>${t.range}</dd><dt>Emplacements</dt><dd>${me.slots}/3</dd>${me.slots < 3 ? `<dt>Suivant</dt><dd>${SLOT_COSTS[me.slots]} or</dd>` : ''}</dl>`;
  } else if (kind === 'special') {
    const s = AGES[me.age].special;
    html = `<h5>${s.name}</h5><span class="k mono">Pouvoir d’âge · ${SPECIAL_COOLDOWN}s</span><p>${s.desc}</p><dl><dt>Dégâts</dt><dd>${s.dmg} × ${s.count}</dd><dt>Rayon</dt><dd>${s.radius}</dd></dl>`;
  } else if (kind === 'ritual') {
    const pct = Math.round(me.ritual * RITUAL_BONUS * 100);
    html = `<h5>Rituel de lignée</h5><span class="k mono">Niveau ${me.ritual} / ${RITUAL_MAX}</span><p>Le sang des ancêtres coule dans chaque nouveau-né. Les créatures recrutées ensuite gagnent en vie et en dégâts.</p>
      <dl><dt>Bonus actuel</dt><dd>+${pct} %</dd><dt>Prochain</dt><dd>+${pct + Math.round(RITUAL_BONUS * 100)} %</dd>${me.ritual < RITUAL_MAX ? `<dt>Coût</dt><dd>${ritualCost(me.ritual)} or</dd>` : ''}</dl>`;
  } else if (kind === 'evolve') {
    if (me.age >= AGES.length - 1) html = `<h5>Âge ultime</h5><span class="k mono">Mythe</span><p>Ta lignée est devenue légende. Il ne reste qu’à l’écrire dans le sang de l’autre.</p>`;
    else {
      const n = AGES[me.age + 1];
      html = `<h5>${n.name}</h5><span class="k mono">Âge ${n.numeral} · ${n.peoples[0].name} ou ${n.peoples[1].name}</span><p>« ${n.tagline} » Tu choisiras ton peuple au moment d’évoluer.</p><dl><dt>XP requise</dt><dd>${AGES[me.age].xpToNext}</dd><dt>Base</dt><dd>${n.baseHp} PV</dd></dl>`;
    }
  } else if (kind === 'hero') {
    const k = heroScale(me.age);
    html = `<h5>${HERO.name}</h5><span class="k mono">Héros · grandit à chaque âge</span><p>${HERO.desc} Clic droit sur le champ de bataille pour l’envoyer quelque part ; H pour qu’il rejoigne l’armée.</p>
      <dl><dt>Vie</dt><dd>${Math.round(HERO.hp * k)}</dd><dt>Dégâts</dt><dd>${Math.round(HERO.dmg * k)}</dd><dt>Renaissance</dt><dd>${HERO_RESPAWN}s</dd><dt>Vision</dt><dd>étendue</dd></dl>`;
  } else if (kind === 'spell0' || kind === 'spell1') {
    const sp = HERO_SPELLS[kind === 'spell0' ? 0 : 1];
    html = `<h5>${sp.name}</h5><span class="k mono">Sort de l’héritier · ${sp.cd}s · ${sp.key}</span><p>${sp.desc}</p>`;
  } else if (kind?.startsWith('stance')) {
    const st = STANCES[+kind.slice(6)];
    html = `<h5>${st.name}</h5><span class="k mono">Posture · ${st.key}</span><p>${st.desc}</p>`;
  }
  const key = html;
  if (tip.dataset.key !== key) { tip.innerHTML = html; tip.dataset.key = key; }
  const r = tipTarget.getBoundingClientRect();
  const tw = 300;
  tip.style.left = `${Math.max(12, Math.min(innerWidth - tw - 12, r.left + r.width / 2 - tw / 2))}px`;
  tip.style.top = `${r.top - tip.offsetHeight - 14}px`;
  tip.classList.add('on');
}

// Toast
let toastTimer = 0;
function toast(msg: string) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove('on'), 1800);
}

function fmtTime(s: number) {
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

// ════════════════════════════════════════════════════════════
//  Boot
// ════════════════════════════════════════════════════════════

startAttract();
// warm up the attract battle so the menu opens on action
for (let i = 0; i < 30 * 14; i++) { for (const b of bots) b.update(state, DT); step(state); state.events = []; }
renderer.camTarget = renderer.camX = (frontLine(state, 0) + frontLine(state, 1)) / 2 - renderer.viewW / 2;
requestAnimationFrame(frame);

if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).__dc = { get state() { return state; }, renderer, applyCommand, flushEvents };
}

const ready = () => {
  $('#loader').classList.add('gone');
  setTimeout(() => document.body.classList.add('ready'), 300);
};
Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1800))]).then(() => setTimeout(ready, 500));
window.addEventListener('pointerdown', () => audio.init(), { once: true });
