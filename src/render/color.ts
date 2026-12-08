export type RGBA = [number, number, number, number];

const cache = new Map<string, RGBA>();

export function parse(c: string): RGBA {
  const hit = cache.get(c);
  if (hit) return hit;
  let out: RGBA = [0, 0, 0, 1];
  if (c.startsWith('#')) {
    const n = parseInt(c.slice(1), 16);
    out = [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  } else {
    const m = c.match(/[\d.]+/g);
    if (m) out = [+m[0], +m[1], +m[2], m[3] !== undefined ? +m[3] : 1];
  }
  cache.set(c, out);
  return out;
}

export function mix(a: string, b: string, t: number): string {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const A = parse(a), B = parse(b);
  const r = Math.round(A[0] + (B[0] - A[0]) * t);
  const g = Math.round(A[1] + (B[1] - A[1]) * t);
  const bl = Math.round(A[2] + (B[2] - A[2]) * t);
  const al = A[3] + (B[3] - A[3]) * t;
  return `rgba(${r},${g},${bl},${al.toFixed(3)})`;
}

export function alpha(c: string, a: number): string {
  const [r, g, b, al] = parse(c);
  return `rgba(${r},${g},${b},${(al * a).toFixed(3)})`;
}
