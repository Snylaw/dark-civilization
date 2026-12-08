import { AGES, rigH, UnitDef } from '../game/data';
import { drawTurret, drawUnitShape, Ink, Pose } from '../render/creatures';
import { alpha } from '../render/color';

const ME: Ink = { body: '#0a090d', back: '#030304', eye: '#ffc46b', glow: '#ffb347', rim: false };
const RIM: Ink = { body: 'rgba(255,196,120,0.8)', back: 'rgba(255,196,120,0.8)', eye: '', glow: '', rim: true };

export function fitCanvas(c: HTMLCanvasElement) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const r = c.getBoundingClientRect();
  const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  return dpr;
}

/** Draws an animated creature portrait. */
export function drawPortrait(c: HTMLCanvasElement, def: UnitDef, t: number, opts: { attack?: boolean; big?: boolean } = {}) {
  const ctx = c.getContext('2d')!;
  const W = c.width, H = c.height;
  const pal = AGES[def.age].palette;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);

  // backdrop
  const g = ctx.createRadialGradient(W * 0.55, H * 0.45, 0, W * 0.55, H * 0.45, Math.max(W, H) * 0.75);
  g.addColorStop(0, alpha(pal.skyLow, opts.big ? 0.75 : 0.55));
  g.addColorStop(0.6, alpha(pal.skyMid, 0.35));
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  if (opts.big) {
    // moon disc
    ctx.fillStyle = alpha(pal.moon, 0.85);
    ctx.beginPath(); ctx.arc(W * 0.7, H * 0.3, H * 0.13, 0, Math.PI * 2); ctx.fill();
    const mg = ctx.createRadialGradient(W * 0.7, H * 0.3, 0, W * 0.7, H * 0.3, H * 0.5);
    mg.addColorStop(0, pal.glow); mg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mg; ctx.fillRect(0, 0, W, H);
  }

  const groundY = H * (opts.big ? 0.84 : 0.88);
  ctx.fillStyle = '#050407';
  ctx.fillRect(0, groundY, W, H - groundY);
  ctx.fillStyle = alpha(pal.rim, 0.35);
  ctx.fillRect(0, groundY, W, 1);

  const isDragon = def.rig === 'dragon';
  const h = isDragon ? 150 : rigH(def) + 20;
  const w = isDragon ? 260 : def.width * 2.4;
  const s = Math.min((groundY * 0.82) / h, (W * 0.8) / w);

  const cycle = 1.6;
  const atkT = opts.attack ? (t % cycle) / cycle : 1;
  const pose: Pose = {
    t,
    walk: t * 6 * (def.speed / 50),
    moving: !opts.attack,
    atk: atkT,
    attacking: !!opts.attack,
    ranged: !!def.projectile && !isDragon,
  };
  ctx.save();
  ctx.translate(W * (isDragon ? 0.52 : 0.47), groundY);
  ctx.scale(s, s);
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath(); ctx.ellipse(0, 1, def.width * 0.6, 3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.translate(-0.8, -1.3); drawUnitShape(ctx, def, pose, RIM); ctx.restore();
  drawUnitShape(ctx, def, pose, ME);
  ctx.restore();
}

export function drawTurretIcon(c: HTMLCanvasElement, age: number, t: number) {
  const ctx = c.getContext('2d')!;
  const W = c.width, H = c.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2, H * 0.86);
  const s = H / 72;
  ctx.scale(s, s);
  ctx.fillStyle = '#0a090d';
  ctx.fillRect(-26, 0, 52, 5);
  ctx.save(); ctx.translate(-0.8, -1.2); drawTurret(ctx, age, t, RIM, 0.15); ctx.restore();
  drawTurret(ctx, age, t, { ...ME, glow: AGES[age].palette.accent }, 0.15);
  ctx.restore();
}
