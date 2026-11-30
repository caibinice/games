import { expect, it } from 'vitest';
import * as T from 'three';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { buildings } from '../../../web/src/street/riviera.mjs';
import { createCourse } from '../public/street-engine.mjs';
const city = JSON.parse(
  readFileSync(new URL('../public/assets/maps/monaco.json', import.meta.url)),
);
const art = new URL('../public/assets/riviera/', import.meta.url);
it('ships the self-contained street art within a 3 MiB transfer budget (uncompressed files)', () => {
  const files = readdirSync(art),
    bytes = files.reduce((a, f) => a + statSync(new URL(f, art)).size, 0);
  expect(bytes).toBeLessThan(3 * 1024 * 1024);
  expect(readFileSync(new URL('sky.hdr', art)).subarray(0, 10).toString()).toBe('#?RADIANCE');
  const maps = [
    'asphalt',
    'asphalt-normal',
    ...['shops', 'villas'].flatMap((k) => [0, 1, 2, 3].map((i) => k + '-' + i)),
    ...[0, 1].flatMap((i) => ['Color', 'NormalGL', 'Roughness'].map((k) => 'tower-' + i + '-' + k)),
  ];
  for (const key of maps)
    expect(
      readFileSync(new URL(key + '.webp', art))
        .subarray(8, 12)
        .toString(),
    ).toBe('WEBP');
});
it('keeps surveyed land and pier geometry valid, distinct from original track state', () => {
  expect(city.treeSites.length).toBeGreaterThan(150);
  expect(city.piers.length).toBeGreaterThan(15);
  expect(city.gardens.length).toBeGreaterThan(40);
  for (const p of [...city.treeSites, ...city.gardens.flat(), ...city.piers.flatMap(([, p]) => p)])
    expect(p.every(Number.isFinite)).toBe(true);
  for (const [closed, p] of city.piers) if (closed) expect(p[0]).toEqual(p.at(-1));
});
it('batches the full city without emitting a draw object per bay, balcony or parasol', () => {
  const s = new T.Scene(),
    tex = {
      facades: Array(8).fill(null),
      towers: [
        [null, null, null],
        [null, null, null],
      ],
    };
  buildings(
    city,
    createCourse(city.route),
    s,
    tex,
    () => 0,
    () => false,
  );
  expect(s.children.length).toBeLessThan(24);
  expect(
    s.children.filter((m) => m.isInstancedMesh).reduce((a, m) => a + m.count, 0),
  ).toBeGreaterThan(500);
  for (const m of s.children) {
    expect(m.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
    m.geometry.dispose();
    m.material.dispose();
  }
});
