// Verified client music/action sounds, transcoded locally to Safari-compatible MP3.
import { contextType, playbackSession, retryOnGesture, resumeAudio } from './audio-compat.mjs';
export function createAudio(profile) {
  let active = false,
    home = false,
    lastShot = 0,
    disposed = false;
  const base = './assets/client-v1/',
    media = (name) => {
      const a = new Audio(new URL(base + name + '.mp3', import.meta.url));
      a.preload = 'none';
      return a;
    };
  const soundtrack = media('home'),
    effects = {},
    uiEffects = {};
  soundtrack.loop = true;
  let scene = 'home',
    context = null;
  const clips = new Map(),
    voices = new Set();
  function unlock() {
    if (disposed || (!profile.music && !profile.sound)) return;
    playbackSession();
    try {
      const C = contextType();
      if (profile.sound && C) {
        context ||= new C();
        if (context.state !== 'running') void resumeAudio(context);
      }
    } catch {}
    refresh();
  }
  const off = retryOnGesture(() => {
    if (
      !context ||
      context.state !== 'running' ||
      ((home || active) && profile.music && soundtrack.paused)
    )
      unlock();
  });
  function sample(path, volume, allowed) {
    if (!context || context.state !== 'running') return false;
    const ctx = context,
      epoch = generation;
    if (!clips.has(path))
      clips.set(
        path,
        fetch(new URL(path, import.meta.url))
          .then((r) => {
            if (!r.ok) throw Error('audio ' + r.status);
            return r.arrayBuffer();
          })
          .then((b) => ctx.decodeAudioData(b))
          .catch(() => {
            clips.delete(path);
            return null;
          }),
      );
    void clips.get(path).then((b) => {
      if (
        !b ||
        disposed ||
        epoch !== generation ||
        !profile.sound ||
        !allowed() ||
        voices.size >= 10
      )
        return;
      const s = ctx.createBufferSource(),
        g = ctx.createGain();
      s.buffer = b;
      g.gain.value = volume;
      s.connect(g).connect(ctx.destination);
      voices.add(s);
      s.onended = () => {
        voices.delete(s);
        s.disconnect();
        g.disconnect();
      };
      s.start();
    });
    return true;
  }
  let generation = 0;
  function play(a) {
    if (!disposed) a.play().catch(() => {});
  }
  function refresh() {
    const next = active ? 'battle' : home ? 'home' : null;
    if (!next || !profile.music) {
      soundtrack.pause();
      return;
    }
    if (scene !== next) {
      scene = next;
      soundtrack.src = new URL(base + scene + '.mp3', import.meta.url).href;
    }
    soundtrack.volume = active ? 0.28 : 0.24;
    if (soundtrack.paused) play(soundtrack);
  }
  function sound(kind) {
    if (!profile.sound || (!active && !['won', 'lost'].includes(kind))) return;
    const now = Date.now();
    if (kind === 'shot' && now - lastShot < 25) return;
    if (kind === 'shot') lastShot = now;
    if (!['shot', 'boom', 'wallhit', 'upgrade', 'won', 'lost'].includes(kind)) return;
    if (
      sample(
        base + kind + '.mp3',
        kind === 'shot' ? 0.18 : kind === 'boom' ? 0.28 : 0.5,
        () => active || kind === 'won' || kind === 'lost',
      )
    )
      return;
    if (!effects[kind])
      effects[kind] = Array.from({ length: kind === 'shot' ? 4 : 2 }, () => {
        const a = media(kind);
        a.volume = kind === 'shot' ? 0.18 : kind === 'boom' ? 0.28 : 0.5;
        return a;
      });
    const pool = effects[kind],
      a = pool.find((a) => a.paused) || pool[0];
    try {
      a.currentTime = 0;
    } catch {}
    play(a);
  }
  function ui(kind = 'click') {
    if (disposed || !profile.sound) return;
    if (!['click', 'close', 'page', 'reward', 'refine'].includes(kind)) kind = 'click';
    if (sample('./assets/client-interface/' + kind + '.mp3', 0.4, () => true)) return;
    if (!uiEffects[kind])
      uiEffects[kind] = Array.from({ length: 2 }, () => {
        const a = new Audio(new URL('./assets/client-interface/' + kind + '.mp3', import.meta.url));
        a.preload = 'none';
        a.volume = 0.4;
        return a;
      });
    const a = uiEffects[kind].find((a) => a.paused) || uiEffects[kind][0];
    try {
      a.currentTime = 0;
    } catch {}
    play(a);
  }
  return {
    ui,
    unlock,
    setActive(value) {
      active = value;
      refresh();
    },
    setHome(value) {
      home = value;
      refresh();
    },
    sound,
    refresh,
    pause() {
      generation++;
      for (const s of voices) s.stop();
      active = home = false;
      refresh();
      for (const pool of Object.values(effects)) for (const a of pool) a.pause();
    },
    dispose() {
      disposed = true;
      off();
      clips.clear();
      for (const s of voices) s.stop();
      void context?.close();
      for (const a of [
        soundtrack,
        ...Object.values(effects).flat(),
        ...Object.values(uiEffects).flat(),
      ]) {
        a.pause();
        a.removeAttribute('src');
        a.load();
      }
    },
  };
}
