// Gold-equal duels (no turrets, no bases in reach, no heroes).
// Intra-roster triangles for each people, then people-vs-people per age.
import { UNIT_BY_ID, unitsOfAge, AGES } from '../src/game/data';
import { createGame, step, Owner, Unit } from '../src/game/sim';

function duel(a: string, b: string, seed: number) {
  const s = createGame(seed);
  s.players[0].hp = s.players[1].hp = 1e9;
  s.players[0].heroCd = s.players[1].heroCd = 1e9;
  s.shrines = [];
  const budget = Math.max(UNIT_BY_ID[a].cost, UNIT_BY_ID[b].cost) * 4;
  const add = (o: Owner, type: string) => {
    const n = Math.max(1, Math.round(budget / UNIT_BY_ID[type].cost));
    for (let i = 0; i < n; i++) {
      const def = UNIT_BY_ID[type];
      const x = o === 0 ? 1100 - i * (def.width + 6) : 1500 + i * (def.width + 6);
      const u: Unit = { id: s.nextId++, owner: o, type, x, hp: def.hp, mhp: def.hp, pw: 1, cd: 0, state: 0, atkT: 9,
        slow: 0, root: 0, stun: 0, stone: 0, dot: 0, dotT: 0, dk: 0, noReg: 0,
        weak: 0, vuln: 0, flee: 0, toad: 0, sund: 0, buff: 0, buffK: 0, used: 0, lastT: -1, ch: 1, rc: 0, kc: 0 };
      s.units.push(u);
    }
  };
  add(0, a); add(1, b);
  for (let i = 0; i < 30 * 120; i++) {
    step(s); s.events = [];
    const c0 = s.units.some((u) => u.owner === 0), c1 = s.units.some((u) => u.owner === 1);
    if (!c0 || !c1) return c0 ? 1 : c1 ? -1 : 0;
  }
  return 0;
}
const score = (a: string, b: string) => {
  let sc = 0;
  for (let k = 0; k < 6; k++) sc += duel(a, b, k + 1) - duel(b, a, k + 100);
  return sc;
};
for (let age = 0; age < AGES.length; age++) {
  for (const ppl of [0, 1]) {
    const r = unitsOfAge(age, ppl).map((u) => u.id);
    const rows: string[] = [];
    for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) rows.push(`${r[i]}>${r[j]} ${score(r[i], r[j])}`);
    console.log(`Age ${age} ${AGES[age].peoples[ppl].name}: ${rows.join(' | ')}`);
  }
  const A = unitsOfAge(age, 0).map((u) => u.id), B = unitsOfAge(age, 1).map((u) => u.id);
  let tot = 0;
  const cells: string[] = [];
  for (const a of A) for (const b of B) { const v = score(a, b); tot += v; cells.push(`${a}/${b} ${v}`); }
  console.log(`  ${AGES[age].peoples[0].name} vs ${AGES[age].peoples[1].name}: total ${tot}/108 — ${cells.join(' ')}`);
}
