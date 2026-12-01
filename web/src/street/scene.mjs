import { skidMarks } from './skid.mjs';
import { gallery } from './tunnel.mjs';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { materials, lightRig, buildings, landscape } from './riviera.mjs';
import { circuitDress } from './race-dressing.mjs';
import { exhaust } from './exhaust.mjs';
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
      uv.push((off + 9) / 4, s / 4);
    }
    if (i > 0) {
      const a = 2 * i - 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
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
    acc = (x, z) => pos.push(x, cityGround(x, z) + 0.14, z);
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
  const paving = tex((c, w) => {
    c.fillStyle = '#efe9dc';
    c.fillRect(0, 0, w, w);
    for (let j = 0; j < 8; j++)
      for (let i = -1; i < 8; i++) {
        const x = i * 32 + (j % 2) * 16,
          y = j * 16;
        const l = 81 + Math.floor(rng(i + j * 79) * 13);
        c.fillStyle = 'hsl(35,14%,' + l + '%)';
        c.fillRect(x, y, 31.3, 15.4);
      }
  });
  paving.repeat.set(360, 330);
  paving.anisotropy = 4;
  const land = new T.Mesh(
    ground,
    new T.MeshStandardMaterial({ map: paving, roughness: 0.95, vertexColors: true }),
  );
  land.receiveShadow = true;
  scene.add(land);
  const waterTime = { value: 0 };
  const shore = (poly, y, color) => {
    const shape = new T.Shape(poly.map(([x, z]) => new T.Vector2(x, -z)));
    const g = new T.ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2);
    g.translate(0, y, 0);
    const water = new T.MeshStandardMaterial({ color, roughness: 0.22, metalness: 0.34 });
    water.onBeforeCompile = (s) => {
      s.uniforms.uWaterTime = waterTime;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 waterPos;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nwaterPos=position;');
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 waterPos;uniform float uWaterTime;',
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
       vec2 wp=waterPos.xz; float t=uWaterTime;
       vec2 wave=vec2(sin(wp.x*.77+wp.y*.26+t*1.4)+.42*sin(wp.y*1.31-t),cos(wp.y*.83-wp.x*.35-t*.92));
       normal=normalize(normal+mat3(viewMatrix)*vec3(wave.x*.16,0.,wave.y*.13));`,
        );
    };
    scene.add(new T.Mesh(g, water));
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
  return waterTime;
}
function boardwalk(data, course, scene) {
  const boatMat = new T.MeshStandardMaterial({ color: 0xe8e5df, roughness: 0.42 });
  const cabinMat = new T.MeshStandardMaterial({
    color: 0x57798e,
    roughness: 0.26,
    metalness: 0.33,
  });
  const boats = [];
  for (let i = 0; i < 48; i++) {
    const x = -120 + rng(i * 14.3 + 3) * 612,
      z = -115 + rng(i * 8.117 + 11) * 394;
    if (
      !inPoly(x, z, data.harbour) ||
      nearest(data.harbour, x, z) < 240 ||
      course.samples.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < 275)
    )
      continue;
    boats.push({ x, z, size: 3.6 + rng(i * 29.3) * 5.4, yaw: 0.3 + (i % 3) * 1.2 });
  }
  function fleet(geometry, material, dimensions) {
    const m = new T.InstancedMesh(geometry, material, boats.length);
    boats.forEach(({ x, z, size, yaw }, i) => {
      const [w, h, d, e, turn] = dimensions(size);
      V.position.set(x, e, z);
      V.rotation.set(0, yaw + (turn || 0), 0);
      V.scale.set(w, h, d);
      V.updateMatrix();
      m.setMatrixAt(i, V.matrix);
    });
    m.receiveShadow = true;
    scene.add(m);
  }
  fleet(new T.CylinderGeometry(0.86, 1.12, 1, 8), boatMat, (s) => [1.6, 0.76, s * 0.7, 1.48]);
  fleet(new T.BoxGeometry(), cabinMat, (s) => [1.8, 0.65, s * 0.69, 2.01]);
  fleet(new T.BoxGeometry(), boatMat, (s) => [2.06, 0.14, s * 0.75, 2.4]);
  fleet(new T.CylinderGeometry(0.04, 0.07, 1, 6), boatMat, (s) => [1, 2.1 + s * 0.13, 1, 3.48]);
}
function props(course, scene) {
  const rail = [],
    furniture = [],
    lanterns = [],
    kerb = [],
    dash = [],
    post = [];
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
    }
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
  const flags = [];
  for (let i = 0; i < 8; i++) {
    const p = courseAt(course, (i * course.length) / 8);
    if (i === 0) continue;
    for (const side of [-1, 1])
      flags.push([
        p.x - p.dz * (p.width + 0.37) * side,
        p.y + 2.0,
        p.z + p.dx * (p.width + 0.37) * side,
        0.17,
        4,
        0.23,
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
  renderer.toneMappingExposure = 1.02;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(61, 1, 0.12, 1750);
  let art;
  try {
    art = await materials(renderer, root + 'riviera/');
  } catch (e) {
    renderer.dispose();
    renderer.forceContextLoss();
    throw e;
  }
  const updateLight = lightRig(scene, renderer, art.hdr);
  const waterTime = landAndSea(data, scene);
  laneStreets(data, scene);
  buildings(data, course, scene, art, cityGround, inPoly);
  landscape(scene, data, course, cityGround, inPoly);
  circuitDress(scene, course);
  gallery(scene, course);
  const tarmac = new T.MeshStandardMaterial({
    map: art.asphalt,
    normalMap: art.normal,
    normalScale: new T.Vector2(0.43, 0.43),
    color: 0xaaaeb4,
    roughness: 0.88,
  });
  const road = new T.Mesh(
    surface(
      course,
      (p) => -p.width - 0.52,
      (p) => p.width + 0.52,
    ),
    tarmac,
  );
  road.receiveShadow = true;
  scene.add(road);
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
  props(course, scene);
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
  const stripe = tex((ctx, w) => {
    ctx.fillStyle = '#ee922d';
    ctx.fillRect(0, 0, w, w);
    ctx.fillStyle = '#fff0cc';
    ctx.fillRect(0, w * 0.23, w, w * 0.5);
    ctx.fillStyle = '#263644';
    for (let x = -w; x < 2 * w; x += w / 4) {
      ctx.beginPath();
      ctx.moveTo(x, w * 0.24);
      ctx.lineTo(x + w * 0.1, w * 0.24);
      ctx.lineTo(x + w * 0.2, w * 0.72);
      ctx.lineTo(x + w * 0.1, w * 0.72);
      ctx.fill();
    }
  }, 128);
  const barrierGeo = new T.BoxGeometry(2.36, 0.84, 0.72).translate(0, 0.44, 0),
    barrierMat = new T.MeshStandardMaterial({ map: stripe, roughness: 0.82 });
  const hazards = Array.from({ length: 4 }, () => {
    const m = new T.Mesh(barrierGeo, barrierMat);
    scene.add(m);
    return m;
  });
  const skid = skidMarks(scene);
  const emit = exhaust(scene, chassis);
  const goal = v(),
    look = v(),
    desired = v();
  let tunnelBlend = 0;
  const foliage = [];
  scene.traverse((o) => {
    if (o.isLOD && o.levels.length > 1) foliage.push([o, o.levels[1].distance]);
  });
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
    pose(player, p, -g.heading, g.jetY + 0.04);
    chassis.rotation.z = g.jetY
      ? 0.32 * Math.sin(Math.PI * clamp(1 - g.cooldown / 2.5, 0, 1) * 2)
      : clamp(g.lateral * 0.003, -0.047, 0.047);
    chassis.rotation.x = g.jetY ? (-0.21 * g.jetV) / 13.5 : 0;
    for (const w of wheels) {
      // GLB faces +Z; the front axle steers around local Y before tire spin.
      w.rotation.order = 'YXZ';
      if (w.position.z > 0) w.rotation.y = -g.steer * 0.38;
      if (g.phase === 'running') w.rotation.x -= g.speed * dt * 2.4;
    }
    shadow.position.set(p.x, p.y + 0.027, p.z);
    shadow.rotation.z = -player.rotation.y;
    shadow.material.opacity = 0.68 / (1 + g.jetY * 0.26);
    for (let i = 0; i < racers.length; i++) {
      const bot = g.opponents[i];
      racers[i].visible = g.mode === 'race' && bot.s < course.length;
      if (racers[i].visible) pose(racers[i], courseAt(course, bot.s, bot.offset), 0, 0.04);
    }
    hazards.forEach((m, i) => {
      const h = g.hazards[i];
      m.visible = !h.hit;
      if (!m.userData.placed) {
        pose(m, courseAt(course, h.s, h.offset));
        m.userData.placed = true;
      }
    });
    skid.draw(p, g);
    emit(
      p,
      g,
      dt,
      !!input.boost &&
        !!input.gas &&
        !input.brake &&
        !(input.drift && g.speed > 10 && !g.jetY) &&
        g.nitro > 0 &&
        g.speed > 2,
    );
    tunnelBlend = first ? Number(p.tunnel) : T.MathUtils.damp(tunnelBlend, Number(p.tunnel), 5, dt);
    const back = view === 0 ? 8.5 - 1.4 * tunnelBlend : 4.1;
    const chase = courseAt(
      course,
      g.s - back,
      clamp(
        g.offset * (0.98 - 0.1 * tunnelBlend) - back * Math.sin(g.travel) * 0.56,
        -p.width + 0.65,
        p.width - 0.65,
      ),
    );
    desired.set(
      chase.x,
      chase.y + (view === 0 ? 4.1 - 0.7 * tunnelBlend : 2.08) + g.jetY * 0.86,
      chase.z,
    );
    const turnLook = Math.sin(g.heading) * 3.2;
    goal.set(
      ahead.x - p.dz * turnLook,
      p.y + (view === 0 ? 1.35 : 1.18) + g.jetY * 0.58,
      ahead.z + p.dx * turnLook,
    );
    if (first) {
      camera.position.copy(desired);
      look.copy(goal);
      first = false;
    }
    const f = 1 - Math.exp(-8.8 * dt);
    // Position follows the same interpolated chassis sample; only the look direction is damped.
    camera.position.copy(desired);
    look.lerp(goal, 1 - Math.exp(-8 * dt));

    camera.lookAt(look);
    if (renderer.shadowMap.enabled) updateLight(p);
    waterTime.value += dt;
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
    economy(on) {
      renderer.shadowMap.enabled = !on;
      renderer.shadowMap.needsUpdate = !on;
      renderer.setPixelRatio(Math.min(on ? 1 : 1.55, devicePixelRatio || 1));
      for (const [lod, range] of foliage) lod.levels[1].distance = on ? range * 0.48 : range;
      size();
    },
    camera() {
      view = 1 - view;
      first = true;
    },
    snap() {
      skid.reset();
      first = true;
    },
    dispose() {
      observer.disconnect();
      const geos = new Set(),
        mats = new Set(),
        textures = new Set([art.hdr, decal]);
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
