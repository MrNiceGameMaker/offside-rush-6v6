import { INK } from './projection';

// Fixed line art only. Cache the curves, keeping the kit and skin colours
// independent of the geometry so substitutions and replays use the same art.
const outlines = new Map<string, Path2D>();

export function ink(
  ctx: CanvasRenderingContext2D,
  path: string,
  paint: string | CanvasGradient,
  weight = 0,
  edge = INK,
) {
  let shape = outlines.get(path);
  if (!shape) {
    shape = new Path2D(path);
    outlines.set(path, shape);
  }
  if (paint) {
    ctx.fillStyle = paint;
    ctx.fill(shape);
  }
  if (weight) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = weight;
    ctx.stroke(shape);
  }
}

export function oval(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}
