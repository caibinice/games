import * as T from 'three';
import { courseAt } from '../../../games/racer/public/street-engine.mjs';

// Sweep adjacent sections from exactly the same station. Long tangent boxes cut across bends.
export function gallery(scene, course) {
  const bins = Array.from({ length: 6 }, () => []),
    step = course.stride * 2;
  function pt(s, side, h) {
    const p = courseAt(course, s);
    const off = side * (p.width + 2);
    return [p.x - p.dz * off, p.y + h, p.z + p.dx * off];
  }
  function panel(i, a, b, c, d) {
    bins[i].push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  function band(i, s, e, side, lo, hi) {
    panel(i, pt(s, side, lo), pt(e, side, lo), pt(e, side, hi), pt(s, side, hi));
  }
  for (let j = 0; j < course.samples.length; j += 2) {
    if (!course.samples[j].tunnel) continue;
    const s = j * course.stride,
      e = s + step;
    panel(0, pt(s, -1, 9.4), pt(e, -1, 9.4), pt(e, 1, 9.4), pt(s, 1, 9.4));
    for (const side of [-1, 1]) {
      // Solid inner gallery, alternating open arcade to the waterfront.
      band(1, s, e, side, -0.3, 1.85);
      band(0, s, e, side, 7.55, 9.4);
      if (side === -1 || (j / 2) % 3 === 0) band(1, s, e, side, 1.84, 7.56);
      band(2, s, e, side * 0.996, 1.12, 1.32);
      band(3, s, e, side * 0.996, 1.36, 1.42);
      if ((j / 2) % 2 === 0) {
        band(4, s + 0.4, e - 0.4, side * 0.995, 7.74, 7.94);
        panel(
          4,
          pt(s + 0.3, side * 0.65, 9.36),
          pt(e - 0.4, side * 0.65, 9.36),
          pt(e - 0.4, side * 0.62, 9.36),
          pt(s + 0.3, side * 0.62, 9.36),
        );
      }
    }
    if ((j / 2) % 3 === 0) {
      panel(5, pt(s, -1, 9.37), pt(s + 0.28, -1, 9.37), pt(s + 0.28, 1, 9.37), pt(s, 1, 9.37));
      for (const side of [-1, 1]) band(5, s, s + 0.26, side * 0.99, 1.9, 9.37);
    }
  }
  const mats = [0x57646b, 0xa9afb2, 0x336070, 0xe8aa64, 0xffd6a2, 0x6e7d80].map((c, i) =>
    i === 4
      ? new T.MeshBasicMaterial({ color: c, side: T.DoubleSide })
      : new T.MeshStandardMaterial({ color: c, roughness: 0.78, side: T.DoubleSide }),
  );
  return bins.map((verts, i) => {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
    g.computeVertexNormals();
    const m = new T.Mesh(g, mats[i]);
    m.castShadow = i < 2;
    m.receiveShadow = i !== 4;
    scene.add(m);
    return m;
  });
}
