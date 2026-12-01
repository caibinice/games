// Present between fixed steps. Reuse snapshots and keep race decisions on authoritative state.
const keys = [
  's',
  'offset',
  'speed',
  'heading',
  'travel',
  'lateral',
  'steer',
  'drift',
  'jetY',
  'jetV',
  'cooldown',
];
export function createPresentation() {
  const prev = {},
    out = {},
    bots = Array.from({ length: 3 }, () => ({})),
    prevBots = bots.map(() => ({}));
  let valid = false;
  function capture(g) {
    for (const k of keys) prev[k] = g[k];
    g.opponents.forEach((b, i) => {
      prevBots[i].s = b.s;
      prevBots[i].offset = b.offset;
    });
    valid = true;
  }
  return {
    reset: capture,
    capture,
    sample(g, t) {
      if (!valid) return g;
      t = Math.max(0, Math.min(t, 1));
      Object.assign(out, g);
      for (const k of keys) out[k] = prev[k] + (g[k] - prev[k]) * t;
      g.opponents.forEach((b, i) => {
        const p = prevBots[i];
        Object.assign(bots[i], b, {
          s: p.s + (b.s - p.s) * t,
          offset: p.offset + (b.offset - p.offset) * t,
        });
      });
      out.opponents = bots;
      return out;
    },
  };
}
