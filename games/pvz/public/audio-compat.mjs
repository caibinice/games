// Copied to standalone games at build time: no dependency on another game's route.
export function playbackSession(nav = globalThis.navigator) {
  try {
    const s = nav?.audioSession;
    if (s && (s.type === 'auto' || s.type === 'ambient')) s.type = 'playback';
  } catch {
    /* Older Safari and embedded browsers may not expose audioSession. */
  }
}
export function contextType(env = globalThis) {
  const nav = env.navigator;
  // Older iOS exposes a running Web Audio context that can remain silent under
  // the Ring/Silent switch. Prefer ordinary media there, without a silent loop.
  const ios =
    /iPhone|iPad|iPod/.test(nav?.userAgent || '') ||
    (nav?.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  if (ios && !nav?.audioSession) return undefined;
  return env.AudioContext || env.webkitAudioContext;
}
export function resumeAudio(ctx) {
  if (!ctx || ctx.state === 'closed') return Promise.resolve(false);
  // Call synchronously in the gesture (do not precede this with await).
  try {
    return Promise.resolve(ctx.state === 'running' ? undefined : ctx.resume()).then(
      () => ctx.state === 'running',
      () => false,
    );
  } catch {
    return Promise.resolve(false);
  }
}
export function retryOnGesture(fn, doc = globalThis.document) {
  function gesture(event) {
    if (event.isTrusted && !doc.hidden && !event.repeat) fn(event);
  }
  const events = ['touchend', 'click', 'keydown'];
  for (const e of events) doc?.addEventListener?.(e, gesture, { capture: true, passive: true });
  return () => {
    for (const e of events) doc?.removeEventListener?.(e, gesture, true);
  };
}

// A reused media element also works in embedded engines without Web Audio.
// There is no sound, element allocation or network request until play() is called.
export function htmlVoice() {
  let el,
    last = '';
  return {
    play(url, volume = 0.4, loop = false) {
      if (!url || typeof Audio === 'undefined') return;
      try {
        el ||= new Audio();
        el.volume = volume;
        el.loop = loop;
        if (url !== last) {
          el.src = url;
          last = url;
        } else if (!loop) el.currentTime = 0;
        if (!loop || el.paused) void el.play().catch(() => {});
      } catch {}
    },
    stop() {
      el?.pause();
    },
    dispose() {
      if (el) {
        el.pause();
        el.removeAttribute('src');
        el.load();
        el = null;
        last = '';
      }
    },
  };
}
export function cueUrl(kind) {
  const tone = ['match', 'pickup', 'win', 'rescue', 'reward'].includes(kind)
    ? 'match'
    : ['wrong', 'lose', 'burst', 'explosion', 'trap', 'boom', 'bite', 'collision', 'jet'].includes(
          kind,
        )
      ? 'burst'
      : 'tap';
  return '/games/tone-v1-' + tone + '.mp3';
}
