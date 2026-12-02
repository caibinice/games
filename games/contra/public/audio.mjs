import {
  htmlVoice,
  cueUrl,
  playbackSession,
  contextType,
  resumeAudio,
  retryOnGesture,
} from './audio-compat.mjs';
const FILES = {
  shot: 'laya-hitsnd1.wav',
  pickup: 'laya-get_prop.wav',
  explosion: 'laya-enemy_four_five_boom.wav',
  bridge: 'laya-stone_boom.wav',
  boss: 'laya-boss01_boom.wav',
  win: 'laya-gameover.wav',
  dead: 'canvas-dead.mp3',
  lose: 'canvas-game-over.mp3',
};
export const MUSIC = [
  'jungle',
  'base',
  'waterfall',
  'base',
  'snowfield',
  'energy',
  'jungle',
  'alien',
];
export function createAudio() {
  const fallback = htmlVoice(),
    fallbackMusic = htmlVoice();
  let context,
    disposed = false,
    enabled = true,
    unlocked = false,
    running = false,
    music,
    track = 'jungle';
  const buffers = new Map(),
    last = new Map();
  let playing = null,
    decoded = null,
    loading = null,
    offset = 0,
    started = 0;
  const off = retryOnGesture(() => {
    if (enabled && context && context.state !== 'running') void unlock();
    else if (enabled && running && unlocked && !playing) sync();
  });
  async function unlock() {
    if (disposed || !enabled) return;
    try {
      playbackSession();
      const C = contextType();
      if (!C) {
        if (!unlocked) fallback.play(cueUrl('tap'), 0.3);
        unlocked = true;
        sync();
        return;
      }
      context ||= new C();
      unlocked = await resumeAudio(context);
      if (!disposed) sync();
    } catch {}
  }
  async function load() {
    await Promise.all(
      Object.entries(FILES).map(async ([name, file]) => {
        const r = await fetch(`./assets/audio/${file}`);
        if (!r.ok) throw Error('Sound asset missing');
        const bytes = await r.arrayBuffer();
        if (!disposed) buffers.set(name, bytes);
      }),
    );
  }
  function stopTrack() {
    if (!playing) return;
    offset = (context.currentTime - started + offset) % decoded.duration;
    playing.stop();
    playing.disconnect();
    playing = null;
  }
  function select(next) {
    if (next === track) return;
    stopTrack();
    track = next;
    offset = 0;
    decoded = null;
    loading = null;
    sync();
  }
  function thump(name) {
    const t = context.currentTime,
      o = context.createOscillator(),
      g = context.createGain();
    const light = name === 'impact',
      heavy = name === 'boss' || name === 'bridge';
    const duration = light ? 0.053 : heavy ? 0.2 : 0.124;
    o.type = light ? 'triangle' : 'sine';
    o.frequency.setValueAtTime(light ? 460 : heavy ? 112 : 178, t);
    o.frequency.exponentialRampToValueAtTime(light ? 180 : heavy ? 44 : 73, t + duration);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(light ? 0.083 : heavy ? 0.15 : 0.11, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    o.connect(g).connect(context.destination);
    o.start(t);
    o.stop(t + duration + 0.01);
  }
  async function play(name) {
    if (!context && !contextType() && enabled && unlocked && !disposed) {
      fallback.play(
        FILES[name] ? './assets/audio/' + FILES[name] : name === 'impact' ? cueUrl('burst') : null,
      );
      return;
    }
    if (!enabled || !unlocked || (!buffers.has(name) && name !== 'impact')) return;
    try {
      const now = performance.now();
      if (now - (last.get(name) ?? -1000) < (name === 'shot' ? 70 : 90)) return;
      last.set(name, now);
      if (['impact', 'explosion', 'boss', 'bridge', 'dead'].includes(name)) thump(name);
      if (name === 'impact') return;
      let b = buffers.get(name);
      if (b instanceof ArrayBuffer) {
        const decoded = context.decodeAudioData(b.slice(0));
        buffers.set(name, decoded);
        b = decoded;
      }
      b = await b;
      if (!enabled || !b) return;
      const src = context.createBufferSource(),
        gain = context.createGain();
      src.buffer = b;
      gain.gain.value = name === 'shot' ? 0.31 : 0.46;
      src.connect(gain).connect(context.destination);
      src.start();
    } catch {}
  }
  function sync() {
    if (!contextType()) {
      if (enabled && running && unlocked && !disposed)
        fallbackMusic.play('./assets/audio/nes-' + track + '.mp3', 0.3, true);
      else fallbackMusic.stop();
      return;
    }
    if (!enabled || !running || !unlocked || disposed || context?.state !== 'running') {
      stopTrack();
      return;
    }
    if (playing) return;
    if (!decoded) {
      if (loading) return;
      const current = track,
        task = fetch('./assets/audio/nes-' + current + '.mp3')
          .then((r) => {
            if (!r.ok) throw Error('BGM ' + r.status);
            return r.arrayBuffer();
          })
          .then((bytes) => context.decodeAudioData(bytes));
      loading = task;
      task.then(
        (buffer) => {
          if (disposed || loading !== task) return;
          loading = null;
          decoded = buffer;
          sync();
        },
        () => {
          if (loading === task) loading = null;
        },
      );
      return;
    }
    const src = context.createBufferSource();
    music ||= context.createGain();
    music.gain.value = 0.3;
    if (!musicConnected) {
      music.connect(context.destination);
      musicConnected = true;
    }
    src.buffer = decoded;
    src.loop = true;
    src.connect(music);
    src.start(0, offset);
    started = context.currentTime;
    playing = src;
  }
  let musicConnected = false;
  return {
    load,
    unlock,
    play,
    dispose() {
      fallbackMusic.dispose();
      fallback.dispose();
      disposed = true;
      enabled = false;
      off();
      stopTrack();
      loading = null;
      decoded = null;
      music?.disconnect();
      buffers.clear();
      last.clear();
      void context?.close();
    },
    setEnabled(v) {
      if (!v) fallback.stop();
      enabled = v;
      sync();
    },
    setRunning(v) {
      running = v;
      sync();
    },
    setScene(level, phase) {
      const next = phase === 'boss' && [2, 4].includes(level) ? 'boss' : MUSIC[level - 1];
      if (next && next !== track) select(next);
    },
    get ready() {
      return unlocked;
    },
  };
}
