import { AGES, BASE_FRONT, Palette, ProjKind, rigH, SHRINE_RADIUS, UNIT_BY_ID, WORLD_W } from '../game/data';
import { dirOf, GameEvent, GameState, has, inVision, isHero, Owner, StatusFx, turretPos, Unit } from '../game/sim';
import { alpha, mix } from './color';
import { drawBase, drawTurret, drawUnitShape, Ink, Pose } from './creatures';

export const LOGICAL_H = 560;
export const GROUND_Y = 405;
const BG = 195; // scenery is authored for a 720-high frame, shifted up by this
const TAU = Math.PI * 2;

const TEAM = {
  me: { eye: '#ffc46b', rim: 'rgba(255,196,120,0.75)', glow: '#ffb347', bar: '#ffc46b' },
  foe: { eye: '#86dcff', rim: 'rgba(130,210,255,0.70)', glow: '#6fd0ff', bar: '#86dcff' },
};

// ── deterministic noise for scenery ─────────────────────────
function hash(n: number) {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x: number, seed: number) {
  const i = Math.floor(x), f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash(i + seed) * (1 - u) + hash(i + 1 + seed) * u;
}
function fbm(x: number, seed: number) {
  return vnoise(x, seed) * 0.55 + vnoise(x * 2.1, seed + 9) * 0.28 + vnoise(x * 4.3, seed + 21) * 0.17;
}

interface Particle {
  x: number; y: number; vx: number; vy: number;
  life: number; max: number; size: number;
  color: string; kind: 'spark' | 'dust' | 'soul' | 'ember' | 'ring' | 'flash' | 'text' | 'debris';
  text?: string; g?: number; r?: number;
}

interface Corpse { type: string; owner: Owner; x: number; t: number; face: number }

interface Ambient { x: number; y: number; z: number; ph: number; sp: number }

export class Renderer {
  ctx: CanvasRenderingContext2D;
  dpr = 1;
  scale = 1;
  viewW = 1280;
  camX = 0;
  camTarget = 0;
  mirror = false;
  local: Owner = 0;
  time = 0;
  shake = 0;
  flash = 0;
  flashColor = '#fff';
  /** Visible intervals for the local player (world x); null = no fog of war. */
  fog: [number, number][] | null = null;
  private seen = (x: number, o: Owner) => o === this.local || !this.fog || inVision(this.fog, x, 20);

  // palette transition
  private ageFrom = 0;
  private ageTo = 0;
  private ageMix = 1;
  pal: Palette = AGES[0].palette;

  private particles: Particle[] = [];
  private corpses: Corpse[] = [];
  private ambient: Ambient[] = [];
  private stars: { x: number; y: number; r: number; tw: number }[] = [];
  private grass: { x: number; h: number; lean: number }[] = [];
  private props: { x: number; s: number; v: number }[] = [];
  private fogBlobs: { x: number; y: number; r: number; sp: number; p: number }[] = [];

  constructor(public canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    for (let i = 0; i < 160; i++) this.stars.push({ x: Math.random(), y: Math.random() * 0.6, r: Math.random() * 1.2 + 0.2, tw: Math.random() * TAU });
    for (let x = -200; x < WORLD_W + 400; x += 5 + Math.random() * 6) this.grass.push({ x, h: 4 + Math.random() * 12, lean: (Math.random() - 0.5) * 0.6 });
    for (let x = -300; x < WORLD_W * 0.6 + 1600; x += 90 + Math.random() * 160) this.props.push({ x, s: 0.6 + Math.random() * 0.7, v: Math.random() });
    for (let i = 0; i < 70; i++) this.ambient.push({ x: Math.random(), y: Math.random(), z: 0.4 + Math.random() * 0.9, ph: Math.random() * TAU, sp: 0.3 + Math.random() });
    for (let i = 0; i < 10; i++) this.fogBlobs.push({ x: Math.random() * WORLD_W, y: GROUND_Y - 30 - Math.random() * 120, r: 160 + Math.random() * 260, sp: 6 + Math.random() * 14, p: 0.6 + Math.random() * 0.6 });
    this.resize();
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth, h = window.innerHeight;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.scale = this.canvas.height / LOGICAL_H;
    this.viewW = this.canvas.width / this.scale;
    this.clampCam();
  }

  clampCam() {
    const max = Math.max(0, WORLD_W - this.viewW + 0);
    this.camTarget = Math.max(-40, Math.min(max + 40, this.camTarget));
  }

  setAge(age: number, instant = false) {
    if (age === this.ageTo) return;
    this.ageFrom = instant ? age : this.ageTo;
    this.ageTo = age;
    this.ageMix = instant ? 1 : 0;
  }

  /** world x → view-oriented x */
  vx(x: number) { return this.mirror ? WORLD_W - x : x; }

  screenToWorldX(px: number) {
    const lx = (px * this.dpr) / this.scale + this.camX;
    return this.mirror ? WORLD_W - lx : lx;
  }

  worldToScreen(x: number, y: number): [number, number] {
    return [((this.vx(x) - this.camX) * this.scale) / this.dpr, ((GROUND_Y - y) * this.scale) / this.dpr];
  }

  private currentPalette(): Palette {
    const a = AGES[this.ageFrom].palette, b = AGES[this.ageTo].palette, t = this.ageMix;
    if (t >= 1) return b;
    const out = {} as Palette;
    for (const k of Object.keys(b) as (keyof Palette)[]) out[k] = mix(a[k], b[k], t);
    return out;
  }

  // ── Events → FX ───────────────────────────────────────────
  consume(events: GameEvent[]) {
    for (const e of events) {
      if ('x' in e && 'o' in e && !this.seen(e.x, e.k === 'hit' ? (1 - e.o) as Owner : e.o)) continue;
      switch (e.k) {
        case 'hit': {
          const team = e.o === this.local ? TEAM.foe : TEAM.me; // attacker's color
          for (let i = 0; i < (e.big ? 14 : 6); i++) {
            const a = Math.random() * TAU;
            const sp = 60 + Math.random() * (e.big ? 220 : 120);
            this.particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + 60, life: 0, max: 0.25 + Math.random() * 0.3, size: 1 + Math.random() * 1.6, color: team.glow, kind: 'spark', g: -500 });
          }
          if (e.big) this.shake = Math.max(this.shake, 3);
          break;
        }
        case 'death': {
          const def = UNIT_BY_ID[e.type];
          this.corpses.push({ type: e.type, owner: e.o, x: e.x, t: 0, face: dirOf(e.o) * (this.mirror ? -1 : 1) });
          if (e.type === 'hero') { this.flash = Math.max(this.flash, 0.25); this.flashColor = e.o === this.local ? TEAM.foe.glow : TEAM.me.glow; }
          const h = def.rig === 'dragon' ? 70 : rigH(def);
          const n = Math.min(40, 8 + Math.floor(h / 3));
          for (let i = 0; i < n; i++) {
            this.particles.push({
              x: e.x + (Math.random() - 0.5) * def.width, y: Math.random() * h,
              vx: (Math.random() - 0.5) * 30, vy: 20 + Math.random() * 60,
              life: 0, max: 0.8 + Math.random() * 1.2, size: 1 + Math.random() * 2.2,
              color: e.o === this.local ? TEAM.me.glow : TEAM.foe.glow, kind: 'soul',
            });
          }
          if (e.o !== this.local && e.type !== 'skeleton') {
            const gold = e.type === 'hero' ? 0 : Math.round(def.cost * 1.35);
            if (gold)
            this.particles.push({ x: e.x, y: h + 18, vx: 0, vy: 34, life: 0, max: 1.3, size: 13, color: '#ffd98a', kind: 'text', text: `+${gold}` });
          }
          break;
        }
        case 'fx': {
          const lab = FX_LABEL[e.s];
          if (lab && this.labelBudget > 0) {
            this.labelBudget--;
            this.particles.push({ x: e.x + (Math.random() - 0.5) * 10, y: e.y, vx: 0, vy: 28, life: 0, max: 1.1, size: e.s === 'crit' ? 10 : 9, color: lab[1], kind: 'text', text: lab[0] });
          }
          if (e.s === 'raise' || e.s === 'revive') {
            this.particles.push({ x: e.x, y: 2, vx: 0, vy: 0, life: 0, max: 0.8, size: 70, color: '#7dfff0', kind: 'ring' });
            for (let i = 0; i < 18; i++) this.particles.push({ x: e.x + (Math.random() - 0.5) * 30, y: Math.random() * 10, vx: (Math.random() - 0.5) * 30, vy: 40 + Math.random() * 90, life: 0, max: 0.9 + Math.random() * 0.6, size: 1.2 + Math.random() * 1.8, color: '#7dfff0', kind: 'soul' });
          }
          if (e.s === 'stone') this.shake = Math.max(this.shake, 2);
          break;
        }
        case 'spawn': {
          this.particles.push({ x: e.x, y: 2, vx: 0, vy: 0, life: 0, max: 0.6, size: 40, color: e.o === this.local ? TEAM.me.glow : TEAM.foe.glow, kind: 'ring' });
          break;
        }
        case 'boom': {
          const pc = projColor(e.p, this.pal);
          this.particles.push({ x: e.x, y: 10, vx: 0, vy: 0, life: 0, max: 0.35, size: e.r * 1.6, color: pc, kind: 'flash' });
          this.particles.push({ x: e.x, y: 4, vx: 0, vy: 0, life: 0, max: 0.55, size: e.r * 1.3, color: pc, kind: 'ring' });
          for (let i = 0; i < 16; i++) {
            const a = Math.random() * Math.PI;
            const sp = 80 + Math.random() * 260;
            this.particles.push({ x: e.x, y: 4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 0.5 + Math.random() * 0.6, size: 1.5 + Math.random() * 2.5, color: i % 3 ? pc : '#1a1416', kind: i % 3 ? 'ember' : 'debris', g: -700 });
          }
          for (let i = 0; i < 6; i++) this.particles.push({ x: e.x + (Math.random() - 0.5) * e.r, y: 6, vx: (Math.random() - 0.5) * 40, vy: 10 + Math.random() * 20, life: 0, max: 1.4 + Math.random(), size: 18 + Math.random() * 22, color: 'rgba(20,16,20,0.5)', kind: 'dust' });
          this.shake = Math.max(this.shake, Math.min(10, e.r / 9));
          break;
        }
        case 'evolve': {
          if (e.o === this.local) {
            this.setAge(e.age);
            this.flash = 1;
            this.flashColor = AGES[e.age].palette.accent;
            this.shake = 8;
          }
          const bx = BASE_FRONT[e.o] - dirOf(e.o) * 140;
          for (let i = 0; i < 60; i++) {
            const a = Math.random() * TAU;
            const sp = 40 + Math.random() * 300;
            this.particles.push({ x: bx, y: 200, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 1 + Math.random(), size: 1.5 + Math.random() * 2.5, color: AGES[e.age].palette.accent, kind: 'ember', g: -40 });
          }
          break;
        }
        case 'ritual': {
          const bx = BASE_FRONT[e.o] - dirOf(e.o) * 120;
          const col = e.o === this.local ? TEAM.me.glow : TEAM.foe.glow;
          this.particles.push({ x: bx, y: 4, vx: 0, vy: 0, life: 0, max: 0.9, size: 160, color: col, kind: 'ring' });
          for (let i = 0; i < 30; i++) this.particles.push({ x: bx + (Math.random() - 0.5) * 160, y: Math.random() * 30, vx: 0, vy: 60 + Math.random() * 120, life: 0, max: 1 + Math.random(), size: 1.2 + Math.random() * 2, color: col, kind: 'soul' });
          break;
        }
        case 'special':
          this.flash = Math.max(this.flash, 0.35);
          this.flashColor = AGES[e.age].palette.glow;
          break;
        case 'baseHit':
          if (e.o === this.local && e.dmg > 40) this.shake = Math.max(this.shake, 2.5);
          break;
        case 'shrine': {
          const x = this.shrineX[e.i];
          const col = e.o === -1 ? '#d8d2c6' : e.o === this.local ? TEAM.me.glow : TEAM.foe.glow;
          this.particles.push({ x, y: 4, vx: 0, vy: 0, life: 0, max: 1, size: SHRINE_RADIUS * 2.4, color: col, kind: 'ring' });
          for (let i = 0; i < 26; i++) this.particles.push({ x: x + (Math.random() - 0.5) * 40, y: 40 + Math.random() * 20, vx: (Math.random() - 0.5) * 80, vy: 60 + Math.random() * 140, life: 0, max: 1 + Math.random(), size: 1.4 + Math.random() * 2, color: col, kind: 'ember', g: -60 });
          break;
        }
        case 'spell': {
          const col = e.o === this.local ? TEAM.me.glow : TEAM.foe.glow;
          if (e.n === 0) {
            this.particles.push({ x: e.x, y: 4, vx: 0, vy: 0, life: 0, max: 1.1, size: 520, color: '#ffe3a0', kind: 'ring' });
            for (let i = 0; i < 30; i++) this.particles.push({ x: e.x + (Math.random() - 0.5) * 480, y: Math.random() * 20, vx: 0, vy: 70 + Math.random() * 90, life: 0, max: 1 + Math.random() * 0.5, size: 1.4 + Math.random() * 1.6, color: '#ffe3a0', kind: 'soul' });
          } else {
            this.shake = Math.max(this.shake, 7);
            this.particles.push({ x: e.x, y: 10, vx: 0, vy: 0, life: 0, max: 0.4, size: 260, color: col, kind: 'flash' });
          }
          break;
        }
        default:
          break;
      }
    }
  }

  // ── Frame ─────────────────────────────────────────────────
  render(s: GameState, dt: number, extrap: number) {
    this.time += dt;
    this.labelBudget = Math.min(8, this.labelBudget + 1);
    if (this.ageMix < 1) this.ageMix = Math.min(1, this.ageMix + dt / 2.2);
    this.pal = this.currentPalette();
    const pal = this.pal;
    this.camX += (this.camTarget - this.camX) * Math.min(1, dt * 9);

    const ctx = this.ctx;
    const S = this.scale;
    const shx = (Math.random() - 0.5) * this.shake * 2;
    const shy = (Math.random() - 0.5) * this.shake * 2;
    this.shake = Math.max(0, this.shake - dt * 20);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // sky
    const sky = ctx.createLinearGradient(0, 0, 0, this.canvas.height);
    sky.addColorStop(0, pal.skyTop);
    sky.addColorStop(0.55, pal.skyMid);
    sky.addColorStop(0.86, pal.skyLow);
    sky.addColorStop(1, pal.skyLow);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    ctx.setTransform(S, 0, 0, S, shx * S, shy * S);
    const W = this.viewW;

    ctx.save();
    ctx.translate(0, -BG);
    // stars
    for (const st of this.stars) {
      const a = 0.35 + Math.sin(this.time * 1.5 + st.tw) * 0.35;
      ctx.fillStyle = `rgba(255,255,255,${a * (1 - st.y)})`;
      ctx.fillRect(((st.x * (W + 200) - this.camX * 0.02) % (W + 200) + W + 200) % (W + 200) - 100, BG + st.y * LOGICAL_H, st.r, st.r);
    }

    if (this.ageTo === 4 || this.ageFrom === 4) this.aurora(pal, W);

    const mx = W * 0.68 - this.camX * 0.03, my = 300;
    // god rays
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) {
      const a = -0.5 + i * 0.28 + Math.sin(this.time * 0.15 + i) * 0.03;
      const len = 900;
      const g = ctx.createLinearGradient(mx, my, mx + Math.sin(a) * len, my + Math.cos(a) * len);
      g.addColorStop(0, alpha(pal.glow, 0.25));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(mx + Math.sin(a - 0.05) * len, my + Math.cos(a - 0.05) * len);
      ctx.lineTo(mx + Math.sin(a + 0.05) * len, my + Math.cos(a + 0.05) * len);
      ctx.fill();
    }
    ctx.restore();

    // moon
    const mg = ctx.createRadialGradient(mx, my, 10, mx, my, 360);
    mg.addColorStop(0, pal.glow);
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mg;
    ctx.fillRect(mx - 380, my - 380, 760, 760);
    ctx.fillStyle = pal.moon;
    ctx.beginPath(); ctx.arc(mx, my, 54, 0, TAU); ctx.fill();
    ctx.fillStyle = alpha(pal.skyMid, 0.18);
    for (const [cx, cy, cr] of [[-14, -10, 12], [18, 14, 8], [6, -24, 5]]) { ctx.beginPath(); ctx.arc(mx + cx, my + cy, cr, 0, TAU); ctx.fill(); }

    // far ridges
    this.ridge(0.12, 395, 120, pal.far, 1, 0.0016);
    this.ridge(0.25, 430, 100, mix(pal.far, pal.mid, 0.5), 7, 0.0028);
    this.mist(0.25, 470, pal);
    this.drawProps(0.45, pal);
    this.ridge(0.45, 520, 70, pal.mid, 13, 0.004);
    this.mist(0.6, 560, pal);
    this.ridge(0.7, 572, 34, pal.near, 23, 0.007);

    // ambient particles (behind battle)
    this.drawAmbient(pal, dt, false);

    ctx.restore();
    // ── battlefield ──
    ctx.save();
    ctx.translate(-this.camX, 0);
    // ground
    ctx.fillStyle = pal.ground;
    ctx.fillRect(this.camX - 50, GROUND_Y, W + 100, LOGICAL_H - GROUND_Y + 10);
    const gl = ctx.createLinearGradient(0, GROUND_Y - 2, 0, GROUND_Y + 40);
    gl.addColorStop(0, alpha(pal.rim, 0.22));
    gl.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gl;
    ctx.fillRect(this.camX - 50, GROUND_Y - 2, W + 100, 42);
    ctx.strokeStyle = pal.ground;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (const g of this.grass) {
      if (g.x < this.camX - 20 || g.x > this.camX + W + 20) continue;
      const sw = Math.sin(this.time * 1.4 + g.x * 0.05) * 2;
      ctx.moveTo(g.x, GROUND_Y + 2);
      ctx.quadraticCurveTo(g.x + g.lean * g.h, GROUND_Y - g.h * 0.6, g.x + g.lean * g.h * 2 + sw, GROUND_Y - g.h);
    }
    ctx.stroke();

    // bases
    for (const o of [0, 1] as Owner[]) this.drawBaseFor(s, o);

    // corpses
    for (const c of this.corpses) {
      c.t += dt;
      const def = UNIT_BY_ID[c.type];
      const k = c.t / 0.9;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - k);
      ctx.translate(this.vx(c.x), GROUND_Y);
      ctx.scale(c.face, 1);
      ctx.rotate(-Math.min(1, k * 2) * 0.9);
      drawUnitShape(ctx, def, { t: this.time, walk: 0, moving: false, atk: 1, attacking: false, ranged: false }, this.ink(c.owner, false));
      ctx.restore();
    }
    this.corpses = this.corpses.filter((c) => c.t < 0.9);

    for (let i = 0; i < (s.shrines ?? []).length; i++) this.drawShrine(s, i);
    for (const z of s.zones ?? []) if (this.seen(z.x, z.owner)) this.drawZone(z);
    this.drawHeroTarget(s);

    // units — heavy first, so smaller ones read on top
    const ex = Math.min(extrap, 0.1);
    const ordered = [...s.units].sort((a, b) => UNIT_BY_ID[b.type].width - UNIT_BY_ID[a.type].width);
    for (const u of ordered) {
      if (!this.seen(u.x, u.owner)) continue;
      const def = UNIT_BY_ID[u.type];
      const x = u.x + (u.state === 0 ? dirOf(u.owner) * def.speed * ex : 0);
      const face = dirOf(u.owner) * (this.mirror ? -1 : 1) * (u.state === 3 ? -1 : 1);
      const vx = this.vx(x);
      if (vx < this.camX - 200 || vx > this.camX + W + 200) continue;
      const pose: Pose = {
        t: this.time + u.id * 0.37,
        walk: (x / (def.speed * 0.55)) * 3.2 * (def.speed / 50),
        moving: u.state === 0 || u.state === 3,
        atk: Math.min(1, (u.atkT + ex) / def.rate),
        attacking: u.state === 1,
        ranged: !!def.projectile && def.rig !== 'dragon',
      };
      // soft ground shadow
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(vx, GROUND_Y + 1, def.width * 0.6, 3.5, 0, 0, TAU);
      ctx.fill();

      const stone = (u.stone ?? 0) > 0;
      const disabled = stone || (u.stun ?? 0) > 0;
      if (disabled) { pose.moving = false; pose.attacking = false; pose.t = stone ? u.id : pose.t; }
      const wound = 1 - u.hp / u.mhp;
      if (has(def, 'frenzy') && wound > 0.25) this.aura(vx, GROUND_Y - unitH(def) * 0.5, unitH(def) * 0.9, '#ff2e4d', (wound - 0.2) * 0.6);
      if (has(def, 'fear')) this.aura(vx, GROUND_Y - 50, 150, '#3a0d2a', 0.35);
      if (has(def, 'sabbath')) this.aura(vx, GROUND_Y - 30, 150, '#5aff9a', 0.1 + Math.sin(this.time * 2) * 0.04);
      if (isHero(u)) this.aura(vx, GROUND_Y - 40, 90, u.owner === this.local ? TEAM.me.glow : TEAM.foe.glow, 0.22 + Math.sin(this.time * 3) * 0.05);
      if ((u.buff ?? 0) > 0) this.aura(vx, GROUND_Y - unitH(def) * 0.5, unitH(def) * 0.8, '#ffcf6a', 0.28);
      if ((u.toad ?? 0) > 0) {
        this.drawToad(vx, face, u.owner);
        this.statusFx(u, vx, def, dt);
        continue;
      }

      ctx.save();
      ctx.translate(vx, GROUND_Y);
      ctx.scale(face, 1);
      if (has(def, 'ethereal')) ctx.globalAlpha = 0.62 + Math.sin(this.time * 3 + u.id) * 0.12;
      // rim-light pass
      ctx.save();
      ctx.translate(-0.9, -1.4);
      drawUnitShape(ctx, def, pose, stone ? STONE_RIM : this.ink(u.owner, true));
      ctx.restore();
      drawUnitShape(ctx, def, pose, stone ? STONE : this.ink(u.owner, false));
      ctx.restore();
      this.statusFx(u, vx, def, dt);
      if (isHero(u)) {
        // heraldic chevron above the heir
        const hy = GROUND_Y - unitH(def) - 30 + Math.sin(this.time * 3) * 2;
        ctx.fillStyle = u.owner === this.local ? TEAM.me.bar : TEAM.foe.bar;
        ctx.beginPath(); ctx.moveTo(vx - 6, hy - 5); ctx.lineTo(vx, hy + 2); ctx.lineTo(vx + 6, hy - 5); ctx.lineTo(vx, hy - 1); ctx.closePath(); ctx.fill();
      }

      // hp line
      if (u.hp < u.mhp || isHero(u)) {
        const h = def.rig === 'dragon' ? 150 : rigH(def) + 14;
        const w = Math.max(18, def.width * 0.7);
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(vx - w / 2, GROUND_Y - h, w, 2);
        ctx.fillStyle = u.owner === this.local ? TEAM.me.bar : TEAM.foe.bar;
        ctx.fillRect(vx - w / 2, GROUND_Y - h, w * Math.max(0, u.hp / u.mhp), 2);
      }
    }

    // projectiles
    for (const p of s.projs) if (p.fromSky || this.seen(p.x0 + (p.tx - p.x0) * Math.min(1, p.t / p.dur), p.owner)) this.drawProjectile(p, ex);

    // particles
    this.drawParticles(dt);
    if (this.fog) this.drawFog();
    ctx.restore();

    // foreground fog + ambient
    ctx.save();
    ctx.translate(0, -BG);
    this.mist(1.15, 640, pal, 0.8);
    this.drawAmbient(pal, 0, true);
    ctx.restore();

    // foreground grass silhouettes
    ctx.save();
    ctx.translate(-this.camX * 1.3, 0);
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.moveTo(this.camX * 1.3 - 50, LOGICAL_H + 10);
    for (let x = Math.floor((this.camX * 1.3 - 60) / 14) * 14; x < this.camX * 1.3 + W + 60; x += 14) {
      const n = fbm(x * 0.004, 77);
      const hgt = 8 + n * 70 * (n > 0.55 ? 1 : 0.25) + Math.sin(this.time * 1.1 + x * 0.02) * 1.5;
      ctx.lineTo(x, LOGICAL_H - hgt);
      ctx.lineTo(x + 7, LOGICAL_H - hgt * 0.4);
    }
    ctx.lineTo(this.camX * 1.3 + W + 60, LOGICAL_H + 10);
    ctx.fill();
    ctx.restore();

    // flash overlay
    if (this.flash > 0) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = alpha(this.flashColor, this.flash * 0.45);
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.globalCompositeOperation = 'source-over';
      this.flash = Math.max(0, this.flash - dt * 1.4);
    }
  }

  private labelBudget = 6;

  private aura(x: number, y: number, r: number, color: string, a: number) {
    const ctx = this.ctx;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, alpha(color, Math.min(1, a)));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }

  /** Visual read-outs for status effects. */
  private statusFx(u: Unit, vx: number, def: (typeof UNIT_BY_ID)[string], dt: number) {
    const ctx = this.ctx;
    const h = unitH(def);
    const w = def.width;
    if ((u.slow ?? 0) > 0) {
      ctx.strokeStyle = 'rgba(140,200,255,0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(vx, GROUND_Y, w * 0.7, 4, 0, 0, TAU); ctx.stroke();
    }
    if ((u.root ?? 0) > 0) {
      ctx.strokeStyle = '#2f5a2a';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (let i = -2; i <= 2; i++) {
        const bx = vx + i * w * 0.18;
        ctx.beginPath();
        ctx.moveTo(bx, GROUND_Y + 2);
        ctx.quadraticCurveTo(bx + 6 * Math.sign(i || 1), GROUND_Y - 8, bx - 2, GROUND_Y - 14 - Math.abs(i) * 2);
        ctx.stroke();
      }
    }
    if ((u.stun ?? 0) > 0) {
      ctx.fillStyle = '#ffe6a0';
      for (let i = 0; i < 3; i++) {
        const a = this.time * 5 + (i / 3) * TAU;
        ctx.beginPath(); ctx.arc(vx + Math.cos(a) * 9, GROUND_Y - h - 8 + Math.sin(a) * 3, 1.6, 0, TAU); ctx.fill();
      }
    }
    if ((u.dotT ?? 0) > 0 && Math.random() < dt * 10) {
      this.particles.push({ x: u.x + (Math.random() - 0.5) * w * 0.6, y: h * (0.3 + Math.random() * 0.5), vx: 0, vy: -20, life: 0, max: 0.6, size: 1.8, color: u.dk ? '#ff2e4d' : '#9cff6a', kind: 'ember', g: -120 });
    }
    if (has(def, 'regen') && u.hp < u.mhp && (u.noReg ?? 0) <= 0 && (u.stone ?? 0) <= 0 && Math.random() < dt * 5) {
      this.particles.push({ x: u.x + (Math.random() - 0.5) * w * 0.6, y: h * Math.random(), vx: 0, vy: 26, life: 0, max: 0.8, size: 1.4, color: '#8dff9a', kind: 'soul' });
    }
    if ((u.weak ?? 0) > 0 && Math.random() < dt * 6) {
      this.particles.push({ x: u.x + (Math.random() - 0.5) * w * 0.6, y: h * (0.5 + Math.random() * 0.5), vx: 0, vy: -18, life: 0, max: 0.7, size: 1.6, color: '#b48cff', kind: 'soul' });
    }
    if ((u.vuln ?? 0) > 0) {
      ctx.save(); ctx.strokeStyle = 'rgba(190,120,255,0.8)'; ctx.lineWidth = 1.2;
      const cy = GROUND_Y - h - 12; const r = 4;
      ctx.beginPath(); ctx.arc(vx, cy, r, 0, TAU); ctx.moveTo(vx, cy - r - 3); ctx.lineTo(vx, cy + r + 3); ctx.moveTo(vx - r - 3, cy); ctx.lineTo(vx + r + 3, cy); ctx.stroke(); ctx.restore();
    }
    if ((u.sund ?? 0) > 0) {
      ctx.save(); ctx.strokeStyle = 'rgba(255,170,120,0.85)'; ctx.lineWidth = 1.3;
      const cy = GROUND_Y - h * 0.55;
      ctx.beginPath(); ctx.moveTo(vx - 4, cy - 6); ctx.lineTo(vx + 1, cy - 1); ctx.lineTo(vx - 2, cy + 2); ctx.lineTo(vx + 4, cy + 7); ctx.stroke(); ctx.restore();
    }
    if ((u.flee ?? 0) > 0) {
      ctx.fillStyle = '#e8f0a0';
      ctx.font = '700 11px "Inter Tight", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('!', vx, GROUND_Y - h - 10 + Math.sin(this.time * 14) * 1.5);
    }
    if (has(def, 'hoard') && Math.random() < dt * 3) {
      this.particles.push({ x: u.x + (Math.random() - 0.5) * 40, y: 30 + Math.random() * 30, vx: 0, vy: 20, life: 0, max: 0.9, size: 1.6, color: '#ffd98a', kind: 'ember' });
    }
  }

  shrineX: number[] = [];

  private drawShrine(s: GameState, i: number) {
    const ctx = this.ctx;
    const sh = s.shrines[i];
    const x = this.vx(sh.x);
    this.shrineX[i] = sh.x;
    if (x < this.camX - 200 || x > this.camX + this.viewW + 200) return;
    const capMe = this.local === 0 ? -sh.cap : sh.cap; // >0 = toward me
    const ownerCol = sh.owner === -1 ? '#cfc8b8' : sh.owner === this.local ? TEAM.me.glow : TEAM.foe.glow;
    const t = this.time + i * 1.7;
    // capture zone on the ground
    ctx.save();
    ctx.strokeStyle = alpha(ownerCol, 0.22);
    ctx.setLineDash([3, 7]);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(x, GROUND_Y + 2, SHRINE_RADIUS, 7, 0, 0, TAU); ctx.stroke();
    ctx.restore();
    // halo
    this.aura(x, GROUND_Y - 60, 120, ownerCol, sh.owner === -1 ? 0.08 : 0.2);
    // altar: three stepped stones + two standing stones
    ctx.fillStyle = '#08070a';
    ctx.strokeStyle = alpha(this.pal.rim, 0.5);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - 34, GROUND_Y); ctx.lineTo(x - 30, GROUND_Y - 8); ctx.lineTo(x - 20, GROUND_Y - 8); ctx.lineTo(x - 18, GROUND_Y - 16);
    ctx.lineTo(x + 18, GROUND_Y - 16); ctx.lineTo(x + 20, GROUND_Y - 8); ctx.lineTo(x + 30, GROUND_Y - 8); ctx.lineTo(x + 34, GROUND_Y);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x + side * 40, GROUND_Y); ctx.lineTo(x + side * 42, GROUND_Y - 58); ctx.quadraticCurveTo(x + side * 48, GROUND_Y - 72, x + side * 52, GROUND_Y - 56); ctx.lineTo(x + side * 50, GROUND_Y);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    // brazier bowl
    ctx.beginPath(); ctx.moveTo(x - 12, GROUND_Y - 16); ctx.lineTo(x - 4, GROUND_Y - 34); ctx.lineTo(x + 4, GROUND_Y - 34); ctx.lineTo(x + 12, GROUND_Y - 16); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x, GROUND_Y - 36, 14, 4, 0, 0, TAU); ctx.fill(); ctx.stroke();
    // flame
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const fh = sh.owner === -1 ? 14 : 30;
    for (let k = 0; k < 3; k++) {
      const w = 9 - k * 2.5, hh = fh * (1 - k * 0.22) + Math.sin(t * 9 + k) * 3;
      ctx.fillStyle = alpha(k === 2 ? '#ffffff' : ownerCol, k === 0 ? 0.55 : 0.75);
      ctx.beginPath();
      ctx.moveTo(x - w, GROUND_Y - 38);
      ctx.quadraticCurveTo(x - w * 0.8, GROUND_Y - 38 - hh * 0.6, x + Math.sin(t * 5 + k) * 2, GROUND_Y - 38 - hh);
      ctx.quadraticCurveTo(x + w * 0.8, GROUND_Y - 38 - hh * 0.6, x + w, GROUND_Y - 38);
      ctx.fill();
    }
    ctx.restore();
    if (Math.random() < 0.25) this.particles.push({ x: sh.x + (Math.random() - 0.5) * 10, y: 50, vx: (Math.random() - 0.5) * 10, vy: 30 + Math.random() * 30, life: 0, max: 0.9, size: 1.3, color: ownerCol, kind: 'ember', g: -20 });
    // capture ring
    if (Math.abs(sh.cap) > 0.01 && Math.abs(sh.cap) < 0.999) {
      const toward = capMe > 0 ? TEAM.me.glow : TEAM.foe.glow;
      ctx.save();
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath(); ctx.arc(x, GROUND_Y - 112, 13, 0, TAU); ctx.stroke();
      ctx.strokeStyle = toward;
      ctx.shadowColor = toward; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.arc(x, GROUND_Y - 112, 13, -Math.PI / 2, -Math.PI / 2 + TAU * Math.abs(sh.cap)); ctx.stroke();
      ctx.restore();
    }
    // name plate
    ctx.font = '600 9px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = alpha(ownerCol, 0.75);
    ctx.fillText(SHRINE_NAMES[i], x, GROUND_Y - 84);
  }

  private drawHeroTarget(s: GameState) {
    const p = s.players[this.local];
    if (!p || p.heroTarget < 0 || !s.units.some((u) => u.owner === this.local && isHero(u))) return;
    const ctx = this.ctx;
    const x = this.vx(p.heroTarget);
    const k = (this.time * 1.2) % 1;
    ctx.save();
    ctx.strokeStyle = alpha(TEAM.me.glow, 0.8 * (1 - k));
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(x, GROUND_Y + 2, 10 + k * 16, 3 + k * 3, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = alpha(TEAM.me.glow, 0.85);
    ctx.beginPath(); ctx.moveTo(x, GROUND_Y - 4); ctx.lineTo(x - 5, GROUND_Y - 14); ctx.lineTo(x + 5, GROUND_Y - 14); ctx.fill();
    ctx.restore();
  }

  private drawToad(vx: number, face: number, o: Owner) {
    const ctx = this.ctx;
    const hop = Math.abs(Math.sin(this.time * 6)) * 4;
    ctx.save();
    ctx.translate(vx, GROUND_Y - hop);
    ctx.scale(face, 1);
    ctx.fillStyle = '#09080b';
    ctx.beginPath(); ctx.ellipse(0, -7, 11, 7, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(5, -13, 3.5, 0, TAU); ctx.arc(-1, -13, 3.5, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-8, -2, 6, 3, 0.3, 0, TAU); ctx.fill();
    ctx.fillStyle = o === this.local ? TEAM.me.eye : TEAM.foe.eye;
    ctx.fillRect(5, -14, 1.6, 1.6); ctx.fillRect(-1, -14, 1.6, 1.6);
    ctx.restore();
  }

  /** Darken everything the local player cannot see. */
  private drawFog() {
    const ctx = this.ctx;
    const iv = this.fog!;
    // hidden world intervals, then to view space
    const hidden: [number, number][] = [];
    let cur = -400;
    for (const [a, b] of iv) { if (a > cur) hidden.push([cur, a]); cur = Math.max(cur, b); }
    if (cur < WORLD_W + 400) hidden.push([cur, WORLD_W + 400]);
    // a low bank of night-mist over the battlefield; the sky stays clear
    const top = GROUND_Y - 300, bottom = LOGICAL_H + 20;
    const vg = ctx.createLinearGradient(0, top, 0, bottom);
    vg.addColorStop(0, 'rgba(5,5,10,0)');
    vg.addColorStop(0.45, 'rgba(5,5,10,0.62)');
    vg.addColorStop(0.75, 'rgba(5,5,10,0.74)');
    vg.addColorStop(1, 'rgba(5,5,10,0.6)');
    const edge = 110, steps = 8;
    for (const [a, b] of hidden) {
      let l = this.vx(a), r = this.vx(b);
      if (l > r) [l, r] = [r, l];
      if (r < this.camX - edge || l > this.camX + this.viewW + edge) continue;
      ctx.save();
      ctx.fillStyle = vg;
      ctx.fillRect(l + edge / 2, top, Math.max(0, r - l - edge), bottom - top);
      // feathered edges
      for (let k = 0; k < steps; k++) {
        ctx.globalAlpha = (k + 0.5) / steps;
        const w = edge / steps;
        ctx.fillRect(l - edge / 2 + k * w, top, w + 0.5, bottom - top);
        ctx.fillRect(r + edge / 2 - (k + 1) * w, top, w + 0.5, bottom - top);
      }
      // drifting veil
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = this.pal.fog;
      for (let k = 0; k < 4; k++) {
        const fx = l + ((this.time * 12 + k * 197) % Math.max(1, r - l));
        ctx.beginPath(); ctx.ellipse(fx, GROUND_Y - 30 - k * 22, 150, 26, 0, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawZone(z: GameState['zones'][number]) {
    const ctx = this.ctx;
    const x = this.vx(z.x);
    const fade = Math.min(1, z.t / 0.6);
    if (z.kind === 'clay') {
      ctx.fillStyle = `rgba(70,52,38,${0.75 * fade})`;
      ctx.beginPath(); ctx.ellipse(x, GROUND_Y + 2, z.r, 6, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = `rgba(120,95,70,${0.5 * fade})`;
      for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(x - z.r * 0.7 + i * z.r * 0.35, GROUND_Y - 1, 7, 3, 0, 0, TAU); ctx.fill(); }
      return;
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    this.aura(x, GROUND_Y - 6, z.r * 1.2, '#ff7a1a', 0.45 * fade);
    for (let i = 0; i < 9; i++) {
      const fx = x - z.r + (i / 8) * z.r * 2;
      const fh = (10 + Math.sin(this.time * 12 + i * 2.1) * 6 + (i % 3) * 4) * fade;
      ctx.fillStyle = alpha(i % 2 ? '#ffb347' : '#ff5a1a', 0.75);
      ctx.beginPath(); ctx.moveTo(fx - 5, GROUND_Y); ctx.quadraticCurveTo(fx - 2, GROUND_Y - fh * 0.6, fx, GROUND_Y - fh); ctx.quadraticCurveTo(fx + 2, GROUND_Y - fh * 0.6, fx + 5, GROUND_Y); ctx.fill();
    }
    ctx.restore();
  }

  private ink(o: Owner, rim: boolean): Ink {
    const team = o === this.local ? TEAM.me : TEAM.foe;
    if (rim) return { body: team.rim, back: team.rim, eye: team.rim, glow: team.rim, rim: true };
    return { body: '#09080b', back: '#020203', eye: team.eye, glow: team.glow, rim: false };
  }

  private drawBaseFor(s: GameState, o: Owner) {
    const ctx = this.ctx;
    const p = s.players[o];
    const face = dirOf(o) * (this.mirror ? -1 : 1);
    const bx = this.vx(o === 0 ? 70 : WORLD_W - 70);
    if (bx < this.camX - 400 || bx > this.camX + this.viewW + 400) return;
    const age = p.age;
    const accent = AGES[age].palette.accent;
    const team = o === this.local ? TEAM.me : TEAM.foe;
    // halo
    const hg = ctx.createRadialGradient(bx, GROUND_Y - 120, 10, bx, GROUND_Y - 120, 320);
    hg.addColorStop(0, alpha(team.glow, 0.12));
    hg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = hg;
    ctx.fillRect(bx - 330, GROUND_Y - 450, 660, 460);

    ctx.save();
    ctx.translate(bx, GROUND_Y);
    ctx.scale(face, 1);
    ctx.save();
    ctx.translate(-1.2, -1.6);
    drawBase(ctx, age, this.time, { body: team.rim, back: team.rim, eye: team.rim, glow: team.rim, rim: true }, p.slots);
    ctx.restore();
    drawBase(ctx, age, this.time, { body: '#07060a', back: '#020203', eye: team.eye, glow: mix(accent, team.glow, 0.35), rim: false }, p.slots);

    // turrets
    for (let i = 0; i < p.slots; i++) {
      const t = p.turrets[i];
      if (!t) continue;
      const [, ty] = turretPos(o, i);
      const lx = 40 - i * 18;
      ctx.save();
      ctx.translate(lx, -ty + 8);
      drawTurret(ctx, t.age, this.time + i, { body: '#07060a', back: '#020203', eye: team.eye, glow: mix(AGES[t.age].palette.accent, team.glow, 0.3), rim: false }, 0.15);
      ctx.restore();
    }
    ctx.restore();

    // banner flag in team colour
    ctx.save();
    ctx.translate(bx + face * -110, GROUND_Y - (age === 4 ? 70 : 200));
    ctx.strokeStyle = '#07060a';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -90); ctx.stroke();
    ctx.fillStyle = alpha(team.glow, 0.85);
    ctx.beginPath();
    ctx.moveTo(0, -88);
    for (let i = 0; i <= 10; i++) {
      const fx = face * i * 5;
      ctx.lineTo(fx, -88 + Math.sin(this.time * 4 - i * 0.6) * 3 * (i / 10));
    }
    for (let i = 10; i >= 0; i--) {
      const fx = face * i * 5;
      ctx.lineTo(fx, -62 + Math.sin(this.time * 4 - i * 0.6) * 3 * (i / 10) + (i === 10 ? -6 : 0));
    }
    ctx.fill();
    ctx.restore();
  }

  private drawProjectile(p: GameState['projs'][number], ex: number) {
    const ctx = this.ctx;
    const u = Math.min(1, (p.t + ex) / p.dur);
    let x: number, y: number, px: number, py: number;
    const pos = (k: number): [number, number] => {
      if (p.fromSky) {
        const e = k * k;
        return [p.x0 + (p.tx - p.x0) * e, p.y0 + (p.ty - p.y0) * e];
      }
      const d = Math.abs(p.tx - p.x0);
      return [p.x0 + (p.tx - p.x0) * k, p.y0 + (p.ty - p.y0) * k + Math.sin(Math.PI * k) * d * p.arc];
    };
    [x, y] = pos(u);
    [px, py] = pos(Math.max(0, u - 0.06));
    const sx = this.vx(x), sy = GROUND_Y - y;
    const psx = this.vx(px), psy = GROUND_Y - py;
    const ang = Math.atan2(sy - psy, sx - psx);
    const col = projColor(p.kind, this.pal);
    ctx.save();
    switch (p.kind) {
      case 'stone':
        ctx.fillStyle = '#0d0b0e';
        ctx.beginPath(); ctx.arc(sx, sy, 2.6, 0, TAU); ctx.fill();
        break;
      case 'bolt':
      case 'arrow': {
        ctx.translate(sx, sy); ctx.rotate(ang);
        ctx.strokeStyle = '#0d0b0e'; ctx.lineWidth = p.kind === 'bolt' ? 2.2 : 1.4;
        ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(4, 0); ctx.stroke();
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createLinearGradient(-40, 0, 0, 0);
        g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, alpha(col, 0.7));
        ctx.strokeStyle = g; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(-40, 0); ctx.lineTo(2, 0); ctx.stroke();
        break;
      }
      case 'rock':
        ctx.translate(sx, sy); ctx.rotate(this.time * 6 + p.id);
        ctx.fillStyle = '#0b090b';
        ctx.beginPath(); ctx.moveTo(-10, -6); ctx.lineTo(4, -11); ctx.lineTo(12, 2); ctx.lineTo(2, 10); ctx.lineTo(-9, 6); ctx.fill();
        ctx.strokeStyle = alpha(this.pal.rim, 0.6); ctx.lineWidth = 1; ctx.stroke();
        break;
      case 'bat': {
        ctx.translate(sx, sy); ctx.rotate(ang + Math.PI / 2 * 0);
        ctx.fillStyle = '#0a0508';
        const f = Math.sin(this.time * 30 + p.id) * 6;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-10, -6 - f); ctx.lineTo(-6, 0); ctx.lineTo(-10, 6 + f); ctx.fill();
        ctx.beginPath(); ctx.arc(0, 0, 3, 0, TAU); ctx.fill();
        ctx.fillStyle = col; ctx.fillRect(1, -1, 1.5, 1.5);
        break;
      }
      default: {
        // glowing orbs & streaks: blood, soul, fire, rune, star, meteor
        const r = p.kind === 'meteor' ? 10 : p.kind === 'fire' ? 9 : p.kind === 'star' ? 4 : 5;
        ctx.globalCompositeOperation = 'lighter';
        const tail = ctx.createLinearGradient(psx - (sx - psx) * 3, psy - (sy - psy) * 3, sx, sy);
        tail.addColorStop(0, 'rgba(0,0,0,0)');
        tail.addColorStop(1, alpha(col, 0.8));
        ctx.strokeStyle = tail;
        ctx.lineWidth = r * 1.4;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(psx - (sx - psx) * 3, psy - (sy - psy) * 3); ctx.lineTo(sx, sy); ctx.stroke();
        const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 3);
        g.addColorStop(0, '#fff');
        g.addColorStop(0.25, col);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(sx, sy, r * 3, 0, TAU); ctx.fill();
        if (p.kind === 'fire' || p.kind === 'meteor') {
          if (Math.random() < 0.7) this.particles.push({ x, y, vx: (Math.random() - 0.5) * 40, vy: 30 + Math.random() * 40, life: 0, max: 0.4 + Math.random() * 0.3, size: 2 + Math.random() * 3, color: col, kind: 'ember' });
        }
      }
    }
    ctx.restore();
  }

  private drawParticles(dt: number) {
    const ctx = this.ctx;
    const keep: Particle[] = [];
    for (const p of this.particles) {
      p.life += dt;
      if (p.life >= p.max) continue;
      keep.push(p);
      const k = p.life / p.max;
      p.x += p.vx * dt * (this.mirror ? 1 : 1);
      p.y += p.vy * dt;
      if (p.g) p.vy += p.g * dt;
      if (p.y < 0 && p.kind !== 'ring' && p.kind !== 'flash') { p.y = 0; p.vy *= -0.3; p.vx *= 0.6; }
      const sx = this.vx(p.x), sy = GROUND_Y - p.y;
      switch (p.kind) {
        case 'spark':
        case 'ember':
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = alpha(p.color, 1 - k);
          ctx.fillRect(sx - p.size / 2, sy - p.size / 2, p.size, p.size);
          break;
        case 'soul':
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = alpha(p.color, (1 - k) * 0.8);
          ctx.beginPath(); ctx.arc(sx + Math.sin(p.life * 6 + p.x) * 3, sy, p.size * (1 - k * 0.5), 0, TAU); ctx.fill();
          break;
        case 'debris':
          ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = p.color;
          ctx.fillRect(sx, sy, p.size, p.size);
          break;
        case 'dust':
          ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = alpha(p.color, 1 - k);
          ctx.beginPath(); ctx.arc(sx, sy, p.size * (0.6 + k), 0, TAU); ctx.fill();
          break;
        case 'ring':
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = alpha(p.color, (1 - k) * 0.8);
          ctx.lineWidth = 2 * (1 - k) + 0.5;
          ctx.beginPath(); ctx.ellipse(sx, sy, p.size * (0.3 + k), p.size * (0.3 + k) * 0.22, 0, 0, TAU); ctx.stroke();
          break;
        case 'flash': {
          ctx.globalCompositeOperation = 'lighter';
          const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, p.size);
          g.addColorStop(0, alpha(p.color, (1 - k) * 0.9));
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(sx, sy, p.size, 0, TAU); ctx.fill();
          break;
        }
        case 'text':
          ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = alpha(p.color, 1 - k * k);
          ctx.font = `600 ${p.size}px "JetBrains Mono", monospace`;
          ctx.textAlign = 'center';
          ctx.fillText(p.text ?? '', sx, sy);
          break;
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    this.particles = keep.length > 900 ? keep.slice(keep.length - 900) : keep;
  }

  private ridge(par: number, baseY: number, amp: number, color: string, seed: number, freq: number) {
    const ctx = this.ctx;
    const off = this.camX * par;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-10, LOGICAL_H + BG);
    for (let x = -10; x <= this.viewW + 20; x += 8) {
      const wx = x + off;
      const n = fbm(wx * freq, seed);
      const peaks = Math.pow(n, 1.6);
      ctx.lineTo(x, baseY - peaks * amp * 1.6);
    }
    ctx.lineTo(this.viewW + 20, LOGICAL_H + BG);
    ctx.fill();
  }

  private mist(par: number, y: number, pal: Palette, strength = 1) {
    const ctx = this.ctx;
    for (const b of this.fogBlobs) {
      const bx = ((b.x + this.time * b.sp - this.camX * par) % (this.viewW + b.r * 2) + this.viewW + b.r * 2) % (this.viewW + b.r * 2) - b.r;
      const by = y + (b.y - GROUND_Y) * 0.3;
      const g = ctx.createRadialGradient(bx, by, 0, bx, by, b.r);
      g.addColorStop(0, alpha(pal.fog, b.p * strength));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.save();
      ctx.translate(bx, by);
      ctx.scale(1, 0.32);
      ctx.translate(-bx, -by);
      ctx.beginPath(); ctx.arc(bx, by, b.r, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }

  private aurora(pal: Palette, W: number) {
    const ctx = this.ctx;
    const strength = this.ageTo === 4 ? this.ageMix : 1 - this.ageMix;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let band = 0; band < 3; band++) {
      ctx.beginPath();
      const base = 120 + band * 40;
      for (let x = 0; x <= W; x += 16) {
        const y = base + Math.sin(x * 0.004 + this.time * 0.3 + band) * 40 + Math.sin(x * 0.011 - this.time * 0.5) * 14;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = alpha(band === 1 ? pal.accent : pal.rim, 0.08 * strength);
      ctx.lineWidth = 50 - band * 10;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawProps(par: number, pal: Palette) {
    const ctx = this.ctx;
    const k = this.ageMix;
    const layers: [number, number][] = k >= 1 ? [[this.ageTo, 1]] : [[this.ageFrom, 1 - k], [this.ageTo, k]];
    for (const [age, a] of layers) {
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = mix(pal.mid, pal.far, 0.35);
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineCap = 'round';
      for (const pr of this.props) {
        const x = pr.x - this.camX * par;
        if (x < -200 || x > this.viewW + 200) continue;
        const y = 525 - fbm((x + this.camX * par) * 0.004, 13) ** 1.6 * 70 * 1.6 + 6;
        drawProp(ctx, age, x, y, pr.s, pr.v, this.time, pal);
      }
      ctx.restore();
    }
  }

  private drawAmbient(pal: Palette, dt: number, front: boolean) {
    const ctx = this.ctx;
    const kind = AGES[this.ageTo].particle;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < this.ambient.length; i++) {
      const a = this.ambient[i];
      if ((a.z > 1) !== front) continue;
      if (dt) {
        a.ph += dt * a.sp;
        if (kind === 'ember') { a.y -= dt * 0.04 * a.sp; a.x += dt * 0.01; }
        else if (kind === 'ash') { a.y += dt * 0.025 * a.sp; a.x += dt * 0.012; }
        else if (kind === 'void') { a.y -= dt * 0.012 * a.sp; }
        else { a.y += Math.sin(a.ph) * dt * 0.01; a.x += Math.cos(a.ph * 0.7) * dt * 0.006; }
        if (a.y < -0.05) a.y = 1.05;
        if (a.y > 1.05) a.y = -0.05;
      }
      const span = this.viewW + 200;
      const x = (((a.x * span * 3 - this.camX * a.z) % span) + span) % span - 100;
      const y = 200 + a.y * 480;
      const tw = 0.5 + Math.sin(a.ph * 3) * 0.5;
      const col = kind === 'ember' ? '#ff9a3c' : kind === 'ash' ? 'rgba(220,200,210,0.9)' : pal.accent;
      const r = (kind === 'ash' ? 1.2 : 1.3) * a.z;
      if (kind === 'ash') { ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = alpha('#c9b7bf', 0.35 * a.z); }
      else ctx.fillStyle = alpha(col, (kind === 'firefly' ? tw : 0.7) * 0.8);
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      if (kind === 'firefly' || kind === 'spore' || kind === 'void') {
        ctx.fillStyle = alpha(col, 0.07 * tw);
        ctx.beginPath(); ctx.arc(x, y, r * 3.2, 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
  }
}

function projColor(k: ProjKind, pal: Palette): string {
  switch (k) {
    case 'blood': case 'bat': return '#ff2e4d';
    case 'soul': return '#7dfff0';
    case 'fire': case 'meteor': return '#ff8a2a';
    case 'rune': return '#ffb347';
    case 'star': return '#d9e6ff';
    case 'arrow': return '#bfefff';
    case 'bolt': return '#ffc47a';
    case 'wisp': return '#a8ffcf';
    case 'hex': return '#b48cff';
    case 'foxfire': return '#6fb8ff';
    default: return pal.rim;
  }
}

// mid-ground scenery per age
function drawProp(ctx: CanvasRenderingContext2D, age: number, x: number, y: number, s: number, v: number, t: number, pal: Palette) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  switch (age) {
    case 0: // giant mushrooms & gnarled trees
      if (v < 0.5) {
        ctx.fillRect(-4, -60, 8, 60);
        ctx.beginPath(); ctx.ellipse(0, -62, 34, 16, 0, Math.PI, 0); ctx.fill();
        ctx.fillStyle = alpha(pal.accent, 0.25 + Math.sin(t * 2 + x) * 0.1);
        for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(-16 + i * 15, -66, 2, 0, Math.PI * 2); ctx.fill(); }
      } else {
        ctx.lineWidth = 7;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-10, -60, 8, -110); ctx.stroke();
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(4, -80); ctx.quadraticCurveTo(30, -90, 40, -120); ctx.moveTo(0, -60); ctx.quadraticCurveTo(-30, -70, -40, -96); ctx.stroke();
      }
      break;
    case 1: // rock spires & distant chimneys
      ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(-10, -90 - v * 60); ctx.lineTo(4, -70); ctx.lineTo(14, -120 - v * 40); ctx.lineTo(30, 0); ctx.fill();
      if (v > 0.7) {
        ctx.fillRect(40, -100, 14, 100);
        ctx.fillStyle = alpha('#ff8a2a', 0.35 + Math.sin(t * 3 + x) * 0.1);
        ctx.fillRect(43, -104, 8, 4);
      }
      break;
    case 2: { // tall slender trees
      ctx.fillRect(-2.5, -170, 5, 170);
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const yy = -60 - i * 26;
        const w = 30 - i * 5;
        ctx.moveTo(-w, yy + 20); ctx.lineTo(0, yy - 14); ctx.lineTo(w, yy + 20);
      }
      ctx.fill();
      break;
    }
    case 3: // dead trees, graves, crosses
      if (v < 0.45) {
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(4, -90); ctx.stroke();
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(3, -60); ctx.lineTo(-28, -94); ctx.moveTo(4, -76); ctx.lineTo(30, -110); ctx.moveTo(-14, -78); ctx.lineTo(-20, -104); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-10, -20); ctx.arc(0, -20, 10, Math.PI, 0); ctx.lineTo(10, 0); ctx.fill();
        if (v > 0.75) { ctx.fillRect(28, -46, 4, 46); ctx.fillRect(20, -38, 20, 4); }
      }
      break;
    default: { // floating isles & broken pillars
      const bob = Math.sin(t * 0.8 + x * 0.01) * 6;
      if (v < 0.5) {
        ctx.beginPath(); ctx.moveTo(-40, -130 + bob); ctx.lineTo(40, -130 + bob); ctx.lineTo(10, -90 + bob); ctx.lineTo(-6, -70 + bob); ctx.lineTo(-20, -96 + bob); ctx.fill();
      } else {
        ctx.fillRect(-8, -80 - v * 30, 16, 80 + v * 30);
        ctx.fillRect(-12, -84 - v * 30, 24, 6);
      }
      break;
    }
  }
  ctx.restore();
}

const unitH = (def: (typeof UNIT_BY_ID)[string]) => rigH(def);
const STONE: Ink = { body: '#55535a', back: '#3a383e', eye: '#55535a', glow: '#55535a', rim: true };
const STONE_RIM: Ink = { body: '#a9a6ad', back: '#a9a6ad', eye: '', glow: '', rim: true };
const FX_LABEL: Partial<Record<StatusFx, [string, string]>> = {
  miss: ['ESQUIVE', '#d8d2c6'],
  stone: ['PÉTRIFIÉ', '#c9c5cc'],
  revive: ['RENAISSANCE', '#7dfff0'],
  raise: ['RELEVÉ', '#7dfff0'],
  devour: ['DÉVORE', '#ff7a8a'],
  root: ['ENTRAVÉ', '#8fd38a'],
  stun: ['ÉTOURDI', '#ffe6a0'],
  pierce: ['PERCÉ', '#ffc47a'],
  silver: ['ARGENT ×2,5', '#e6ecff'],
  crit: ['×2', '#ffb347'],
  ronde: ['RONDE', '#a8ffcf'],
  panic: ['PANIQUE', '#e8f0a0'],
  toad: ['CRAPAUD !', '#9cff6a'],
  curse: ['MAUDIT', '#b48cff'],
  sunder: ['BRISE-ARMURE', '#ffaa78'],
  rally: ['RALLIEMENT', '#ffe3a0'],
  gore: ['ENCORNÉ', '#ffb347'],
};

const SHRINE_NAMES = ['SANCTUAIRE DES SAULES', 'PIERRE DU MILIEU', 'SANCTUAIRE DES CORBEAUX'];
