import { Ball } from '../engine/types';
import { drawQuad, INK, project, Projection, Y_SQUASH } from './projection';
import { ink, oval } from './ink';

// Trace a continuous, tapering ribbon through the recorded positions. Use a
// short normal at each point so the tail follows bends and wall rebounds.
function drawTrail(ctx: CanvasRenderingContext2D, p: Projection, ball: Ball, r: number) {
  const points = ball.trail.map((v) => project(p, v.x, v.y, v.z));
  if (points.length < 2) return;
  const power = ball.isPowerShot;
  const first = points[0],
    last = points[points.length - 1];
  const grad = ctx.createLinearGradient(first.x, first.y, last.x, last.y);
  grad.addColorStop(0, power ? '#ff551500' : '#27ffff00');
  grad.addColorStop(0.44, power ? '#ff6218d6' : '#05c6ff8c');
  grad.addColorStop(1, power ? '#fff33e' : '#adebff');
  const normals = points.map((v, i) => {
    const a = points[i - 1] ?? v,
      b = points[i + 1] ?? v;
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const f = r / (Math.hypot(dx, dy) || 1);
    return { x: -dy * f, y: dx * f };
  });
  function ribbon(size: number, shift: number, paint: CanvasGradient | string, start: number) {
    const side = (sign: number) =>
      points.slice(start).map((v, i) => {
        const t = i / (points.length - 1 - start);
        const amount = size * sign * t + shift * (1 - t * 0.48);
        return { x: v.x + normals[i + start].x * amount, y: v.y + normals[i + start].y * amount };
      });
    drawQuad(ctx, [...side(1), ...side(-1).reverse()], paint);
  }
  ribbon(power ? 1.23 : 0.79, 0, grad, 0);
  ribbon(power ? 0.76 : 0.44, 0, power ? '#ffed48' : '#c8fffe', Math.floor(points.length * 0.25));
  ribbon(0.34, 0, '#fff', Math.floor(points.length * 0.38));
  if (power && points.length > 5) {
    ribbon(0.18, 1.54, '#fff675', 1);
    ribbon(0.15, -1.39, '#fffbe0', 3);
  }
}

export function drawBall(ctx: CanvasRenderingContext2D, p: Projection, ball: Ball) {
  const ground = project(p, ball.pos.x, ball.pos.y);
  const air = project(p, ball.pos.x, ball.pos.y, ball.z);
  const r = Math.max(7.4, ball.radius * p.ppm * air.scale * 1.52 * (1 + Math.min(ball.z, 4) * 0.15));
  const sh = Math.max(0.42, 1 - ball.z * 0.15);
  oval(ctx, ground.x - r * 0.22, ground.y + r * 0.52, r * 1.12 * sh, r * 0.5 * sh, '#011b36a8');
  if (ball.z > 0.42) {
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = '#fff9';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(air.x, air.y);
    ctx.lineTo(ground.x, ground.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(ground.x, ground.y, r * 1.35, r * 1.35 * Y_SQUASH, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  drawTrail(ctx, p, ball, r);
  ctx.save();
  ctx.translate(air.x, air.y);
  ctx.scale(r / 50, r / 50);
  if (ball.isPowerShot && !ball.ownerId) {
    const glow = ctx.createRadialGradient(0, 0, 36, 0, 0, 152);
    glow.addColorStop(0, '#fffab6');
    glow.addColorStop(0.42, '#ffb8189c');
    glow.addColorStop(1, '#ffb81800');
    ctx.fillStyle = glow;
    ctx.fillRect(-152, -152, 304, 304);
  }
  oval(ctx, 0, 0, 54, 54, '#fbffff');
  ctx.strokeStyle = INK;
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.save();
  ctx.clip();
  ctx.rotate(ball.spinAngle);
  for (let i = 0; i < 5; i++) {
    ink(ctx, 'M0 -16 L-2 -33 L-19 -43 L-7 -57 L15 -53 L18 -44 L2 -33 L3 -16Z', INK);
    ink(ctx, 'M13 -44 L35 -25', '', 2.7, '#697e99');
    ctx.rotate(Math.PI * 0.4);
  }
  ink(ctx, 'M0 -21 L20 -6 L12 16 L-12 16 L-20 -6Z', INK);
  ctx.restore();
  ink(ctx, 'M-46 16 Q10 59 49 -8 Q44 37 10 46 Q-26 52 -46 16Z', '#1656a75e');
  oval(ctx, -19, -26, 8, 5, '#ffffffcc');
  ctx.restore();
}
