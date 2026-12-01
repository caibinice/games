import * as T from 'three';
// Rear-wheel ribbons share one fixed GPU buffer. New sections are emitted by distance, not FPS.
export function skidMarks(scene) {
  const cap = 420,
    positions = new T.Float32BufferAttribute(new Float32Array(cap * 18), 3).setUsage(
      T.DynamicDrawUsage,
    );
  const g = new T.BufferGeometry();
  g.setAttribute('position', positions);
  g.setDrawRange(0, 0);
  const m = new T.Mesh(
    g,
    new T.MeshBasicMaterial({
      color: 0x252734,
      opacity: 0.46,
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  m.frustumCulled = false;
  m.visible = false;
  scene.add(m);
  const last = new Float32Array(12),
    now = new Float32Array(12);
  let count = 0,
    connected = false;
  return {
    reset() {
      count = 0;
      connected = false;
      m.visible = false;
      g.setDrawRange(0, 0);
    },
    draw(p, s) {
      if (
        s.jetY > 0.015 ||
        s.drift < 0.21 ||
        Math.abs(s.heading - s.travel) < 0.055 ||
        s.speed < 7
      ) {
        connected = false;
        return;
      }
      const c = Math.cos(s.heading),
        a = Math.sin(s.heading),
        fx = p.dx * c - p.dz * a,
        fz = p.dz * c + p.dx * a;
      for (let i = 0; i < 4; i++) {
        const off = (i < 2 ? -0.77 : 0.77) + (i % 2 ? 0.08 : -0.08);
        now[i * 3] = p.x - 1.36 * fx - fz * off;
        now[i * 3 + 1] = p.y + 0.025;
        now[i * 3 + 2] = p.z - 1.36 * fz + fx * off;
      }
      if (connected) {
        const step = Math.hypot(now[0] - last[0], now[2] - last[2]);
        if (step < 0.27) return;
        if (step < 4) {
          for (const base of [0, 2]) {
            let n = (count++ % cap) * 6;
            for (const id of [0, 1, 2, 2, 1, 3]) {
              const src = id < 2 ? last : now,
                i = (base + (id % 2)) * 3;
              positions.setXYZ(n++, src[i], src[i + 1], src[i + 2]);
            }
          }
          positions.needsUpdate = true;
          g.setDrawRange(0, Math.min(cap, count) * 6);
          m.visible = true;
        }
      }
      last.set(now);
      connected = true;
    },
  };
}
