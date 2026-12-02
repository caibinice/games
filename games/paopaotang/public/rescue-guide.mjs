import { TRAP_MS } from './engine.mjs';
export function rescueSeconds(age) {
  return Math.ceil(Math.max(0, TRAP_MS - Math.max(0, age)) / 100) / 10;
}
export function rescueGuide(game, player, mobile) {
  const seconds = rescueSeconds(game.clock - player.trappedAt);
  if (player.needles) {
    const action = mobile ? '点救援针' : player.control === 'p2' ? '按 Shift' : '按 E';
    return {seconds, action: action + '自救'};
  }
  const partner = game.players.some(p => p !== player && p.team === player.team && p.status === 'active');
  return {seconds, action: partner ? '针已用完，队友碰泡可救' : '针已用完，无人可救援'};
}
