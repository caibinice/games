// Four-way games keep their last axis near a diagonal; the platformer keeps diagonals.
export function stickMask(dx, dy, fourWay, previous = 0) {
  const d = Math.hypot(dx, dy);
  if (d <= (previous ? 6 : 9)) return 0;
  if (fourWay) {
    const ax = Math.abs(dx),
      ay = Math.abs(dy);
    const horizontal = previous & 3 ? ax * 1.22 >= ay : previous & 12 ? ax > ay * 1.22 : ax > ay;
    return horizontal ? (dx < 0 ? 1 : 2) : dy < 0 ? 4 : 8;
  }
  const x = dx / d,
    y = dy / d;
  return (x < -0.35 ? 1 : 0) | (x > 0.35 ? 2 : 0) | (y < -0.35 ? 4 : 0) | (y > 0.35 ? 8 : 0);
}

// One logical button can be down on the stick, keyboard and/or action pad.
export function controlSources() {
  const sources = new Map();
  return {
    change(action, source, down) {
      const held = sources.get(action);
      if (down) {
        if (!held) {
          sources.set(action, new Set([source]));
          return true;
        }
        held.add(source);
      } else if (held?.delete(source) && !held.size) {
        sources.delete(action);
        return true;
      }
      return false;
    },
    has(action, source) {
      return sources.get(action)?.has(source) || false;
    },
    clear() {
      sources.clear();
    },
  };
}
