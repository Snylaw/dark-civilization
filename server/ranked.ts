// Ranked ladder: identities, Elo, seasons and matchmaking. State is a small JSON file.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import {
  eloDelta, kFactor, LeaderRow, PLACEMENT_GAMES, PublicProfile, Season, seasonAt, seasonReset, START_RATING,
} from '../src/rank';

interface SeasonStats { rating: number; games: number; wins: number; losses: number; peak: number }
export interface Player extends SeasonStats {
  id: string;
  token: string;
  name: string;
  season: string;
  created: number;
  last: number;
  history: Record<string, SeasonStats & { rank: number | null }>;
}
interface Store { version: 1; season: string; players: Record<string, Player> }

export class Ladder {
  private store: Store = { version: 1, season: seasonAt().id, players: {} };
  private saveTimer: NodeJS.Timeout | null = null;
  constructor(private file: string) {}

  async load() {
    try {
      const raw = JSON.parse(await readFile(this.file, 'utf8')) as Store;
      if (raw && raw.players) this.store = raw;
    } catch { /* first run */ }
    this.rollSeason();
  }

  private save() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(async () => {
      this.saveTimer = null;
      try {
        await mkdir(dirname(this.file), { recursive: true });
        const tmp = `${this.file}.tmp`;
        await writeFile(tmp, JSON.stringify(this.store));
        await rename(tmp, this.file);
      } catch (e) { console.error('[ranked] save failed', e); }
    }, 1500);
  }

  season(): Season { return seasonAt(); }

  /** Archive the finished season and soft-reset everybody, once. */
  rollSeason() {
    const cur = seasonAt().id;
    if (this.store.season === cur) return;
    const prev = this.store.season;
    const ranks = this.rankMap();
    for (const p of Object.values(this.store.players)) {
      if (p.season !== cur) {
        if (p.games > 0) p.history[prev] = { rating: p.rating, games: p.games, wins: p.wins, losses: p.losses, peak: p.peak, rank: ranks.get(p.id) ?? null };
        p.rating = seasonReset(p.rating);
        p.games = p.wins = p.losses = 0;
        p.peak = p.rating;
        p.season = cur;
      }
    }
    this.store.season = cur;
    this.save();
    console.log(`[ranked] new season ${cur}`);
  }

  /** Find or create a player; a wrong token gets a fresh identity. */
  identify(id: unknown, token: unknown, name: unknown): Player {
    this.rollSeason();
    const clean = sanitizeName(name);
    let p = typeof id === 'string' ? this.store.players[id] : undefined;
    if (!p || p.token !== token) {
      const nid = randomBytes(6).toString('hex');
      p = {
        id: nid, token: randomBytes(18).toString('base64url'), name: clean, season: this.store.season,
        rating: START_RATING, games: 0, wins: 0, losses: 0, peak: START_RATING,
        created: Date.now(), last: Date.now(), history: {},
      };
      this.store.players[nid] = p;
    }
    if (clean) p.name = clean;
    if (!p.name) p.name = `Ombre-${p.id.slice(0, 4).toUpperCase()}`;
    p.last = Date.now();
    this.save();
    return p;
  }

  get(id: string) { return this.store.players[id]; }

  private ranked() {
    return Object.values(this.store.players)
      .filter((p) => p.games >= PLACEMENT_GAMES)
      .sort((a, b) => b.rating - a.rating || b.wins - a.wins);
  }
  private rankMap() {
    const m = new Map<string, number>();
    this.ranked().forEach((p, i) => m.set(p.id, i + 1));
    return m;
  }

  profile(p: Player): PublicProfile {
    const rank = this.rankMap().get(p.id) ?? null;
    return {
      id: p.id, name: p.name, rating: p.rating, games: p.games, wins: p.wins, losses: p.losses, peak: p.peak, rank,
      placement: Math.max(0, PLACEMENT_GAMES - p.games),
    };
  }

  leaderboard(me?: Player, n = 50): { top: LeaderRow[]; me: LeaderRow | null; players: number } {
    const all = this.ranked();
    const top = all.slice(0, n).map((p, i) => ({ rank: i + 1, name: p.name, rating: p.rating, games: p.games, wins: p.wins, me: p === me }));
    let mine: LeaderRow | null = null;
    if (me) {
      const i = all.indexOf(me);
      mine = { rank: i >= 0 ? i + 1 : 0, name: me.name, rating: me.rating, games: me.games, wins: me.wins, me: true };
    }
    return { top, me: mine, players: all.length };
  }

  /** Apply a finished ranked game. Returns each side's change. */
  record(winner: Player, loser: Player) {
    this.rollSeason();
    const kw = kFactor(winner.games), kl = kFactor(loser.games);
    const dw = Math.max(1, eloDelta(winner.rating, loser.rating, 1, kw));
    const dl = Math.min(-1, eloDelta(loser.rating, winner.rating, 0, kl));
    const before = { w: winner.rating, l: loser.rating };
    winner.rating += dw; winner.games++; winner.wins++; winner.peak = Math.max(winner.peak, winner.rating);
    loser.rating = Math.max(0, loser.rating + dl); loser.games++; loser.losses++;
    this.save();
    return { winner: { before: before.w, after: winner.rating, delta: dw }, loser: { before: before.l, after: loser.rating, delta: dl } };
  }
}

export function sanitizeName(n: unknown) {
  if (typeof n !== 'string') return '';
  return n.replace(/[\u0000-\u001f<>&"'`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
}

// ── Matchmaking ─────────────────────────────────────────────

export interface Seeker<T> { who: T; rating: number; since: number }

/** Rating window grows the longer someone waits: ±100 at first, up to ±400 after 30 s, unlimited after 90 s. */
export const windowFor = (waitMs: number) => (waitMs > 90_000 ? Infinity : Math.min(400, 100 + (waitMs / 1000) * 10));

/** Greedy pairing of the closest compatible ratings; returns pairs and leaves the rest queued. */
export function pairUp<T>(queue: Seeker<T>[], now = Date.now(), compatible: (a: T, b: T) => boolean = () => true): [Seeker<T>, Seeker<T>][] {
  const sorted = [...queue].sort((a, b) => a.rating - b.rating);
  const pairs: [Seeker<T>, Seeker<T>][] = [];
  const used = new Set<Seeker<T>>();
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    if (used.has(a)) continue;
    let best: Seeker<T> | null = null;
    for (let j = i + 1; j < sorted.length; j++) {
      const b = sorted[j];
      if (used.has(b) || !compatible(a.who, b.who)) continue;
      const gap = b.rating - a.rating;
      if (gap > Math.min(windowFor(now - a.since), windowFor(now - b.since))) break;
      best = b;
      break; // sorted by rating: the first compatible one is the closest
    }
    if (best) { used.add(a); used.add(best); pairs.push([a, best]); }
  }
  for (let i = queue.length - 1; i >= 0; i--) if (used.has(queue[i])) queue.splice(i, 1);
  return pairs;
}
