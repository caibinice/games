import * as T from 'three';
import { courseAt } from '../../../games/racer/public/street-engine.mjs';

function printPanel(title, sub, dark = '#123940') {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = dark;
  g.fillRect(0, 0, 1024, 128);
  g.fillStyle = '#ef664b';
  g.fillRect(0, 116, 1024, 12);
  g.fillStyle = '#e7d8b8';
  for (let i = 0; i < 5; i++) {
    g.beginPath();
    g.moveTo(25 + 18 * i, 84);
    g.lineTo(49 + 18 * i, 37);
    g.lineTo(57 + 18 * i, 37);
    g.lineTo(33 + 18 * i, 84);
    g.fill();
  }
  g.fillStyle = '#fff3d6';
  g.font = 'italic 900 61px Arial';
  g.fillText(title, 137, 76, 675);
  g.font = 'bold 15px monospace';
  g.fillStyle = '#c7e3dc';
  g.fillText(sub, 142, 101);
  g.textAlign = 'right';
  g.font = 'bold 64px monospace';
  g.fillText('01', 990, 83);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export function circuitDress(scene, course) {
  const posts = [],
    silver = [],
    rows = [],
    seats = [],
    trim = [],
    rails = [],
    paint = [],
    dummy = new T.Object3D();
  function pt(s, o, h = 0) {
    const p = courseAt(course, s, o);
    return new T.Vector3(p.x, p.y + h, p.z);
  }
  function part(arr, s, o, h, w, H, d, color) {
    const p = courseAt(course, s, o);
    dummy.position.set(p.x, p.y + h, p.z);
    dummy.rotation.set(0, Math.atan2(p.dx, p.dz), 0);
    dummy.scale.set(w, H, d);
    dummy.updateMatrix();
    arr.push([dummy.matrix.clone(), color]);
  }
  function beam(arr, a, b, thick, color) {
    const dir = b.clone().sub(a);
    dummy.position.copy(a).lerp(b, 0.5);
    dummy.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.clone().normalize());
    dummy.scale.set(thick, dir.length(), thick);
    dummy.updateMatrix();
    arr.push([dummy.matrix.clone(), color]);
  }
  function batch(arr, rough, metal, cast) {
    if (!arr.length) return;
    const q = new T.InstancedMesh(
      new T.BoxGeometry(),
      new T.MeshStandardMaterial({ roughness: rough, metalness: metal }),
      arr.length,
    );
    arr.forEach(([m, c], i) => {
      q.setMatrixAt(i, m);
      q.setColorAt(i, new T.Color(c));
    });
    q.castShadow = cast;
    q.receiveShadow = true;
    scene.add(q);
  }
  // Sawtooth bleachers along the start straight. Shared chairs and trusses, not individual meshes.
  for (const s of [33, 49, 65, 81, 97, 113]) {
    for (let k = 0; k < 5; k++) {
      const off = 13 + k * 0.91,
        h = 0.44 + k * 0.62;
      part(rows, s, off, h, 1.05, 0.35, 15.5, 0xbabbb8);
      for (let j = 0; j < 20; j++) {
        const c = (j + k * 2) % 7 < 2 ? 0xe5dfc8 : k % 3 ? 0xbb4d47 : 0x395467;
        part(seats, s - 6.83 + j * 0.72, off + 0.17, h + 0.3, 0.49, 0.39, 0.49, c);
      }
    }
    for (const k of [-7.5, 7.5]) {
      beam(posts, pt(s + k, 17.8), pt(s + k, 17.8, 6.1), 0.18, 0x5c6770);
      beam(silver, pt(s + k, 17.8, 5.8), pt(s + k, 12, 6.65), 0.15, 0xd6dfdd);
      beam(silver, pt(s + k, 17.8, 4.4), pt(s + k, 13, 6.42), 0.11, 0xaab8b7);
    }
    part(trim, s, 14.95, 6.45, 6.5, 0.18, 15.7, 0xeee1c4);
    part(trim, s, 11.77, 6.49, 0.13, 0.39, 15.7, 0xb64842);
  }
  for (const [s, title, sub] of [
    [57, 'MONACO  /  PORT HERCULE', 'RIVIERA CIRCUIT     /     HARBOUR STRAIGHT'],
    [course.length * 0.61, 'RIVIERA  /  SECTOR 02', 'MONACO STREET SERIES     /     SECTEUR 02'],
  ]) {
    const p = courseAt(course, s),
      w = p.width + 1.1;
    for (const sign of [-1, 1]) {
      part(posts, s, w * sign, 3.15, 0.33, 6.4, 0.48, 0x4c6067);
      part(trim, s, w * sign, 0.91, 0.7, 1.8, 0.79, 0x326671);
    }
    for (const z of [-0.46, 0.46]) {
      beam(silver, pt(s + z, -w, 5.7), pt(s + z, w, 5.7), 0.13, 0xc9cecb);
      beam(silver, pt(s + z, -w, 7.05), pt(s + z, w, 7.05), 0.15, 0xc9cecb);
    }
    for (let j = 0; j < 12; j++)
      beam(
        silver,
        pt(s + 0.46, -w + (2 * w * j) / 12, j % 2 ? 5.7 : 7.05),
        pt(s + 0.46, -w + (2 * w * (j + 1)) / 12, j % 2 ? 7.05 : 5.7),
        0.09,
        0x9eaab0,
      );
    const m = new T.Mesh(
      new T.PlaneGeometry(2 * w, 1.53),
      new T.MeshStandardMaterial({
        map: printPanel(title, sub),
        roughness: 0.74,
        side: T.DoubleSide,
      }),
    );
    m.position.copy(pt(s - 0.52, 0, 6.37));
    m.rotation.y = Math.atan2(-p.dx, -p.dz);
    scene.add(m);
  }
  for (let s = 2; s < 146; s += 5) {
    part(rails, s, 6.1, 0.68, 0.34, 1.28, 4.96, Math.floor(s / 5) % 5 < 2 ? 0xc65147 : 0xe6dac7);
    if (s % 10 === 2) {
      beam(silver, pt(s, 6.32, 1.32), pt(s, 6.32, 2.65), 0.055, 0x8b9590);
    }
  }
  for (const h of [1.62, 2.1, 2.59])
    for (let s = 2; s < 140; s += 10)
      beam(silver, pt(s, 6.32, h), pt(s + 10, 6.32, h), 0.028, 0x838e8c);
  // Staggered grid boxes and painted braking references on the road, aligned with its tangent.
  for (let i = 0; i < 18; i++) {
    const s = course.length - 75 + i * 6.3,
      o = i % 2 ? 2.25 : -2.25;
    part(paint, s, o, 0.036, 2.32, 0.012, 0.13, 0xe0d9c6);
    for (const k of [-1, 1])
      part(paint, s - 0.56, o + k * 1.11, 0.036, 0.12, 0.012, 1.15, 0xe0d9c6);
  }
  for (let i = 0; i < 20; i++)
    for (let row = 0; row < 2; row++)
      part(
        paint,
        4 + row * 0.5,
        (i - 9.5) * 0.54,
        0.037,
        0.54,
        0.014,
        0.5,
        (i + row) % 2 ? 0xe4dfd0 : 0x424548,
      );
  batch(paint, 0.94, 0, false);
  batch(posts, 0.7, 0.35, true);
  batch(silver, 0.54, 0.32, true);
  batch(rows, 0.91, 0, true);
  batch(seats, 0.66, 0.06, false);
  batch(trim, 0.63, 0.18, true);
  batch(rails, 0.83, 0, true);
}
