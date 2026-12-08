// Procedural silhouette art. Origin = feet on the ground, facing +x, y up is negative.
import type { HeadStyle, Rig, UnitDef, Weapon } from '../game/data';

export interface Ink {
  body: string;  // main silhouette
  back: string;  // far limbs
  eye: string;   // glowing eyes
  glow: string;  // magic glows
  rim: boolean;  // rim pass: no eyes / glows
}

type C = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
export const TURRET_Y0 = 92;
export const TURRET_DY = 54;

function limb(ctx: C, x1: number, y1: number, x2: number, y2: number, w: number) {
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}
function limb2(ctx: C, x1: number, y1: number, kx: number, ky: number, x2: number, y2: number, w: number) {
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(kx, ky, x2, y2);
  ctx.stroke();
}
function circle(ctx: C, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}
function eyes(ctx: C, ink: Ink, pts: [number, number][], r = 1.4) {
  if (ink.rim) return;
  ctx.save();
  ctx.fillStyle = ink.eye;
  ctx.shadowColor = ink.eye;
  ctx.shadowBlur = 8;
  for (const [x, y] of pts) circle(ctx, x, y, r);
  ctx.restore();
}
function glowOrb(ctx: C, ink: Ink, x: number, y: number, r: number, color = ink.glow) {
  if (ink.rim) return;
  ctx.save();
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
  g.addColorStop(0, color);
  g.addColorStop(0.3, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g;
  circle(ctx, x, y, r * 3);
  ctx.restore();
}

// ─── Heads ──────────────────────────────────────────────────

function drawHead(ctx: C, style: HeadStyle, r: number, ink: Ink, t: number) {
  ctx.fillStyle = ink.body;
  ctx.strokeStyle = ink.body;
  ctx.lineCap = 'round';
  switch (style) {
    case 'goblin': {
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.05, r * 0.95, 0, 0, TAU);
      ctx.fill();
      // long ears, swept back
      ctx.beginPath();
      ctx.moveTo(-r * 0.4, -r * 0.3);
      ctx.lineTo(-r * 2.4, -r * 1.0 + Math.sin(t * 2) * 1.2);
      ctx.lineTo(-r * 0.2, r * 0.3);
      ctx.fill();
      // hooked nose
      ctx.beginPath();
      ctx.moveTo(r * 0.7, -r * 0.2);
      ctx.quadraticCurveTo(r * 2.0, r * 0.1, r * 1.1, r * 0.7);
      ctx.lineTo(r * 0.6, r * 0.3);
      ctx.fill();
      eyes(ctx, ink, [[r * 0.55, -r * 0.25]], 1.6);
      break;
    }
    case 'kobold': {
      ctx.beginPath();
      ctx.moveTo(-r, -r * 0.2);
      ctx.quadraticCurveTo(-r * 0.6, -r * 1.2, r * 0.4, -r * 0.7);
      ctx.lineTo(r * 2.0, -r * 0.1);
      ctx.lineTo(r * 1.9, r * 0.35);
      ctx.lineTo(r * 0.2, r * 0.8);
      ctx.quadraticCurveTo(-r, r * 0.8, -r, -r * 0.2);
      ctx.fill();
      // horns
      limb2(ctx, -r * 0.2, -r * 0.7, -r * 1.2, -r * 1.4, -r * 1.7, -r * 0.8, 2.2);
      eyes(ctx, ink, [[r * 0.6, -r * 0.3]], 1.4);
      break;
    }
    case 'troll': {
      ctx.beginPath();
      ctx.ellipse(r * 0.3, 0, r * 1.2, r * 0.9, 0.2, 0, TAU);
      ctx.fill();
      ctx.beginPath(); // heavy jaw
      ctx.ellipse(r * 0.8, r * 0.6, r * 0.9, r * 0.6, 0, 0, TAU);
      ctx.fill();
      if (!ink.rim) {
        ctx.fillStyle = ink.back === ink.body ? ink.body : '#d9d2b8';
        ctx.beginPath(); // tusk
        ctx.moveTo(r * 1.3, r * 0.5);
        ctx.lineTo(r * 1.55, -r * 0.35);
        ctx.lineTo(r * 1.0, r * 0.4);
        ctx.fill();
      }
      eyes(ctx, ink, [[r * 1.0, -r * 0.2]], 1.5);
      break;
    }
    case 'dwarf':
    case 'dwarfHood': {
      // beard
      ctx.beginPath();
      ctx.moveTo(r * 0.9, 0);
      ctx.quadraticCurveTo(r * 1.4, r * 1.6, r * 0.2, r * 2.3);
      ctx.quadraticCurveTo(-r * 0.4, r * 1.2, -r * 0.4, r * 0.2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
      if (style === 'dwarf') {
        ctx.beginPath(); // helmet dome
        ctx.arc(0, -r * 0.1, r * 1.15, Math.PI, TAU);
        ctx.fill();
        limb2(ctx, r * 0.6, -r * 0.7, r * 1.8, -r * 1.2, r * 1.6, -r * 2.2, 2.4); // horn
        limb2(ctx, -r * 0.6, -r * 0.7, -r * 1.6, -r * 1.3, -r * 1.3, -r * 2.2, 2.4);
      } else {
        ctx.beginPath(); // hood
        ctx.moveTo(-r * 1.3, r * 0.6);
        ctx.quadraticCurveTo(-r * 1.4, -r * 1.6, r * 0.3, -r * 1.4);
        ctx.quadraticCurveTo(r * 1.3, -r * 1.0, r * 1.1, -r * 0.1);
        ctx.lineTo(-r * 0.2, r * 0.6);
        ctx.fill();
      }
      eyes(ctx, ink, [[r * 0.6, -r * 0.05]], 1.3);
      break;
    }
    case 'golem': {
      ctx.beginPath();
      ctx.moveTo(-r * 1.1, r * 0.8);
      ctx.lineTo(-r * 0.9, -r * 0.9);
      ctx.lineTo(r * 0.8, -r * 1.1);
      ctx.lineTo(r * 1.2, r * 0.6);
      ctx.closePath();
      ctx.fill();
      eyes(ctx, ink, [[r * 0.6, -r * 0.2]], 2.2);
      if (!ink.rim) { // rune on brow
        ctx.save();
        ctx.strokeStyle = ink.glow; ctx.shadowColor = ink.glow; ctx.shadowBlur = 6; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(-r * 0.2, -r * 0.7); ctx.lineTo(0, -r * 0.35); ctx.lineTo(r * 0.2, -r * 0.7); ctx.stroke();
        ctx.restore();
      }
      break;
    }
    case 'elf':
    case 'elfHood': {
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.85, r, 0, 0, TAU);
      ctx.fill();
      // long ear
      ctx.beginPath();
      ctx.moveTo(-r * 0.2, -r * 0.1);
      ctx.lineTo(-r * 1.0, -r * 1.9);
      ctx.lineTo(-r * 0.5, r * 0.2);
      ctx.fill();
      if (style === 'elf') { // flowing hair
        ctx.beginPath();
        ctx.moveTo(r * 0.4, -r * 0.9);
        ctx.quadraticCurveTo(-r * 1.5, -r * 1.2, -r * 2.6, r * 1.8 + Math.sin(t * 3) * 2);
        ctx.quadraticCurveTo(-r * 1.0, r * 0.5, -r * 0.6, r * 0.6);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(r * 0.9, r * 0.1);
        ctx.quadraticCurveTo(r * 0.8, -r * 1.5, -r * 0.6, -r * 1.2);
        ctx.quadraticCurveTo(-r * 2.4, -r * 0.3, -r * 2.2, r * 2.2 + Math.sin(t * 3) * 2);
        ctx.lineTo(-r * 0.4, r * 0.9);
        ctx.fill();
      }
      eyes(ctx, ink, [[r * 0.5, -r * 0.1]], 1.2);
      break;
    }
    case 'tree': {
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.2, r * 1.0, r * 1.3, 0, 0, TAU);
      ctx.fill();
      ctx.lineCap = 'round';
      const sway = Math.sin(t * 1.3) * 0.08;
      const branch = (a: number, len: number, w: number) => {
        const x = Math.sin(a + sway) * len, y = -Math.cos(a + sway) * len - r;
        limb2(ctx, 0, -r, x * 0.4, y * 0.8, x, y, w);
        limb(ctx, x * 0.7, y * 0.85, x * 0.7 + len * 0.3 * Math.sign(a || 1), y - len * 0.35, w * 0.5);
      };
      branch(-0.6, r * 2.6, 4);
      branch(0.5, r * 2.3, 3.5);
      branch(-0.1, r * 3.0, 3);
      branch(1.1, r * 1.8, 2.5);
      // leaves clusters
      ctx.beginPath();
      ctx.ellipse(-r * 1.6, -r * 3.4, r * 1.2, r * 0.8, 0.3, 0, TAU);
      ctx.ellipse(r * 1.4, -r * 3.1, r * 1.1, r * 0.7, -0.3, 0, TAU);
      ctx.ellipse(-r * 0.2, -r * 4.2, r * 1.3, r * 0.8, 0, 0, TAU);
      ctx.fill();
      eyes(ctx, ink, [[r * 0.45, -r * 0.1], [-r * 0.05, -r * 0.1]], 1.7);
      break;
    }
    case 'ghoul': {
      ctx.beginPath();
      ctx.ellipse(r * 0.2, 0, r * 0.9, r * 1.05, 0.4, 0, TAU);
      ctx.fill();
      ctx.beginPath(); // open jaw
      ctx.moveTo(r * 0.3, r * 0.4);
      ctx.lineTo(r * 1.5, r * 1.3 + Math.sin(t * 6) * 1.5);
      ctx.lineTo(r * 0.0, r * 0.9);
      ctx.fill();
      eyes(ctx, ink, [[r * 0.75, -r * 0.15]], 1.3);
      break;
    }
    case 'vampire': {
      // towering collar
      ctx.beginPath();
      ctx.moveTo(-r * 0.4, r * 1.2);
      ctx.lineTo(-r * 2.0, -r * 1.6);
      ctx.lineTo(-r * 0.8, -r * 0.2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.8, r * 1.05, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath(); // widow's peak hair
      ctx.moveTo(r * 0.8, -r * 0.4);
      ctx.quadraticCurveTo(r * 0.2, -r * 1.6, -r * 1.0, -r * 0.6);
      ctx.lineTo(-r * 0.9, r * 0.6);
      ctx.fill();
      eyes(ctx, ink, [[r * 0.5, -r * 0.1]], 1.3);
      break;
    }
    case 'wolf': {
      ctx.beginPath();
      ctx.moveTo(-r * 0.9, r * 0.6);
      ctx.quadraticCurveTo(-r * 1.0, -r * 0.9, r * 0.2, -r * 0.8);
      ctx.lineTo(r * 2.2, -r * 0.1);
      ctx.lineTo(r * 2.1, r * 0.35);
      ctx.lineTo(r * 1.2, r * 0.5);
      ctx.lineTo(r * 1.9, r * 0.9 + Math.sin(t * 5) * 1.5); // jaw
      ctx.lineTo(r * 0.2, r * 1.0);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath(); // ears
      ctx.moveTo(-r * 0.6, -r * 0.5);
      ctx.lineTo(-r * 0.6, -r * 2.0);
      ctx.lineTo(r * 0.2, -r * 0.7);
      ctx.moveTo(r * 0.0, -r * 0.7);
      ctx.lineTo(r * 0.3, -r * 2.0);
      ctx.lineTo(r * 0.8, -r * 0.6);
      ctx.fill();
      eyes(ctx, ink, [[r * 0.9, -r * 0.3]], 1.6);
      break;
    }
    case 'knight': {
      ctx.beginPath();
      ctx.moveTo(-r * 0.9, r * 0.9);
      ctx.lineTo(-r * 0.9, -r * 0.6);
      ctx.quadraticCurveTo(0, -r * 1.5, r * 1.0, -r * 0.5);
      ctx.lineTo(r * 1.2, r * 0.9);
      ctx.closePath();
      ctx.fill();
      // plume
      ctx.beginPath();
      ctx.moveTo(-r * 0.1, -r * 1.0);
      ctx.quadraticCurveTo(-r * 1.6, -r * 2.6, -r * 3.6, -r * 0.4 + Math.sin(t * 3) * 2);
      ctx.quadraticCurveTo(-r * 1.6, -r * 1.4, -r * 0.6, -r * 0.6);
      ctx.fill();
      if (!ink.rim) { // visor slit glow
        ctx.save();
        ctx.fillStyle = ink.eye; ctx.shadowColor = ink.eye; ctx.shadowBlur = 10;
        ctx.fillRect(r * 0.2, -r * 0.2, r * 1.0, r * 0.22);
        ctx.restore();
      }
      break;
    }
    case 'skull': {
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.1, r * 0.9, r, 0, 0, TAU);
      ctx.fill();
      ctx.fillRect(r * 0.0, r * 0.5, r * 0.9, r * 0.5); // jaw
      if (!ink.rim) {
        ctx.fillStyle = '#000';
        ctx.beginPath(); ctx.arc(r * 0.45, -r * 0.15, r * 0.28, 0, TAU); ctx.fill();
      }
      eyes(ctx, ink, [[r * 0.45, -r * 0.15]], 1.1);
      break;
    }
    case 'lich': {
      ctx.beginPath(); // skull
      ctx.ellipse(0, 0, r * 0.9, r, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath(); // hood
      ctx.moveTo(r * 1.0, r * 0.4);
      ctx.quadraticCurveTo(r * 1.0, -r * 1.7, -r * 0.7, -r * 1.4);
      ctx.quadraticCurveTo(-r * 2.0, -r * 0.5, -r * 1.4, r * 1.8);
      ctx.lineTo(r * 0.2, r * 0.9);
      ctx.fill();
      // crown spikes
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        const bx = -r * 0.5 + i * r * 0.5;
        ctx.moveTo(bx - r * 0.25, -r * 1.25);
        ctx.lineTo(bx, -r * 2.1 - (i === 1 ? r * 0.4 : 0));
        ctx.lineTo(bx + r * 0.25, -r * 1.3);
        ctx.fill();
      }
      eyes(ctx, ink, [[r * 0.45, -r * 0.05], [r * 0.0, -r * 0.05]], 1.5);
      break;
    }
    case 'korrigan': {
      ctx.beginPath(); // round face + wild hair
      ctx.ellipse(0, 0, r * 0.95, r * 0.9, 0, 0, TAU);
      ctx.fill();
      for (let i = 0; i < 5; i++) {
        const a = -2.6 + i * 0.45;
        limb(ctx, Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6, Math.cos(a) * r * 1.7, Math.sin(a) * r * 1.5 + Math.sin(t * 3 + i) * 1.2, 2.2);
      }
      ctx.beginPath(); // pointed red cap, bent back
      ctx.moveTo(-r * 0.9, -r * 0.5);
      ctx.quadraticCurveTo(-r * 0.2, -r * 2.6, -r * 1.9, -r * 2.2 + Math.sin(t * 2) * 1.5);
      ctx.quadraticCurveTo(-r * 0.4, -r * 1.8, r * 0.8, -r * 0.6);
      ctx.fill();
      ctx.beginPath(); // long nose
      ctx.moveTo(r * 0.7, -r * 0.1); ctx.lineTo(r * 1.7, r * 0.35); ctx.lineTo(r * 0.7, r * 0.45); ctx.fill();
      eyes(ctx, ink, [[r * 0.5, -r * 0.2]], 1.5);
      break;
    }
    case 'menhir': {
      ctx.beginPath(); // the stone's tip is the head: carved runes for eyes
      ctx.moveTo(-r * 1.4, r * 1.2);
      ctx.lineTo(-r * 1.1, -r * 1.6);
      ctx.quadraticCurveTo(0, -r * 2.6, r * 1.1, -r * 1.4);
      ctx.lineTo(r * 1.4, r * 1.2);
      ctx.fill();
      if (!ink.rim) {
        ctx.save(); ctx.strokeStyle = ink.glow; ctx.shadowColor = ink.glow; ctx.shadowBlur = 8; ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.3, -r * 0.2); ctx.lineTo(r * 0.3, -r * 0.8); ctx.lineTo(r * 0.7, -r * 0.2);
        ctx.moveTo(0, r * 0.3); ctx.arc(0, r * 0.5, r * 0.25, -Math.PI / 2, Math.PI * 1.5);
        ctx.stroke(); ctx.restore();
      }
      eyes(ctx, ink, [[r * 0.75, -r * 0.6]], 1.6);
      break;
    }
    case 'orc':
    case 'ogre': {
      const big = style === 'ogre';
      ctx.beginPath(); // low brow, wide jaw
      ctx.ellipse(r * 0.2, 0, r * (big ? 1.15 : 1.0), r * 0.9, 0.1, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(r * 0.6, r * 0.55, r * 0.95, r * 0.55, 0, 0, TAU);
      ctx.fill();
      if (!big) { // swept ears + topknot
        ctx.beginPath(); ctx.moveTo(-r * 0.5, -r * 0.1); ctx.lineTo(-r * 1.6, -r * 0.6); ctx.lineTo(-r * 0.4, r * 0.4); ctx.fill();
        limb2(ctx, -r * 0.2, -r * 0.8, -r * 0.6, -r * 1.7, -r * 1.4, -r * 1.5 + Math.sin(t * 3) * 1.5, 2.4);
      } else { // ragged scalp
        for (let i = 0; i < 3; i++) limb(ctx, -r * 0.4 + i * r * 0.4, -r * 0.7, -r * 0.6 + i * r * 0.45, -r * 1.3, 1.6);
      }
      if (!ink.rim) {
        ctx.fillStyle = '#e8dfc4';
        ctx.beginPath(); ctx.moveTo(r * 1.1, r * 0.7); ctx.lineTo(r * 1.25, -r * (big ? 0.1 : 0.25)); ctx.lineTo(r * 0.85, r * 0.6); ctx.fill();
      }
      eyes(ctx, ink, [[r * 0.75, -r * 0.2]], big ? 1.4 : 1.5);
      break;
    }
    case 'satyr':
    case 'goat': {
      const big = style === 'goat';
      ctx.beginPath(); // long goat muzzle
      ctx.moveTo(-r * 0.8, -r * 0.4);
      ctx.quadraticCurveTo(r * 0.2, -r * 1.1, r * 1.0, -r * 0.3);
      ctx.lineTo(r * 1.7, r * 0.6);
      ctx.lineTo(r * 1.2, r * 0.95);
      ctx.quadraticCurveTo(0, r * 1.0, -r * 0.8, r * 0.5);
      ctx.fill();
      ctx.beginPath(); // beard
      ctx.moveTo(r * 0.9, r * 0.8); ctx.lineTo(r * 0.7, r * (big ? 2.2 : 1.7)); ctx.lineTo(r * 0.3, r * 0.8); ctx.fill();
      ctx.lineWidth = big ? 3.4 : 2.4; // ridged horns
      limb2(ctx, -r * 0.1, -r * 0.7, -r * 0.8, -r * (big ? 2.6 : 2.0), -r * (big ? 2.2 : 1.7), -r * (big ? 1.6 : 1.3), big ? 3.4 : 2.4);
      if (big) {
        limb2(ctx, r * 0.3, -r * 0.7, r * 0.6, -r * 2.4, -r * 0.4, -r * 2.9, 2.8);
        if (!ink.rim) { // the candle between the horns
          ctx.save(); ctx.fillStyle = ink.glow; ctx.shadowColor = ink.glow; ctx.shadowBlur = 14;
          ctx.beginPath(); ctx.ellipse(-r * 0.05, -r * 2.1 + Math.sin(t * 9) * 0.6, r * 0.18, r * 0.42, 0, 0, TAU); ctx.fill(); ctx.restore();
        }
      }
      eyes(ctx, ink, [[r * 0.45, -r * 0.2]], 1.4);
      break;
    }
    case 'bull': {
      ctx.beginPath(); // broad bull head, muzzle down
      ctx.ellipse(r * 0.2, -r * 0.1, r * 1.15, r * 0.95, 0.3, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(r * 1.0, r * 0.7, r * 0.7, r * 0.6, 0.4, 0, TAU);
      ctx.fill();
      limb2(ctx, -r * 0.2, -r * 0.6, -r * 1.3, -r * 1.0, -r * 0.9, -r * 2.2, 3.2); // horns
      limb2(ctx, r * 0.5, -r * 0.7, r * 1.4, -r * 1.3, r * 1.1, -r * 2.3, 3.2);
      if (!ink.rim) { ctx.save(); ctx.strokeStyle = '#d6c79a'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(r * 1.45, r * 0.75, r * 0.25, -1, 2.2); ctx.stroke(); ctx.restore(); }
      eyes(ctx, ink, [[r * 0.75, -r * 0.15]], 1.6);
      break;
    }
    case 'imp': {
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.95, r * 0.85, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath(); ctx.moveTo(r * 0.6, 0); ctx.lineTo(r * 1.5, r * 0.4); ctx.lineTo(r * 0.5, r * 0.6); ctx.fill(); // snout
      ctx.beginPath(); ctx.moveTo(-r * 0.4, -r * 0.2); ctx.lineTo(-r * 1.9, -r * 0.4); ctx.lineTo(-r * 0.3, r * 0.3); ctx.fill(); // bat ear
      limb2(ctx, 0, -r * 0.7, r * 0.2, -r * 1.5, r * 0.8, -r * 1.7, 2); // horns
      limb2(ctx, -r * 0.5, -r * 0.6, -r * 0.6, -r * 1.4, -r * 0.1, -r * 1.8, 2);
      eyes(ctx, ink, [[r * 0.5, -r * 0.2]], 1.6);
      break;
    }
    case 'witch': {
      ctx.beginPath(); // hooked face
      ctx.ellipse(0, 0, r * 0.85, r * 0.95, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath(); ctx.moveTo(r * 0.6, -r * 0.2); ctx.quadraticCurveTo(r * 2.0, r * 0.1, r * 1.3, r * 0.8); ctx.lineTo(r * 0.6, r * 0.3); ctx.fill();
      ctx.beginPath(); // stringy hair
      ctx.moveTo(-r * 0.2, -r * 0.6); ctx.quadraticCurveTo(-r * 2.0, r * 0.5, -r * 1.3 + Math.sin(t * 2) * 1.5, r * 2.4); ctx.lineTo(-r * 0.4, r * 0.6); ctx.fill();
      ctx.beginPath(); // the hat: wide brim, crooked cone
      ctx.ellipse(-r * 0.1, -r * 0.75, r * 2.1, r * 0.35, -0.12, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-r * 0.9, -r * 0.8);
      ctx.lineTo(-r * 0.2, -r * 2.6);
      ctx.quadraticCurveTo(-r * 0.6, -r * 3.4, -r * 1.6 + Math.sin(t * 1.5), -r * 3.3);
      ctx.quadraticCurveTo(-r * 0.2, -r * 2.9, r * 0.7, -r * 0.9);
      ctx.fill();
      eyes(ctx, ink, [[r * 0.45, -r * 0.2]], 1.4);
      break;
    }
    case 'oni': {
      ctx.beginPath(); // square fanged mask-like face
      ctx.moveTo(-r * 0.9, -r * 0.8); ctx.lineTo(r * 0.9, -r * 0.9); ctx.lineTo(r * 1.25, r * 0.2);
      ctx.lineTo(r * 1.0, r * 1.05); ctx.lineTo(-r * 0.7, r * 1.0); ctx.closePath(); ctx.fill();
      for (let i = 0; i < 6; i++) { // wild mane
        const a = Math.PI * 0.7 + i * 0.38;
        limb(ctx, Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6 - r * 0.2, Math.cos(a) * r * 1.8, Math.sin(a) * r * 1.5 - r * 0.2 + Math.sin(t * 3 + i), 2.6);
      }
      limb2(ctx, r * 0.1, -r * 0.8, r * 0.3, -r * 1.6, r * 0.9, -r * 2.0, 2.6); // horns
      limb2(ctx, -r * 0.5, -r * 0.8, -r * 0.4, -r * 1.7, r * 0.0, -r * 2.2, 2.4);
      if (!ink.rim) {
        ctx.fillStyle = '#efe6cf';
        ctx.beginPath(); ctx.moveTo(r * 0.7, r * 0.95); ctx.lineTo(r * 0.85, r * 0.35); ctx.lineTo(r * 1.0, r * 0.95); ctx.fill();
        ctx.beginPath(); ctx.moveTo(r * 0.1, r * 0.95); ctx.lineTo(r * 0.25, r * 0.45); ctx.lineTo(r * 0.4, r * 0.95); ctx.fill();
      }
      eyes(ctx, ink, [[r * 0.65, -r * 0.25], [r * 0.15, -r * 0.25]], 1.5);
      break;
    }
    case 'fox': {
      ctx.beginPath(); // slender fox head
      ctx.moveTo(-r * 0.8, r * 0.3);
      ctx.quadraticCurveTo(-r * 0.7, -r * 0.8, r * 0.3, -r * 0.6);
      ctx.lineTo(r * 2.0, r * 0.25);
      ctx.lineTo(r * 0.3, r * 0.8);
      ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-r * 0.6, -r * 0.4); ctx.lineTo(-r * 0.5, -r * 2.0); ctx.lineTo(r * 0.1, -r * 0.6); ctx.fill(); // ears
      ctx.beginPath(); ctx.moveTo(r * 0.0, -r * 0.5); ctx.lineTo(r * 0.4, -r * 1.9); ctx.lineTo(r * 0.7, -r * 0.4); ctx.fill();
      if (!ink.rim) glowOrb(ctx, ink, r * 0.3, -r * 2.6 + Math.sin(t * 3) * 1.5, r * 0.35); // kitsunebi
      eyes(ctx, ink, [[r * 0.6, -r * 0.15]], 1.3);
      break;
    }
    case 'giantSkull': {
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.1, r * 1.05, r * 1.05, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath(); // jaw, chattering
      const chat = Math.abs(Math.sin(t * 7)) * r * 0.25;
      ctx.moveTo(-r * 0.3, r * 0.5); ctx.lineTo(r * 1.1, r * 0.5 + chat); ctx.lineTo(r * 1.0, r * 1.15 + chat); ctx.lineTo(-r * 0.1, r * 1.05 + chat);
      ctx.fill();
      if (!ink.rim) {
        ctx.fillStyle = '#000';
        ctx.beginPath(); ctx.arc(r * 0.5, -r * 0.15, r * 0.3, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(-r * 0.05, -r * 0.15, r * 0.26, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.moveTo(r * 0.85, r * 0.15); ctx.lineTo(r * 1.0, r * 0.45); ctx.lineTo(r * 0.7, r * 0.45); ctx.fill();
      }
      eyes(ctx, ink, [[r * 0.5, -r * 0.15], [-r * 0.05, -r * 0.15]], 1.8);
      break;
    }
    case 'crown': {
      ctx.beginPath(); // noble face, helm-crown, long hair
      ctx.ellipse(0, 0, r * 0.85, r * 0.95, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath(); ctx.moveTo(r * 0.5, -r * 0.2); ctx.lineTo(r * 1.05, r * 0.3); ctx.lineTo(r * 0.55, r * 0.5); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, -r * 0.5); ctx.quadraticCurveTo(-r * 1.8, r * 0.2, -r * 1.2 + Math.sin(t * 3) * 1.2, r * 1.7); ctx.lineTo(-r * 0.3, r * 0.5); ctx.fill();
      ctx.fillStyle = ink.rim ? ink.body : ink.glow;
      if (!ink.rim) { ctx.save(); ctx.shadowColor = ink.glow; ctx.shadowBlur = 10; }
      ctx.beginPath();
      ctx.moveTo(-r * 0.85, -r * 0.6);
      for (let i = 0; i < 5; i++) { const x = -r * 0.85 + (i + 0.5) * r * 0.36; ctx.lineTo(x, -r * (i % 2 ? 1.35 : 1.75)); ctx.lineTo(x + r * 0.18, -r * 0.95); }
      ctx.lineTo(r * 0.95, -r * 0.6); ctx.closePath(); ctx.fill();
      if (!ink.rim) ctx.restore();
      eyes(ctx, ink, [[r * 0.45, -r * 0.15]], 1.4);
      break;
    }
  }
}

// ─── Weapons (drawn at hand, rotated by arm angle) ─────────

function drawWeapon(ctx: C, w: Weapon, ink: Ink, s: number, t: number) {
  ctx.fillStyle = ink.body;
  ctx.strokeStyle = ink.body;
  switch (w) {
    case 'club':
      limb(ctx, 0, 2, 0, 13 * s, 2.2);
      ctx.beginPath(); ctx.ellipse(0, 14 * s, 3.2 * s, 5 * s, 0, 0, TAU); ctx.fill();
      break;
    case 'bigClub':
      limb(ctx, 0, 4, 0, 30 * s, 4);
      ctx.beginPath(); ctx.ellipse(0, 32 * s, 7 * s, 11 * s, 0, 0, TAU); ctx.fill();
      for (let i = 0; i < 4; i++) { // spikes
        const a = (i / 4) * TAU + 0.4;
        limb(ctx, 0, 32 * s, Math.cos(a) * 11 * s, 32 * s + Math.sin(a) * 14 * s, 1.6);
      }
      break;
    case 'sling':
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(6 * Math.sin(t * 14), 10, 0, 14); ctx.stroke();
      circle(ctx, 0, 14, 2);
      break;
    case 'axe':
      limb(ctx, 0, -4, 0, 18 * s, 2.2);
      ctx.beginPath();
      ctx.moveTo(0, 12 * s);
      ctx.quadraticCurveTo(12 * s, 10 * s, 11 * s, 22 * s);
      ctx.quadraticCurveTo(6 * s, 16 * s, 0, 19 * s);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, 12 * s); ctx.lineTo(-5 * s, 15 * s); ctx.lineTo(0, 18 * s); ctx.fill();
      break;
    case 'crossbow':
      limb(ctx, -2, 2, 16 * s, 2, 3);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(12 * s, -8 * s); ctx.quadraticCurveTo(16 * s, 2, 12 * s, 12 * s); ctx.stroke();
      if (!ink.rim) { ctx.save(); ctx.strokeStyle = ink.glow; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(12 * s, -8 * s); ctx.lineTo(6 * s, 2); ctx.lineTo(12 * s, 12 * s); ctx.stroke(); ctx.restore(); }
      break;
    case 'fists':
      circle(ctx, 0, 4 * s, 7 * s);
      break;
    case 'sword':
      limb(ctx, 0, -2, 0, 4, 2.6);
      limb(ctx, -4, 4, 4, 4, 1.6);
      ctx.beginPath();
      ctx.moveTo(-1.6, 4); ctx.lineTo(0, 30 * s); ctx.lineTo(1.6, 4); ctx.fill();
      if (!ink.rim) { ctx.save(); ctx.strokeStyle = ink.glow; ctx.globalAlpha = 0.6; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(0, 28 * s); ctx.stroke(); ctx.restore(); }
      break;
    case 'bow': {
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-14 * s, -2);
      ctx.quadraticCurveTo(0, 8 * s, 14 * s, -2);
      ctx.stroke();
      if (!ink.rim) {
        ctx.save(); ctx.strokeStyle = ink.glow; ctx.lineWidth = 0.6; ctx.globalAlpha = 0.8;
        ctx.beginPath(); ctx.moveTo(-14 * s, -2); ctx.lineTo(0, -4 * s); ctx.lineTo(14 * s, -2); ctx.stroke(); ctx.restore();
      }
      break;
    }
    case 'branch':
      limb2(ctx, 0, 0, 4 * s, 14 * s, -2 * s, 30 * s, 6);
      limb(ctx, 1 * s, 16 * s, 9 * s, 24 * s, 3);
      limb(ctx, -1 * s, 22 * s, -8 * s, 28 * s, 2.5);
      break;
    case 'claws':
      for (let i = -1; i <= 1; i++) limb2(ctx, 0, 0, i * 3 * s, 6 * s, i * 2 * s + 4 * s, 11 * s, 1.3);
      break;
    case 'staffBlood':
    case 'staffSoul': {
      limb(ctx, 0, -22 * s, 0, 18 * s, 2);
      ctx.beginPath(); ctx.arc(0, -24 * s, 4 * s, 0, TAU); ctx.lineWidth = 1.6; ctx.stroke();
      glowOrb(ctx, ink, 0, -24 * s, 2.4 * s + Math.sin(t * 4) * 0.5);
      break;
    }
    case 'lance':
      limb(ctx, -10 * s, 0, 42 * s, 0, 2.4);
      ctx.beginPath(); ctx.moveTo(40 * s, -3); ctx.lineTo(54 * s, 0); ctx.lineTo(40 * s, 3); ctx.fill();
      ctx.beginPath(); ctx.moveTo(4 * s, -6); ctx.lineTo(10 * s, 0); ctx.lineTo(4 * s, 6); ctx.fill();
      break;
    case 'sickle':
      limb(ctx, 0, -2, 0, 9 * s, 2);
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(4 * s, 10 * s, 6 * s, Math.PI, Math.PI * 2.2); ctx.stroke();
      break;
    case 'staffHex': {
      limb2(ctx, 0, -22 * s, 1.5, 0, 0, 18 * s, 2);
      limb(ctx, 0, -22 * s, -5 * s, -28 * s, 1.4);
      limb(ctx, 0, -22 * s, 5 * s, -29 * s, 1.4);
      circle(ctx, 0, -18 * s, 2.4 * s); // charm
      glowOrb(ctx, ink, 0, -27 * s, 2.2 * s + Math.sin(t * 5) * 0.5);
      break;
    }
    case 'kanabo':
      limb(ctx, 0, 0, 0, 10 * s, 3);
      ctx.beginPath();
      ctx.moveTo(-3 * s, 10 * s); ctx.lineTo(-5 * s, 34 * s); ctx.lineTo(5 * s, 34 * s); ctx.lineTo(3 * s, 10 * s); ctx.fill();
      for (let i = 0; i < 4; i++) { circle(ctx, -5.5 * s, 16 * s + i * 5 * s, 1.3 * s); circle(ctx, 5.5 * s, 18 * s + i * 5 * s, 1.3 * s); }
      break;
    case 'none':
      break;
  }
}

// ─── Humanoid rig ──────────────────────────────────────────

const torsoH = (h: number) => h * 0.33;

export interface Pose {
  t: number;        // global time (secs)
  walk: number;     // walk phase (radians)
  moving: boolean;
  atk: number;      // 0..1 progress through attack cycle (0 = strike moment)
  attacking: boolean;
  ranged: boolean;
}

export function drawHumanoid(ctx: C, rig: Rig, pose: Pose, ink: Ink) {
  const h = rig.h;
  const big = h > 70;
  const headR = h * (rig.head === 'goblin' || rig.head === 'kobold' || rig.head === 'korrigan' || rig.head === 'imp' ? 0.14 : rig.head === 'tree' || rig.head === 'giantSkull' ? 0.08 : rig.head === 'golem' || rig.head === 'menhir' || rig.head === 'ogre' ? 0.09 : 0.1);
  const legLen = h * (rig.head === 'dwarf' || rig.head === 'dwarfHood' ? 0.3 : 0.38);
  const torso = h * 0.33;
  const armLen = h * (rig.head === 'ghoul' || rig.head === 'wolf' || rig.head === 'troll' || rig.head === 'giantSkull' || rig.head === 'ogre' ? 0.42 : 0.32);
  const stride = (rig.stride ?? 0.6) * (pose.moving ? 1 : 0);
  const swing = Math.sin(pose.walk) * stride;
  const bob = pose.moving ? -Math.abs(Math.cos(pose.walk)) * h * 0.035 : Math.sin(pose.t * 2) * 0.6;
  const breathe = Math.sin(pose.t * 2.2) * 0.02;

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const hipY = -legLen + bob;
  const legW = Math.max(2.5, rig.bulk * (big ? 0.42 : 0.32));

  const leg = (a: number, color: string) => {
    ctx.strokeStyle = color;
    const fx = Math.sin(a) * legLen;
    const fy = Math.min(0, hipY + Math.cos(a) * legLen + (a > 0 ? 0 : -Math.max(0, -a) * 2));
    const kx = fx * 0.5 + legLen * 0.18 * (1 + Math.abs(a));
    const ky = (hipY + fy) / 2;
    limb2(ctx, 0, hipY, kx, ky, fx, fy, legW);
    // foot
    limb(ctx, fx - 1, fy - 1, fx + legW * 1.1, fy - 0.5, legW * 0.7);
  };

  // tail (behind everything)
  if (rig.tail && rig.tails) {
    ctx.fillStyle = ink.back;
    for (let i = 0; i < rig.tails; i++) {
      const spread = (i / (rig.tails - 1) - 0.5) * 1.6;
      const tw = Math.sin(pose.t * 2.2 + i * 0.7) * 4;
      const ex = -h * 0.42 * Math.cos(spread), ey = hipY - h * 0.38 * Math.sin(spread + 0.8) + tw;
      ctx.beginPath();
      ctx.moveTo(-rig.bulk * 0.2, hipY + 2);
      ctx.quadraticCurveTo(ex * 0.5, ey + 10, ex, ey);
      ctx.quadraticCurveTo(ex * 0.7, ey + 14, -rig.bulk * 0.2, hipY + 6);
      ctx.fill();
      if (!ink.rim && i % 2 === 0) glowOrb(ctx, ink, ex, ey, 1.6);
    }
  } else if (rig.tail) {
    ctx.strokeStyle = ink.back;
    const tw = Math.sin(pose.t * 3) * 6;
    limb2(ctx, -rig.bulk * 0.3, hipY + 2, -h * 0.35, hipY - h * 0.05 + tw, -h * 0.55, hipY + h * 0.18 + tw * 0.5, Math.max(2, rig.bulk * 0.25));
  }
  if (rig.wings) {
    ctx.fillStyle = ink.back;
    const flap = Math.sin(pose.t * 9) * 0.5 + 0.5;
    ctx.save();
    ctx.translate(-rig.bulk * 0.2, hipY - torsoH(h) * 0.85);
    ctx.scale(0.42, 0.42 * (0.7 + flap * 0.4));
    wing(ctx, 0, 0, flap * 0.3, 0.9);
    ctx.restore();
  }

  // cape (behind)
  const shX = Math.sin(rig.hunch) * torso;
  const shY = hipY - Math.cos(rig.hunch) * torso;
  if (rig.cape) {
    ctx.fillStyle = ink.back;
    const flutter = Math.sin(pose.t * 4 + pose.walk) * 2.5 + (pose.moving ? 4 : 0);
    ctx.beginPath();
    ctx.moveTo(shX - rig.bulk * 0.3, shY + 2);
    ctx.quadraticCurveTo(-rig.bulk * 0.9 - flutter, hipY - torso * 0.1, -rig.bulk * 0.8 - flutter * 1.4, -h * 0.12);
    ctx.lineTo(-rig.bulk * 0.25 - flutter * 0.6, -h * 0.14);
    ctx.quadraticCurveTo(-rig.bulk * 0.1, hipY, shX - rig.bulk * 0.1, shY + 6);
    ctx.fill();
  }

  // back leg + back arm
  leg(-swing, ink.back);

  const armAngle = (front: boolean) => {
    if (pose.ranged) {
      // aim forward; small recoil right after firing
      const recoil = pose.attacking ? Math.max(0, 0.25 - pose.atk) * 2 : 0;
      return front ? 1.45 - recoil : 1.2 - recoil;
    }
    if (pose.attacking) {
      const a = pose.atk;
      const strike = a < 0.12 ? -2.4 + (a / 0.12) * 4.0 : 1.6 - Math.min(1, (a - 0.12) / 0.75) * 4.0;
      return front ? strike : strike * 0.4 + 0.3;
    }
    return (front ? -swing : swing) * 0.9 + (front ? 0.5 : 0.1);
  };

  const arm = (front: boolean, color: string) => {
    ctx.strokeStyle = color;
    const a = armAngle(front);
    const ox = front ? rig.bulk * 0.25 : -rig.bulk * 0.15;
    const sx = shX + ox, sy = shY + 3;
    const ex = sx + Math.sin(a * 0.6) * armLen * 0.5, ey = sy + Math.cos(a * 0.6) * armLen * 0.5;
    const hx = sx + Math.sin(a) * armLen, hy = sy + Math.cos(a) * armLen;
    limb2(ctx, sx, sy, ex + 1.5, ey, hx, hy, Math.max(2, rig.bulk * (big ? 0.34 : 0.24)));
    if (front || rig.weapon === 'claws' || rig.weapon === 'fists') {
      ctx.save();
      ctx.translate(hx, hy);
      const weaponRot = rig.weapon === 'bow' || rig.weapon === 'crossbow' || rig.weapon === 'lance' ? 0 : -a;
      ctx.rotate(rig.weapon === 'bow' ? -Math.PI / 2 + (1.45 - a) : weaponRot);
      if (rig.weapon === 'lance') ctx.rotate(pose.attacking && pose.atk < 0.15 ? 0 : -0.35);
      ctx.fillStyle = color; ctx.strokeStyle = color;
      const w = front ? rig.weapon : rig.weapon === 'claws' ? 'claws' : 'fists';
      if (front || w === 'claws' || (w === 'fists' && rig.weapon === 'fists')) drawWeapon(ctx, w, { ...ink, body: color }, h / 50, pose.t);
      ctx.restore();
    }
  };
  arm(false, ink.back);

  // torso
  ctx.fillStyle = ink.body;
  ctx.save();
  ctx.translate(0, hipY);
  ctx.rotate(rig.hunch);
  ctx.scale(1 + breathe, 1);
  const bw = rig.bulk;
  ctx.beginPath();
  ctx.moveTo(-bw * 0.35, 2);
  ctx.quadraticCurveTo(-bw * 0.7, -torso * 0.6, -bw * 0.55, -torso);
  ctx.quadraticCurveTo(0, -torso * 1.18, bw * 0.55, -torso * 0.98);
  ctx.quadraticCurveTo(bw * 0.7, -torso * 0.4, bw * 0.4, 2);
  ctx.closePath();
  ctx.fill();
  if (rig.head === 'golem' && !ink.rim) {
    ctx.save(); ctx.strokeStyle = ink.glow; ctx.shadowColor = ink.glow; ctx.shadowBlur = 8; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-4, -torso * 0.3); ctx.lineTo(2, -torso * 0.55); ctx.lineTo(-2, -torso * 0.7); ctx.lineTo(5, -torso * 0.85); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // front leg
  leg(swing, ink.body);

  // head
  ctx.save();
  ctx.translate(shX + Math.sin(rig.hunch * 1.6) * headR * 1.2, shY - headR * 0.9);
  ctx.rotate(rig.hunch * 0.3 + (pose.attacking && !pose.ranged && pose.atk < 0.15 ? 0.15 : 0));
  drawHead(ctx, rig.head, headR, ink, pose.t);
  ctx.restore();

  arm(true, ink.body);
}

// ─── Dragon ────────────────────────────────────────────────

export function drawDragon(ctx: C, pose: Pose, ink: Ink) {
  const t = pose.t;
  const flap = Math.sin(t * 3.2);
  const hover = -56 + Math.sin(t * 1.6) * 5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // far wing
  ctx.fillStyle = ink.back;
  wing(ctx, -6, hover - 14, flap * 0.9 + 0.2, 0.7);

  // tail
  ctx.strokeStyle = ink.body;
  const tw = Math.sin(t * 2) * 10;
  limb2(ctx, -24, hover, -60, hover + 10 + tw, -92, hover - 6 - tw, 8);
  limb2(ctx, -88, hover - 4 - tw, -105, hover - 10 - tw, -118, hover + 2, 3);
  ctx.fillStyle = ink.body;
  ctx.beginPath(); ctx.moveTo(-116, hover - 6); ctx.lineTo(-130, hover + 4); ctx.lineTo(-114, hover + 8); ctx.fill();

  // legs (tucked, claws dangling)
  ctx.strokeStyle = ink.back;
  limb2(ctx, -14, hover + 8, -18, hover + 26, -8, hover + 34, 6);
  ctx.strokeStyle = ink.body;
  limb2(ctx, 16, hover + 8, 18, hover + 24, 28, hover + 30, 6);

  // body
  ctx.fillStyle = ink.body;
  ctx.beginPath();
  ctx.ellipse(-2, hover, 34, 17, -0.08, 0, TAU);
  ctx.fill();
  // dorsal spikes
  for (let i = 0; i < 6; i++) {
    const x = -30 + i * 10;
    ctx.beginPath(); ctx.moveTo(x - 4, hover - 13); ctx.lineTo(x, hover - 24 + Math.abs(i - 3)); ctx.lineTo(x + 4, hover - 14); ctx.fill();
  }

  // neck + head
  const breathing = pose.attacking && pose.atk < 0.5;
  const nx = 52, ny = hover - 36 + (breathing ? 8 : Math.sin(t * 1.6 + 1) * 3);
  ctx.strokeStyle = ink.body;
  limb2(ctx, 24, hover - 4, 44, hover - 10, nx, ny, 12);
  ctx.save();
  ctx.translate(nx, ny);
  ctx.rotate(breathing ? 0.35 : 0.1);
  ctx.beginPath();
  ctx.moveTo(-8, -8);
  ctx.quadraticCurveTo(10, -12, 30, -2);
  ctx.lineTo(31, 3);
  ctx.lineTo(14, 4);
  ctx.lineTo(28, 10 + (breathing ? 6 : 0)); // jaw
  ctx.lineTo(4, 10);
  ctx.quadraticCurveTo(-8, 8, -8, -8);
  ctx.fill();
  // horns
  ctx.lineWidth = 3;
  limb2(ctx, -4, -6, -14, -18, -26, -16, 3);
  limb2(ctx, 2, -8, -6, -22, -16, -26, 2.5);
  eyes(ctx, ink, [[12, -4]], 2);
  if (breathing) glowOrb(ctx, ink, 32, 6, 4, ink.glow);
  ctx.restore();

  // near wing
  ctx.fillStyle = ink.body;
  wing(ctx, 4, hover - 12, flap, 0.82);

  // belly glow seams
  if (!ink.rim) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = ink.glow;
    ctx.globalAlpha = 0.35 + Math.sin(t * 5) * 0.1;
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(-18 + i * 10, hover + 10); ctx.lineTo(-14 + i * 10, hover + 15); ctx.stroke();
    }
    ctx.restore();
  }
}

function wing(ctx: C, x: number, y: number, flap: number, s: number) {
  const lift = flap * 50 * s;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - 20 * s, y - 40 * s - lift);
  ctx.lineTo(x + 10 * s, y - 92 * s - lift * 1.4);
  ctx.quadraticCurveTo(x + 4 * s, y - 60 * s - lift, x - 6 * s, y - 52 * s - lift * 1.1);
  ctx.lineTo(x - 30 * s, y - 70 * s - lift * 1.3);
  ctx.quadraticCurveTo(x - 30 * s, y - 40 * s - lift * 0.8, x - 42 * s, y - 36 * s - lift * 0.9);
  ctx.lineTo(x - 54 * s, y - 50 * s - lift * 1.1);
  ctx.quadraticCurveTo(x - 50 * s, y - 14 * s - lift * 0.4, x - 26 * s, y + 2);
  ctx.closePath();
  ctx.fill();
}


// ─── Will-o'-the-wisp ──────────────────────────────────────

export function drawWisp(ctx: C, pose: Pose, ink: Ink) {
  const y = -26 + Math.sin(pose.t * 2.6) * 5;
  const flick = 1 + Math.sin(pose.t * 13) * 0.08;
  ctx.fillStyle = ink.body;
  ctx.beginPath(); // a teardrop flame trailing behind
  ctx.moveTo(9 * flick, y);
  ctx.bezierCurveTo(9, y - 12, -6, y - 10, -22, y - 4 + Math.sin(pose.t * 5) * 3);
  ctx.bezierCurveTo(-8, y + 2, -6, y + 10, 0, y + 9);
  ctx.bezierCurveTo(6, y + 9, 9, y + 5, 9 * flick, y);
  ctx.fill();
  if (!ink.rim) {
    glowOrb(ctx, ink, 2, y, 5.5 * flick);
    ctx.save(); ctx.globalAlpha = 0.5;
    for (let i = 0; i < 3; i++) glowOrb(ctx, ink, -10 - i * 7, y - 2 + Math.sin(pose.t * 4 + i) * 4, 1.4);
    ctx.restore();
  }
}

// ─── Centaur ───────────────────────────────────────────────

export function drawCentaur(ctx: C, pose: Pose, ink: Ink) {
  const gait = pose.moving ? pose.walk * 1.3 : 0;
  const bob = pose.moving ? -Math.abs(Math.sin(gait)) * 2 : 0;
  const bodyY = -30 + bob;
  ctx.lineCap = 'round';
  const legs = (color: string, phase: number) => {
    ctx.strokeStyle = color;
    for (const [lx, ph] of [[14, phase], [-14, phase + Math.PI]] as [number, number][]) {
      const a = pose.moving ? Math.sin(gait + ph) * 0.5 : 0;
      limb2(ctx, lx, bodyY + 4, lx + Math.sin(a) * 9 + 2, bodyY + 16, lx + Math.sin(a) * 14, -1, 3.2);
    }
  };
  legs(ink.back, Math.PI / 2);
  // tail
  ctx.strokeStyle = ink.back;
  limb2(ctx, -20, bodyY - 2, -30, bodyY + 4 + Math.sin(pose.t * 3) * 3, -32, bodyY + 16, 3);
  // horse body
  ctx.fillStyle = ink.body;
  ctx.beginPath();
  ctx.ellipse(0, bodyY, 24, 9.5, 0, 0, TAU);
  ctx.fill();
  legs(ink.body, 0);
  // human torso rising from the withers
  ctx.save();
  ctx.translate(16, bodyY - 4);
  const rig: Rig = { h: 52, bulk: 13, hunch: 0.05, head: 'elf', weapon: 'bow', stride: 0 };
  const torso = 18;
  ctx.beginPath();
  ctx.moveTo(-6, 4); ctx.quadraticCurveTo(-8, -torso * 0.6, -6, -torso); ctx.quadraticCurveTo(0, -torso - 3, 7, -torso);
  ctx.quadraticCurveTo(8, -torso * 0.4, 6, 4); ctx.fill();
  ctx.save(); ctx.translate(2, -torso - 6); drawHead(ctx, 'elf', 5.5, ink, pose.t); ctx.restore();
  // bow arm
  ctx.strokeStyle = ink.body;
  const recoil = pose.attacking ? Math.max(0, 0.25 - pose.atk) * 2 : 0;
  const a = 1.45 - recoil;
  const hx = 2 + Math.sin(a) * 16, hy = -torso + 3 + Math.cos(a) * 16;
  limb(ctx, 2, -torso + 3, hx, hy, 3);
  ctx.save(); ctx.translate(hx, hy); ctx.rotate(-Math.PI / 2 + (1.45 - a)); drawWeapon(ctx, rig.weapon, ink, 1, pose.t); ctx.restore();
  ctx.restore();
}

export function drawUnitShape(ctx: C, def: UnitDef, pose: Pose, ink: Ink) {
  if (def.rig === 'dragon') drawDragon(ctx, pose, ink);
  else if (def.rig === 'wisp') drawWisp(ctx, pose, ink);
  else if (def.rig === 'centaur') drawCentaur(ctx, pose, ink);
  else drawHumanoid(ctx, def.rig, pose, ink);
}

// ─── Bases ─────────────────────────────────────────────────
// drawn facing +x (toward battlefield), origin = base centre on the ground

export function drawBase(ctx: C, age: number, t: number, ink: Ink, slots: number) {
  ctx.fillStyle = ink.body;
  ctx.strokeStyle = ink.body;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.save();
  ctx.scale(0.8, 0.8);
  switch (age) {
    case 0: { // burrow mound with palisade and totem
      ctx.beginPath();
      ctx.moveTo(-180, 0);
      ctx.quadraticCurveTo(-150, -190, -20, -200);
      ctx.quadraticCurveTo(110, -190, 150, 0);
      ctx.fill();
      for (let i = 0; i < 9; i++) { // palisade stakes
        const x = 40 + i * 14;
        const hh = 50 + ((i * 37) % 23);
        ctx.beginPath(); ctx.moveTo(x - 5, 0); ctx.lineTo(x - 4, -hh); ctx.lineTo(x, -hh - 10); ctx.lineTo(x + 4, -hh); ctx.lineTo(x + 5, 0); ctx.fill();
      }
      // totem
      ctx.fillRect(-40, -300, 14, 120);
      ctx.beginPath(); ctx.ellipse(-33, -305, 20, 16, 0, 0, TAU); ctx.fill();
      limb2(ctx, -48, -312, -70, -330, -76, -350, 4);
      limb2(ctx, -18, -312, 4, -330, 10, -350, 4);
      eyes(ctx, ink, [[-39, -306], [-27, -306]], 2.4);
      cave(ctx, ink, 50, -10, 34, 46, t);
      break;
    }
    case 1: { // dwarven hold
      ctx.beginPath();
      ctx.moveTo(-190, 0);
      ctx.lineTo(-170, -240);
      ctx.lineTo(-120, -270);
      ctx.lineTo(-60, -270);
      ctx.lineTo(-40, -300);
      ctx.lineTo(40, -300);
      ctx.lineTo(60, -250);
      ctx.lineTo(120, -240);
      ctx.lineTo(150, 0);
      ctx.fill();
      ctx.fillRect(-150, -340, 26, 80); // chimneys
      ctx.fillRect(-100, -370, 30, 110);
      ctx.fillRect(-160, -350, 46, 12);
      ctx.fillRect(-108, -380, 46, 12);
      // gate
      cave(ctx, ink, 60, -6, 44, 70, t, true);
      runeLine(ctx, ink, -20, -280, 40);
      break;
    }
    case 2: { // great tree
      ctx.beginPath();
      ctx.moveTo(-200, 0);
      ctx.quadraticCurveTo(-90, -20, -70, -120);
      ctx.quadraticCurveTo(-90, -280, -40, -330);
      ctx.lineTo(60, -330);
      ctx.quadraticCurveTo(80, -240, 60, -120);
      ctx.quadraticCurveTo(70, -20, 170, 0);
      ctx.fill();
      // canopy
      const sw = Math.sin(t * 0.6) * 4;
      ctx.beginPath();
      ctx.ellipse(-20 + sw, -380, 170, 80, 0, 0, TAU);
      ctx.ellipse(-120 + sw, -330, 90, 55, 0, 0, TAU);
      ctx.ellipse(90 + sw, -340, 100, 55, 0, 0, TAU);
      ctx.ellipse(-30 + sw, -450, 110, 60, 0, 0, TAU);
      ctx.fill();
      cave(ctx, ink, 0, -6, 32, 72, t);
      for (const [lx, ly] of [[-130, -300], [100, -300], [10, -420], [-70, -380]] as const) lantern(ctx, ink, lx + sw, ly, t);
      break;
    }
    case 3: { // gothic crypt castle
      ctx.beginPath();
      ctx.moveTo(-190, 0);
      ctx.lineTo(-190, -200);
      ctx.lineTo(150, -200);
      ctx.lineTo(150, 0);
      ctx.fill();
      spire(ctx, -150, -200, 44, 210);
      spire(ctx, -60, -200, 56, 300);
      spire(ctx, 40, -200, 40, 180);
      spire(ctx, 110, -200, 34, 130);
      for (let i = 0; i < 9; i++) ctx.fillRect(-186 + i * 38, -214, 18, 16); // crenels
      for (const [wx, wy] of [[-60, -330], [-150, -280], [40, -260], [-100, -140], [-20, -140], [60, -140]] as const) gothicWindow(ctx, ink, wx, wy, t);
      cave(ctx, ink, 80, -4, 34, 70, t, true);
      break;
    }
    default: { // mythic monolith
      ctx.beginPath();
      ctx.moveTo(-190, 0);
      ctx.lineTo(-120, -60);
      ctx.lineTo(110, -60);
      ctx.lineTo(160, 0);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-90, -60);
      ctx.lineTo(-60, -420);
      ctx.lineTo(-20, -470);
      ctx.lineTo(20, -420);
      ctx.lineTo(50, -60);
      ctx.fill();
      // floating ring shards
      for (let i = 0; i < 8; i++) {
        const a = t * 0.4 + (i / 8) * TAU;
        const x = -20 + Math.cos(a) * 120;
        const y = -300 + Math.sin(a) * 26;
        if (Math.sin(a) < 0 && !ink.rim) continue;
        ctx.save(); ctx.translate(x, y); ctx.rotate(a);
        ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(0, -6); ctx.lineTo(12, 0); ctx.lineTo(0, 6); ctx.fill();
        ctx.restore();
      }
      runeLine(ctx, ink, -20, -380, 260, true);
      glowOrb(ctx, ink, -20, -470, 6 + Math.sin(t * 2) * 1.5);
      cave(ctx, ink, 60, -4, 30, 60, t, true);
      break;
    }
  }
  ctx.restore();
  // turret ledges
  for (let i = 0; i < slots; i++) {
    const lx = 40 - i * 18;
    const ly = -(TURRET_Y0 + i * TURRET_DY);
    ctx.fillStyle = ink.body;
    ctx.beginPath();
    ctx.moveTo(lx - 34, ly + 4);
    ctx.lineTo(lx + 34, ly + 4);
    ctx.lineTo(lx + 22, ly + 16);
    ctx.lineTo(lx - 4, ly + 40);
    ctx.lineTo(lx - 30, ly + 16);
    ctx.fill();
  }
}

function cave(ctx: C, ink: Ink, x: number, y: number, w: number, h: number, t: number, arch = false) {
  if (ink.rim) return;
  ctx.save();
  const g = ctx.createLinearGradient(0, y - h, 0, y);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, ink.glow);
  ctx.globalAlpha = 0.55 + Math.sin(t * 2.3) * 0.08 + Math.sin(t * 7.1) * 0.04;
  ctx.fillStyle = g;
  ctx.beginPath();
  if (arch) {
    ctx.moveTo(x - w / 2, y);
    ctx.lineTo(x - w / 2, y - h * 0.6);
    ctx.quadraticCurveTo(x, y - h * 1.25, x + w / 2, y - h * 0.6);
    ctx.lineTo(x + w / 2, y);
  } else {
    ctx.ellipse(x, y, w / 2, h, 0, Math.PI, TAU);
  }
  ctx.fill();
  ctx.restore();
}

function runeLine(ctx: C, ink: Ink, x: number, y: number, len: number, vertical = false) {
  if (ink.rim) return;
  ctx.save();
  ctx.strokeStyle = ink.glow;
  ctx.shadowColor = ink.glow;
  ctx.shadowBlur = 10;
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.8;
  ctx.beginPath();
  const n = Math.floor(len / 14);
  for (let i = 0; i < n; i++) {
    const px = vertical ? x + ((i % 2) ? 3 : -3) : x - len / 2 + i * 14;
    const py = vertical ? y + i * 14 - len / 2 + 140 : y;
    ctx.moveTo(px - 3, py - 4); ctx.lineTo(px + 2, py); ctx.lineTo(px - 3, py + 4);
  }
  ctx.stroke();
  ctx.restore();
}

function lantern(ctx: C, ink: Ink, x: number, y: number, t: number) {
  ctx.strokeStyle = ink.body;
  limb(ctx, x, y - 20, x, y - 6, 1);
  ctx.fillStyle = ink.body;
  ctx.fillRect(x - 3, y - 7, 6, 9);
  glowOrb(ctx, ink, x, y - 2, 2.4 + Math.sin(t * 3 + x) * 0.4);
}

function spire(ctx: C, x: number, base: number, w: number, h: number) {
  ctx.beginPath();
  ctx.moveTo(x - w / 2, base);
  ctx.lineTo(x - w / 2, base - h * 0.6);
  ctx.lineTo(x, base - h);
  ctx.lineTo(x + w / 2, base - h * 0.6);
  ctx.lineTo(x + w / 2, base);
  ctx.fill();
  ctx.fillRect(x - 1, base - h - 18, 2, 18);
  ctx.fillRect(x - 6, base - h - 12, 12, 2);
}

function gothicWindow(ctx: C, ink: Ink, x: number, y: number, t: number) {
  if (ink.rim) return;
  ctx.save();
  ctx.fillStyle = ink.glow;
  ctx.shadowColor = ink.glow;
  ctx.shadowBlur = 12;
  ctx.globalAlpha = 0.75 + Math.sin(t * 1.7 + x) * 0.15;
  ctx.beginPath();
  ctx.moveTo(x - 5, y + 12);
  ctx.lineTo(x - 5, y);
  ctx.quadraticCurveTo(x, y - 10, x + 5, y);
  ctx.lineTo(x + 5, y + 12);
  ctx.fill();
  ctx.restore();
}

// ─── Turrets (origin = ledge top) ───────────────────────────

export function drawTurret(ctx: C, age: number, t: number, ink: Ink, aim: number) {
  ctx.fillStyle = ink.body;
  ctx.strokeStyle = ink.body;
  ctx.lineCap = 'round';
  switch (age) {
    case 0: // sling totem
      ctx.fillRect(-4, -34, 8, 34);
      limb2(ctx, 0, -30, -10, -44, -14, -52, 3);
      limb2(ctx, 0, -30, 10, -44, 14, -52, 3);
      ctx.beginPath(); ctx.ellipse(0, -22, 9, 7, 0, 0, TAU); ctx.fill();
      eyes(ctx, ink, [[4, -23]], 1.6);
      break;
    case 1: // ballista
      ctx.save(); ctx.translate(0, -16); ctx.rotate(-aim);
      ctx.fillRect(-14, -3, 36, 6);
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(10, -18); ctx.quadraticCurveTo(20, 0, 10, 18); ctx.stroke();
      ctx.restore();
      ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(0, -18); ctx.lineTo(14, 0); ctx.fill();
      break;
    case 2: // sylvan eye-flower
      limb2(ctx, 0, 0, -6, -20, 0, -40, 4);
      ctx.beginPath(); ctx.ellipse(0, -44, 14, 10, 0, 0, TAU); ctx.fill();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + t * 0.3;
        ctx.beginPath(); ctx.ellipse(Math.cos(a) * 16, -44 + Math.sin(a) * 12, 7, 3, a, 0, TAU); ctx.fill();
      }
      glowOrb(ctx, ink, 4, -44, 3.6);
      break;
    case 3: { // gargoyle
      ctx.beginPath();
      ctx.moveTo(-16, 0); ctx.lineTo(-12, -24); ctx.lineTo(0, -30); ctx.lineTo(18, -26); ctx.lineTo(24, -20); ctx.lineTo(10, -14); ctx.lineTo(14, 0);
      ctx.fill();
      const f = Math.sin(t * 6) * 4;
      ctx.beginPath(); ctx.moveTo(-8, -24); ctx.lineTo(-34, -50 - f); ctx.lineTo(-24, -30); ctx.lineTo(-30, -20 - f * 0.5); ctx.fill();
      limb(ctx, 0, -30, -4, -40, 2); limb(ctx, 6, -30, 8, -40, 2);
      eyes(ctx, ink, [[14, -24]], 1.6);
      break;
    }
    default: // void eye
      ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(0, -14); ctx.lineTo(14, 0); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, -36 + Math.sin(t * 2) * 3, 16, 16, 0, 0, TAU); ctx.fill();
      if (!ink.rim) {
        ctx.save();
        ctx.fillStyle = ink.glow; ctx.shadowColor = ink.glow; ctx.shadowBlur = 16;
        ctx.beginPath(); ctx.ellipse(4, -36 + Math.sin(t * 2) * 3, 6, 9, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#000';
        ctx.beginPath(); ctx.ellipse(5, -36 + Math.sin(t * 2) * 3, 1.5, 6, 0, 0, TAU); ctx.fill();
        ctx.restore();
      }
      break;
  }
}
