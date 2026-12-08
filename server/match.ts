// Server-authoritative match: the server runs the simulation, clients only send orders.
// Each player receives a snapshot filtered by their own fog of war, so a modified client
// can neither change the game (gold, units, result) nor see through the fog.
import { applyCommand, Command, createGame, DT, GameEvent, GameState, inVision, Owner, step, visionOf } from '../src/game/sim';

const SNAP_EVERY = 2;            // 30 Hz sim → 15 Hz snapshots
const MAX_CMDS_PER_SEC = 25;     // well above human play, stops floods and macro spam
const FOG_PAD = 120;

export type SendFn = (role: Owner, msg: unknown) => void;

export class Match {
  state: GameState;
  private timer: NodeJS.Timeout;
  private steps = 0;
  private events: GameEvent[] = [];
  private budget: [number, number] = [MAX_CMDS_PER_SEC, MAX_CMDS_PER_SEC];
  private last = Date.now();
  private acc = 0;

  constructor(seed: number, private send: SendFn, private onEnd: (winner: Owner) => void) {
    this.state = createGame(seed);
    this.timer = setInterval(() => this.tick(), 1000 / 60);
  }

  stop() { clearInterval(this.timer); }

  /** Validate and apply an order from a player. Returns false if refused. */
  command(role: Owner, raw: unknown): boolean {
    if (this.budget[role] <= 0) return false;
    this.budget[role]--;
    const cmd = sanitize(raw);
    if (!cmd) return false;
    const ok = applyCommand(this.state, role, cmd);
    this.collect();
    return ok;
  }

  private tick() {
    const now = Date.now();
    const dt = Math.min(1, (now - this.last) / 1000);
    this.last = now;
    for (const r of [0, 1] as const) this.budget[r] = Math.min(MAX_CMDS_PER_SEC, this.budget[r] + dt * MAX_CMDS_PER_SEC);
    this.acc += dt;
    while (this.acc >= DT) {
      this.acc -= DT;
      step(this.state);
      this.collect();
      this.steps++;
      if (this.steps % SNAP_EVERY === 0) this.flush();
      if (this.state.winner !== -1) {
        this.flush();
        this.stop();
        this.onEnd(this.state.winner);
        return;
      }
    }
  }

  private collect() {
    if (this.state.events.length) { this.events.push(...this.state.events); this.state.events = []; }
  }

  private flush() {
    for (const r of [0, 1] as const) this.send(r, { t: 'snap', s: viewFor(this.state, r), ev: eventsFor(this.state, this.events, r) });
    this.events = [];
  }
}

/** What a player is allowed to know. */
export function viewFor(s: GameState, o: Owner) {
  const vis = visionOf(s, o);
  const foe = (1 - o) as Owner;
  const seen = (x: number) => inVision(vis, x, FOG_PAD);
  const fp = s.players[foe];
  const players = [...s.players] as GameState['players'];
  // the base (age, hp, turrets) is always visible; the economy and orders are not
  players[foe] = {
    ...fp, gold: 0, xp: 0, queue: [], trainT: 0, line: fp.line.map(() => -1), spent: 0, kills: 0,
    ritual: 0, specialCd: 0, heroCd: 0, heroTarget: -1, holdX: 0, spellCd: [0, 0], shrineT: 0, stance: 0,
  };
  return {
    t: s.t, nextId: 0, rng: 0, winner: s.winner, players, shrines: s.shrines, specials: s.specials,
    units: s.units.filter((u) => u.owner === o || seen(u.x)),
    projs: s.projs.filter((p) => p.owner === o || seen(p.x0) || seen(p.tx) || p.target === -2),
    zones: s.zones.filter((z) => z.owner === o || seen(z.x)),
  };
}

export function eventsFor(s: GameState, ev: GameEvent[], o: Owner): GameEvent[] {
  const vis = visionOf(s, o);
  const out: GameEvent[] = [];
  for (const e of ev) {
    if ('o' in e && e.o !== o && e.k !== 'shrine' && e.k !== 'baseHit') {
      if (e.k === 'people' || e.k === 'stance') continue;
      if (e.k === 'evolve') { out.push({ ...e, people: 0 }); continue; }
      if ('x' in e && !inVision(vis, e.x, FOG_PAD)) continue;
    }
    out.push(e);
  }
  return out;
}

const int = (v: unknown, lo: number, hi: number) => (Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi ? (v as number) : null);

/** Rebuild a command from untrusted JSON, keeping only known fields with valid types. */
export function sanitize(raw: unknown): Command | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Record<string, unknown>;
  switch (c.c) {
    case 'train': return typeof c.unit === 'string' && c.unit.length < 32 && /^[a-zA-Z]+$/.test(c.unit) ? { c: 'train', unit: c.unit } : null;
    case 'turret': case 'sell': { const slot = int(c.slot, 0, 2); return slot === null ? null : { c: c.c, slot }; }
    case 'slot': case 'special': case 'ritual': case 'cancel': return { c: c.c };
    case 'evolve': return { c: 'evolve', alt: c.alt === 1 ? 1 : 0 };
    case 'people': { const alt = int(c.alt, 0, 1); return alt === null ? null : { c: 'people', alt }; }
    case 'stance': { const s = int(c.s, 0, 2); return s === null ? null : { c: 'stance', s: s as 0 | 1 | 2 }; }
    case 'hero': return typeof c.x === 'number' && Number.isFinite(c.x) ? { c: 'hero', x: c.x } : null;
    case 'spell': { const n = int(c.n, 0, 1); return n === null ? null : { c: 'spell', n }; }
    default: return null;
  }
}
