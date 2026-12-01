import { describe, it, expect, vi, afterEach } from 'vitest';
import * as tank from '../games/tank/public/engine.mjs';
import { draw as drawTank } from '../games/tank/public/renderer.mjs';
import * as bubble from '../games/paopaotang/public/engine.mjs';
import { drawArena } from '../games/paopaotang/public/renderer.mjs';

function surface(width = 510) {
  const methods = new Map();
  const ctx = new Proxy(
    {},
    {
      get(o, key) {
        if (key in o) return o[key];
        if (!methods.has(key)) methods.set(key, vi.fn());
        return methods.get(key);
      },
    },
  );
  return {
    width: 0,
    height: 0,
    getContext: () => ctx,
    getBoundingClientRect: () => ({ width }),
    methods,
  };
}
function mockCanvas() {
  const created = [];
  vi.stubGlobal('devicePixelRatio', 1);
  vi.stubGlobal('Path2D', class {});
  vi.stubGlobal('document', {
    createElement() {
      const c = surface();
      created.push(c);
      return c;
    },
  });
  return created;
}
afterEach(() => vi.unstubAllGlobals());

describe('arcade terrain layers', () => {
  it('reuses bubble artwork across equally valued snapshots and invalidates it on crate removal', () => {
    const created = mockCanvas(),
      c = surface(),
      g = bubble.newGame({ seed: 89 });
    drawArena(c, g);
    const [floor, blocks] = created;
    const repaint = () => floor.methods.get('fillRect').mock.calls.length;
    const painted = repaint();
    drawArena(c, { ...g, board: g.board.slice() });
    expect(repaint()).toBe(painted);
    g.board[g.board.indexOf(bubble.CRATE)] = 0;
    drawArena(c, g);
    expect(repaint()).toBeGreaterThan(painted);
    expect(c.methods.get('drawImage').mock.calls.at(-1)[0]).toBe(blocks);
  });
  it('draws a cached tank board and invalidates it when the map version changes', () => {
    const created = mockCanvas(),
      c = surface(),
      g = tank.newGame({ seed: 89 });
    tank.start(g);
    for (let i = 0; i < 380; i++) tank.step(g, 1000 / 60, {});
    const map = g.session.scene.map;
    drawTank(c, g);
    const floor = created[0];
    const paint = () => floor.methods.get('fillRect').mock.calls.length;
    const first = paint();
    const draw = c.methods.get('drawImage');
    draw.mockClear();
    drawTank(c, g);
    expect(draw.mock.calls.length).toBeLessThan(60);
    expect(paint()).toBe(first);
    const brick = map.bricks.indexOf(true);
    expect(brick).toBeGreaterThanOrEqual(0);
    map.removeBricks([brick]);
    drawTank(c, g);
    expect(paint()).toBeGreaterThan(first);
  });
});
