import { HALF_WIDTH } from '../engine/constants';
import { drawQuad, project, type Projection } from './projection';

export const WORLD_CUP_TROPHY_SPOT = { x: 28, y: -HALF_WIDTH - 3.1 };
export const WORLD_CUP_TROPHY_HEIGHT = 5.8;

let trophy: HTMLImageElement | undefined;

export function drawWorldCupTrophy(ctx: CanvasRenderingContext2D, p: Projection) {
  if (!trophy && typeof Image !== 'undefined') {
    trophy = new Image();
    trophy.decoding = 'async';
    trophy.src = './assets/world-cup-trophy.webp';
  }
  const stand = project(p, WORLD_CUP_TROPHY_SPOT.x, WORLD_CUP_TROPHY_SPOT.y);
  const u = p.ppm;
  if (stand.x < -6 * u || stand.x > p.width + 6 * u || stand.y < 0) return;

  ctx.save();
  ctx.translate(stand.x, stand.y);
  ctx.scale(u, u);
  const light = ctx.createRadialGradient(0, -0.68, 0.2, 0, -0.68, 4.25);
  light.addColorStop(0, '#35eaff67');
  light.addColorStop(0.65, '#495afb26');
  light.addColorStop(1, '#3737ff00');
  ctx.fillStyle = light;
  ctx.fillRect(-4.3, -4.9, 8.6, 8.6);

  ctx.strokeStyle = '#9057ff';
  ctx.lineWidth = 0.10;
  ctx.beginPath();
  ctx.ellipse(0, -0.07, 3.02, 0.61, 0, 0, Math.PI * 2);
  ctx.stroke();
  drawQuad(ctx, [
    { x: -2.05, y: -0.88 }, { x: 2.05, y: -0.88 },
    { x: 1.76, y: 0.03 }, { x: -1.76, y: 0.03 },
  ], '#070c18', '#6cf6ff', 0.06);
  drawQuad(ctx, [
    { x: -2.05, y: -0.88 }, { x: -1.53, y: -1.18 },
    { x: 1.53, y: -1.18 }, { x: 2.05, y: -0.88 },
  ], '#24324a', '#95ecff', 0.04);
  if (trophy?.complete && trophy.naturalWidth) {
    // The base of the transparent sprite rests on top of the plinth.
    const height = WORLD_CUP_TROPHY_HEIGHT - 1.02;
    const width = height * trophy.naturalWidth / trophy.naturalHeight;
    ctx.drawImage(trophy, -width / 2, -1.02 - height, width, height);
  }
  ctx.fillStyle = '#fbdda1';
  ctx.font = "900 .5px Impact, sans-serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('WORLD CUP', 0, -0.4, 3.25);
  ctx.restore();
}
