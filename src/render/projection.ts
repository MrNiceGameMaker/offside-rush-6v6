import { HALF_WIDTH } from '../engine/constants';
import { clamp } from '../engine/math';
import type { MatchState, Vec2 } from '../engine/types';

export interface Projection {
  width: number;
  height: number;
  cx: number;
  cy: number;
  ppm: number;
  camX: number;
  camY: number;
  /** Horizontal scale shared by the baked pitch, players, ball and goals. */
  pitchScaleX?: number;
}

export const Y_SQUASH = 0.64;
export const INK = '#081126';

function depth(dy: number) {
  return 1 + (dy / HALF_WIDTH) * 0.145;
}

export function createProjection(
  width: number,
  height: number,
  state: MatchState,
  replay = false,
  cachedPitch = false,
): Projection {
  const compact = width < 960 || height < 520;
  const venue = state.config.homeClub;
  const worldFinal = venue?.arenaTheme === 'world-cup-final';
  const themedVenue = Boolean(venue?.arenaTheme || venue?.leagueId);
  const user = state.players.find((player) => player.isUser);
  const trackUser =
    !replay &&
    user &&
    !state.stats.userSubbedOff &&
    !(state.clockSec <= 0 && state.firstHalfShot) &&
    !(state.halftimeSave && state.halftimeSave.visibleUntilMs > state.simTimeMs);
  const ball = state.ball;
  const focus = trackUser ? user.pos : ball.pos;
  const zoom = state.camera.zoom * (1 + clamp(state.speedLinesTimer * 0.04, 0, 0.03));
  const scale = replay
    ? Math.min(width / 32, height / 20)
    : worldFinal
      ? Math.min(width / (compact ? 53 : 66), height / 37)
      : compact
        ? Math.min(width / 45, height / (themedVenue ? 29 : 23))
        : Math.min(width / 60, height / 33);

  // Reserve room for the score strip, the player marker and a high cross. Widen
  // the shot if play stretches away from the striker, especially on phones.
  const ballY = ball.pos.y - (ball.z * 1.12) / Y_SQUASH;
  const top = Math.min(focus.y - 7.4, ballY - 1.3);
  const bottom = Math.max(focus.y + 3.75, ball.pos.y + 1.1);
  const hud = Math.min(height * 0.21, compact ? 64 : 94);
  const maxScale = Math.min(scale * zoom, (height - hud) / ((bottom - top + 1) * Y_SQUASH));
  // Leave headroom for the far-side trophy and neon boards on short screens.
  const shortWorldFinal = compact && worldFinal && !replay;
  const cy = height * (shortWorldFinal ? 0.625 : compact ? 0.56 : 0.59);
  const followX = replay ? ball.pos.x * 0.6 + state.camera.x * 0.4 : state.camera.x;
  let followY = state.camera.y;
  if (replay) {
    followY = ball.pos.y * 0.67 + followY * 0.33;
  } else if (worldFinal) {
    const standHeadroom = width < 700 ? 8.2 : compact ? 6.5 : 3.2;
    followY = followY * 0.68 - standHeadroom;
  } else if (compact && themedVenue) {
    followY -= 1.5;
  }
  const camY = clamp(
    followY,
    bottom - (height - cy) / (maxScale * Y_SQUASH),
    top + (cy - hud) / (maxScale * Y_SQUASH),
  );
  // Separate the camera's depth from the perspective of the painted pitch
  // so one translation and scale can move every field marking together.
  const pitchScaleX = cachedPitch ? depth(-camY) : undefined;
  const scaleX = (y: number) => pitchScaleX === undefined ? depth(y - camY) : depth(y) * pitchScaleX;
  const fx = focus.x * scaleX(focus.y);
  const bx = ball.pos.x * scaleX(ball.pos.y);
  const ppm = Math.min(maxScale, width / (Math.abs(fx - bx) + 8));
  const halfView = (width * 0.5) / ppm;
  const camX = clamp(followX, Math.max(fx, bx) - halfView + 3, Math.min(fx, bx) + halfView - 3);
  const shake = replay ? 0 : Math.min(state.cameraShake, 1) * 5;
  return {
    width,
    height,
    ppm,
    camX,
    camY,
    pitchScaleX,
    cx: width * 0.5 + Math.sin(state.simTimeMs * 0.095) * shake,
    cy: cy + Math.cos(state.simTimeMs * 0.115) * shake,
  };
}

// Converge the touchlines towards the centre of the ground. This opens up
// the goal mouths as the camera moves down either wing.
export function project(p: Projection, wx: number, wy: number, wz = 0): Vec2 & { scale: number } {
  const dy = wy - p.camY;
  const scale = depth(dy);
  const scaleX = p.pitchScaleX === undefined ? scale : depth(wy) * p.pitchScaleX;
  const x = p.cx + (wx * scaleX - p.camX) * p.ppm;
  const y = p.cy + (dy * Y_SQUASH - wz * 1.12) * p.ppm;
  return { x, y, scale };
}

export function drawQuad(
  ctx: CanvasRenderingContext2D,
  pts: Vec2[],
  fill?: string | CanvasGradient,
  stroke?: string,
  lineWidth = 1.8,
): void {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}
