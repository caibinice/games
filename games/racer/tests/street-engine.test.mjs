import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import {
  createCourse,
  courseAt,
  newStreetRun,
  stepStreet,
  CHECKPOINTS,
  JET_CD,
  place,
} from '../public/street-engine.mjs';
const city = JSON.parse(
  readFileSync(new URL('../public/assets/maps/monaco.json', import.meta.url)),
);
const course = createCourse(city.route);
const dt = 1 / 90;
const run = (m = 'race') => Object.assign(newStreetRun(course, m), { phase: 'running' });

it('uses a connected real OSM circuit at metre scale, with harbour and tunnel features', () => {
  expect(course.length).toBeGreaterThan(3200);
  expect(course.length).toBeLessThan(3400);
  expect(city.buildings.length).toBeGreaterThan(300);
  expect(city.harbour.length).toBeGreaterThan(80);
  expect(course.samples.some((p) => p.tunnel)).toBe(true);
  expect(
    Math.hypot(
      courseAt(course, 0).x - courseAt(course, course.length - 0.1).x,
      courseAt(course, 0).z - courseAt(course, course.length - 0.1).z,
    ),
  ).toBeLessThan(0.25);
  expect(
    course.samples.every(
      (p, i) =>
        Math.hypot(
          p.x - course.samples[(i + 1) % course.samples.length].x,
          p.z - course.samples[(i + 1) % course.samples.length].z,
        ) < 2.4,
    ),
  ).toBe(true);
});

it('accelerates, steers continuously, brakes and refills at sequential checkpoints', () => {
  const g = run('time');
  for (let i = 0; i < 180; i++) stepStreet(course, g, { gas: true }, dt);
  expect(g.speed).toBeGreaterThan(16);
  const before = g.offset;
  for (let i = 0; i < 27; i++) stepStreet(course, g, { gas: true, left: true }, dt);
  expect(g.offset).toBeLessThan(before - 0.15);
  const speed = g.speed;
  for (let i = 0; i < 45; i++) stepStreet(course, g, { brake: true }, dt);
  expect(g.speed).toBeLessThan(speed - 8);
  g.s = course.length / CHECKPOINTS - 0.05;
  g.speed = 25;
  g.nitro = 35;
  stepStreet(course, g, { gas: true }, dt);
  expect(g.checkpoints).toBe(1);
  expect(g.event).toBe('checkpoint');
  expect(g.nitro).toBeCloseTo(45, 0);
});

it('takes twenty nitro for a jet, blocks repeat takeoff, lands, and protects a high crossing', () => {
  const g = run('time');
  g.speed = 25;
  g.nitro = 80;
  stepStreet(course, g, { gas: true, jet: true }, dt);
  expect(g.event).toBe('jet');
  expect(g.nitro).toBeCloseTo(60, 0);
  expect(g.cooldown).toBe(JET_CD);
  for (let i = 0; i < 45; i++) stepStreet(course, g, { gas: true, jet: true }, dt);
  expect(g.jetY).toBeGreaterThan(3);
  const h = g.hazards[0];
  g.s = h.s - 0.5;
  g.offset = h.offset;
  stepStreet(course, g, { gas: true }, dt);
  expect(g.hits).toBe(0);
  for (let i = 0; i < 98; i++) stepStreet(course, g, { gas: true, jet: true }, dt);
  expect(g.jetY).toBe(0);
  expect(g.cooldown).toBeGreaterThan(0);
});

it('can finish a full real-map race without getting stuck and ranks active AI opponents', () => {
  const g = run();
  for (let i = 0; i < dt ** -1 * 165 && g.phase === 'running'; i++)
    stepStreet(course, g, { gas: true, boost: i % 270 < 70 }, dt);
  expect(g.phase).toBe('finish');
  expect(g.checkpoints).toBe(CHECKPOINTS);
  expect(g.s).toBe(course.length);
  expect(place(g)).toBeGreaterThanOrEqual(1);
  expect(place(g)).toBeLessThanOrEqual(4);
  expect(g.time).toBeLessThan(160);
});
