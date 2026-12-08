// Full AI-vs-AI games. Usage: npx tsx scripts/balance.ts [games]
import { Bot, Difficulty, DIFFICULTY } from '../src/game/ai';
import { createGame, step, DT } from '../src/game/sim';

function run(d0: Difficulty, d1: Difficulty, seed: number) {
  const s = createGame(seed, [DIFFICULTY[d0].income, DIFFICULTY[d1].income]);
  const bots = [new Bot(0, d0, (seed * 0.6180339) % 1), new Bot(1, d1, (seed * 0.4142135) % 1)];
  while (s.winner === -1 && s.t < 60 * 40) {
    for (const b of bots) b.update(s, DT);
    step(s);
    s.events = [];
  }
  return s;
}

const N = Number(process.argv[2] ?? 24);
const wins: Record<string, [number, number]> = {};
let ended = 0, mins = 0;
for (let i = 1; i <= N; i++) {
  const s = run('normal', 'normal', i * 7919);
  const lines = s.players.map((p) => p.line.slice(0, p.age + 1).join(''));
  console.log(`#${i} winner=${s.winner} t=${(s.t / 60).toFixed(1)}m ages=[${s.players[0].age},${s.players[1].age}] lines=[${lines.join(' vs ')}] shrines=[${s.players.map((p) => Math.round(p.shrineT)).join(',')}s]`);
  if (s.winner === -1) continue;
  ended++; mins += s.t / 60;
  for (const o of [0, 1] as const) {
    const p = s.players[o];
    for (let a = 0; a <= p.age; a++) {
      const k = `age${a}-people${p.line[a]}`;
      wins[k] ??= [0, 0];
      wins[k][1]++;
      if (s.winner === o) wins[k][0]++;
    }
  }
}
console.log(`\nended ${ended}/${N}, avg ${(mins / Math.max(1, ended)).toFixed(1)} min`);
for (const k of Object.keys(wins).sort()) console.log(k, `${wins[k][0]}/${wins[k][1]}`, `${Math.round((wins[k][0] / wins[k][1]) * 100)}%`);

for (const [a, b] of [['facile', 'cauchemar'], ['cauchemar', 'normal']] as [Difficulty, Difficulty][]) {
  const s = run(a, b, 31);
  console.log(`${a} vs ${b}: winner=${s.winner} t=${(s.t / 60).toFixed(1)}m`);
}
