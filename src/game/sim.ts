import {
  AbilityId, AGES, BASE_FRONT, duskBase, duskDrain, FIRE, HERO, HERO_RESPAWN, HERO_SPELLS, heroScale, MAGIC, PASSIVE_INCOME, PEOPLE_PICK_TIME,
  ProjKind, QUEUE_MAX, RITUAL_BONUS, RITUAL_MAX, SHRINE_CAPTURE, SHRINE_GOLD, SHRINE_RADIUS, SHRINE_XP, SHRINES,
  SLOT_COSTS, SPECIAL_COOLDOWN, Stance, START_GOLD, ritualCost, UNIT_BY_ID, UnitDef, VISION, WORLD_W, killGold, killXp,
  unitsOfAge,
} from './data';

export type Owner = 0 | 1;

export interface PlayerState {
  gold: number;
  xp: number;
  age: number;
  line: number[];   // chosen people per age (-1 = not chosen yet)
  hp: number;
  maxHp: number;
  queue: string[];
  trainT: number;
  slots: number;
  turrets: ({ age: number; cd: number } | null)[];
  specialCd: number;
  incomeMul: number;
  kills: number;
  spent: number;
  ritual: number;
  stance: Stance;
  holdX: number;
  heroCd: number;       // respawn timer
  heroTarget: number;   // world x the hero walks to; -1 = follow the stance
  spellCd: [number, number];
  shrineT: number;      // seconds of shrine ownership (stats)
}

export interface Unit {
  id: number;
  owner: Owner;
  type: string;
  x: number;
  hp: number;
  mhp: number;
  pw: number;
  cd: number;
  state: 0 | 1 | 2 | 3; // 0 walk, 1 attack, 2 idle/disabled, 3 retreating
  atkT: number;
  slow: number; root: number; stun: number; stone: number;
  dot: number; dotT: number; dk: 0 | 1; noReg: number;
  weak: number; vuln: number; flee: number; toad: number; sund: number;
  buff: number; buffK: number;
  used: 0 | 1; lastT: number; ch: 0 | 1; rc: number; kc: number;
}

export interface Projectile {
  id: number;
  owner: Owner;
  kind: ProjKind;
  x0: number; y0: number;
  tx: number; ty: number;
  t: number; dur: number;
  arc: number;
  dmg: number;
  splash: number;
  target: number; // unit id, -1 base, -2 ground (special)
  fromSky?: boolean;
  src?: string;
  srcId?: number;
}

export interface Zone { x: number; r: number; t: number; kind: 'fire' | 'clay'; owner: Owner; dps: number }
export interface Shrine { x: number; owner: Owner | -1; cap: number } // cap ∈ [-1, 1]: -1 → P0, +1 → P1
export interface SpecialRun { owner: Owner; age: number; left: number; timer: number; dropped: number }

export type StatusFx =
  | 'miss' | 'stone' | 'revive' | 'raise' | 'devour' | 'root' | 'stun' | 'pierce' | 'silver' | 'steal' | 'crit'
  | 'ronde' | 'panic' | 'toad' | 'curse' | 'sunder' | 'rally' | 'gore';

export type GameEvent =
  | { k: 'hit'; x: number; y: number; o: Owner; big?: boolean }
  | { k: 'death'; x: number; type: string; o: Owner }
  | { k: 'spawn'; x: number; o: Owner; type: string }
  | { k: 'shoot'; o: Owner; p: ProjKind; x: number }
  | { k: 'boom'; x: number; r: number; p: ProjKind; o: Owner }
  | { k: 'evolve'; o: Owner; age: number; people: number }
  | { k: 'people'; o: Owner; age: number; people: number }
  | { k: 'special'; o: Owner; age: number }
  | { k: 'baseHit'; o: Owner; dmg: number }
  | { k: 'swing'; x: number; o: Owner; type: string }
  | { k: 'ritual'; o: Owner; lvl: number }
  | { k: 'fx'; x: number; y: number; o: Owner; s: StatusFx }
  | { k: 'shrine'; i: number; o: Owner | -1 }
  | { k: 'stance'; o: Owner; s: Stance }
  | { k: 'spell'; o: Owner; n: number; x: number }
  | { k: 'end'; winner: Owner };

export interface GameState {
  t: number;
  nextId: number;
  players: [PlayerState, PlayerState];
  units: Unit[];
  projs: Projectile[];
  zones: Zone[];
  shrines: Shrine[];
  specials: SpecialRun[];
  events: GameEvent[];
  winner: Owner | -1;
  rng: number;
}

export type Command =
  | { c: 'train'; unit: string }
  | { c: 'turret'; slot: number }
  | { c: 'sell'; slot: number }
  | { c: 'slot' }
  | { c: 'evolve'; alt?: number }
  | { c: 'people'; alt: number }
  | { c: 'special' }
  | { c: 'ritual' }
  | { c: 'stance'; s: Stance }
  | { c: 'hero'; x: number }
  | { c: 'spell'; n: number }
  | { c: 'cancel' };

export const DT = 1 / 30;
export const dirOf = (o: Owner) => (o === 0 ? 1 : -1);
export const baseX = (o: Owner) => (o === 0 ? 70 : WORLD_W - 70);
export const spawnX = (o: Owner) => (o === 0 ? BASE_FRONT[0] - 30 : BASE_FRONT[1] + 30);
export const rallyX = (o: Owner) => BASE_FRONT[o] + dirOf(o) * 70;
export const turretPos = (o: Owner, slot: number): [number, number] => {
  const bx = baseX(o) + dirOf(o) * (40 - slot * 18);
  return [bx, 92 + slot * 54]; // keep in sync with TURRET_Y0/DY in creatures.ts
};

export const has = (def: UnitDef, a: AbilityId) => def.abilities.includes(a);
export const isHero = (u: Unit) => u.type === 'hero';
export const peopleNow = (p: PlayerState) => Math.max(0, p.line[p.age] ?? 0);
export const rosterOf = (p: PlayerState) => unitsOfAge(p.age, peopleNow(p));

function newPlayer(incomeMul = 1): PlayerState {
  return {
    gold: START_GOLD, xp: 0, age: 0, line: [-1, -1, -1, -1, -1], hp: AGES[0].baseHp, maxHp: AGES[0].baseHp,
    queue: [], trainT: 0, slots: 1, turrets: [null, null, null], specialCd: 20,
    incomeMul, kills: 0, spent: 0, ritual: 0,
    stance: 0, holdX: 0, heroCd: 3, heroTarget: -1, spellCd: [8, 8], shrineT: 0,
  };
}

export function createGame(seed = 1, incomeMul: [number, number] = [1, 1]): GameState {
  return {
    t: 0, nextId: 1,
    players: [newPlayer(incomeMul[0]), newPlayer(incomeMul[1])],
    units: [], projs: [], zones: [], specials: [], events: [], winner: -1,
    shrines: SHRINES.map((x) => ({ x, owner: -1 as const, cap: 0 })),
    rng: (seed >>> 0) || 1,
  };
}

function rand(s: GameState) {
  let x = s.rng;
  x ^= x << 13; x >>>= 0;
  x ^= x >>> 17;
  x ^= x << 5; x >>>= 0;
  s.rng = x;
  return x / 4294967296;
}

function makeUnit(s: GameState, o: Owner, type: string, x: number, pw: number): Unit {
  const def = UNIT_BY_ID[type];
  return {
    id: s.nextId++, owner: o, type, x, hp: def.hp * pw, mhp: def.hp * pw, pw, cd: 0.3, state: 0, atkT: 9,
    slow: 0, root: 0, stun: 0, stone: 0, dot: 0, dotT: 0, dk: 0, noReg: 0,
    weak: 0, vuln: 0, flee: 0, toad: 0, sund: 0, buff: 0, buffK: 0,
    used: 0, lastT: -1, ch: 1, rc: 0, kc: 0,
  };
}

export const unitHeight = (def: UnitDef) =>
  def.rig === 'dragon' ? 70 : def.rig === 'wisp' ? 40 : def.rig === 'centaur' ? 64 : def.rig.h;
const fxY = (u: Unit) => unitHeight(UNIT_BY_ID[u.type]) + 22;
const heroPw = (p: PlayerState) => heroScale(p.age) * (1 + p.ritual * RITUAL_BONUS);

/** Most advanced own troop (the hero is not counted). */
export function frontLine(s: GameState, o: Owner): number {
  const dir = dirOf(o);
  let best = BASE_FRONT[o];
  for (const u of s.units) if (u.owner === o && !isHero(u) && (u.x - best) * dir > 0) best = u.x;
  return best;
}

// ─── Vision (fog of war) ───────────────────────────────────

/** Visible world intervals for a player, merged and sorted. */
export function visionOf(s: GameState, o: Owner): [number, number][] {
  const iv: [number, number][] = [];
  const b = BASE_FRONT[o];
  iv.push(o === 0 ? [-200, b + VISION.base] : [b - VISION.base, WORLD_W + 200]);
  for (const u of s.units) {
    if (u.owner !== o) continue;
    const r = isHero(u) ? VISION.hero : VISION.unit;
    iv.push([u.x - r, u.x + r]);
  }
  for (const sh of s.shrines) if (sh.owner === o) iv.push([sh.x - VISION.shrine, sh.x + VISION.shrine]);
  iv.sort((a, c) => a[0] - c[0]);
  const out: [number, number][] = [];
  for (const [a, c] of iv) {
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], c);
    else out.push([a, c]);
  }
  return out;
}
export const inVision = (iv: [number, number][], x: number, pad = 0) => iv.some(([a, b]) => x >= a - pad && x <= b + pad);

/** Random point of the battlefield ahead of o's base that o can see, padded so a stray drop's splash stays in sight. */
function randomVisibleX(s: GameState, iv: [number, number][], o: Owner, pad: number): number {
  const near = BASE_FRONT[o] + dirOf(o) * 200, far = BASE_FRONT[o] + dirOf(o) * (WORLD_W - 500);
  const lo = Math.min(near, far), hi = Math.max(near, far);
  const parts: [number, number][] = [];
  let total = 0;
  for (const [a, b] of iv) {
    const l = Math.max(a + pad, lo), r = Math.min(b - pad, hi);
    if (r > l) { parts.push([l, r]); total += r - l; }
  }
  if (!total) return near;
  let k = rand(s) * total;
  for (const [l, r] of parts) {
    if (k <= r - l) return l + k;
    k -= r - l;
  }
  return parts[parts.length - 1][1];
}

// ─── Commands ───────────────────────────────────────────────

export function canAfford(p: PlayerState, cost: number) { return p.gold >= cost; }

export function applyCommand(s: GameState, o: Owner, cmd: Command): boolean {
  if (s.winner !== -1) return false;
  const p = s.players[o];
  switch (cmd.c) {
    case 'people': {
      if (p.line[p.age] !== -1 || (cmd.alt !== 0 && cmd.alt !== 1)) return false;
      p.line[p.age] = cmd.alt;
      s.events.push({ k: 'people', o, age: p.age, people: cmd.alt });
      return true;
    }
    case 'train': {
      const def = UNIT_BY_ID[cmd.unit];
      if (!def || def.hidden || def.age !== p.age || p.queue.length >= QUEUE_MAX || p.gold < def.cost) return false;
      const ppl = def.people ?? 0;
      if (p.line[p.age] === -1) { p.line[p.age] = ppl; s.events.push({ k: 'people', o, age: p.age, people: ppl }); }
      if (p.line[p.age] !== ppl) return false;
      p.gold -= def.cost; p.spent += def.cost;
      p.queue.push(def.id);
      return true;
    }
    case 'cancel': {
      if (!p.queue.length) return false;
      const id = p.queue.pop()!;
      p.gold += UNIT_BY_ID[id].cost;
      if (!p.queue.length) p.trainT = 0;
      return true;
    }
    case 'turret': {
      const slot = cmd.slot;
      if (slot < 0 || slot >= p.slots) return false;
      const cur = p.turrets[slot];
      if (cur && cur.age >= p.age) return false;
      const cost = AGES[p.age].turret.cost;
      if (p.gold < cost) return false;
      if (cur) p.gold += Math.floor(AGES[cur.age].turret.cost * 0.5);
      p.gold -= cost; p.spent += cost;
      p.turrets[slot] = { age: p.age, cd: 0.5 };
      return true;
    }
    case 'sell': {
      const cur = p.turrets[cmd.slot];
      if (!cur) return false;
      p.gold += Math.floor(AGES[cur.age].turret.cost * 0.5);
      p.turrets[cmd.slot] = null;
      return true;
    }
    case 'slot': {
      if (p.slots >= 3) return false;
      const cost = SLOT_COSTS[p.slots];
      if (p.gold < cost) return false;
      p.gold -= cost; p.slots++;
      return true;
    }
    case 'evolve': {
      if (p.age >= AGES.length - 1 || p.xp < AGES[p.age].xpToNext) return false;
      if (p.line[p.age] === -1) p.line[p.age] = 0;
      p.age++;
      const alt = cmd.alt === 1 ? 1 : 0;
      p.line[p.age] = alt;
      for (const id of p.queue) p.gold += UNIT_BY_ID[id].cost;
      p.queue = []; p.trainT = 0;
      const ratio = p.hp / p.maxHp;
      p.maxHp = AGES[p.age].baseHp;
      p.hp = Math.min(p.maxHp, Math.round(p.maxHp * Math.min(1, ratio + 0.25)));
      p.specialCd = Math.min(p.specialCd, 8);
      const h = s.units.find((u) => u.owner === o && isHero(u));
      if (h) { const r = h.hp / h.mhp; h.pw = heroPw(p); h.mhp = HERO.hp * h.pw; h.hp = h.mhp * Math.min(1, r + 0.3); }
      s.events.push({ k: 'evolve', o, age: p.age, people: alt });
      return true;
    }
    case 'ritual': {
      if (p.ritual >= RITUAL_MAX) return false;
      const cost = ritualCost(p.ritual);
      if (p.gold < cost) return false;
      p.gold -= cost; p.spent += cost;
      p.ritual++;
      s.events.push({ k: 'ritual', o, lvl: p.ritual });
      return true;
    }
    case 'special': {
      if (p.specialCd > 0) return false;
      p.specialCd = SPECIAL_COOLDOWN;
      s.specials.push({ owner: o, age: p.age, left: AGES[p.age].special.count, timer: 0.4, dropped: 0 });
      s.events.push({ k: 'special', o, age: p.age });
      return true;
    }
    case 'stance': {
      if (cmd.s !== 0 && cmd.s !== 1 && cmd.s !== 2) return false;
      p.stance = cmd.s;
      p.heroTarget = -1;
      if (cmd.s === 1) {
        const f = frontLine(s, o);
        p.holdX = o === 0 ? Math.max(BASE_FRONT[0] + 200, f) : Math.min(BASE_FRONT[1] - 200, f);
      }
      s.events.push({ k: 'stance', o, s: cmd.s });
      return true;
    }
    case 'hero': {
      if (typeof cmd.x !== 'number' || !isFinite(cmd.x)) return false;
      p.heroTarget = cmd.x < 0 ? -1 : Math.max(BASE_FRONT[0] - 40, Math.min(BASE_FRONT[1] + 40, cmd.x));
      return true;
    }
    case 'spell': {
      const n = cmd.n === 1 ? 1 : 0;
      const h = s.units.find((u) => u.owner === o && isHero(u) && u.hp > 0);
      if (!h || p.spellCd[n] > 0 || h.stun > 0 || h.toad > 0) return false;
      p.spellCd[n] = HERO_SPELLS[n].cd;
      if (n === 0) {
        for (const a of s.units) {
          if (a.owner !== o || a.hp <= 0 || Math.abs(a.x - h.x) > 260) continue;
          a.hp = Math.min(a.mhp, a.hp + a.mhp * 0.2);
          a.buff = 6; a.buffK = Math.max(a.buffK, 0.35);
        }
        s.events.push({ k: 'fx', x: h.x, y: fxY(h), o, s: 'rally' });
      } else {
        const dmg = HERO.dmg * h.pw * 4;
        for (const e of [...s.units]) {
          if (e.owner === o || e.hp <= 0 || Math.abs(e.x - h.x) > 130) continue;
          if (canBeDisabled(UNIT_BY_ID[e.type], true)) e.stun = Math.max(e.stun, 1.5);
          hitUnit(s, e, { dmg, from: o, kind: 'melee', src: h, srcType: 'hero', secondary: true });
        }
        s.events.push({ k: 'boom', x: h.x, r: 130, p: 'rune', o });
      }
      s.events.push({ k: 'spell', o, n, x: h.x });
      return true;
    }
  }
  return false;
}

// ─── Damage pipeline ────────────────────────────────────────

interface Hit {
  dmg: number;
  from: Owner;
  kind: ProjKind | 'melee' | 'sulfur';
  src?: Unit;
  srcType?: string;
  noArmor?: boolean;
  secondary?: boolean; // splash / pierce / volley: limited procs
}

/** hard = stun-like effects; soft = slows & roots. Heroes resist hard control. */
function canBeDisabled(def: UnitDef, hard: boolean) {
  if (has(def, 'unstoppable')) return false;
  if (has(def, 'hero')) return !hard;
  if (!hard && has(def, 'stubborn')) return false;
  return true;
}

function nearAlliedShrine(s: GameState, u: Unit) {
  return s.shrines.some((sh) => sh.owner === u.owner && Math.abs(sh.x - u.x) < 170);
}

function hitUnit(s: GameState, t: Unit, h: Hit): number {
  if (t.hp <= 0) return 0;
  const tdef = UNIT_BY_ID[t.type];
  if (t.stone > 0) return 0;
  const physical = !MAGIC.has(h.kind);
  const sdef = h.srcType ? UNIT_BY_ID[h.srcType] : undefined;

  if (!h.secondary) {
    const evade = has(tdef, 'illusion') ? 0.25
      : !physical ? 0
      : has(tdef, 'ethereal') ? 0.4 : has(tdef, 'dodge') ? 0.3 : has(tdef, 'elusive') ? 0.2 : 0;
    if (evade && rand(s) < evade) {
      s.events.push({ k: 'fx', x: t.x, y: fxY(t), o: t.owner, s: 'miss' });
      return 0;
    }
  }

  let dmg = h.dmg;
  if (h.src && !has(UNIT_BY_ID[h.src.type], 'unstoppable')) {
    for (const d of s.units) {
      if (d.owner !== h.src.owner && d.hp > 0 && Math.abs(d.x - h.src.x) < 150 && has(UNIT_BY_ID[d.type], 'fear')) { dmg *= 0.75; break; }
    }
  }
  if (t.vuln > 0) dmg *= 1.3;
  if (h.kind !== 'melee' && h.kind !== 'sulfur' && has(tdef, 'shield')) dmg *= 0.55;
  if (sdef && has(sdef, 'hunter') && tdef.kind === 'ranged') dmg *= 2.5;
  if (sdef && has(sdef, 'silver') && has(tdef, 'silverBane')) {
    dmg *= 2.5;
    if (!h.secondary) s.events.push({ k: 'fx', x: t.x, y: fxY(t), o: t.owner, s: 'silver' });
  }
  if (FIRE.has(h.kind)) {
    if (has(tdef, 'bark')) dmg *= 1.6;
    if (has(tdef, 'regen')) t.noReg = Math.max(t.noReg, 4);
  }
  if (tdef.armor && !h.noArmor) {
    let armor = tdef.armor * t.pw;
    if (has(tdef, 'standingStone') && nearAlliedShrine(s, t)) armor *= 2;
    if (t.sund > 0) armor *= 0.5;
    dmg = Math.max(dmg * 0.3, dmg - armor);
  }

  t.hp -= dmg;

  if (has(tdef, 'sunstone') && !t.used && t.hp < t.mhp * 0.3) {
    t.hp = Math.max(t.hp, 1);
    t.stone = 3;
    t.used = 1;
    s.events.push({ k: 'fx', x: t.x, y: fxY(t), o: t.owner, s: 'stone' });
  }

  if (sdef) {
    const src = h.src && h.src.hp > 0 ? h.src : undefined;
    if (has(sdef, 'lifesteal') && src) src.hp = Math.min(src.mhp, src.hp + dmg * 0.4);
    if (has(sdef, 'roots') && canBeDisabled(tdef, false)) t.root = Math.max(t.root, 1.2);
    if (has(sdef, 'mend') && src) {
      let best: Unit | null = null;
      for (const a of s.units) if (a.owner === src.owner && a.hp > 0 && a.hp < a.mhp && Math.abs(a.x - src.x) < 220 && (!best || a.hp / a.mhp < best.hp / best.mhp)) best = a;
      if (best) best.hp = Math.min(best.mhp, best.hp + dmg * 0.3);
    }
    if (!h.secondary) {
      const fx = (k: StatusFx) => s.events.push({ k: 'fx', x: t.x, y: fxY(t), o: t.owner, s: k });
      if (has(sdef, 'pickpocket')) {
        const victim = s.players[t.owner];
        const amt = Math.min(3, victim.gold);
        victim.gold -= amt;
        s.players[h.from].gold += amt;
      }
      if (has(sdef, 'slowShot') && canBeDisabled(tdef, false)) t.slow = Math.max(t.slow, 1.5);
      if (has(sdef, 'elfshot')) { t.dot = Math.max(t.dot, (dmg * 0.5) / 4); t.dotT = 4; t.dk = 0; }
      if (has(sdef, 'bleed')) { t.dot = Math.max(t.dot, (dmg * 0.3) / 3, t.mhp * 0.04); t.dotT = 3; t.dk = 1; t.noReg = Math.max(t.noReg, 3); }
      if (has(sdef, 'pin') && canBeDisabled(tdef, false) && rand(s) < 0.2) { t.root = Math.max(t.root, 1); fx('root'); }
      if (has(sdef, 'paralyze') && canBeDisabled(tdef, true) && rand(s) < 0.2) { t.stun = Math.max(t.stun, 1); fx('stun'); }
      if (has(sdef, 'ronde') && canBeDisabled(tdef, true) && rand(s) < 0.15) { t.stun = Math.max(t.stun, 1); fx('ronde'); }
      if (has(sdef, 'lure') || has(sdef, 'hex')) t.weak = Math.max(t.weak, 3);
      if (has(sdef, 'curse')) { if (t.vuln <= 0) fx('curse'); t.vuln = 4; }
      if (has(sdef, 'sunder') && tdef.armor) { if (t.sund <= 0) fx('sunder'); t.sund = 5; }
      if (has(sdef, 'stomp') && tdef.kind !== 'heavy' && canBeDisabled(tdef, true)) t.stun = Math.max(t.stun, 0.6);
      if (has(sdef, 'panic') && canBeDisabled(tdef, true) && rand(s) < 0.2) { t.flee = 1.5; fx('panic'); }
      if (has(sdef, 'toad') && canBeDisabled(tdef, true) && rand(s) < 0.12) { t.toad = 2; fx('toad'); }
      if (has(sdef, 'grasp') && canBeDisabled(tdef, false)) t.root = Math.max(t.root, 2);
      if (has(sdef, 'gore') && canBeDisabled(tdef, true)) {
        t.x = Math.max(BASE_FRONT[0] - 30, Math.min(BASE_FRONT[1] + 30, t.x + dirOf(h.from) * 45));
        t.stun = Math.max(t.stun, 0.5);
        fx('gore');
      }
    }
  }

  if (t.hp <= 0) {
    killUnit(s, t, h.from);
    if (sdef && has(sdef, 'bloodlust') && h.src && h.src.hp > 0) { h.src.buff = 5; h.src.buffK = Math.max(h.src.buffK, 0.5); }
  }
  return dmg;
}

function rawDamage(s: GameState, t: Unit, dmg: number, from: Owner) {
  if (t.hp <= 0 || t.stone > 0) return;
  t.hp -= dmg;
  if (t.hp <= 0) killUnit(s, t, from);
}

function killUnit(s: GameState, u: Unit, killer: Owner) {
  const def = UNIT_BY_ID[u.type];
  const p = s.players[killer];
  const hero = isHero(u);
  if (killer !== u.owner) {
    p.gold += hero ? Math.round(40 * u.pw) : killGold(def);
    p.xp += (hero ? 90 * u.pw : killXp(def)) * p.incomeMul;
    p.kills++;
  }
  if (hero) { s.players[u.owner].heroCd = HERO_RESPAWN; s.players[u.owner].heroTarget = -1; }
  s.events.push({ k: 'death', x: u.x, type: u.type, o: u.owner });

  if (has(def, 'clay')) s.zones.push({ x: u.x, r: 80, t: 4, kind: 'clay', owner: u.owner, dps: 0 });
  if (has(def, 'phylactery') && !u.used) {
    const nu = makeUnit(s, u.owner, u.type, spawnX(u.owner), u.pw);
    nu.used = 1;
    nu.hp = nu.mhp * 0.5;
    nu.cd = 1.5;
    s.units.push(nu);
    s.events.push({ k: 'fx', x: nu.x, y: fxY(nu), o: u.owner, s: 'revive' });
  }
  if (has(def, 'bonepile')) {
    for (let i = 0; i < 3; i++) s.units.push(makeUnit(s, u.owner, 'skeleton', u.x + (i - 1) * 24, u.pw));
    s.events.push({ k: 'fx', x: u.x, y: 60, o: u.owner, s: 'raise' });
  }
  if (has(def, 'explode')) {
    s.events.push({ k: 'boom', x: u.x, r: 75, p: 'fire', o: u.owner });
    splashAt(s, u.x, 75, { dmg: def.dmg * u.pw * 0.9, from: u.owner, kind: 'sulfur', secondary: true });
  }
  let raised = false;
  for (const g of s.units) {
    if (g.hp <= 0 || g === u) continue;
    const gdef = UNIT_BY_ID[g.type];
    const d = Math.abs(g.x - u.x);
    if (has(gdef, 'devour') && d < 90) {
      g.hp = Math.min(g.mhp, g.hp + g.mhp * 0.15);
      s.events.push({ k: 'fx', x: g.x, y: fxY(g), o: g.owner, s: 'devour' });
    }
    if (!raised && has(gdef, 'raise') && g.owner !== u.owner && d < 230 && g.rc <= 0 && def.id !== 'skeleton' && !hero) {
      raised = true;
      g.rc = 8;
      const sk = makeUnit(s, g.owner, 'skeleton', u.x, g.pw);
      s.units.push(sk);
      s.events.push({ k: 'fx', x: sk.x, y: fxY(sk), o: g.owner, s: 'raise' });
    }
  }
}

function damageBase(s: GameState, o: Owner, dmg: number) {
  const p = s.players[o];
  if (p.hp <= 0) return;
  dmg *= duskBase(s.t);
  p.hp -= dmg;
  s.events.push({ k: 'baseHit', o, dmg });
  s.players[(1 - o) as Owner].xp += dmg * 0.6;
  if (p.hp <= 0) {
    p.hp = 0;
    s.winner = (1 - o) as Owner;
    s.events.push({ k: 'end', winner: s.winner });
  }
}

function splashAt(s: GameState, x: number, r: number, h: Hit, primary?: Unit) {
  for (const e of [...s.units]) {
    if (e.owner === h.from || e.hp <= 0 || e === primary) continue;
    const d = Math.abs(e.x - x);
    if (d <= r) hitUnit(s, e, { ...h, dmg: h.dmg * (1 - (d / r) * 0.5) });
  }
}

function fire(s: GameState, o: Owner, kind: ProjKind, x0: number, y0: number, target: Unit | null, dmg: number, splash: number, src?: Unit) {
  const tx = target ? target.x : (o === 0 ? BASE_FRONT[1] - 40 : BASE_FRONT[0] + 40);
  const ty = target ? unitHeight(UNIT_BY_ID[target.type]) * 0.55 : 90;
  const dist = Math.abs(tx - x0);
  const speed = kind === 'fire' ? 520 : kind === 'bolt' || kind === 'arrow' ? 620 : 420;
  s.projs.push({
    id: s.nextId++, owner: o, kind, x0, y0, tx, ty, t: 0,
    dur: Math.max(0.12, dist / speed),
    arc: kind === 'stone' ? 0.35 : kind === 'arrow' ? 0.18 : kind === 'bolt' ? 0.06 : kind === 'fire' ? 0 : 0.12,
    dmg, splash, target: target ? target.id : -1,
    src: src?.type, srcId: src?.id,
  });
  s.events.push({ k: 'shoot', o, p: kind, x: x0 });
}

// ─── Step ───────────────────────────────────────────────────

const TIMERS = ['slow', 'root', 'stun', 'noReg', 'rc', 'weak', 'vuln', 'flee', 'toad', 'sund', 'buff', 'kc'] as const;

export function step(s: GameState) {
  if (s.winner !== -1) return;
  const dt = DT;
  s.t += dt;

  for (const o of [0, 1] as Owner[]) {
    const p = s.players[o];
    p.gold += PASSIVE_INCOME * (1 + p.age * 0.6) * p.incomeMul * dt;
    if (p.specialCd > 0) p.specialCd = Math.max(0, p.specialCd - dt);
    for (const n of [0, 1]) if (p.spellCd[n] > 0) p.spellCd[n] = Math.max(0, p.spellCd[n] - dt);
    if (p.line[p.age] === -1 && s.t > PEOPLE_PICK_TIME) { p.line[p.age] = 0; s.events.push({ k: 'people', o, age: p.age, people: 0 }); }

    if (!s.units.some((u) => u.owner === o && isHero(u))) {
      p.heroCd = Math.max(0, p.heroCd - dt);
      if (p.heroCd <= 0) {
        const h = makeUnit(s, o, 'hero', spawnX(o), heroPw(p));
        s.units.push(h);
        s.events.push({ k: 'spawn', x: h.x, o, type: 'hero' });
      }
    }

    if (p.queue.length) {
      const def = UNIT_BY_ID[p.queue[0]];
      p.trainT += dt;
      if (p.trainT >= def.train) {
        const sx = spawnX(o);
        const blocked = s.units.some((u) => u.owner === o && !isHero(u) && Math.abs(u.x - sx) < (UNIT_BY_ID[u.type].width + def.width) / 2);
        if (!blocked) {
          p.queue.shift();
          p.trainT = 0;
          p.xp += def.cost * 0.35 * p.incomeMul;
          s.units.push(makeUnit(s, o, def.id, sx, 1 + p.ritual * RITUAL_BONUS));
          s.events.push({ k: 'spawn', x: sx, o, type: def.id });
        } else p.trainT = def.train;
      }
    }
    if (s.units.some((u) => u.owner === o && u.hp > 0 && has(UNIT_BY_ID[u.type], 'hoard'))) p.gold += 6 * dt;
  }

  // sanctuaries
  for (let i = 0; i < s.shrines.length; i++) {
    const sh = s.shrines[i];
    let n0 = 0, n1 = 0;
    for (const u of s.units) {
      if (u.hp <= 0 || Math.abs(u.x - sh.x) > SHRINE_RADIUS || u.toad > 0 || u.stone > 0) continue;
      if (u.owner === 0) n0++; else n1++;
    }
    if ((n0 > 0) !== (n1 > 0)) {
      const prev = sh.owner;
      const n = n0 || n1;
      sh.cap = Math.max(-1, Math.min(1, sh.cap + (n0 ? -1 : 1) * (dt / SHRINE_CAPTURE) * (1 + Math.min(2, n - 1) * 0.25)));
      if (sh.cap <= -1) sh.owner = 0;
      else if (sh.cap >= 1) sh.owner = 1;
      else if ((sh.owner === 0 && sh.cap > 0) || (sh.owner === 1 && sh.cap < 0)) sh.owner = -1;
      if (sh.owner !== prev) s.events.push({ k: 'shrine', i, o: sh.owner });
    }
    if (sh.owner !== -1) {
      const p = s.players[sh.owner];
      p.gold += SHRINE_GOLD[i] * (1 + p.age * 0.6) * dt;
      const goal = AGES[p.age].xpToNext;
      if (isFinite(goal)) p.xp += SHRINE_XP[i] * goal * p.incomeMul * dt;
      p.shrineT += dt;
      // dusk: the sanctuary siphons the enemy citadel
      const drain = duskDrain(s.t);
      const victim = s.players[(1 - sh.owner) as Owner];
      if (drain > 0 && victim.hp > 0) {
        victim.hp -= victim.maxHp * drain * dt;
        if (victim.hp <= 0) { victim.hp = 0; s.winner = sh.owner; s.events.push({ k: 'end', winner: sh.owner }); return; }
      }
    }
  }

  // zones
  for (const z of s.zones) {
    z.t -= dt;
    for (const e of s.units) {
      if (e.owner === z.owner || e.hp <= 0 || Math.abs(e.x - z.x) > z.r) continue;
      const edef = UNIT_BY_ID[e.type];
      if (z.kind === 'fire') {
        rawDamage(s, e, z.dps * dt * (has(edef, 'bark') ? 1.6 : 1), z.owner);
        if (has(edef, 'regen')) e.noReg = Math.max(e.noReg, 1);
      } else if (canBeDisabled(edef, false)) e.slow = Math.max(e.slow, 0.2);
    }
  }
  s.zones = s.zones.filter((z) => z.t > 0);

  const units = s.units;
  for (const u of units) {
    if (u.hp <= 0) continue;
    const def = UNIT_BY_ID[u.type];
    const dir = dirOf(u.owner);
    const foe = (1 - u.owner) as Owner;
    const p = s.players[u.owner];
    const hero = isHero(u);
    u.cd -= dt;
    u.atkT += dt;

    for (const k of TIMERS) if (u[k] > 0) u[k] -= dt;
    if (u.buff <= 0) u.buffK = 0;
    if (u.dotT > 0) {
      u.dotT -= dt;
      rawDamage(s, u, u.dot * dt, foe);
      if (u.dotT <= 0) u.dot = 0;
      if (u.hp <= 0) continue;
    }
    if (has(def, 'regen') && u.noReg <= 0 && u.stone <= 0 && u.hp < u.mhp) {
      u.hp = Math.min(u.mhp, u.hp + u.mhp * (u.type === 'troll' ? 0.025 : 0.015) * dt);
    }
    if (has(def, 'sabbath')) {
      for (const a of units) if (a.owner === u.owner && a.hp > 0 && a.hp < a.mhp && Math.abs(a.x - u.x) < 150) a.hp = Math.min(a.mhp, a.hp + a.mhp * 0.02 * dt);
    }
    if (u.stone > 0) {
      u.stone -= dt;
      u.state = 2;
      if (u.stone <= 0) u.hp = Math.max(u.hp, u.mhp * 0.3);
      continue;
    }
    if (u.stun > 0) { u.state = 2; continue; }

    const slowK = (u.slow > 0 ? 0.6 : 1) * (u.toad > 0 ? 0.5 : 1);

    // retreat orders / panic: walk home without fighting
    const ordered = hero ? p.heroTarget === -1 && p.stance === 2 : p.stance === 2;
    if (u.flee > 0 || ordered) {
      const goal = u.flee > 0 ? u.x - dir * 200 : rallyX(u.owner);
      if (Math.abs(goal - u.x) > 6 && u.root <= 0) {
        u.x += Math.sign(goal - u.x) * def.speed * slowK * dt;
        u.x = Math.max(BASE_FRONT[0] - 40, Math.min(BASE_FRONT[1] + 40, u.x));
        u.state = 3;
        continue;
      }
    }

    // nearest enemy (ahead for troops; either side for the hero)
    let target: Unit | null = null;
    let tDist = Infinity;
    for (const e of units) {
      if (e.owner === u.owner || e.hp <= 0) continue;
      const raw = (e.x - u.x) * dir;
      const d = (hero ? Math.abs(raw) : raw) - UNIT_BY_ID[e.type].width / 2 - def.width / 2;
      if ((hero || d > -def.width) && d < tDist) { tDist = d; target = e; }
    }
    const baseDist = (BASE_FRONT[foe] - u.x) * dir - def.width / 2;
    const useBase = baseDist < tDist;
    const dist = useBase ? baseDist : tDist;

    if (has(def, 'kite') && !useBase && target && tDist < 6 && UNIT_BY_ID[target.type].kind !== 'ranged' && u.kc <= 0 && u.root <= 0) {
      u.x -= dir * 40;
      u.kc = 6;
    }

    if (dist <= def.range && u.toad <= 0) {
      u.state = 1;
      const frenzy = has(def, 'frenzy') ? 1 - u.hp / u.mhp : 0;
      if (u.cd <= 0) {
        u.cd = def.rate / (1 + frenzy * 0.5);
        u.atkT = 0;
        let mul = u.pw * (1 + frenzy * 0.7) * (1 + u.buffK) * (u.weak > 0 ? 0.7 : 1);
        if (has(def, 'standingStone') && nearAlliedShrine(s, u)) mul *= 1.5;
        if (has(def, 'horde')) {
          let n = 0;
          for (const f of units) if (f !== u && f.owner === u.owner && f.hp > 0 && f.type === u.type && Math.abs(f.x - u.x) < 90) n++;
          mul *= 1 + Math.min(0.5, n * 0.1);
        }
        if (has(def, 'charge') && u.ch) { mul *= 2.5; u.ch = 0; if (target && !useBase) s.events.push({ k: 'fx', x: target.x, y: fxY(target), o: target.owner, s: 'crit' }); }
        if (has(def, 'firstStrike') && target && !useBase && u.lastT !== target.id) { mul *= 2; s.events.push({ k: 'fx', x: target.x, y: fxY(target), o: target.owner, s: 'crit' }); }
        if (target && !useBase) u.lastT = target.id;
        const dmg = def.dmg * mul;

        if (def.projectile) {
          fire(s, u.owner, def.projectile, u.x + dir * def.width * 0.4, unitHeight(def) * 0.7, useBase ? null : target, dmg, def.splash ?? 0, u);
        } else {
          s.events.push({ k: 'swing', x: u.x, o: u.owner, type: u.type });
          if (useBase) damageBase(s, foe, dmg);
          else if (target) {
            const hit: Hit = { dmg, from: u.owner, kind: has(def, 'sulfur') ? 'sulfur' : 'melee', src: u, srcType: u.type };
            hitUnit(s, target, hit);
            s.events.push({ k: 'hit', x: target.x, y: unitHeight(UNIT_BY_ID[target.type]) * 0.5, o: foe, big: def.kind === 'heavy' });
            if (def.splash) splashAt(s, target.x, def.splash, { ...hit, dmg: dmg * 0.5, secondary: true }, target);
          }
        }
      }
      continue;
    }

    // ── movement ──
    if (u.root > 0) { u.state = 2; continue; }
    const speed = def.speed * slowK;

    if (hero) {
      const goal = p.heroTarget >= 0 ? p.heroTarget
        : p.stance === 1 ? p.holdX - dir * 30
        : frontLine(s, u.owner) - dir * 20;
      const delta = goal - u.x;
      if (Math.abs(delta) < 6) { u.state = 2; continue; }
      const toward = Math.sign(delta);
      let mv = Math.min(Math.abs(delta), speed * dt);
      if (toward === dir) mv = Math.min(mv, Math.max(0, dist - def.range + 0.5));
      u.x += toward * mv;
      u.state = toward === dir ? 0 : 3;
      if (toward === dir) u.ch = 1;
      continue;
    }

    let blocked = false;
    for (const f of units) {
      if (f === u || f.owner !== u.owner || f.hp <= 0 || isHero(f)) continue;
      const d = (f.x - u.x) * dir;
      if (d > 0 && d < (UNIT_BY_ID[f.type].width + def.width) / 2 + 4) { blocked = true; break; }
    }
    if (blocked) { u.state = 2; continue; }
    let mv = Math.min(speed * dt, Math.max(0, dist - def.range + 0.5));
    if (p.stance === 1) mv = Math.min(mv, Math.max(0, (p.holdX - u.x) * dir));
    if (mv <= 0) { u.state = 2; continue; }
    u.state = 0;
    u.ch = 1;
    u.x += dir * mv;
  }

  // turrets
  for (const o of [0, 1] as Owner[]) {
    const p = s.players[o];
    const dir = dirOf(o);
    for (let i = 0; i < p.slots; i++) {
      const t = p.turrets[i];
      if (!t) continue;
      const def = AGES[t.age].turret;
      t.cd -= dt;
      if (t.cd > 0) continue;
      const [tx, ty] = turretPos(o, i);
      let best: Unit | null = null;
      let bd = Infinity;
      for (const e of units) {
        if (e.owner === o || e.hp <= 0) continue;
        const d = (e.x - tx) * dir;
        if (d >= 0 && d <= def.range && d < bd) { bd = d; best = e; }
      }
      if (best) {
        t.cd = def.rate;
        fire(s, o, def.projectile, tx, ty, best, def.dmg, def.splash ?? 0);
      }
    }
  }

  // specials
  for (const sp of s.specials) {
    sp.timer -= dt;
    if (sp.timer > 0 || sp.left <= 0) continue;
    sp.timer = 0.11;
    sp.left--;
    sp.dropped++;
    const def = AGES[sp.age].special;
    // only what the caster can see is aimed at; hidden units are hit only by splash around a visible one
    const vis = visionOf(s, sp.owner);
    const foes = units.filter((u) => u.owner !== sp.owner && u.hp > 0 && inVision(vis, u.x));
    let x: number;
    if (foes.length && rand(s) < 0.75) x = foes[Math.floor(rand(s) * foes.length)].x + (rand(s) - 0.5) * 70;
    else x = randomVisibleX(s, vis, sp.owner, def.radius);
    s.projs.push({
      id: s.nextId++, owner: sp.owner, kind: def.proj,
      x0: x - dirOf(sp.owner) * (140 + rand(s) * 80), y0: 720, tx: x, ty: 0,
      t: 0, dur: 0.55 + rand(s) * 0.25, arc: 0, dmg: def.dmg, splash: def.radius, target: -2, fromSky: true,
    });
  }
  s.specials = s.specials.filter((sp) => sp.left > 0);

  // projectiles
  for (const pr of s.projs) {
    if (pr.target >= 0) {
      const tu = units.find((u) => u.id === pr.target);
      if (tu && tu.hp > 0) pr.tx = tu.x;
    }
    pr.t += dt;
    if (pr.t < pr.dur) continue;
    const foe = (1 - pr.owner) as Owner;
    const sdef = pr.src ? UNIT_BY_ID[pr.src] : undefined;
    const hit: Hit = {
      dmg: pr.dmg, from: pr.owner, kind: pr.kind, srcType: pr.src,
      src: pr.srcId !== undefined ? units.find((u) => u.id === pr.srcId && u.hp > 0) : undefined,
      noArmor: !!sdef && has(sdef, 'pierce'),
    };
    if (pr.target === -2) {
      s.events.push({ k: 'boom', x: pr.tx, r: pr.splash, p: pr.kind, o: pr.owner });
      splashAt(s, pr.tx, pr.splash, { ...hit, secondary: true });
    } else if (pr.target === -1) {
      damageBase(s, foe, pr.dmg);
      s.events.push({ k: 'hit', x: pr.tx, y: pr.ty, o: foe });
    } else {
      const tu = units.find((u) => u.id === pr.target);
      if (tu && tu.hp > 0) {
        hitUnit(s, tu, hit);
        s.events.push({ k: 'hit', x: tu.x, y: pr.ty, o: foe });
        if (pr.splash) {
          splashAt(s, tu.x, pr.splash, { ...hit, dmg: pr.dmg * 0.5, secondary: true }, tu);
          s.events.push({ k: 'boom', x: tu.x, r: pr.splash, p: pr.kind, o: pr.owner });
        }
        const dir = dirOf(pr.owner);
        const nextBehind = (maxD: number) => {
          let next: Unit | null = null;
          for (const e of units) {
            if (e.owner === pr.owner || e.hp <= 0 || e === tu) continue;
            const d = (e.x - tu.x) * dir;
            if (d > 0 && d < maxD && (!next || d < (next.x - tu.x) * dir)) next = e;
          }
          return next;
        };
        if (sdef && has(sdef, 'pierce')) {
          const next = nextBehind(90);
          if (next) { hitUnit(s, next, { ...hit, dmg: pr.dmg * 0.5, secondary: true }); s.events.push({ k: 'fx', x: next.x, y: fxY(next), o: next.owner, s: 'pierce' }); }
        }
        if (sdef && has(sdef, 'volley')) {
          const next = nextBehind(140);
          if (next) hitUnit(s, next, { ...hit, dmg: pr.dmg * 0.6, secondary: true });
        }
        if (sdef && has(sdef, 'burn')) s.zones.push({ x: tu.x, r: 60, t: 3, kind: 'fire', owner: pr.owner, dps: pr.dmg * 0.18 });
      }
    }
  }
  s.projs = s.projs.filter((p) => p.t < p.dur);
  s.units = s.units.filter((u) => u.hp > 0);
}

// ─── Helpers for UI / AI ────────────────────────────────────

export function armyValue(s: GameState, o: Owner) {
  let v = 0;
  for (const u of s.units) if (u.owner === o && !isHero(u)) v += UNIT_BY_ID[u.type].cost * (u.hp / u.mhp) * u.pw;
  return v;
}

export { unitsOfAge };
