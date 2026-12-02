import { describe, expect, it } from 'vitest';
import { stickMask, controlSources } from '../web/src/composables/arcadeControls.mjs';
import { adjacentFruit } from '../games/lianliankan/public/board-input.mjs';
import {
  newGame,
  startGame,
  matchPair,
  findMove,
  advanceTime,
  comboRemaining,
} from '../games/lianliankan/public/engine.mjs';
import { rescueGuide } from '../games/paopaotang/public/rescue-guide.mjs';

describe('arcade controls', () => {
  it('emits one press/release per logical action, even across overlapping keys and touches', () => {
    const input = controlSources();
    expect(input.change('fire', 'pad', true)).toBe(true);
    expect(input.change('fire', 'KeyJ', true)).toBe(false);
    expect(input.change('fire', 'pad', false)).toBe(false);
    expect(input.change('fire', 'KeyJ', false)).toBe(true);
    expect(input.change('fire', 'KeyJ', false)).toBe(false);
    input.change('left', 'stick', true);
    input.clear();
    expect(input.change('left', 'stick', true)).toBe(true);
  });
  it('keeps the four-way axis near a diagonal until the thumb actually turns', () => {
    expect(stickMask(19, 20, true, 2)).toBe(2);
    expect(stickMask(15, 20, true, 2)).toBe(8);
    expect(stickMask(20, 19, true, 8)).toBe(8);
    expect(stickMask(23, 14, true, 8)).toBe(2);
    expect(stickMask(-18, -20, false)).toBe(5);
  });
  it('has a smaller release zone than activation zone', () => {
    expect(stickMask(8, 0, true)).toBe(0);
    expect(stickMask(8, 0, true, 2)).toBe(2);
    expect(stickMask(5, 0, true, 2)).toBe(0);
  });
  it('skips empty tiles without wrapping rows', () => {
    const cells = [4, 0, 4, 2, 0, 0, 0, 1, 3];
    expect(adjacentFruit(cells, 3, 0, 'ArrowRight')).toBe(2);
    expect(adjacentFruit(cells, 3, 2, 'ArrowRight')).toBe(-1);
    expect(adjacentFruit(cells, 3, 2, 'ArrowDown')).toBe(8);
    expect(adjacentFruit(cells, 3, 3, 'ArrowLeft')).toBe(-1);
  });
  it('uses the actual scoring timer for the combo cue', () => {
    const g = newGame({ seed: 25 });
    startGame(g);
    const { a, b } = findMove(g);
    expect(comboRemaining(g)).toBe(0);
    matchPair(g, a, b);
    expect(comboRemaining(g)).toBe(4000);
    advanceTime(g, 3500);
    expect(comboRemaining(g)).toBe(500);
    advanceTime(g, 501);
    expect(comboRemaining(g)).toBe(0);
    const m = findMove(g);
    expect(matchPair(g, m.a, m.b).points).toBe(100);
  });
});
describe('bubble rescue guidance', () => {
  const p = { team: 0, control: 'p2', needles: 0, trappedAt: 200 };
  const game = { clock: 3700, players: [p, { team: 0, status: 'active' }] };
  it('starts the rescue clock at 4.5 seconds, not five', () => {
    expect(rescueGuide({ ...game, clock: p.trappedAt }, p, false).seconds).toBe(4.5);
    expect(rescueGuide({ ...game, clock: p.trappedAt + 4900 }, p, false).seconds).toBe(0);
  });
  it('only suggests help from an active teammate', () => {
    expect(rescueGuide(game, p, false)).toEqual({ seconds: 1, action: '针已用完，队友碰泡可救' });
    expect(
      rescueGuide(
        { ...game, players: [p, { team: 0, status: 'out' }, { team: 1, status: 'active' }] },
        p,
        false,
      ).action,
    ).toContain('无人');
  });
  it('names the correct device / player control', () => {
    expect(rescueGuide(game, { ...p, needles: 1 }, false).action).toContain('Shift');
    expect(rescueGuide(game, { ...p, needles: 1 }, true).action).toContain('点救援针');
    expect(rescueGuide(game, { ...p, control: 'p1', needles: 1 }, false).action).toContain('按 E');
  });
});
