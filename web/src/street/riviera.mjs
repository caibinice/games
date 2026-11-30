import * as T from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { courseAt } from '../../../games/racer/public/street-engine.mjs';

const rand = (n) => ((Math.sin(n * 78.233 + 12.97) * 43758.5453) % 1) + 1;
const noise = (n) => rand(n) % 1;
const mat = (color, roughness = 0.78) => new T.MeshStandardMaterial({ color, roughness });
const dummy = new T.Object3D();
function instances(scene, geometry, material, items, shade = true) {
  if (!items.length) {
    geometry.dispose();
    material.dispose();
    return;
  }
  const m = new T.InstancedMesh(geometry, material, items.length);
  items.forEach(([x, y, z, w, h, d, yaw = 0, color], i) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    m.setMatrixAt(i, dummy.matrix);
    if (color !== undefined) m.setColorAt(i, new T.Color(color));
  });
  m.castShadow = shade;
  m.receiveShadow = true;
  scene.add(m);
  return m;
}
function soup() {
  return { p: [], u: [] };
}
function tri(buf, a, b, c, uv = [0, 0, 1, 0, 1, 1]) {
  buf.p.push(...a, ...b, ...c);
  buf.u.push(...uv);
}
function mesh(scene, buf, material, cast = false) {
  if (!buf.p.length) {
    material.dispose();
    return;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(buf.p, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(buf.u, 2));
  g.computeVertexNormals();
  const m = new T.Mesh(g, material);
  m.castShadow = cast;
  m.receiveShadow = true;
  scene.add(m);
  return m;
}
function cap(buf, poly, height) {
  const shape = poly.map(([x, z]) => new T.Vector2(x, -z));
  for (const ids of T.ShapeUtils.triangulateShape(shape, [])) {
    const vs = ids.map((i) => [poly[i][0], height(...poly[i]), poly[i][1]]);
    tri(
      buf,
      ...vs,
      vs.flatMap(([x, , z]) => [x / 4, z / 4]),
    );
  }
}
export async function materials(renderer, base) {
  const tl = new T.TextureLoader();
  async function map(name, srgb = true) {
    const t = await tl.loadAsync(base + name);
    if (srgb) t.colorSpace = T.SRGBColorSpace;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
    return t;
  }
  const [hdr, asphalt, normal, towers, ...facades] = await Promise.all([
    new HDRLoader().loadAsync(base + 'sky.hdr'),
    map('asphalt.webp'),
    map('asphalt-normal.webp', false),
    Promise.all(
      [0, 1].map((i) =>
        Promise.all(
          ['Color', 'NormalGL', 'Roughness'].map((k) =>
            map('tower-' + i + '-' + k + '.webp', k === 'Color'),
          ),
        ),
      ),
    ),
    ...['villas', 'shops'].flatMap((kind) =>
      Array.from({ length: 4 }, (_, i) => map(kind + '-' + i + '.webp')),
    ),
  ]);
  hdr.mapping = T.EquirectangularReflectionMapping;
  return { hdr, asphalt, normal, facades, towers };
}
export function lightRig(scene, renderer, hdr) {
  scene.background = scene.environment = hdr;
  scene.environmentIntensity = 0.56;
  scene.backgroundIntensity = 0.78;
  scene.backgroundRotation.y = scene.environmentRotation.y = 1.15;
  scene.fog = new T.FogExp2(0xc3d8de, 0.00108);
  scene.add(new T.HemisphereLight(0xd6eaff, 0x9a7d67, 0.76));
  const sun = new T.DirectionalLight(0xffe3b8, 2.55);
  sun.castShadow = true;
  const cam = sun.shadow.camera,
    r = 95;
  Object.assign(cam, { left: -r, right: r, top: r, bottom: -r, near: 2, far: 370 });
  cam.updateProjectionMatrix();
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.055;
  sun.shadow.bias = -0.00024;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  scene.add(sun, sun.target);
  let lastX = Infinity,
    lastZ = Infinity;
  return (p) => {
    if (Math.hypot(p.x - lastX, p.z - lastZ) < 24) return;
    lastX = p.x;
    lastZ = p.z;
    sun.target.position.set(p.x, p.y, p.z);
    sun.position.set(p.x - 87, p.y + 132, p.z + 58);
    renderer.shadowMap.needsUpdate = true;
  };
}
export function buildings(data, course, scene, tex, ground, inPoly) {
  const walls = Array.from({ length: 10 }, soup),
    roofs = soup(),
    details = [],
    covers = [],
    balconies = [],
    parasols = [],
    tables = [],
    cafePosts = [],
    spans = [];
  const samples = course.samples.filter((_, i) => !(i % 3));
  for (const [height, tint, poly] of data.buildings) {
    const xs = poly.map((p) => p[0]),
      zs = poly.map((p) => p[1]),
      x0 = Math.min(...xs),
      x1 = Math.max(...xs),
      z0 = Math.min(...zs),
      z1 = Math.max(...zs);
    if (samples.some((a) => a.x > x0 && a.x < x1 && a.z > z0 && a.z < z1 && inPoly(a.x, a.z, poly)))
      continue;
    const y = Math.min(...poly.map(([x, z]) => ground(x, z))) - 0.62,
      roof = y + height + 1.75;
    spans.push([x0, z0, x1, z1, roof]);
    cap(roofs, poly, () => roof);
    const signed = poly.reduce((v, [x, z], i) => {
        const [X, Z] = poly[(i + 1) % poly.length];
        return v + x * Z - X * z;
      }, 0),
      style = tint % 4,
      tower = height >= 26 || (height >= 19 && (tint === 2 || tint === 5));
    for (let i = 0; i < poly.length; i++) {
      let [a, b] = [poly[i], poly[(i + 1) % poly.length]];
      if (signed > 0) [a, b] = [b, a];
      const dx = b[0] - a[0],
        dz = b[1] - a[1],
        len = Math.hypot(dx, dz);
      if (len < 0.1) continue;
      const mx = (a[0] + b[0]) / 2,
        mz = (a[1] + b[1]) / 2,
        nx = -dz / len,
        nz = dx / len,
        yaw = Math.atan2(dx, dz);
      const close = samples.some((p) => (p.x - mx) ** 2 + (p.z - mz) ** 2 < 75 ** 2);
      const floor = Math.min(roof, y + 4.8),
        bays = Math.max(1, Math.round(len / 3.9)) / 4;
      function face(buf, lo, hi, levels) {
        const A = [a[0], lo, a[1]],
          B = [b[0], lo, b[1]],
          C = [b[0], hi, b[1]],
          D = [a[0], hi, a[1]];
        tri(buf, A, B, C, [0, 0, bays, 0, bays, levels]);
        tri(buf, A, C, D, [0, 0, bays, levels, 0, levels]);
      }
      face(walls[4 + style], y, floor, 1);
      if (roof > floor)
        face(
          walls[tower ? 8 + (tint % 2) : style],
          floor,
          roof,
          Math.max(1, Math.round((roof - floor) / 3.35)) / (tower ? 6 : 1),
        );
      if (!close || len < 3) continue;
      for (const h of [floor, roof - 0.2])
        details.push([mx + nx * 0.13, h, mz + nz * 0.13, 0.52, 0.32, len + 0.24, yaw]);
      if (!tower && len >= 7 && len <= 90 && (style === 2 || style === 0)) {
        const storeys = Math.max(1, Math.round((roof - floor) / 3.35));
        for (let k = 1; k < storeys; k++) {
          if (style === 0 && k % 3 !== 1) continue;
          const h = floor + (k * (roof - floor)) / storeys - 0.18;
          balconies.push([mx + nx * 0.43, h, mz + nz * 0.43, 1.02, 0.22, len * 0.92, yaw]);
          balconies.push([mx + nx * 0.88, h + 0.45, mz + nz * 0.88, 0.12, 0.76, len * 0.92, yaw]);
        }
      }
      if (len >= 8 && len <= 90) {
        const count = Math.floor(len / 5);
        for (let j = 0; j < count; j++) {
          const t = (j + 0.5) / count,
            x = a[0] + dx * t,
            z = a[1] + dz * t;
          if (j % 2 === 0 && len > 10 && len < 58) {
            const X = x + nx * 3.65,
              Z = z + nz * 3.65;
            const dist = Math.min(...samples.map((p) => (p.x - X) ** 2 + (p.z - Z) ** 2));
            if (dist > 12 ** 2 && dist < 35 ** 2 && !inPoly(X, Z, data.harbour)) {
              const h = ground(X, Z);
              parasols.push([
                X,
                h + 2.55,
                Z,
                1.52,
                0.64,
                1.52,
                yaw,
                [0xc04d42, 0xddcaa3, 0x4e8688, 0xcc854e][style],
              ]);
              tables.push([X, h + 0.78, Z, 0.52, 0.1, 0.52, yaw]);
              cafePosts.push([X, h + 1.26, Z, 0.044, 2.52, 0.044, yaw]);
              for (const sign of [-1, 1])
                tables.push([
                  X + (dx / len) * 0.75 * sign,
                  h + 0.35,
                  Z + (dz / len) * 0.75 * sign,
                  0.25,
                  0.35,
                  0.25,
                  yaw,
                ]);
            }
          }
          if ((i + j + tint) % 4 === 0) continue;
          covers.push([
            x + nx * 0.68,
            floor - 0.93,
            z + nz * 0.68,
            1.42,
            0.19,
            (len / count) * 0.77,
            yaw,
            [0x498b84, 0xb75e53, 0x466f84, 0xc49459][style],
          ]);
        }
      }
    }
  }
  walls.forEach((buf, i) => {
    const t = tex.towers[i - 8];
    const opts = t
      ? {
          map: t[0],
          normalMap: t[1],
          normalScale: new T.Vector2(0.6, 0.6),
          roughnessMap: t[2],
          roughness: 0.85,
          metalness: 0.24,
        }
      : { map: tex.facades[i], roughness: 0.88 };
    mesh(scene, buf, new T.MeshStandardMaterial(opts), true);
  });
  mesh(scene, roofs, mat(0xb7a28b), true);
  instances(scene, new T.BoxGeometry(), mat(0xf2dfc0), details);
  instances(scene, new T.BoxGeometry(), mat(0xffffff), covers);
  instances(scene, new T.BoxGeometry(), mat(0xe8d9bf), balconies);
  instances(scene, new T.ConeGeometry(1, 1, 8), mat(0xffffff), parasols);
  instances(scene, new T.CylinderGeometry(1, 0.85, 1, 8), mat(0xac947b), tables);
  instances(scene, new T.BoxGeometry(), mat(0x67594e), cafePosts);
  return spans;
}
// One repeatable date-palm crown; broad ribs carry narrow tapered leaflets, not camera-facing cards.
function palmCrown() {
  const pos = [],
    uv = [],
    ix = [];
  for (let j = 0; j < 18; j++) {
    const a = j * 2.39996,
      dx = Math.cos(a),
      dz = Math.sin(a),
      reach = 0.38 + noise(j) * 0.22,
      lift = 0.14 + noise(j + 43) * 0.16,
      base = pos.length / 3;
    for (let i = 0; i <= 7; i++) {
      const t = i / 7,
        half = 0.012 + 0.071 * Math.sin(Math.PI * t) ** 0.7;
      for (const k of [-1, 0, 1]) {
        pos.push(
          dx * reach * t - dz * half * k,
          lift * Math.sin(t * 2.55) - 0.2 * t * t - 0.028 * Math.abs(k) * Math.sin(Math.PI * t),
          dz * reach * t + dx * half * k,
        );
        uv.push(t, (k + 1) / 2);
      }
      if (i > 0)
        for (let n = 0; n < 2; n++) {
          const p = base + (i - 1) * 3 + n;
          ix.push(p, p + 1, p + 3, p + 1, p + 4, p + 3);
        }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}
function frond() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d');
  g.strokeStyle = '#baae70';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, 64);
  g.lineTo(509, 64);
  g.stroke();
  for (let j = 0; j < 58; j++)
    for (const sign of [-1, 1]) {
      const t = j / 58,
        x = t * 460,
        span = 15 + 42 * Math.sin((t * 0.86 + 0.07) * Math.PI) * (1 - 0.18 * t);
      g.fillStyle = ['#82985a', '#738a4e', '#91a968', '#687e48'][
        Math.floor(noise(j + sign * 40) * 4)
      ];
      const tip = Math.min(511, x + 27 + 19 * t + noise(j) * 12),
        y = 64 + sign * span;
      g.beginPath();
      g.moveTo(x, 64);
      g.quadraticCurveTo(x + 10, 64 + sign * span * 0.6, tip, y);
      g.quadraticCurveTo(x + 18, 64 + sign * span * 0.46, x + 3, 64);
      g.fill();
    }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export function landscape(scene, data, course, ground, inPoly) {
  const greens = soup(),
    docks = soup(),
    deck = [],
    trunks = [],
    crowns = [];
  data.gardens.forEach((p) => cap(greens, p, (x, z) => ground(x, z) + 0.13));
  const park = mat(0x739560);
  park.side = T.DoubleSide;
  mesh(scene, greens, park);
  for (const [area, p] of data.piers) {
    if (area) {
      cap(docks, p.slice(0, -1), () => 1.72);
      continue;
    }
    for (let i = 1; i < p.length; i++) {
      const [a, b] = [p[i - 1], p[i]],
        dx = b[0] - a[0],
        dz = b[1] - a[1];
      deck.push([
        (a[0] + b[0]) / 2,
        1.68,
        (a[1] + b[1]) / 2,
        1.85,
        0.38,
        Math.hypot(dx, dz),
        Math.atan2(dx, dz),
      ]);
    }
  }
  const dock = mat(0xad977f);
  dock.side = T.DoubleSide;
  mesh(scene, docks, dock);
  instances(scene, new T.BoxGeometry(), mat(0xb5a087), deck);
  const samples = course.samples.filter((_, i) => i % 2 === 0);
  function palm(x, z, i) {
    if (
      inPoly(x, z, data.harbour) ||
      samples.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (p.width + 1.2) ** 2)
    )
      return;
    const h = 5.2 + noise(i) * 2.9,
      base = ground(x, z);
    trunks.push([x, base + h / 2, z, 0.28, h, 0.28, i]);
    crowns.push([x, base + h, z, h, h, h, i, i % 2 ? 0xffffff : 0xdfedbf]);
  }
  data.treeSites.forEach(([x, z], i) => palm(x, z, i));
  // Promenade planting rhythm outside the armco; not claimed as surveyed trees.
  for (let s = 10; s < 440; s += 17) {
    const p = courseAt(course, s, 11.8);
    palm(p.x, p.z, s);
  }
  const bark = document.createElement('canvas');
  bark.width = 64;
  bark.height = 256;
  const b = bark.getContext('2d');
  b.fillStyle = '#a89b80';
  b.fillRect(0, 0, 64, 256);
  for (let j = 0; j < 32; j++) {
    b.fillStyle = j % 3 ? '#9a866d' : '#b29c7b';
    b.fillRect(0, j * 8, 64, 2);
    for (let i = -1; i < 5; i++) {
      b.fillStyle = (i + j) % 2 ? '#b7a88a' : '#8d7963';
      b.beginPath();
      let x = i * 16 + (j % 2) * 8;
      b.moveTo(x, j * 8);
      b.lineTo(x + 13, j * 8 + 1);
      b.lineTo(x + 8, j * 8 + 7);
      b.fill();
    }
  }
  const barkMap = new T.CanvasTexture(bark);
  barkMap.colorSpace = T.SRGBColorSpace;
  instances(
    scene,
    new T.CylinderGeometry(0.62, 1, 1, 9),
    new T.MeshStandardMaterial({ map: barkMap, roughness: 0.95 }),
    trunks,
  );
  const leaf = new T.MeshStandardMaterial({
    map: frond(),
    roughness: 0.82,
    side: T.DoubleSide,
    alphaTest: 0.21,
    alphaToCoverage: true,
  });
  const leaves = palmCrown(),
    simple = new T.IcosahedronGeometry(1, 0),
    farMat = mat(0x627e53);
  const tiles = new Map();
  for (const item of crowns) {
    const [x, , z] = item,
      cx = Math.floor(x / 105) * 105 + 52.5,
      cz = Math.floor(z / 105) * 105 + 52.5,
      key = cx + ',' + cz;
    if (!tiles.has(key)) tiles.set(key, { cx, cz, trees: [] });
    const local = item.slice();
    local[0] -= cx;
    local[2] -= cz;
    tiles.get(key).trees.push(local);
  }
  for (const { cx, cz, trees } of tiles.values()) {
    const lod = new T.LOD(),
      near = new T.Group(),
      far = new T.Group();
    lod.position.set(cx, 0, cz);
    instances(near, leaves, leaf, trees);
    instances(
      far,
      simple,
      farMat,
      trees.map(([x, y, z, h]) => [x, y, z, h * 0.43, h * 0.14, h * 0.43]),
      false,
    );
    lod.addLevel(near, 0);
    lod.addLevel(far, 195, 0.12);
    scene.add(lod);
  }
  // The inland relief is an art-directed backdrop, not surveyed elevation.
  const ridge = soup();
  for (let i = 0; i < 109; i++) {
    const angle = -2.92 + i * 0.03,
      r = 1120;
    const point = (a, h) => [r * Math.sin(a), h, -r * Math.cos(a)];
    const height = (a) =>
      75 + 100 * Math.sin(a * 2 + 0.7) ** 2 + 36 * Math.cos(a * 12) + 13 * Math.sin(a * 32);
    const a = point(angle, -25),
      b = point(angle + 0.03, -25),
      c = point(angle + 0.03, height(angle + 0.03)),
      d = point(angle, height(angle));
    tri(ridge, a, b, c);
    tri(ridge, a, c, d);
  }
  const rock = mat(0x708982);
  rock.side = T.DoubleSide;
  mesh(scene, ridge, rock);
}
