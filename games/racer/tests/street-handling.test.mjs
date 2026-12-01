import { describe, it, expect } from 'vitest';
import { courseAt, newStreetRun, stepStreet } from '../public/street-engine.mjs';
import { createPresentation } from '../../../web/src/street/presentation.mjs';
// Long straight in world +Z: the driver's left is world +X, not -X.
const track = {
  length: 1000,
  stride: 10,
  samples: Array.from({ length: 100 }, (_, i) => ({
    x: 0,
    y: 0,
    z: i * 10,
    dx: 0,
    dz: 1,
    width: 8,
    curve: 0,
    tunnel: false,
  })),
};
const run = () =>
  Object.assign(newStreetRun(track, 'time'), { phase: 'running', offset: 0, s: 20, speed: 25 });
const step = (g, cmd, n) => {
  for (let i = 0; i < n; i++) stepStreet(track, g, cmd, 1 / 90);
  return g;
};
describe('driver-relative handling', () => {
  it.each([
    ['left', -1],
    ['right', 1],
  ])('%s rotates the nose before the path follows, even on world +Z', (key, side) => {
    const g = run();
    step(g, { [key]: true }, 1);
    expect(side * g.heading).toBeGreaterThan(0);
    expect(Math.abs(g.travel)).toBeLessThan(Math.abs(g.heading));
    step(g, { [key]: true }, 13);
    expect(side * g.heading).toBeGreaterThan(0.1);
    expect(-side * courseAt(track, g.s, g.offset).x).toBeGreaterThan(0.05);
  });
  it('never slides sideways when steering at rest', () => {
    const g = run();
    g.speed = 0;
    step(g, { left: true }, 90);
    expect([g.heading, g.offset, g.s]).toEqual([0, 0, 20]);
  });
  it('service brake wins over both propulsion sources', () => {
    const a = run(),
      b = run();
    for (const g of [a, b]) g.nitro = 62;
    step(a, { brake: true }, 32);
    step(b, { brake: true, gas: true, boost: true }, 32);
    expect(b.speed).toBe(a.speed);
    expect(b.nitro).toBe(a.nitro);
    expect(b.speed).toBeLessThan(12);
  });
  it('handbrake turns launch a recoverable slide, not a canned rotation', () => {
    const a = step(run(), { right: true, drift: true }, 22),
      b = step(run(), { right: true }, 22);
    expect(a.heading - a.travel).toBeGreaterThan(b.heading - b.travel + 0.09);
    step(a, { left: true }, 13);
    step(a, {}, 25);
    expect(a.drift).toBeLessThan(0.15);
    expect(Math.abs(a.heading - a.travel)).toBeLessThan(0.05);
  });
  it('renders across fixed ticks without mutating simulation or bleeding an old run into a restart', () => {
    const f = createPresentation(),
      g = run();
    f.reset(g);
    f.capture(g);
    step(g, { right: true }, 1);
    const now = g.s,
      b = g.opponents[0].s;
    expect(f.sample(g, 0.5).s).toBeCloseTo((20 + now) / 2);
    expect(g.s).toBe(now);
    expect(g.opponents[0].s).toBe(b);
    const fresh = run();
    f.reset(fresh);
    expect(f.sample(fresh, 0.75).heading).toBe(0);
    expect(f.sample(fresh, 0.1).s).toBe(20);
  });
});
