// Dark Civilization — game + ranked server.
// The server runs every online match itself (see match.ts): clients only send orders and
// receive snapshots filtered by their fog of war. It also pairs players and keeps the ladder.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { Ladder, Player, pairUp, Seeker } from './ranked';
import { Match } from './match';
import type { Owner } from '../src/game/sim';

const PORT = Number(process.env.PORT ?? 8787);
const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const DATA = process.env.RANKED_FILE ?? fileURLToPath(new URL('../data/ranked.json', import.meta.url));
const ORIGINS = (process.env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const ladder = new Ladder(DATA);
await ladder.load();

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json',
  '.woff2': 'font/woff2',
};

const http = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://x');
    if (url.pathname === '/health') { res.writeHead(200, { 'content-type': 'text/plain' }).end('ok'); return; }
    let path = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
    if (path.includes('..')) { res.writeHead(400).end(); return; }
    let file = join(DIST, path || 'index.html');
    try { if ((await stat(file)).isDirectory()) file = join(file, 'index.html'); }
    catch { file = join(DIST, 'index.html'); }
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' }).end('Build the client first: npm run build');
  }
});

interface Peer extends WebSocket { room?: Room; role?: 0 | 1; alive?: boolean; player?: Player; name?: string; ip?: string }
interface Room {
  code: string;
  peers: Peer[];
  started: boolean;
  match?: Match;
  rematch?: [boolean, boolean];
  ranked?: { ids: [string, string]; done: boolean };
}

// new identities per IP and hour: makes farming throwaway accounts tedious
const IDENTITY_LIMIT = 6;
const identities = new Map<string, number[]>();
// two accounts on one network cannot meet in ranked (stops self-boosting); local dev is exempt
const isLocal = (ip?: string) => !ip || ip === '::1' || ip.endsWith('127.0.0.1');
function mayCreateIdentity(ip: string) {
  const now = Date.now();
  const list = (identities.get(ip) ?? []).filter((t) => now - t < 3_600_000);
  identities.set(ip, list);
  if (list.length >= IDENTITY_LIMIT && !isLocal(ip)) return false;
  list.push(now);
  return true;
}

const rooms = new Map<string, Room>();
let quickWaiting: Peer | null = null;
const rankedQueue: Seeker<Peer>[] = [];

const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newCode() {
  let c = '';
  do { c = Array.from({ length: 5 }, () => ALPH[Math.floor(Math.random() * ALPH.length)]).join(''); } while (rooms.has(c));
  return c;
}

function send(ws: WebSocket, msg: unknown) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
}

function start(room: Room) {
  room.started = true;
  room.rematch = [false, false];
  room.match?.stop();
  const seed = (Math.random() * 2 ** 31) | 0;
  room.match = new Match(seed, (role, msg) => { const p = room.peers[role]; if (p) send(p, msg); }, (winner) => {
    room.match = undefined;
    if (room.ranked) settle(room, winner);
  });
  room.peers.forEach((p, i) => {
    p.role = i as 0 | 1;
    const foe = room.peers[1 - i];
    send(p, {
      t: 'start', role: i, seed, code: room.code, ranked: !!room.ranked,
      foe: { name: foe.player?.name ?? foe.name ?? 'Rival', rating: room.ranked ? foe.player?.rating : undefined },
    });
  });
}

function profileMsg(p: Player) {
  const s = ladder.season();
  return { t: 'profile', profile: ladder.profile(p), token: p.token, season: { name: s.name, end: s.end } };
}

/** Settle a ranked room once: the server's own simulation decides, or a forfeit. */
function settle(room: Room, winnerRole: Owner) {
  const r = room.ranked;
  if (!r || r.done) return;
  r.done = true;
  const w = ladder.get(r.ids[winnerRole]), l = ladder.get(r.ids[1 - winnerRole]);
  if (!w || !l) return;
  const res = ladder.record(w, l);
  for (const p of room.peers) {
    const mine = p.player === w ? res.winner : res.loser;
    send(p, { t: 'elo', ...mine, win: p.player === w });
    if (p.player) send(p, profileMsg(p.player));
  }
}

function leave(ws: Peer) {
  if (quickWaiting === ws) quickWaiting = null;
  const qi = rankedQueue.findIndex((q) => q.who === ws);
  if (qi >= 0) rankedQueue.splice(qi, 1);
  const room = ws.room;
  if (!room) return;
  // leaving a game in progress forfeits it
  if (room.match) {
    room.match.stop();
    room.match = undefined;
    if (room.ranked && ws.role !== undefined) settle(room, (1 - ws.role) as Owner);
  }
  room.peers = room.peers.filter((p) => p !== ws);
  for (const p of room.peers) { send(p, { t: 'left' }); p.room = undefined; }
  rooms.delete(room.code);
  ws.room = undefined;
}

const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 256 * 1024 });

wss.on('connection', (ws: Peer, req) => {
  const origin = req.headers.origin ?? '';
  if (ORIGINS.length && !ORIGINS.includes(origin)) { ws.close(1008, 'origin'); return; }
  // behind a proxy, the right-most forwarded address is the one the proxy saw
  const fwd = String(req.headers['x-forwarded-for'] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  ws.ip = fwd[fwd.length - 1] ?? req.socket.remoteAddress ?? '?';
  ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', (raw) => {
    let msg: { t: string; code?: string; [k: string]: unknown };
    try { msg = JSON.parse(String(raw)); } catch { return; }
    switch (msg.t) {
      case 'create': {
        leave(ws);
        const room: Room = { code: newCode(), peers: [ws], started: false };
        rooms.set(room.code, room);
        ws.room = room;
        send(ws, { t: 'room', code: room.code });
        break;
      }
      case 'join': {
        const code = String(msg.code ?? '').toUpperCase().trim();
        const room = rooms.get(code);
        if (!room || room.started || room.peers.length !== 1) { send(ws, { t: 'error', msg: 'Salon introuvable ou complet.' }); return; }
        leave(ws);
        room.peers.push(ws);
        ws.room = room;
        start(room);
        break;
      }
      case 'quick': {
        leave(ws);
        if (quickWaiting && quickWaiting !== ws && quickWaiting.readyState === WebSocket.OPEN) {
          const room: Room = { code: newCode(), peers: [quickWaiting, ws], started: false };
          rooms.set(room.code, room);
          quickWaiting.room = room; ws.room = room;
          quickWaiting = null;
          start(room);
        } else {
          quickWaiting = ws;
          send(ws, { t: 'waiting' });
        }
        break;
      }
      case 'leave':
        leave(ws);
        break;
      case 'hello': {
        const known = typeof msg.id === 'string' && ladder.get(msg.id)?.token === msg.token;
        if (!known && !mayCreateIdentity(ws.ip!)) { send(ws, { t: 'error', msg: 'Trop de nouvelles identités depuis ce réseau — réessaie plus tard.' }); return; }
        const p = ladder.identify(msg.id, msg.token, msg.name);
        ws.player = p;
        ws.name = p.name;
        send(ws, profileMsg(p));
        break;
      }
      case 'ranked': {
        if (!ws.player) { send(ws, { t: 'error', msg: 'Identité inconnue — recharge la page.' }); return; }
        leave(ws);
        for (const q of rankedQueue) if (q.who.player?.id === ws.player.id) { send(ws, { t: 'error', msg: 'Déjà en file sur un autre onglet.' }); return; }
        rankedQueue.push({ who: ws, rating: ws.player.rating, since: Date.now() });
        send(ws, { t: 'waiting', ranked: true });
        break;
      }
      case 'leaderboard': {
        const s = ladder.season();
        send(ws, { t: 'leaderboard', season: { name: s.name, end: s.end }, ...ladder.leaderboard(ws.player) });
        break;
      }
      case 'cmd': {
        const room = ws.room;
        if (room?.match && ws.role !== undefined) room.match.command(ws.role, msg.cmd);
        break;
      }
      case 'rematch': {
        const room = ws.room;
        if (!room || room.ranked || room.match || ws.role === undefined || room.peers.length !== 2) return;
        room.rematch![ws.role] = true;
        const other = room.peers[1 - ws.role];
        if (room.rematch![0] && room.rematch![1]) start(room);
        else send(other, { t: 'rematch' });
        break;
      }
      // anything else is ignored: clients cannot talk to each other directly
    }
  });
  ws.on('close', () => leave(ws));
});

// ranked matchmaking tick
setInterval(() => {
  for (let i = rankedQueue.length - 1; i >= 0; i--) if (rankedQueue[i].who.readyState !== WebSocket.OPEN) rankedQueue.splice(i, 1);
  for (const [a, b] of pairUp(rankedQueue, Date.now(), (x, y) => x.ip !== y.ip || isLocal(x.ip))) {
    const room: Room = {
      code: newCode(), peers: [a.who, b.who], started: false,
      ranked: { ids: [a.who.player!.id, b.who.player!.id], done: false },
    };
    // sides are drawn at random
    if (Math.random() < 0.5) { room.peers.reverse(); room.ranked!.ids.reverse(); }
    rooms.set(room.code, room);
    a.who.room = room; b.who.room = room;
    start(room);
  }
  // queue position feedback
  for (const q of rankedQueue) send(q.who, { t: 'waiting', ranked: true, wait: Math.round((Date.now() - q.since) / 1000), queue: rankedQueue.length });
}, 1000);

setInterval(() => {
  for (const ws of wss.clients as Set<Peer>) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
}, 15000);

http.listen(PORT, () => console.log(`⚔  Dark Civilization server on http://localhost:${PORT}  (ws: /ws)`));
