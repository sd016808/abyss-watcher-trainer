// Web Audio port of game.gd's sfx(): up to 3 voices per sound, volume in dB, pitch scale.
const NAMES = ['click', 'dash', 'dash_deny', 'throw', 'gold', 'charge_start', 'charge_tick1', 'charge_tick2', 'charge_tick3',
  'charge_ready', 'charge_cancel', 'shield_throw', 'shield_land', 'block', 'block_deny', 'pickup', 'hurt', 'cc',
  'boss_hit', 'death', 'victory'];

let ctx = null;
let master = null;
const buffers = {};
const voices = {};

export async function loadSfx() {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain();
  master.connect(ctx.destination);
  await Promise.all(NAMES.map(async (nm) => {
    try {
      const res = await fetch(`assets/sfx/${nm}.wav`);
      if (!res.ok) return;
      buffers[nm] = await ctx.decodeAudioData(await res.arrayBuffer());
      voices[nm] = [];
    } catch (e) {
      /* missing sound: stay silent */
    }
  }));
}

// browsers start audio suspended until a user gesture
export function unlockAudio() {
  if (ctx && ctx.state !== 'running') ctx.resume();
}

export function playSfx(nm, db = 0, pitch = 1) {
  const buf = buffers[nm];
  if (!buf || !ctx || ctx.state !== 'running') return;
  const list = voices[nm];
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i].ended) list.splice(i, 1);
  }
  if (list.length >= 3) {
    const oldest = list.shift();
    try {
      oldest.src.stop();
    } catch (e) {
      /* already stopped */
    }
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = pitch;
  const g = ctx.createGain();
  g.gain.value = Math.pow(10, (-4 + db) / 20);
  src.connect(g);
  g.connect(master);
  const v = { src, ended: false };
  src.onended = () => {
    v.ended = true;
  };
  list.push(v);
  src.start();
}
