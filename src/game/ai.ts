import { AGES, BASE_FRONT, FIRE, MAGIC, RITUAL_MAX, SHRINES, SLOT_COSTS, UNIT_BY_ID, UnitDef, ritualCost } from './data';
import { applyCommand, armyValue, dirOf, GameState, has, isHero, Owner, rosterOf } from './sim';

export type Difficulty = 'facile' | 'normal' | 'cauchemar';

export const DIFFICULTY: Record<Difficulty, { income: number; think: number; greed: number; counter: number; label: string }> = {
  facile: { income: 0.8, think: 1.4, greed: 0.5, counter: 0, label: 'Facile' },
  normal: { income: 1.0, think: 0.8, greed: 0.8, counter: 0.4, label: 'Normal' },
  cauchemar: { income: 1.35, think: 0.4, greed: 1.0, counter: 0.85, label: 'Cauchemar' },
};

export class Bot {
  private timer = 2;
  private saving = 0;
  private lineage: number[];
  constructor(private o: Owner, private diff: Difficulty, seed = Math.random()) {
    // each bot commits to a random lineage, so matches vary
    this.lineage = [0, 1, 2, 3, 4].map((i) => (Math.floor(seed * 997 * (i + 3)) % 2));
  }

  update(s: GameState, dt: number) {
    this.timer -= dt;
    if (this.timer > 0 || s.winner !== -1) return;
    const cfg = DIFFICULTY[this.diff];
    this.timer = cfg.think * (0.7 + Math.random() * 0.6);
    const o = this.o;
    const me = s.players[o];
    const foe = (1 - o) as Owner;

    // 0. choose the first people
    if (me.line[me.age] === -1) applyCommand(s, o, { c: 'people', alt: this.lineage[me.age] });

    // 1. evolve whenever possible
    if (me.age < AGES.length - 1 && me.xp >= AGES[me.age].xpToNext) {
      applyCommand(s, o, { c: 'evolve', alt: this.lineage[me.age + 1] });
      return;
    }

    this.tactics(s, cfg.counter);

    const mine = armyValue(s, o);
    const theirs = armyValue(s, foe);
    const threatNearBase = s.units.filter(
      (u) => u.owner === foe && Math.abs(u.x - BASE_FRONT[o]) < 520,
    );

    // 2. special: defend a pressured base, or break a big enemy blob
    const foesTotal = s.units.filter((u) => u.owner === foe).length;
    if (me.specialCd <= 0 && (threatNearBase.length >= 4 || (threatNearBase.length >= 2 && me.hp < me.maxHp * 0.5) || foesTotal >= 9)) {
      applyCommand(s, o, { c: 'special' });
    }

    // 3. units — keep the barracks busy
    const roster = rosterOf(me);
    const pressure = theirs - mine;
    const heavy = roster[2];
    for (let tries = 0; tries < 2 && me.queue.length < 3 + Math.round(cfg.greed * 2); tries++) {
      const melee = s.units.filter((u) => u.owner === o && UNIT_BY_ID[u.type].kind === 'melee').length;
      const ranged = s.units.filter((u) => u.owner === o && UNIT_BY_ID[u.type].kind === 'ranged').length;
      let pick = roster[0];
      if (me.gold > heavy.cost * (2.4 - cfg.greed)) pick = heavy;
      else if (ranged < melee * 0.8) pick = roster[1];
      else if (me.gold > heavy.cost && Math.random() < 0.4 * cfg.greed) pick = heavy;
      if (Math.random() < cfg.counter) pick = counterPick(s, foe, roster, pick, me.gold);
      // keep a small reserve when saving for a turret, unless under pressure
      if (me.gold - pick.cost < this.saving * 0.4 && pressure <= 0 && me.queue.length >= 1) break;
      if (!applyCommand(s, o, { c: 'train', unit: pick.id }) && !applyCommand(s, o, { c: 'train', unit: roster[0].id })) break;
    }

    // 4. ritual — spend surplus on raw power
    if (me.ritual < RITUAL_MAX && me.gold > ritualCost(me.ritual) * (2.6 - cfg.greed) && me.queue.length >= 3) {
      applyCommand(s, o, { c: 'ritual' });
    }

    // 5. turrets & slots (only when comfortable)
    const tDef = AGES[me.age].turret;
    this.saving = tDef.cost;
    if (pressure < 50 && me.gold > tDef.cost * 1.3) {
      for (let i = 0; i < me.slots; i++) {
        const t = me.turrets[i];
        if (!t || t.age < me.age) {
          if (applyCommand(s, o, { c: 'turret', slot: i })) return;
        }
      }
      if (me.slots < 3 && me.gold > SLOT_COSTS[me.slots] * 1.6 * (2 - cfg.greed)) {
        applyCommand(s, o, { c: 'slot' });
      }
    }
  }

  /** Stances, hero and spells. skill ∈ [0,1] scales how sharp the play is. */
  private tactics(s: GameState, skill: number) {
    const o = this.o, foe = (1 - o) as Owner, dir = dirOf(o);
    const me = s.players[o];
    const mine = armyValue(s, o), theirs = armyValue(s, foe);
    const hero = s.units.find((u) => u.owner === o && isHero(u));
    const near = (x: number, r: number, who: Owner) => s.units.filter((u) => u.owner === who && Math.abs(u.x - x) < r);

    // stance: fall back when badly outnumbered, hold when slightly behind, charge otherwise
    if (skill > 0) {
      // only fall back / hold when the enemy is actually coming
      const foeFront = s.units.filter((u) => u.owner === foe && !isHero(u)).reduce((m, u) => (dir > 0 ? Math.min(m, u.x) : Math.max(m, u.x)), dir > 0 ? 99999 : -99999);
      const pushed = Math.abs(foeFront - BASE_FRONT[o]) < 900;
      const want = pushed && theirs > mine * 2.5 && theirs > 300 ? 2 : pushed && theirs > mine * 1.4 ? 1 : 0;
      if (want !== me.stance && Math.random() < 0.5 + skill * 0.5) applyCommand(s, o, { c: 'stance', s: want as 0 | 1 | 2 });
    } else if (me.stance !== 0) applyCommand(s, o, { c: 'stance', s: 0 });

    if (!hero) return;
    // spells
    const foesAround = near(hero.x, 130, foe);
    if (me.spellCd[1] <= 0 && (foesAround.length >= 3 || foesAround.some((u) => UNIT_BY_ID[u.type].kind === 'heavy'))) applyCommand(s, o, { c: 'spell', n: 1 });
    const allies = near(hero.x, 260, o);
    if (me.spellCd[0] <= 0 && allies.length >= 4 && foesAround.length + near(hero.x, 260, foe).length >= 3) applyCommand(s, o, { c: 'spell', n: 0 });

    // hero: protect the base, otherwise contest the nearest unowned shrine, otherwise follow the army
    if (skill <= 0) return;
    const threat = near(BASE_FRONT[o] + dir * 250, 300, foe);
    let goal = -1;
    if (threat.length) goal = threat[0].x - dir * 20;
    else if (hero.hp > hero.mhp * 0.35) {
      const order = o === 0 ? [0, 1, 2] : [2, 1, 0];
      for (const i of order) {
        const sh = s.shrines[i];
        if (sh.owner === o) continue;
        if (near(SHRINES[i], 220, foe).length > 3) break;
        goal = SHRINES[i];
        break;
      }
    }
    if (goal !== me.heroTarget && (goal === -1 || Math.abs(goal - me.heroTarget) > 40)) applyCommand(s, o, { c: 'hero', x: goal });
  }
}

/** Picks the roster unit that best answers the enemy army, or keeps the default. */
function counterPick(s: GameState, foe: Owner, roster: UnitDef[], fallback: UnitDef, gold: number): UnitDef {
  let armored = 0, ethereal = 0, regen = 0, swarm = 0, total = 0;
  const kinds = { melee: 0, ranged: 0, heavy: 0 };
  for (const u of s.units) {
    if (u.owner !== foe) continue;
    const d = UNIT_BY_ID[u.type];
    total++;
    kinds[d.kind] += d.cost;
    if (d.armor) armored += d.armor >= 10 ? 2 : 1;
    if (has(d, 'ethereal')) ethereal++;
    if (has(d, 'regen')) regen++;
    if (d.kind !== 'heavy') swarm++;
  }
  if (!total) return fallback;
  // the core triangle: melee > ranged > heavy > melee
  const beats = { melee: 'ranged', ranged: 'heavy', heavy: 'melee' } as const;
  const value = kinds.melee + kinds.ranged + kinds.heavy;
  let best = fallback, bestScore = 0;
  for (const c of roster) {
    if (c.cost > gold) continue;
    const proj = c.projectile ?? '';
    let sc = (kinds[beats[c.kind]] / value) * 6 - (kinds[beats[beats[c.kind]]] / value) * 3;
    if (armored) sc += armored * ((has(c, 'pierce') ? 3 : 0) + (MAGIC.has(proj) ? 1.5 : 0) + c.dmg / 120);
    if (ethereal) sc += ethereal * (MAGIC.has(proj) ? 3 : -1);
    if (regen) sc += regen * ((FIRE.has(proj) || has(c, 'bleed') || has(c, 'burn') ? 3 : 0) + (has(c, 'silver') ? 2 : 0));
    if (swarm > 4) sc += (c.splash ? 2 : 0) + (has(c, 'roots') ? 2 : 0);
    if (sc > bestScore) { bestScore = sc; best = c; }
  }
  return best;
}
