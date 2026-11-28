import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCourse, courseAt, clamp } from '../../../games/racer/public/street-engine.mjs';

const root = '/games/racer/assets/';
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const flat = (color) => new T.MeshStandardMaterial({ color, roughness: 0.86 });
const V = new T.Object3D();
const rng = (n) => {
  const x = Math.sin(n * 11.7315) * 43758.54;
  return x - Math.floor(x);
};
const nearest = (points, x, z) =>
  points.reduce((d, p) => Math.min(d, (p[0] - x) ** 2 + (p[1] - z) ** 2), Infinity);
function inPoly(x, z, p) {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = p[i],
      [c, d] = p[j];
    if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) inside = !inside;
  }
  return inside;
}
export const cityGround = (x, z) =>
  0.22 +
  Math.max(0, Math.min(25, (-z - 58) * 0.044)) * (0.86 + 0.14 * Math.sin((x + 300) * 0.004)) +
  0.55 * Math.sin(x * 0.006) * Math.sin((z - 270) * 0.006);
function batches(list, scene, mat) {
  if (!list.length) return;
  const merged = mergeGeometries(list, false);
  if (merged) {
    const mesh = new T.Mesh(merged, mat);
    scene.add(mesh);
  }
  list.forEach((g) => g.dispose());
}
function surface(course, left, right, raise = 0, segments = course.samples.length) {
  const pos = [],
    idx = [],
    uv = [];
  for (let i = 0; i <= segments; i++) {
    const s = (course.length * i) / segments,
      p = courseAt(course, s),
      l = left(p),
      r = right(p);
    for (const off of [l, r]) {
      pos.push(p.x - p.dz * off, p.y + raise, p.z + p.dx * off);
      uv.push((off + 9) / 8, s / 8);
    }
    if (i > 0) {
      const a = 2 * i - 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function tex(callback, w = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = w;
  callback(c.getContext('2d'), w);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}
function laneStreets(data, scene) {
  const pos = [],
    acc = (x, z) => pos.push(x, cityGround(x, z) + 0.025, z);
  for (const [width, p] of data.streets)
    for (let i = 1; i < p.length; i++) {
      const [x, z] = p[i - 1],
        [X, Z] = p[i],
        L = Math.hypot(X - x, Z - z);
      if (L < 0.3 || L > 90) continue;
      const u = ((Z - z) * width * 0.5) / L,
        h = ((x - X) * width * 0.5) / L;
      acc(x + u, z + h);
      acc(X + u, Z + h);
      acc(x - u, z - h);
      acc(x - u, z - h);
      acc(X + u, Z + h);
      acc(X - u, Z - h);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const m = flat(0x62656b);
  m.side = T.DoubleSide;
  scene.add(new T.Mesh(g, m));
}
function landAndSea(data, scene) {
  const ground = new T.PlaneGeometry(2500, 2200, 125, 110);
  ground.rotateX(-Math.PI / 2);
  const a = ground.attributes.position,
    c = new T.Color(),
    colors = [];
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i),
      z = a.getZ(i);
    const sea = inPoly(x, z, data.harbour) || (x > 690 && z > -230) || (z > 670 && x > 80);
    a.setY(i, sea ? -2 : cityGround(x, z));
    c.setHex(x < -570 || z < -650 ? 0x7c8964 : 0x98947e).multiplyScalar(0.9 + rng(i * 7.3) * 0.18);
    colors.push(c.r, c.g, c.b);
  }
  ground.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  ground.computeVertexNormals();
  scene.add(
    new T.Mesh(ground, new T.MeshStandardMaterial({ roughness: 0.98, vertexColors: true })),
  );
  const shore = (poly, y, color) => {
    const shape = new T.Shape(poly.map(([x, z]) => new T.Vector2(x, -z)));
    const g = new T.ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2);
    g.translate(0, y, 0);
    scene.add(
      new T.Mesh(g, new T.MeshStandardMaterial({ color, roughness: 0.24, metalness: 0.22 })),
    );
  };
  shore(data.harbour, 1.3, 0x217084);
  shore(
    [
      [690, -230],
      [1250, -230],
      [1250, 1050],
      [78, 1050],
      [78, 680],
      [690, 680],
    ],
    -0.1,
    0x2f7e92,
  );
  // Highlight lines break up the harbour surface without screen-space reflections.
  const ripples = new T.InstancedMesh(
    new T.BoxGeometry(1, 1, 1),
    new T.MeshBasicMaterial({
      color: 0x8dd1d6,
      transparent: true,
      opacity: 0.29,
      depthWrite: false,
    }),
    350,
  );
  let r = 0;
  for (let i = 0; i < 950 && r < 350; i++) {
    const x = -200 + rng(i * 3.5 + 7) * 795,
      z = -200 + rng(i * 5.17 + 4) * 526;
    if (
      !inPoly(x, z, data.harbour) ||
      !inPoly(x + 6, z, data.harbour) ||
      nearest(data.harbour, x, z) < 55
    )
      continue;
    V.position.set(x, 1.34, z);
    V.scale.set(2 + rng(i * 7.1) * 10, 0.013, 0.14 + rng(i * 7.4) * 0.22);
    V.rotation.set(0, 0.12, 0);
    V.updateMatrix();
    ripples.setMatrixAt(r++, V.matrix);
  }
  ripples.count = r;
  scene.add(ripples);
}
const blockColors = [0xc4a586, 0xb9aea0, 0xe3d2b6, 0xbe9285, 0x9cabb0, 0xc1b996, 0xd4bba1];
function boardwalk(data, course, scene) {
  const boatMat = new T.MeshStandardMaterial({ color: 0xe8e5df, roughness: 0.42 });
  const cabinMat = new T.MeshStandardMaterial({
    color: 0x57798e,
    roughness: 0.26,
    metalness: 0.33,
  });
  const hull = new T.CylinderGeometry(0.86, 1.12, 1, 6, 1);
  const list = Array.from({ length: 31 }, (_, i) => {
    const x = -120 + rng(i * 14.3 + 3) * 612,
      z = -115 + rng(i * 8.117 + 11) * 394;
    if (
      !inPoly(x, z, data.harbour) ||
      nearest(data.harbour, x, z) < 240 ||
      course.samples.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < 275)
    )
      return null;
    const size = 3 + rng(i * 29.3) * 4.4,
      m = new T.Group();
    m.position.set(x, 1.38, z);
    m.rotation.y = 0.3 + (i % 3) * 1.2;
    const bow = new T.Mesh(hull, boatMat);
    bow.rotation.y = 0.52;
    bow.scale.set(1.3, 0.68, size * 0.64);
    m.add(bow);
    const upper = new T.Mesh(new T.BoxGeometry(1.67, 0.6, size * 0.58), cabinMat);
    upper.position.y = 0.59;
    m.add(upper);
    const roof = new T.Mesh(new T.BoxGeometry(1.91, 0.12, size * 0.61), boatMat);
    roof.position.y = 0.94;
    m.add(roof);
    scene.add(m);
    return m;
  }).filter(Boolean);
  const mast = new T.InstancedMesh(new T.BoxGeometry(0.1, 3.0, 0.1), boatMat, list.length);
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    V.position.copy(p.position);
    V.position.y += 1.85;
    V.scale.set(1, 1, 1);
    V.rotation.set(0, 0, 0);
    V.updateMatrix();
    mast.setMatrixAt(i, V.matrix);
  }
  scene.add(mast);
}
function cityBuildings(data, course, scene) {
  const list = [],
    col = new T.Color();
  // Mark track blocks in a coarse index so we don't cap a rendered roadway with a collapsed footprint.
  const sample = course.samples.filter((_, i) => i % 3 === 0);
  const spans = [];
  for (const [height, tint, poly] of data.buildings) {
    let minX = Infinity,
      maxX = -Infinity,
      minZ = Infinity,
      maxZ = -Infinity;
    for (const [x, z] of poly) {
      minX = Math.min(minX, x);
      minZ = Math.min(minZ, z);
      maxX = Math.max(maxX, x);
      maxZ = Math.max(maxZ, z);
    }
    if (
      sample.some(
        (a) => a.x > minX && a.x < maxX && a.z > minZ && a.z < maxZ && inPoly(a.x, a.z, poly),
      )
    )
      continue;
    const shape = new T.Shape(poly.map(([x, z]) => new T.Vector2(x, -z)));
    const ground = Math.min(...poly.map(([x, z]) => cityGround(x, z)));
    const g = new T.ExtrudeGeometry(shape, {
      depth: height + 1.8,
      bevelEnabled: false,
      curveSegments: 1,
    });
    g.rotateX(-Math.PI / 2);
    g.translate(0, ground - 0.7, 0);
    col.setHex(blockColors[tint]);
    const attr = g.attributes.position,
      c = [];
    for (let j = 0; j < attr.count; j++) c.push(col.r, col.g, col.b);
    g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
    g.clearGroups();
    list.push(g);
    spans.push([minX, minZ, maxX, maxZ, ground + height]);
  }
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 atFacade; varying vec3 faceNormal;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\natFacade=position; faceNormal=normal;',
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 atFacade; varying vec3 faceNormal;',
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      if(abs(faceNormal.y)<.36){
       float wall=abs(faceNormal.x)>abs(faceNormal.z)?atFacade.z:atFacade.x;
       vec2 grid=vec2(wall/3.4,atFacade.y/3.3);
       vec2 cell=fract(grid);
       float shade=step(.22,cell.x)*step(cell.x,.8)*step(.24,cell.y)*step(cell.y,.80);
       float lit=step(.78,fract(sin(dot(floor(grid),vec2(12.9898,78.233)))*43758.5453));
       diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.095,.13,.15),vec3(.52,.28,.103),lit),shade*.84);
       diffuseColor.rgb*=1.-.11*step(.91,cell.y);
      }else{diffuseColor.rgb*=.79;}`,
      );
  };
  batches(list, scene, mat);
  return spans;
}
function props(data, course, scene, spans) {
  const rail = [],
    furniture = [],
    lanterns = [],
    kerb = [],
    dash = [],
    post = [],
    tags = [],
    tunnel = [],
    trees = [];
  for (let s = 0, i = 0; s < course.length - 3; s += 4.5, i++) {
    const p = courseAt(course, s),
      q = courseAt(course, s + 4.47),
      y = (p.y + q.y) / 2,
      pitch = (q.y - p.y) / 4.5;
    for (const sign of [-1, 1]) {
      const off = (p.width + q.width) * 0.5 * sign;
      const x = (p.x + q.x) / 2 - p.dz * off,
        z = (p.z + q.z) / 2 + p.dx * off;
      rail.push([x, y + 0.53, z, 0.18, 0.23, 4.54, Math.atan2(p.dx, p.dz), pitch]);
      if (i % 2 === 0) post.push([x, y + 0.23, z, 0.22, 0.68, 0.23, 0, 0]);
      if (Math.abs(p.curve) > 0.014 || i % 19 < 6)
        kerb.push([
          x + p.dz * sign * 0.25,
          y + 0.035,
          z - p.dx * sign * 0.25,
          0.45,
          0.1,
          4.47,
          Math.atan2(p.dx, p.dz),
          pitch,
          i % 2,
        ]);
      if (i % 9 === 0 && p.tunnel) {
        tunnel.push([x, y + 2, z, 0.7, 4.2, 40.9, Math.atan2(p.dx, p.dz), 0]);
      }
      if (i % 6 === 0 && !p.tunnel && sign === (i % 12 ? 1 : -1)) {
        const px = x - p.dz * sign * 1.45,
          pz = z + p.dx * sign * 1.45;
        furniture.push([px, y + 2.4, pz, 0.17, 5.2, 0.17, 0, 0]);
        furniture.push([
          px + p.dz * sign * 0.7,
          y + 4.98,
          pz - p.dx * sign * 0.7,
          0.15,
          0.13,
          1.55,
          Math.atan2(p.dz, -p.dx),
          0,
        ]);
        lanterns.push([
          px + p.dz * sign * 1.22,
          y + 4.9,
          pz - p.dx * sign * 1.22,
          0.31,
          0.14,
          0.39,
          0,
          0,
        ]);
      }
      if (i % 17 === 0) {
        const o = (p.width + 5 + 7 * rng(i + sign)) * sign,
          X = p.x - p.dz * o,
          Z = p.z + p.dx * o;
        if (
          !p.tunnel &&
          !inPoly(X, Z, data.harbour) &&
          !spans.some(([a, b, c, d]) => X > a && X < c && Z > b && Z < d)
        )
          trees.push([X, cityGround(X, Z), Z, 2.9 + rng(i * 13) * 3.5]);
      }
    }
    if (p.tunnel && i % 9 === 0)
      tunnel.push([p.x, p.y + 4.2, p.z, 14.4, 0.78, 40, Math.atan2(p.dx, p.dz), 0]);
    if (p.tunnel && i % 4 === 0)
      tags.push([p.x, p.y + 3.88, p.z, 4, 0.09, 0.24, Math.atan2(p.dx, p.dz), 0]);
    if (i % 2 === 0)
      dash.push([
        (p.x + q.x) / 2,
        y + 0.027,
        (p.z + q.z) / 2,
        0.11,
        0.02,
        2.5,
        Math.atan2(p.dx, p.dz),
        pitch,
      ]);
  }
  function stamp(a, mat, g = new T.BoxGeometry(1, 1, 1)) {
    const m = new T.InstancedMesh(g, mat, a.length);
    a.forEach(([x, y, z, w, h, d, q, p], i) => {
      V.position.set(x, y, z);
      V.scale.set(w, h, d);
      V.rotation.set(p || 0, q || 0, 0, 'YXZ');
      V.updateMatrix();
      m.setMatrixAt(i, V.matrix);
    });
    scene.add(m);
    return m;
  }
  stamp(rail, new T.MeshStandardMaterial({ color: 0x83909b, roughness: 0.51, metalness: 0.43 }));
  stamp(post, flat(0x5d5b54));
  stamp(furniture, flat(0x454f56));
  stamp(lanterns, new T.MeshBasicMaterial({ color: 0xffe2ab }));
  stamp(dash, flat(0xbbb8a9));
  stamp(
    kerb.filter((a) => a[8]),
    flat(0xffe5bf),
  );
  stamp(
    kerb.filter((a) => !a[8]),
    flat(0xc64c44),
  );
  stamp(tunnel, flat(0x585a59));
  stamp(tags, new T.MeshBasicMaterial({ color: 0xffeca6 }));
  stamp(
    trees.map(([x, y, z, h]) => [x, y + h * 0.27, z, 0.22, h * 0.64, 0.22, 0]),
    flat(0x9b795a),
  );
  stamp(
    trees.map(([x, y, z, h], i) => [x, y + h * 0.74, z, h * 0.28, h * 0.55, h * 0.27, i]),
    flat(0x5a754f),
    new T.IcosahedronGeometry(1, 1),
  );
  const flags = [];
  for (let i = 0; i < 8; i++) {
    const p = courseAt(course, (i * course.length) / 8);
    for (const side of [-1, 1])
      flags.push([
        p.x - p.dz * (p.width + 0.37) * side,
        p.y + 2.0,
        p.z + p.dx * (p.width + 0.37) * side,
        0.45,
        4,
        0.52,
        Math.atan2(p.dx, p.dz),
        0,
      ]);
    for (let k = -4; k < 5; k++) {
      const off = (k * p.width) / 5,
        pick = courseAt(course, (i * course.length) / 8, off);
      flags.push([pick.x, pick.y + 0.085, pick.z, 0.68, 0.018, 0.32, Math.atan2(p.dx, p.dz), 0]);
    }
  }
  stamp(
    flags,
    new T.MeshStandardMaterial({
      color: 0xffad40,
      roughness: 0.5,
      emissive: 0x774021,
      emissiveIntensity: 0.75,
    }),
  );
  return { stamp };
}
function stageLights(scene) {
  scene.fog = new T.FogExp2(0xafb7c2, 0.00137);
  scene.add(new T.HemisphereLight(0xe6efff, 0x968278, 2.28));
  const sun = new T.DirectionalLight(0xffd3a0, 2.2);
  sun.position.set(-190, 200, 155);
  scene.add(sun);
  const sky = new T.Mesh(
    new T.SphereGeometry(1600, 32, 18),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {},
      vertexShader:
        'varying vec3 ray; void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: `varying vec3 ray;void main(){vec3 d=normalize(ray);
    float a=smoothstep(-.11,.62,d.y), gl=max(0.,dot(d,normalize(vec3(-.64,.10,.56))));
    vec3 c=mix(vec3(.75,.67,.62),vec3(.16,.42,.63),a);
    c+=vec3(.35,.19,.08)*pow(gl,8.)+vec3(1.,.71,.34)*pow(gl,520.);
    gl_FragColor=vec4(c,1.); #include <colorspace_fragment>
  }`.replace('#include', '\n#include'),
    }),
  );
  scene.add(sky);
  return sky;
}
function raceExhaust(scene) {
  const n = 180,
    pos = new Float32Array(n * 3),
    color = new Float32Array(n * 3),
    p = [];
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage));
  geo.setAttribute('color', new T.BufferAttribute(color, 3).setUsage(T.DynamicDrawUsage));
  const mask = tex((ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, 'white');
    g.addColorStop(0.27, '#ffffffdc');
    g.addColorStop(1, '#ffffff00');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
  }, 32);
  const emitter = new T.Points(
    geo,
    new T.PointsMaterial({
      size: 0.49,
      map: mask,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      opacity: 0.88,
    }),
  );
  emitter.frustumCulled = false;
  scene.add(emitter);
  for (let i = 0; i < n; i++)
    p.push({ life: 0, position: v(), velocity: v(), max: 0, c: new T.Color() });
  let at = 0;
  return (world, state, dt, boost) => {
    const puffs = state.jetY > 0 ? 6 : boost ? 4 : 0;
    for (let i = 0; i < puffs; i++) {
      const k = p[at++ % n],
        j = at % 2 ? 0.63 : -0.63,
        lift = state.jetY > 0;
      k.position.set(
        world.x + world.dz * j - world.dx * 1.9,
        world.y + state.jetY + 0.35,
        world.z - world.dx * j - world.dz * 1.9,
      );
      k.velocity.set(
        -world.dx * (11 + Math.random() * 6) + (Math.random() - 0.5) * 8,
        lift ? -11 - Math.random() * 8 : Math.random() * 1.8 - 0.5,
        -world.dz * (11 + Math.random() * 6) + (Math.random() - 0.5) * 8,
      );
      k.life = k.max = 0.18 + Math.random() * 0.45;
      k.c.setHex(at % 3 ? 0x55ddff : 0xffbc5d);
    }
    p.forEach((k, i) => {
      k.life = Math.max(0, k.life - dt);
      if (k.life) k.position.addScaledVector(k.velocity, dt);
      const f = k.life > 0 ? k.life / k.max : 0;
      pos.set([k.position.x, k.position.y, k.position.z], i * 3);
      color.set([k.c.r * f, k.c.g * f, k.c.b * f], i * 3);
    });
    geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
  };
}
function prefab(scene) {
  const g = new T.Group();
  scene.add(g);
  return g;
}
export async function makeStreetScene(canvas, onProgress) {
  const loaded = await fetch(root + 'maps/monaco.json');
  if (!loaded.ok) throw Error('港湾地图资源读取失败');
  const data = await loaded.json(),
    course = createCourse(data.route, cityGround);
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(1.55, devicePixelRatio || 1));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(61, 1, 0.12, 1750),
    sky = stageLights(scene);
  landAndSea(data, scene);
  laneStreets(data, scene);
  const spans = cityBuildings(data, course, scene);
  const asphalt = tex((c, w) => {
    c.fillStyle = '#41454d';
    c.fillRect(0, 0, w, w);
    for (let i = 0; i < 6400; i++) {
      c.fillStyle = i % 2 ? '#20242f26' : '#77848d26';
      c.fillRect(rng(i * 0.73) * w, rng(i * 2.4 + 1) * w, 1 + (i % 3), 1);
    }
  });
  asphalt.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  const tarmac = new T.MeshStandardMaterial({
    map: asphalt,
    color: 0xa3a1a2,
    roughness: 0.94,
    side: T.DoubleSide,
  });
  scene.add(
    new T.Mesh(
      surface(
        course,
        (p) => -p.width - 0.52,
        (p) => p.width + 0.52,
      ),
      tarmac,
    ),
  );
  const edge = flat(0xe2d1ab);
  edge.side = T.DoubleSide;
  for (const sign of [-1, 1])
    scene.add(
      new T.Mesh(
        surface(
          course,
          (p) => p.width * sign - 0.075,
          (p) => p.width * sign + 0.075,
          0.024,
        ),
        edge,
      ),
    );
  props(data, course, scene, spans);
  boardwalk(data, course, scene);
  const loader = new GLTFLoader();
  onProgress?.('正在载入赛车');
  let loadedCars;
  try {
    const gltf = await loader.loadAsync(root + 'xiaomi-desktop.glb');
    loadedCars = [gltf, gltf];
  } catch (e) {
    renderer.dispose();
    renderer.forceContextLoss();
    throw e;
  }
  const player = prefab(scene),
    chassis = loadedCars[0].scene;
  chassis.rotation.set(0, Math.PI, 0);
  player.add(chassis);
  let b = new T.Box3().setFromObject(chassis);
  chassis.position.y -= b.min.y;
  const wheels = [];
  chassis.traverse((o) => {
    if (o.name.startsWith('vehicle-wheel-')) wheels.push(o);
  });
  const botBase = loadedCars[1].scene;
  const racers = Array.from({ length: 3 }, (_, i) => {
    const g = prefab(scene),
      c = botBase.clone(true);
    g.add(c);
    c.rotation.set(0, Math.PI, 0);
    b = new T.Box3().setFromObject(c);
    c.position.y -= b.min.y;
    const repaint = (m) => {
      if (!/paint/i.test(m?.name || '')) return m;
      const tint = m.clone();
      tint.color.setHex([0xe3413f, 0x4b94e0, 0xf2a441][i]);
      return tint;
    };
    c.traverse((o) => {
      if (o.isMesh && o.material)
        o.material = Array.isArray(o.material) ? o.material.map(repaint) : repaint(o.material);
    });
    return g;
  });
  const decal = tex((c, w) => {
    const g = c.createRadialGradient(w / 2, w / 2, 4, w / 2, w / 2, w / 2);
    g.addColorStop(0, '#000d');
    g.addColorStop(1, '#0000');
    c.fillStyle = g;
    c.fillRect(0, 0, w, w);
  }, 64);
  const shadow = new T.Mesh(
    new T.PlaneGeometry(4.5, 6.6),
    new T.MeshBasicMaterial({
      map: decal,
      transparent: true,
      opacity: 0.67,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);
  const hazards = Array.from({ length: 4 }, (_, i) => {
    const group = prefab(scene);
    const body = new T.Mesh(new T.BoxGeometry(2.36, 0.84, 0.72), flat(0xffa244));
    group.add(body);
    body.position.y = 0.44;
    for (let k = -2; k <= 2; k++)
      for (const s of [-1, 1]) {
        const f = new T.Mesh(
          new T.PlaneGeometry(0.22, 0.61),
          new T.MeshBasicMaterial({ color: k % 2 ? 0xfdf1c4 : 0x384048, side: T.DoubleSide }),
        );
        f.position.set(k * 0.43, 0.46, 0.366 * s);
        f.rotation.z = -0.38;
        group.add(f);
      }
    return group;
  });
  const emit = raceExhaust(scene);
  const goal = v(),
    aim = v(),
    look = v(),
    desired = v();
  let first = true,
    view = 0;
  const size = () => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (w < 2 || h < 2) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  size();
  const observer = new ResizeObserver(size);
  observer.observe(canvas);
  const pose = (car, p, yaw = 0, h = 0.035) => {
    car.position.set(p.x, p.y + h, p.z);
    car.rotation.y = Math.atan2(p.dx, p.dz) + Math.PI + yaw;
  };
  function frame(g, dt, input = {}) {
    const p = courseAt(course, g.s, g.offset),
      ahead = courseAt(
        course,
        g.s + Math.min(view ? 15 : 24, Math.max(10, g.speed * 0.45)),
        g.offset * 0.41,
      );
    pose(player, p, g.drift * 0.25 + g.steer * 0.044, g.jetY + 0.04);
    chassis.rotation.z = g.jetY
      ? 0.32 * Math.sin(Math.PI * clamp(1 - g.cooldown / 2.5, 0, 1) * 2)
      : g.lateral * 0.008;
    chassis.rotation.x = g.jetY ? (-0.21 * g.jetV) / 13.5 : 0;
    for (const w of wheels) w.rotation.x -= g.speed * dt * 2.4;
    shadow.position.set(p.x, p.y + 0.027, p.z);
    shadow.rotation.z = -player.rotation.y;
    shadow.material.opacity = 0.68 / (1 + g.jetY * 0.26);
    for (let i = 0; i < racers.length; i++) {
      const bot = g.opponents[i];
      racers[i].visible = g.mode === 'race' && bot.s < course.length;
      pose(racers[i], courseAt(course, bot.s, bot.offset), 0, 0.04);
    }
    hazards.forEach((m, i) => {
      const h = g.hazards[i];
      m.visible = !h.hit;
      pose(m, courseAt(course, h.s, h.offset));
    });
    emit(p, g, dt, !!input.boost && !!input.gas && g.nitro > 0 && g.speed > 2);
    const back = view === 0 ? 8.7 + g.speed * 0.045 : 3.85;
    desired.set(
      p.x - p.dx * back,
      p.y + (view === 0 ? 4.1 : 2.08) + g.jetY * 0.88,
      p.z - p.dz * back,
    );
    goal.set(ahead.x, p.y + (view === 0 ? 1.35 : 1.18) + g.jetY * 0.58, ahead.z);
    if (first) {
      camera.position.copy(desired);
      look.copy(goal);
      first = false;
    }
    const f = 1 - Math.exp(-8.8 * dt);
    camera.position.lerp(desired, f);
    look.lerp(goal, 1 - Math.exp(-8 * dt));
    if (g.hit > 0.13) camera.position.x += Math.sin(g.hit * 112) * 0.16 * g.hit;
    camera.lookAt(look);
    sky.position.copy(camera.position);
    const target = (view ? 67 : 61) + Math.min(g.speed * 0.23, 15) + (g.jetY > 0 ? 4 : 0);
    if (Math.abs(camera.fov - target) > 0.2) {
      camera.fov += (target - camera.fov) * f;
      camera.updateProjectionMatrix();
    }
    renderFrame();
  }
  function renderFrame() {
    renderer.render(scene, camera);
  }
  return {
    course,
    frame,
    camera() {
      view = 1 - view;
      first = true;
    },
    snap() {
      first = true;
    },
    dispose() {
      observer.disconnect();
      const geos = new Set(),
        mats = new Set(),
        textures = new Set([asphalt, decal]);
      scene.traverse((o) => {
        if (o.geometry) geos.add(o.geometry);
        for (const m of Array.isArray(o.material) ? o.material : [o.material])
          if (m) {
            mats.add(m);
            for (const val of Object.values(m)) if (val?.isTexture) textures.add(val);
          }
      });
      geos.forEach((x) => x.dispose());
      mats.forEach((x) => x.dispose());
      textures.forEach((x) => x.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
