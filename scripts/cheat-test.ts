// End-to-end check of the authoritative server: two raw clients play a quick match,
// one tries to cheat. Run with the server up: npx tsx scripts/cheat-test.ts
import WebSocket from 'ws';

const URL = process.env.WS ?? 'ws://localhost:8787/ws';
type Msg = { t: string; [k: string]: any };

function client(name: string) {
  const ws = new WebSocket(URL);
  const inbox: Msg[] = [];
  ws.on('message', (d) => inbox.push(JSON.parse(String(d))));
  const open = new Promise((r) => ws.on('open', r));
  const send = (m: unknown) => ws.send(JSON.stringify(m));
  const wait = async (t: string, ms = 5000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const i = inbox.findIndex((m) => m.t === t);
      if (i >= 0) return inbox.splice(i, 1)[0];
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error(`${name}: no ${t}`);
  };
  const lastSnap = () => [...inbox].reverse().find((m) => m.t === 'snap');
  return { ws, open, send, wait, lastSnap, inbox };
}

const ok = (cond: boolean, label: string) => { console.log(`${cond ? '✔' : '✘'} ${label}`); if (!cond) process.exitCode = 1; };

const a = client('A'), b = client('B');
await Promise.all([a.open, b.open]);
a.send({ t: 'quick' });
await a.wait('waiting');
b.send({ t: 'quick' });
const sa = await a.wait('start'), sb = await b.wait('start');
ok(sa.role !== sb.role, 'deux camps distincts');
const A = sa.role === 0 ? a : b; // A plays side 0

await new Promise((r) => setTimeout(r, 1500));
const s0 = A.lastSnap()!.s;
ok(s0.t > 1, `le serveur simule seul (t = ${s0.t.toFixed(1)} s)`);
ok(s0.players[1].gold === 0 && s0.players[1].xp === 0, 'or et XP adverses masqués');

// cheats: forged snapshot, forged result, bogus commands, relay attempt
const goldBefore = s0.players[0].gold;
A.send({ t: 'snap', s: { ...s0, players: [{ ...s0.players[0], gold: 99999 }, s0.players[1]] }, ev: [] });
A.send({ t: 'result', winner: 0 });
A.send({ t: 'cmd', cmd: { c: 'turret', slot: 0.5 } });
A.send({ t: 'cmd', cmd: { c: 'train', unit: '__proto__' } });
A.send({ t: 'cmd', cmd: { c: 'hero', x: 'NaN' } });
for (let i = 0; i < 200; i++) A.send({ t: 'cmd', cmd: { c: 'stance', s: i % 3 } });
await new Promise((r) => setTimeout(r, 500));
const other = A === a ? b : a;
ok(!other.inbox.some((m) => m.t === 'snap' && m.s.players[0].gold > 9000), 'faux instantané non relayé');
const s1 = A.lastSnap()!.s;
ok(s1.players[0].gold < 9000 && s1.players[0].gold >= goldBefore, `or inchangé par la triche (${Math.round(s1.players[0].gold)})`);
ok(s1.players[0].turrets.every((t: unknown) => t === null) && Object.keys(s1.players[0].turrets).length === 3, 'commande de tourelle invalide refusée');

// a legit order goes through
A.send({ t: 'cmd', cmd: { c: 'people', alt: 1 } });
A.send({ t: 'cmd', cmd: { c: 'train', unit: 'korrigan' } });
await new Promise((r) => setTimeout(r, 400));
const s2 = A.lastSnap()!.s;
ok(s2.players[0].line[0] === 1, 'choix du peuple appliqué');
const Bsnap = other.lastSnap()!.s;
ok(Bsnap.players[0].line[0] === -1, 'choix du peuple caché à l’adversaire');

// fog: the enemy's units far from my vision are not sent
await new Promise((r) => setTimeout(r, 4000));
const sA = A.lastSnap()!.s, sB = other.lastSnap()!.s;
const mine = sA.units.filter((u: any) => u.owner === 0).length;
const seenByB = sB.units.filter((u: any) => u.owner === 0).length;
ok(mine > 0 && seenByB < mine, `brouillard côté serveur (${mine} unités, ${seenByB} visibles par l’adversaire)`);

// leaving forfeits
A.send({ t: 'leave' });
await other.wait('left');
ok(true, 'abandon signalé à l’adversaire');
a.ws.close(); b.ws.close();
