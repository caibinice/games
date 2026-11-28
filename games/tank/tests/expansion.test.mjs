import { expect, it } from 'vitest';
import { stages, CLASSIC_LEVELS, parseStage, expandBots } from '../public/engine.mjs';

it('adds 35 unique playable layouts without touching the classic order or the five spawn lanes', () => {
  const extra = stages.slice(CLASSIC_LEVELS);
  expect(extra).toHaveLength(35);
  expect(new Set(extra.map((s) => s.map.join('\n'))).size).toBe(35);
  for (const stage of extra) {
    const grid = stage.map.map((r) => r.split(' ')),
      parsed = parseStage(stage);
    expect(parsed.eagle).toEqual({ x: 96, y: 192 });
    expect(expandBots(parsed.bots)).toHaveLength(20);
    const key = ([x, y]) => y * 13 + x,
      queue = [[4, 12]],
      seen = new Set([key(queue[0])]);
    for (let h = 0; h < queue.length; h++) {
      const [x, y] = queue[h];
      for (const [X, Y] of [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ]) {
        if (!['X', 'S', 'F'].includes(grid[Y]?.[X]) || seen.has(key([X, Y]))) continue;
        queue.push([X, Y]);
        seen.add(key([X, Y]));
      }
    }
    for (const p of [
      [0, 0],
      [6, 0],
      [12, 0],
      [4, 12],
      [8, 12],
    ])
      expect(seen.has(key(p)), stage.name).toBe(true);
  }
});
