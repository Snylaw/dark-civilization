// Shared by the client and the server: Elo, tiers, seasons.

export const START_RATING = 1200;
export const PLACEMENT_GAMES = 10;

/** K-factor: bigger while a player is being placed in the current season. */
export const kFactor = (seasonGames: number) => (seasonGames < PLACEMENT_GAMES ? 40 : 32);

export function eloDelta(ra: number, rb: number, scoreA: 0 | 1, k: number) {
  const expected = 1 / (1 + Math.pow(10, (rb - ra) / 400));
  return Math.round(k * (scoreA - expected));
}

export interface Tier { name: string; min: number; color: string }
export const TIERS: Tier[] = [
  { name: 'Ombre', min: -Infinity, color: '#8a8794' },
  { name: 'Gobelin', min: 900, color: '#9cd36a' },
  { name: 'Nain', min: 1100, color: '#e0a35c' },
  { name: 'Elfe', min: 1300, color: '#8fe3c8' },
  { name: 'Vampire', min: 1500, color: '#ff5a6e' },
  { name: 'Dragon', min: 1700, color: '#ffc46b' },
];
export const tierOf = (rating: number) => [...TIERS].reverse().find((t) => rating >= t.min)!;

// Seasons last two months and start on the 1st of Jan, Mar, May, Jul, Sep, Nov (UTC).
const SEASON_NAMES = ['Lune des Loups', 'Lune des Semailles', 'Lune des Fées', 'Lune des Moissons', 'Lune des Brumes', 'Lune des Morts'];
export interface Season { id: string; name: string; start: number; end: number }

export function seasonAt(now = Date.now()): Season {
  const d = new Date(now);
  const y = d.getUTCFullYear();
  const b = Math.floor(d.getUTCMonth() / 2);
  const start = Date.UTC(y, b * 2, 1);
  const end = Date.UTC(y, b * 2 + 2, 1);
  return { id: `${y}-${b + 1}`, name: `${SEASON_NAMES[b]} ${y}`, start, end };
}

/** Soft reset applied when a new season starts. */
export const seasonReset = (rating: number) => Math.round(START_RATING + (rating - START_RATING) * 0.5);

export interface PublicProfile {
  id: string;
  name: string;
  rating: number;
  games: number;
  wins: number;
  losses: number;
  peak: number;
  rank: number | null;
  placement: number; // games left before the rating is shown as placed
}

export interface LeaderRow { rank: number; name: string; rating: number; games: number; wins: number; me?: boolean }
