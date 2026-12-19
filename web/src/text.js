// Text measurement + per-string texture cache (rasterised in white, tinted at draw time).
import { Texture } from 'pixi.js';

export const FONTS = {
  ui: { key: 'ui', family: 'NotoSansTC', weight: 500 },
  bold: { key: 'bold', family: 'NotoSansTC', weight: 700 },
  serif: { key: 'serif', family: 'NotoSerifTC', weight: 700 },
  mono: { key: 'mono', family: 'NotoSansTC', weight: 700 },
};

export async function loadFonts(fetchBytes) {
  const defs = [['NotoSansTC', 'assets/fonts/NotoSansTC-subset.woff2'], ['NotoSerifTC', 'assets/fonts/NotoSerifTC-subset.woff2']];
  await Promise.all(defs.map(async ([family, url]) => {
    const f = new FontFace(family, await fetchBytes(url), { weight: '100 900' });
    await f.load();
    document.fonts.add(f);
  }));
}

const mctx = document.createElement('canvas').getContext('2d');
const fontStr = (font, px) => `${font.weight} ${px}px "${font.family}"`;

const widthCache = new Map();
export function measure(font, str, size) {
  const fs = Math.round(size);
  const key = font.key + '|' + fs + '|' + str;
  let w = widthCache.get(key);
  if (w === undefined) {
    mctx.font = fontStr(font, fs);
    w = mctx.measureText(str).width;
    if (widthCache.size > 4000) widthCache.clear();
    widthCache.set(key, w);
  }
  return w;
}

const metricCache = new Map();
function metrics(font) {
  let m = metricCache.get(font.key);
  if (!m) {
    mctx.font = fontStr(font, 100);
    const mm = mctx.measureText('深Mg');
    m = { ascent: mm.fontBoundingBoxAscent / 100, descent: mm.fontBoundingBoxDescent / 100 };
    metricCache.set(font.key, m);
  }
  return m;
}
export function ascent(font, size) {
  return metrics(font).ascent * Math.round(size);
}
export function descent(font, size) {
  return metrics(font).descent * Math.round(size);
}

// ---------------------------------------------------------------------------
let frame = 0;
const texCache = new Map();

export function textFrame() {
  frame++;
  if (frame % 120 === 0) {
    for (const [k, v] of texCache) {
      if (frame - v.used > 240) {
        // unload (frees the GPU copy) rather than destroy: WebGPU bind groups may still hold a ref
        v.texture.source.unload();
        texCache.delete(k);
      }
    }
  }
}
export function textCacheSize() {
  return texCache.size;
}

export function textTexture(font, str, size, outline, res) {
  const fs = Math.round(size);
  const r = Math.max(0.5, Math.round(res * 4) / 4);
  const key = font.key + '|' + fs + '|' + outline + '|' + r + '|' + str;
  let e = texCache.get(key);
  if (e) {
    e.used = frame;
    return e;
  }
  const m = metrics(font);
  const asc = m.ascent * fs;
  const desc = m.descent * fs;
  const pad = Math.ceil(outline * 0.5) + 2;
  const w = measure(font, str, fs);
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.ceil((w + pad * 2) * r));
  cv.height = Math.max(1, Math.ceil((asc + desc + pad * 2) * r));
  const ctx = cv.getContext('2d');
  ctx.scale(r, r);
  ctx.font = fontStr(font, fs);
  ctx.textBaseline = 'alphabetic';
  if (outline > 0) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = outline;
    ctx.strokeStyle = '#fff';
    ctx.strokeText(str, pad, pad + asc);
  } else {
    ctx.fillStyle = '#fff';
    ctx.fillText(str, pad, pad + asc);
  }
  const texture = Texture.from(cv);
  texture.source.style.scaleMode = 'linear';
  e = { texture, pad, ascent: asc, res: r, used: frame };
  texCache.set(key, e);
  return e;
}
