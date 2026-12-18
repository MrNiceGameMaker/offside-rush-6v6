import type { MatchConfig, Player } from '../engine/types';
import { drawArticulatedAnimePlayer } from './animeRig';

// Small independent surfaces for ordinary bot strides. Keep the controlled player,
// shots, tackles and dives fully articulated, even on software rendering.
const unit = 16;
const width = 5 * unit;
const height = 6 * unit;
const capacity = 192;
const slots = new Map<string, HTMLCanvasElement>();
let kit: MatchConfig | undefined;
let disabled = false;

export function drawCachedStride(
  ctx: CanvasRenderingContext2D, x: number, y: number, u: number,
  player: Player, config: MatchConfig, time: number,
): boolean {
  if (disabled || player.isUser || player.aerialTimer > 0 || player.gkDiveTimer > 0 ||
      player.tackleTimer > 0 || player.kickAnimTimer > 0 || player.recoveryTimer > 0 ||
      typeof document === 'undefined') return false;
  if (kit !== config) {
    kit = config;
    slots.clear();
  }
  const speed = Math.hypot(player.vel.x, player.vel.y) / player.maxSpeed;
  const view = player.facing.y < -0.6 ? 'back' : player.facing.y > 0.8 ? 'front' : 'side';
  const step = speed > 0.12 ? Math.round(player.stridePhase * 4 / Math.PI) % 8 : 'idle';
  const key = [player.id, player.number, player.hairStyle, player.hairColor, player.skinTone,
    player.bootColor, view, player.facing.x < -0.06, speed > 0.6, step].join(':');
  let tile = slots.get(key);
  if (!tile) {
    // Separate tiles avoid a full atlas copy when a new pose is drawn mid-frame.
    if (slots.size === capacity) {
      const oldest = slots.keys().next().value!;
      tile = slots.get(oldest)!;
      slots.delete(oldest);
    } else {
      tile = document.createElement('canvas');
      tile.width = width;
      tile.height = height;
      tile.addEventListener('contextlost', () => slots.clear());
    }
    const brush = tile.getContext('2d');
    if (!brush || brush.isContextLost?.()) return false;
    brush.clearRect(0, 0, width, height);
    drawArticulatedAnimePlayer(brush, width / 2, 5 * unit, unit, player,
      config.opponentTier, false, 0, time, config.homeClub, config.awayClub, true);
    slots.set(key, tile);
  }
  try {
    ctx.drawImage(tile, x - 2.5 * u, y - 5 * u, 5 * u, 6 * u);
  } catch {
    disabled = true;
    slots.clear();
    return false;
  }
  return true;
}
