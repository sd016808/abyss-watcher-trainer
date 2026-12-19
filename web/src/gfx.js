// Immediate-mode drawing on top of PixiJS, shaped like Godot's CanvasItem draw API so the
// GDScript drawing code ports almost line by line.
//
// Every shape and atlas texture drawn on one Canvas goes into a single dynamic vertex buffer
// (position, uv, packed RGBA) and renders as ONE draw call. Text is rasterised once per string
// into a cached texture and drawn as a sprite; it only splits the batch where draw order needs it.
import { Buffer, BufferUsage, Container, Geometry, Mesh, Shader, Sprite, Texture } from 'pixi.js';
import earcut from 'earcut';
import { textTexture } from './text.js';

// ---------------------------------------------------------------------------
// colours: plain {r,g,b,a} objects in 0..1, like Godot's Color
// ---------------------------------------------------------------------------
export function rgba(r, g, b, a = 1) {
  return { r, g, b, a };
}
export function hex(h) {
  const n = parseInt(h, 16);
  if (h.length === 8) {
    return { r: ((n >>> 24) & 255) / 255, g: ((n >>> 16) & 255) / 255, b: ((n >>> 8) & 255) / 255, a: (n & 255) / 255 };
  }
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255, a: 1 };
}
export function withA(c, a) {
  return { r: c.r, g: c.g, b: c.b, a };
}
export function lerpC(c1, c2, t) {
  return { r: c1.r + (c2.r - c1.r) * t, g: c1.g + (c2.g - c1.g) * t, b: c1.b + (c2.b - c1.b) * t, a: c1.a + (c2.a - c1.a) * t };
}
export const WHITE = rgba(1, 1, 1, 1);
export const TRANSPARENT = rgba(0, 0, 0, 0);

function pack(c) {
  const cl = (v) => (v <= 0 ? 0 : v >= 1 ? 255 : (v * 255 + 0.5) | 0);
  return ((cl(c.a) << 24) | (cl(c.b) << 16) | (cl(c.g) << 8) | cl(c.r)) >>> 0;
}

// ---------------------------------------------------------------------------
// texture atlas: white texel + generated glow / dot + the baked disc sprites
// ---------------------------------------------------------------------------
const ATLAS_W = 1024;
const ATLAS_H = 256;
export const atlas = { texture: null, regions: {} };

export async function buildAtlas(loadImage) {
  const cv = document.createElement('canvas');
  cv.width = ATLAS_W;
  cv.height = ATLAS_H;
  const ctx = cv.getContext('2d');
  const put = (name, x, y, w, h) => {
    atlas.regions[name] = { u0: x / ATLAS_W, v0: y / ATLAS_H, u1: (x + w) / ATLAS_W, v1: (y + h) / ATLAS_H, w, h };
  };
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 8, 8);
  atlas.regions.white = { u0: 4 / ATLAS_W, v0: 4 / ATLAS_H, u1: 4 / ATLAS_W, v1: 4 / ATLAS_H, w: 1, h: 1 };
  // soft glow (same falloff as game.gd _setup_glow)
  const glow = ctx.createImageData(128, 128);
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const d = Math.hypot(x - 63.5, y - 63.5) / 63.5;
      let a = Math.min(1, Math.max(0, 1 - d));
      a = a * a * (3 - 2 * a) * a;
      const i = (y * 128 + x) * 4;
      glow.data[i] = glow.data[i + 1] = glow.data[i + 2] = 255;
      glow.data[i + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(glow, 12, 0);
  put('glow', 12, 0, 128, 128);
  // hard round particle core
  const dot = ctx.createImageData(32, 32);
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const dd = Math.hypot(x - 15.5, y - 15.5);
      const i = (y * 32 + x) * 4;
      dot.data[i] = dot.data[i + 1] = dot.data[i + 2] = 255;
      dot.data[i + 3] = Math.round(Math.min(1, Math.max(0, 15.5 - dd)) * 255);
    }
  }
  ctx.putImageData(dot, 144, 0);
  put('dot', 144, 0, 32, 32);
  const dw = await loadImage('assets/disc_white.png');
  const dg = await loadImage('assets/disc_gold.png');
  ctx.drawImage(dw, 180, 0);
  put('disc_white', 180, 0, dw.width, dw.height);
  ctx.drawImage(dg, 380, 0);
  put('disc_gold', 380, 0, dg.width, dg.height);
  atlas.texture = Texture.from(cv);
  atlas.texture.source.style.scaleMode = 'linear';
}

// ---------------------------------------------------------------------------
// shader (GLSL for WebGL2, WGSL for WebGPU)
// ---------------------------------------------------------------------------
const GL_VERT = `#version 300 es
precision highp float;
in vec2 aPosition;
in vec2 aUV;
in vec4 aColor;
out vec2 vUV;
out vec4 vColor;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform vec4 uWorldColorAlpha;
uniform mat3 uTransformMatrix;
uniform vec4 uColor;
void main() {
  mat3 m = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((m * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vUV = aUV;
  vColor = vec4(aColor.rgb * aColor.a, aColor.a) * uColor * uWorldColorAlpha;
}`;
const GL_FRAG = `#version 300 es
precision mediump float;
in vec2 vUV;
in vec4 vColor;
uniform sampler2D uTexture;
out vec4 finalColor;
void main() {
  finalColor = texture(uTexture, vUV) * vColor;
}`;
const WGSL = `
struct GlobalUniforms {
  uProjectionMatrix: mat3x3<f32>,
  uWorldTransformMatrix: mat3x3<f32>,
  uWorldColorAlpha: vec4<f32>,
  uResolution: vec2<f32>,
}
@group(0) @binding(0) var<uniform> globalUniforms: GlobalUniforms;
struct LocalUniforms {
  uTransformMatrix: mat3x3<f32>,
  uColor: vec4<f32>,
  uRound: f32,
}
@group(1) @binding(0) var<uniform> localUniforms: LocalUniforms;
@group(2) @binding(0) var uTexture: texture_2d<f32>;
@group(2) @binding(1) var uSampler: sampler;
struct VOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
  @location(1) color: vec4<f32>,
}
@vertex
fn mainVert(@location(0) aPosition: vec2<f32>, @location(1) aUV: vec2<f32>, @location(2) aColor: vec4<f32>) -> VOut {
  var o: VOut;
  let m = globalUniforms.uProjectionMatrix * globalUniforms.uWorldTransformMatrix * localUniforms.uTransformMatrix;
  o.pos = vec4<f32>((m * vec3<f32>(aPosition, 1.0)).xy, 0.0, 1.0);
  o.uv = aUV;
  o.color = vec4<f32>(aColor.rgb * aColor.a, aColor.a) * localUniforms.uColor * globalUniforms.uWorldColorAlpha;
  return o;
}
@fragment
fn mainFrag(i: VOut) -> @location(0) vec4<f32> {
  return textureSample(uTexture, uSampler, i.uv) * i.color;
}`;

let sharedShader = null;
function getShader() {
  if (!sharedShader) {
    sharedShader = Shader.from({
      gl: { vertex: GL_VERT, fragment: GL_FRAG },
      gpu: { vertex: { entryPoint: 'mainVert', source: WGSL }, fragment: { entryPoint: 'mainFrag', source: WGSL } },
      resources: { uTexture: atlas.texture.source, uSampler: atlas.texture.source.style },
    });
  }
  return sharedShader;
}

const STRIDE = 5; // floats per vertex: x, y, u, v, rgba(packed)

class Chunk {
  constructor() {
    this.capV = 4096;
    this.capI = 8192;
    this._alloc();
    this.vbuf = new Buffer({ data: this.f32, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false });
    this.ibuf = new Buffer({ data: this.idx, usage: BufferUsage.INDEX | BufferUsage.COPY_DST, shrinkToFit: false });
    this.geom = new Geometry({
      attributes: {
        aPosition: { buffer: this.vbuf, format: 'float32x2', stride: STRIDE * 4, offset: 0 },
        aUV: { buffer: this.vbuf, format: 'float32x2', stride: STRIDE * 4, offset: 8 },
        aColor: { buffer: this.vbuf, format: 'unorm8x4', stride: STRIDE * 4, offset: 16 },
      },
      indexBuffer: this.ibuf,
    });
    this.mesh = new Mesh({ geometry: this.geom, shader: getShader() });
    this.mesh.eventMode = 'none';
    this.nv = 0;
    this.ni = 0;
    this.grown = false;
  }
  _alloc() {
    const old = this.f32;
    const oldI = this.idx;
    this.f32 = new Float32Array(this.capV * STRIDE);
    this.u32 = new Uint32Array(this.f32.buffer);
    this.idx = new Uint32Array(this.capI);
    if (old) {
      this.f32.set(old.subarray(0, this.nv * STRIDE));
      this.idx.set(oldI.subarray(0, this.ni));
    }
  }
  ensure(nv, ni) {
    if (this.nv + nv <= this.capV && this.ni + ni <= this.capI) return;
    while (this.nv + nv > this.capV) this.capV *= 2;
    while (this.ni + ni > this.capI) this.capI *= 2;
    this._alloc();
    this.grown = true;
  }
  upload() {
    if (this.grown) {
      this.vbuf.data = this.f32;
      this.ibuf.data = this.idx;
      this.grown = false;
    }
    this.vbuf.update(this.nv * STRIDE * 4);
    this.ibuf.update(this.ni * 4);
    this.geom.indexCount = this.ni;
  }
}

const TAU = Math.PI * 2;

export class Canvas {
  // deferText: draw all text after the shapes (one batch break instead of one per string).
  constructor({ deferText = false, textScale = () => 1 } = {}) {
    this.container = new Container();
    this.container.eventMode = 'none';
    this.container.interactiveChildren = false;
    this.deferText = deferText;
    this.textScale = textScale;
    this.chunks = [];
    this.sprites = [];
    this.items = [];
    this.prevItems = [];
    this.pendingText = [];
    this.resetTransform();
  }

  // ---- frame lifecycle ----
  begin() {
    this.items.length = 0;
    this.chunkI = 0;
    this.spriteI = 0;
    this.cur = null;
    this.pendingText.length = 0;
    this.resetTransform();
  }
  _chunk() {
    if (this.cur) return this.cur;
    let ch = this.chunks[this.chunkI];
    if (!ch) {
      ch = new Chunk();
      this.chunks.push(ch);
    }
    this.chunkI++;
    ch.nv = 0;
    ch.ni = 0;
    this.cur = ch;
    return ch;
  }
  _closeChunk() {
    const ch = this.cur;
    if (!ch) return;
    this.cur = null;
    if (ch.ni === 0) {
      this.chunkI--;
      return;
    }
    ch.upload();
    this.items.push(ch.mesh);
  }
  end() {
    this._closeChunk();
    for (const t of this.pendingText) this._emitText(t);
    const items = this.items;
    let same = items.length === this.prevItems.length;
    if (same) {
      for (let i = 0; i < items.length; i++) {
        if (items[i] !== this.prevItems[i]) {
          same = false;
          break;
        }
      }
    }
    if (!same) {
      this.container.removeChildren();
      if (items.length) this.container.addChild(...items);
      this.prevItems = items.slice();
    }
  }

  // ---- transform (Godot draw_set_transform: absolute, not cumulative) ----
  resetTransform() {
    this.ta = 1;
    this.tb = 0;
    this.tc = 0;
    this.td = 1;
    this.tx = 0;
    this.ty = 0;
    this.tIdentity = true;
  }
  setTransform(x, y, rot = 0, sx = 1, sy = sx) {
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    this.ta = c * sx;
    this.tb = s * sx;
    this.tc = -s * sy;
    this.td = c * sy;
    this.tx = x;
    this.ty = y;
    this.tIdentity = rot === 0 && sx === 1 && sy === 1 && x === 0 && y === 0;
  }

  // ---- raw vertex output ----
  _vert(ch, x, y, u, v, col) {
    const o = ch.nv * STRIDE;
    if (this.tIdentity) {
      ch.f32[o] = x;
      ch.f32[o + 1] = y;
    } else {
      ch.f32[o] = this.ta * x + this.tc * y + this.tx;
      ch.f32[o + 1] = this.tb * x + this.td * y + this.ty;
    }
    ch.f32[o + 2] = u;
    ch.f32[o + 3] = v;
    ch.u32[o + 4] = col;
    return ch.nv++;
  }
  _quad(ch, b) {
    const ix = ch.idx;
    let n = ch.ni;
    ix[n++] = b;
    ix[n++] = b + 1;
    ix[n++] = b + 2;
    ix[n++] = b;
    ix[n++] = b + 2;
    ix[n++] = b + 3;
    ch.ni = n;
  }

  // ---- Godot-style primitives ----
  line(ax, ay, bx, by, col, w = 1) {
    if (col.a <= 0.002) return;
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) return;
    const hw = Math.max(w, 1) * 0.5;
    const nx = (-dy / len) * hw;
    const ny = (dx / len) * hw;
    const ch = this._chunk();
    ch.ensure(4, 6);
    const c = pack(col);
    const W = atlas.regions.white;
    const b = this._vert(ch, ax + nx, ay + ny, W.u0, W.v0, c);
    this._vert(ch, bx + nx, by + ny, W.u0, W.v0, c);
    this._vert(ch, bx - nx, by - ny, W.u0, W.v0, c);
    this._vert(ch, ax - nx, ay - ny, W.u0, W.v0, c);
    this._quad(ch, b);
  }

  // flat [x0,y0,x1,y1,...]
  polyline(pts, col, w = 1) {
    for (let i = 0; i + 3 < pts.length; i += 2) this.line(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], col, w);
  }

  arc(cx, cy, r, a0, a1, n, col, w = 1) {
    if (col.a <= 0.002 || n < 2) return;
    const hw = Math.max(w, 1) * 0.5;
    const ri = Math.max(0, r - hw);
    const ro = r + hw;
    const ch = this._chunk();
    ch.ensure(n * 2, (n - 1) * 6);
    const c = pack(col);
    const W = atlas.regions.white;
    const base = ch.nv;
    for (let i = 0; i < n; i++) {
      const a = a0 + ((a1 - a0) * i) / (n - 1);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      this._vert(ch, cx + ca * ro, cy + sa * ro, W.u0, W.v0, c);
      this._vert(ch, cx + ca * ri, cy + sa * ri, W.u0, W.v0, c);
    }
    const ix = ch.idx;
    let k = ch.ni;
    for (let i = 0; i < n - 1; i++) {
      const p = base + i * 2;
      ix[k++] = p;
      ix[k++] = p + 2;
      ix[k++] = p + 1;
      ix[k++] = p + 1;
      ix[k++] = p + 2;
      ix[k++] = p + 3;
    }
    ch.ni = k;
  }

  circle(cx, cy, r, col) {
    if (col.a <= 0.002 || r <= 0) return;
    const sx = this.tIdentity ? 1 : Math.hypot(this.ta, this.tb);
    const n = Math.max(12, Math.min(64, Math.ceil(r * sx * 0.9)));
    const ch = this._chunk();
    ch.ensure(n + 1, n * 3);
    const c = pack(col);
    const W = atlas.regions.white;
    const center = this._vert(ch, cx, cy, W.u0, W.v0, c);
    for (let i = 0; i < n; i++) {
      const a = (TAU * i) / n;
      this._vert(ch, cx + Math.cos(a) * r, cy + Math.sin(a) * r, W.u0, W.v0, c);
    }
    const ix = ch.idx;
    let k = ch.ni;
    for (let i = 0; i < n; i++) {
      ix[k++] = center;
      ix[k++] = center + 1 + i;
      ix[k++] = center + 1 + ((i + 1) % n);
    }
    ch.ni = k;
  }

  rect(x, y, w, h, col, filled = true, width = 1) {
    if (col.a <= 0.002) return;
    if (!filled) {
      const hw = Math.max(width, 1) * 0.5;
      this.line(x - hw, y, x + w + hw, y, col, width);
      this.line(x - hw, y + h, x + w + hw, y + h, col, width);
      this.line(x, y + hw, x, y + h - hw, col, width);
      this.line(x + w, y + hw, x + w, y + h - hw, col, width);
      return;
    }
    const ch = this._chunk();
    ch.ensure(4, 6);
    const c = pack(col);
    const W = atlas.regions.white;
    const b = this._vert(ch, x, y, W.u0, W.v0, c);
    this._vert(ch, x + w, y, W.u0, W.v0, c);
    this._vert(ch, x + w, y + h, W.u0, W.v0, c);
    this._vert(ch, x, y + h, W.u0, W.v0, c);
    this._quad(ch, b);
  }

  // draw_colored_polygon. pts: flat array. convex polygons skip triangulation.
  polygon(pts, col, convex = false) {
    if (col.a <= 0.002) return;
    const n = pts.length >> 1;
    if (n < 3) return;
    const ch = this._chunk();
    const c = pack(col);
    const W = atlas.regions.white;
    if (convex) {
      ch.ensure(n, (n - 2) * 3);
      const b = ch.nv;
      for (let i = 0; i < n; i++) this._vert(ch, pts[i * 2], pts[i * 2 + 1], W.u0, W.v0, c);
      const ix = ch.idx;
      let k = ch.ni;
      for (let i = 1; i < n - 1; i++) {
        ix[k++] = b;
        ix[k++] = b + i;
        ix[k++] = b + i + 1;
      }
      ch.ni = k;
      return;
    }
    const tri = earcut(pts);
    if (!tri.length) return;
    ch.ensure(n, tri.length);
    const b = ch.nv;
    for (let i = 0; i < n; i++) this._vert(ch, pts[i * 2], pts[i * 2 + 1], W.u0, W.v0, c);
    const ix = ch.idx;
    let k = ch.ni;
    for (let i = 0; i < tri.length; i++) ix[k++] = b + tri[i];
    ch.ni = k;
  }

  // draw_polygon with one colour per vertex
  polygonColors(pts, cols, convex = false) {
    const n = pts.length >> 1;
    if (n < 3) return;
    const tri = convex ? null : earcut(pts);
    const nt = convex ? (n - 2) * 3 : tri.length;
    if (!nt) return;
    const ch = this._chunk();
    ch.ensure(n, nt);
    const W = atlas.regions.white;
    const b = ch.nv;
    for (let i = 0; i < n; i++) this._vert(ch, pts[i * 2], pts[i * 2 + 1], W.u0, W.v0, pack(cols[i]));
    const ix = ch.idx;
    let k = ch.ni;
    if (convex) {
      for (let i = 1; i < n - 1; i++) {
        ix[k++] = b;
        ix[k++] = b + i;
        ix[k++] = b + i + 1;
      }
    } else {
      for (let i = 0; i < tri.length; i++) ix[k++] = b + tri[i];
    }
    ch.ni = k;
  }

  textureRect(name, x, y, w, h, col = WHITE) {
    if (col.a <= 0.002) return;
    const R = atlas.regions[name];
    const ch = this._chunk();
    ch.ensure(4, 6);
    const c = pack(col);
    const b = this._vert(ch, x, y, R.u0, R.v0, c);
    this._vert(ch, x + w, y, R.u1, R.v0, c);
    this._vert(ch, x + w, y + h, R.u1, R.v1, c);
    this._vert(ch, x, y + h, R.u0, R.v1, c);
    this._quad(ch, b);
  }
  texture(name, x, y, col = WHITE) {
    const R = atlas.regions[name];
    this.textureRect(name, x, y, R.w, R.h, col);
  }

  // StyleBoxFlat: rounded rect, border, soft drop shadow
  styleBox(x, y, w, h, bg, border = TRANSPARENT, bw = 1, radius = 3, shadow = TRANSPARENT, shadowSize = 0) {
    if (shadow.a > 0 && shadowSize > 0) {
      const steps = 4;
      for (let i = steps; i >= 1; i--) {
        const e = (shadowSize * i) / steps;
        this._roundRect(x - e, y - e, w + e * 2, h + e * 2, radius + e, withA(shadow, (shadow.a / steps) * 0.9));
      }
    }
    if (border.a > 0 && bw > 0) {
      this._roundRect(x, y, w, h, radius, border);
      this._roundRect(x + bw, y + bw, w - bw * 2, h - bw * 2, Math.max(0, radius - bw), bg);
    } else {
      this._roundRect(x, y, w, h, radius, bg);
    }
  }
  _roundRect(x, y, w, h, r, col) {
    if (col.a <= 0.002 || w <= 0 || h <= 0) return;
    r = Math.min(r, w * 0.5, h * 0.5);
    if (r < 0.75) {
      this.rect(x, y, w, h, col);
      return;
    }
    const seg = 5;
    const pts = [];
    const corner = (cx, cy, a0) => {
      for (let i = 0; i <= seg; i++) {
        const a = a0 + (Math.PI * 0.5 * i) / seg;
        pts.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
    };
    corner(x + w - r, y + r, -Math.PI * 0.5);
    corner(x + w - r, y + h - r, 0);
    corner(x + r, y + h - r, Math.PI * 0.5);
    corner(x + r, y + r, Math.PI);
    this.polygon(pts, col, true);
  }

  // ---- text: (x, y) is the left end of the baseline, as in Godot draw_string ----
  text(font, x, y, str, size, col, outline = 0) {
    if (!str || col.a <= 0.002) return;
    let px = x;
    let py = y;
    if (!this.tIdentity) {
      px = this.ta * x + this.tc * y + this.tx;
      py = this.tb * x + this.td * y + this.ty;
    }
    const t = { font, x: px, y: py, str, size, col, outline };
    if (this.deferText) {
      this.pendingText.push(t);
      return;
    }
    this._closeChunk();
    this._emitText(t);
  }
  _emitText(t) {
    const res = this.textScale();
    const tt = textTexture(t.font, t.str, t.size, t.outline, res);
    let sp = this.sprites[this.spriteI];
    if (!sp) {
      sp = new Sprite();
      sp.eventMode = 'none';
      this.sprites.push(sp);
    }
    this.spriteI++;
    sp.texture = tt.texture;
    sp.scale.set(1 / tt.res);
    sp.position.set(t.x - tt.pad, t.y - tt.ascent - tt.pad);
    sp.tint = ((Math.round(t.col.r * 255) << 16) | (Math.round(t.col.g * 255) << 8) | Math.round(t.col.b * 255)) >>> 0;
    sp.alpha = Math.max(0, Math.min(1, t.col.a));
    this.items.push(sp);
  }
}
