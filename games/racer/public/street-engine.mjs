export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
export const mod = (n, m) => ((n % m) + m) % m;
const mix = (a, b, t) => a + (b - a) * t;
// Cut off tiny vector corners, then resample by distance so speed is in metres/second.
export function createCourse(route, heightAt = () => 0) {
  if (!Array.isArray(route) || route.length < 10) throw Error('Incomplete road network');
  let verts = route;
  for (let j = 0; j < 2; j++)
    verts = verts.flatMap((a, i) => {
      const b = verts[(i + 1) % verts.length];
      return [0.2, 0.8].map((t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]);
    });
  const dist = [0];
  for (let i = 0; i < verts.length; i++) {
    const a = verts[i],
      b = verts[(i + 1) % verts.length];
    dist.push(dist[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = dist.at(-1),
    count = Math.ceil(length / 2.25),
    stride = length / count,
    samples = [];
  let j = 0;
  for (let i = 0; i < count; i++) {
    const s = i * stride;
    while (j + 1 < dist.length - 1 && s > dist[j + 1]) j++;
    const a = verts[j],
      b = verts[(j + 1) % verts.length],
      t = (s - dist[j]) / Math.max(0.0000001, dist[j + 1] - dist[j]);
    const x = mix(a[0], b[0], t),
      z = mix(a[1], b[1], t);
    samples.push({ x, z, y: heightAt(x, z) + 0.42, tunnel: mix(a[2], b[2], t) > 0.6 });
  }
  // Smoothed tangents keep the road strip, vehicle and minimap continuous at the seam.
  for (let i = 0; i < count; i++) {
    const a = samples[mod(i - 2, count)],
      b = samples[(i + 2) % count],
      p = samples[i];
    const m = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    p.dx = (b.x - a.x) / m;
    p.dz = (b.z - a.z) / m;
    p.nx = -p.dz;
    p.nz = p.dx;
    p.width = 5.7;
  }
  for (let i = 0; i < count; i++) {
    const a = samples[mod(i - 3, count)],
      b = samples[(i + 3) % count];
    samples[i].curve = clamp((a.dx * b.dz - a.dz * b.dx) / (stride * 6), -0.095, 0.095);
    samples[i].width = 5.7 + Math.min(1.8, Math.abs(samples[i].curve) * 23);
  }
  return { length, samples, stride };
}
export function courseAt(course, s, offset = 0) {
  const f = mod(s, course.length) / course.stride,
    i = Math.floor(f),
    t = f - i;
  const a = course.samples[i],
    b = course.samples[(i + 1) % course.samples.length];
  let dx = mix(a.dx, b.dx, t),
    dz = mix(a.dz, b.dz, t);
  const norm = Math.hypot(dx, dz) || 1;
  dx /= norm;
  dz /= norm;
  return {
    x: mix(a.x, b.x, t) - dz * offset,
    z: mix(a.z, b.z, t) + dx * offset,
    y: mix(a.y, b.y, t),
    dx,
    dz,
    curve: mix(a.curve, b.curve, t),
    width: mix(a.width, b.width, t),
    tunnel: a.tunnel,
  };
}
export function newStreetRun(course, mode = 'race') {
  return {
    mode,
    time: 0,
    phase: 'ready',
    s: 0,
    offset: 1.35,
    lateral: 0,
    speed: 0,
    nitro: 100,
    jetY: 0,
    jetV: 0,
    cooldown: 0,
    drift: 0,
    steer: 0,
    hit: 0,
    hits: 0,
    checkpoints: 0,
    event: '',
    opponents: [
      { s: 9, offset: -1.95, color: 0xf85b4e },
      { s: 16, offset: 1.4, color: 0x21c8f0 },
      { s: 23, offset: -1.4, color: 0xffc066 },
    ].map((p, i) => ({ ...p, base: 32.2 + i * 2.5, speed: 0, phase: i + 1 })),
    hazards: [0.11, 0.39, 0.69, 0.89].map((fraction, i) => ({
      s: course.length * fraction,
      offset: i % 2 ? -1.8 : 1.6,
      hit: false,
    })),
  };
}
export const JET_CD = 2.5,
  JET_COST = 20,
  CHECKPOINTS = 8;
export function stepStreet(course, g, input, dt) {
  if (g.phase !== 'running' || !Number.isFinite(dt) || dt <= 0) return;
  dt = Math.min(dt, 0.04);
  g.time += dt;
  g.event = '';
  g.cooldown = Math.max(0, g.cooldown - dt);
  g.hit = Math.max(0, g.hit - dt);
  const p = courseAt(course, g.s),
    ahead = courseAt(course, g.s + Math.max(12, g.speed * 0.7));
  const steering = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const handbrake = !!input.drift && g.speed > 10 && !g.jetY;
  const boosting = !!input.boost && g.nitro > 0 && g.speed > 2 && !!input.gas;
  const engine = input.gas ? 13.2 : 0;
  const brake = input.brake ? 21 : handbrake ? 5.8 : 0;
  const drag = 1.5 + g.speed * g.speed * 0.0053;
  g.speed = clamp(g.speed + (engine + (boosting ? 12.4 : 0) - brake - drag) * dt, 0, 67);
  g.nitro = clamp(g.nitro + (boosting ? -28 : handbrake && steering ? 10 : 3.4) * dt, 0, 100);
  if (input.jet && g.jetY === 0 && g.speed > 8 && g.cooldown <= 0 && g.nitro >= JET_COST) {
    g.cooldown = JET_CD;
    g.jetV = 13.5;
    g.jetY = 0.01;
    g.nitro -= JET_COST;
    g.event = 'jet';
  }
  if (g.jetY > 0) {
    g.jetY += g.jetV * dt;
    g.jetV -= 19 * dt;
    if (g.jetY <= 0) {
      g.jetY = 0;
      g.jetV = 0;
      g.event = 'land';
    }
  }
  const grip = g.jetY ? 0.46 : handbrake ? 0.48 : 1;
  g.steer = mix(g.steer, steering, 1 - Math.exp(-9 * dt));
  g.drift = mix(g.drift, handbrake ? g.steer : 0, 1 - Math.exp(-7 * dt));
  const curve = (p.curve + ahead.curve * 0.5) * 0.67,
    swerve = clamp(curve * g.speed * g.speed * 0.135, -8, 8);
  const steerForce = g.steer * Math.min(g.speed * 0.24, 10) * (handbrake ? 1.22 : 1);
  g.lateral = mix(
    g.lateral,
    steerForce - swerve * (g.jetY ? 0.4 : handbrake ? 1.4 : 1),
    1 - Math.exp(-7 * grip * dt),
  );
  g.offset += g.lateral * dt;
  const boundary = p.width - 0.95;
  if (Math.abs(g.offset) > boundary) {
    if (!g.hit && g.speed > 5) {
      g.event = 'rail';
      g.hits++;
      g.hit = 0.44;
      g.speed *= 0.73;
    }
    g.offset = Math.sign(g.offset) * boundary;
    g.lateral *= -0.17;
  }
  const before = g.s;
  g.s = Math.min(course.length, g.s + g.speed * dt);
  for (const h of g.hazards) {
    if (
      !h.hit &&
      before < h.s + 1.5 &&
      g.s >= h.s - 1.5 &&
      Math.abs(g.offset - h.offset) < 1.65 &&
      g.jetY < 1.2
    ) {
      h.hit = true;
      g.event = 'collision';
      g.hits++;
      g.hit = 0.7;
      g.speed *= 0.48;
    }
  }
  const checkpoints = Math.floor((g.s + 1e-6) / (course.length / CHECKPOINTS));
  if (checkpoints > g.checkpoints) {
    g.checkpoints = checkpoints;
    g.nitro = Math.min(100, g.nitro + 10);
    g.event = 'checkpoint';
  }
  if (g.mode === 'race')
    for (const bot of g.opponents) {
      const b = courseAt(course, bot.s + 22),
        turn = clamp(Math.abs(b.curve) * 20, 0, 0.55);
      const pace = bot.base * (1 - turn) + Math.sin(g.time * 0.83 + bot.phase) * 3.1;
      bot.speed = mix(bot.speed, pace, 1 - Math.exp(-1.15 * dt));
      bot.offset = Math.sin(bot.s * 0.014 + bot.phase * 5) * 2.35;
      bot.s = Math.min(course.length, bot.s + bot.speed * dt);
      if (
        g.s < course.length &&
        bot.s < course.length &&
        Math.abs(bot.s - g.s) < 3.65 &&
        Math.abs(bot.offset - g.offset) < 1.65 &&
        g.jetY < 0.9 &&
        !g.hit
      ) {
        g.event = 'contact';
        g.hit = 0.34;
        g.speed *= 0.83;
        g.lateral += g.offset > bot.offset ? 1.9 : -1.9;
      }
    }
  if (g.s >= course.length) {
    g.phase = 'finish';
    g.event = 'finish';
  }
}
export const place = (g) =>
  g.mode === 'race'
    ? 1 + g.opponents.filter((p) => p.s > g.s || (g.phase === 'finish' && p.s === g.s)).length
    : 1;
