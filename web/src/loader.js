// Boot-screen download progress. Every asset is fetched through fetchBytes(), which counts the
// bytes as they stream in; the expected sizes come from the build (vite.config.js -> __ASSET_SIZES__),
// so the bar is right even when the server compresses the transfer.
/* global __ASSET_SIZES__ */
const SIZES = typeof __ASSET_SIZES__ !== 'undefined' ? __ASSET_SIZES__ : {};

let loaded = 0;
let total = 0;
let stage = '下載素材';
let extra = 0; // 0..1 progress of the post-download steps
let raf = 0;

const el = (id) => document.getElementById(id);

function render() {
  raf = 0;
  const fill = el('boot-fill');
  if (!fill) return;
  const dl = total > 0 ? Math.min(1, loaded / total) : 0;
  const pct = Math.round((dl * 0.9 + extra * 0.1) * 100);
  fill.style.width = pct + '%';
  el('boot-pct').textContent = pct + '%';
  const mb = (n) => (n / 1048576).toFixed(1);
  el('boot-stage').textContent = dl < 1 ? `${stage}　${mb(loaded)} / ${mb(total)} MB` : stage;
}
function schedule() {
  if (!raf) raf = requestAnimationFrame(render);
}

// plain download, not shown on the bar (sounds load in the background after the game is up)
export async function fetchQuiet(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.arrayBuffer();
}

export function setStage(text, frac = extra) {
  el('boot-bar')?.classList.remove('wait');
  stage = text;
  extra = frac;
  schedule();
}

export async function fetchBytes(url) {
  const expect = SIZES[url] || 0;
  total += expect;
  schedule();
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  let got = 0;
  const counted = res.body.pipeThrough(new TransformStream({
    transform(chunk, ctl) {
      got += chunk.byteLength;
      if (!expect || got <= expect) loaded += chunk.byteLength;
      schedule();
      ctl.enqueue(chunk);
    },
  }));
  const buf = await new Response(counted).arrayBuffer();
  if (!expect) {
    total += got;
    loaded += 0;
  } else if (got < expect) {
    loaded += expect - got; // size changed since the build: count it as done
  }
  schedule();
  return buf;
}

export async function fetchImage(url) {
  const blob = new Blob([await fetchBytes(url)]);
  const im = new Image();
  im.src = URL.createObjectURL(blob);
  await im.decode();
  return im;
}

export function bootError(msg) {
  const s = el('boot-stage');
  if (s) {
    s.textContent = '載入失敗：' + msg + '（請重新整理）';
    s.style.color = '#e88';
  }
}

export function bootDone() {
  const b = el('boot');
  if (!b) return;
  b.style.opacity = '0';
  setTimeout(() => b.remove(), 260);
}
