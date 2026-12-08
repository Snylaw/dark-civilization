import type { Command, GameEvent, GameState } from './game/sim';
import type { LeaderRow, PublicProfile } from './rank';

export interface SeasonInfo { name: string; end: number }

export type NetMsg =
  | { t: 'room'; code: string }
  | { t: 'waiting'; ranked?: boolean; wait?: number; queue?: number }
  | { t: 'start'; role: 0 | 1; seed: number; code: string; ranked?: boolean; foe?: { name: string; rating?: number } }
  | { t: 'profile'; profile: PublicProfile; token: string; season: SeasonInfo }
  | { t: 'leaderboard'; season: SeasonInfo; top: LeaderRow[]; me: LeaderRow | null; players: number }
  | { t: 'elo'; before?: number; after?: number; delta?: number; win?: boolean; void?: boolean }
  | { t: 'error'; msg: string }
  | { t: 'left' }
  | { t: 'cmd'; cmd: Command }
  | { t: 'snap'; s: Snapshot; ev: GameEvent[] }
  | { t: 'rematch' };

export type Snapshot = Omit<GameState, 'events'>;

export class Net {
  ws: WebSocket | null = null;
  onMsg: (m: NetMsg) => void = () => {};
  onClose: () => void = () => {};

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) return resolve();
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      const url = (import.meta.env.VITE_GAME_SERVER as string | undefined) ?? `${proto}://${location.host}/ws`;
      const ws = new WebSocket(url);
      this.ws = ws;
      const timer = setTimeout(() => { ws.close(); reject(new Error('timeout')); }, 5000);
      ws.onopen = () => { clearTimeout(timer); resolve(); };
      ws.onerror = () => { clearTimeout(timer); reject(new Error('Serveur injoignable')); };
      ws.onmessage = (e) => { try { this.onMsg(JSON.parse(e.data)); } catch { /* ignore */ } };
      ws.onclose = () => { if (this.ws === ws) { this.ws = null; this.onClose(); } };
    });
  }

  send(m: unknown) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }

  close() {
    const ws = this.ws;
    this.ws = null;
    ws?.close();
  }
}
