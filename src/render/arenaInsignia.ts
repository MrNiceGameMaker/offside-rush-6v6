import type { ArenaStyle } from './arenaStyles';

/** Stencil coordinates are in metres relative to the centre spot. */
export function drawArenaInsignia(ctx: CanvasRenderingContext2D, style: ArenaStyle) {
  const circle = (x: number, y: number, radius: number) => {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.stroke();
  };
  const outline = (points: readonly (readonly [number, number])[], filled = false) => {
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.closePath();
    if (filled) ctx.fill();
    ctx.stroke();
  };
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 0.25;
  ctx.strokeStyle = style.accent + '72';
  ctx.fillStyle = style.trim + '4a';

  switch (style.crest) {
    case 'shield':
      outline([[-3.6, -3.2], [0, -4.45], [3.6, -3.2], [3.05, 1.65], [0, 4.3], [-3.05, 1.65]], true);
      outline([[-1.8, -0.9], [0, 1.1], [1.8, -0.9], [0, 2.7]]);
      break;
    case 'diamond':
      outline([[0, -4.2], [4.2, 0], [0, 4.2], [-4.2, 0]], true);
      outline([[0, -2.7], [2.7, 0], [0, 2.7], [-2.7, 0]]);
      break;
    case 'crown':
      outline([[-4.1, -2.5], [-2, -0.75], [0, -3.75], [2, -0.75], [4.1, -2.5], [3.05, 2.7], [-3.05, 2.7]], true);
      outline([[-2.5, 3.45], [2.5, 3.45], [2.5, 3.75], [-2.5, 3.75]]);
      break;
    case 'cup':
      outline([[-2.65, -3.9], [2.65, -3.9], [2.4, -0.9], [1, 0.75], [0.65, 2.4],
        [2.35, 3.05], [2.35, 3.65], [-2.35, 3.65], [-2.35, 3.05], [-0.65, 2.4],
        [-1, 0.75], [-2.4, -0.9]], true);
      for (const side of [-1, 1]) {
        outline([[side * 2.6, -3.05], [side * 4.1, -3.05], [side * 3.6, -1.25], [side * 2.4, -0.65]]);
      }
      break;
    case 'star': {
      const points: [number, number][] = Array.from({ length: 10 }, (_, index) => {
        const angle = index * Math.PI / 5 - Math.PI / 2;
        const radius = index % 2 === 0 ? 4.5 : 1.9;
        return [Math.cos(angle) * radius, Math.sin(angle) * radius];
      });
      outline(points, true);
      circle(0, 0, 5.05);
      break;
    }
    case 'globe':
      circle(0, 0, 3.9);
      ctx.beginPath();
      ctx.ellipse(0, 0, 1.65, 3.9, 0, 0, Math.PI * 2);
      ctx.ellipse(0, 0, 3.9, 1.65, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case 'nations':
      for (const x of [-2.45, 0, 2.45]) {
        const offset = Math.abs(x) * 0.4;
        outline([[x - 0.8, -2.4 + offset], [x + 0.8, -2.4 + offset], [x + 0.8, 2.8 + offset],
          [x, 3.5 + offset], [x - 0.8, 2.8 + offset]], true);
      }
      break;
    case 'sun':
      circle(0, 0, 2.2);
      for (let i = 0; i < 8; i++) {
        ctx.save();
        ctx.rotate(i * Math.PI / 4);
        outline([[-0.6, -2.8], [0, -4.55], [0.6, -2.8]], true);
        ctx.restore();
      }
      break;
    case 'bolt':
      outline([[0.55, -4.6], [3.4, -4.6], [0.68, -0.92], [2.84, -0.92], [-2.5, 4.7],
        [-0.72, 0.85], [-3.15, 0.85]], true);
      break;
  }
  ctx.restore();
}
