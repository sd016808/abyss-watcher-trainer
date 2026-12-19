// Minimal Godot-like helpers used by the port.
export const TAU = Math.PI * 2;
export const PI = Math.PI;

export class V {
  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
  }
  add(v) {
    return new V(this.x + v.x, this.y + v.y);
  }
  sub(v) {
    return new V(this.x - v.x, this.y - v.y);
  }
  mul(s) {
    return new V(this.x * s, this.y * s);
  }
  div(s) {
    return new V(this.x / s, this.y / s);
  }
  neg() {
    return new V(-this.x, -this.y);
  }
  len() {
    return Math.hypot(this.x, this.y);
  }
  lenSq() {
    return this.x * this.x + this.y * this.y;
  }
  norm() {
    const l = Math.hypot(this.x, this.y);
    return l > 0 ? new V(this.x / l, this.y / l) : new V(0, 0);
  }
  dot(v) {
    return this.x * v.x + this.y * v.y;
  }
  cross(v) {
    return this.x * v.y - this.y * v.x;
  }
  dist(v) {
    return Math.hypot(this.x - v.x, this.y - v.y);
  }
  angle() {
    return Math.atan2(this.y, this.x);
  }
  angleTo(v) {
    return Math.atan2(this.cross(v), this.dot(v));
  }
  rotated(a) {
    const c = Math.cos(a);
    const s = Math.sin(a);
    return new V(this.x * c - this.y * s, this.x * s + this.y * c);
  }
  perp() {
    return new V(-this.y, this.x);
  }
}
export const v2 = (x, y) => new V(x, y);
export const vpolar = (a, r = 1) => new V(Math.cos(a) * r, Math.sin(a) * r);

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export function smoothstep(a, b, x) {
  if (a === b) return x < a ? 0 : 1;
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
export const randf = () => Math.random();
export const randfRange = (a, b) => a + Math.random() * (b - a);
export const randiRange = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
export const randi = (n) => Math.floor(Math.random() * n);
export function fposmod(x, y) {
  const r = x % y;
  return r < 0 ? r + y : r;
}
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
