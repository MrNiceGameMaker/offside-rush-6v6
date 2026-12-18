import type { GoalReplayFrame } from '../engine/goalReplay';
import type { MatchState } from '../engine/types';
import { HALF_GOAL_WIDTH, HALF_LENGTH, HALF_WIDTH } from '../engine/constants';
import { renderMatch } from './renderer';
import { createProjection, project } from './projection';

/** Measure delivered frames, including time spent rasterising outside JS.
 * Only step down after sustained pressure. Never write to the user's settings. */
export class MatchQuality {
  private readonly samples = new Uint8Array(32);
  private count = 0;
  private late = 0;
  private verySlow = 0;
  private level: number;
  private reportedFailure = false;

  constructor(lite: boolean, logicalCores = 0) {
    // Avoid the cold full-resolution frames on entry-level machines. The
    // frame-rate cap remains opt-in, independent of this initial detail level.
    this.level = lite || (logicalCores > 0 && logicalCores <= 4) ? 1 : 0;
  }

  get lite() { return this.level > 0; }

  record(interval: number) {
    if (this.level >= 3 || interval <= 0 || interval > 500) return;
    // A rolling window catches bursts even when they straddle two batches.
    const size = 8 << this.level;
    const missed = interval > (this.lite ? 42 : 26) ? 1 : 0;
    const index = this.count++ % size;
    this.late += missed - this.samples[index];
    this.samples[index] = missed;
    this.verySlow = interval > 65 ? this.verySlow + 1 : 0;
    const severe = !this.lite && this.verySlow >= 3;
    const threshold = this.level === 0 ? 6 : this.level === 1 ? 10 : 20;
    if (!severe && (this.count < size || this.late < threshold)) return;
    this.level++;
    this.samples.fill(0);
    this.count = this.late = this.verySlow = 0;
  }

  reduce(error?: unknown) {
    if (error && !this.reportedFailure) {
      console.warn('Retrying match frame in low detail', error);
      this.reportedFailure = true;
    }
    this.level = Math.max(2, this.level);
    this.samples.fill(0);
    this.count = this.late = this.verySlow = 0;
  }

  scale(width: number, height: number, dpr: number) {
    const budget = [3_000_000, 480_000, 320_000, 256_000][this.level];
    return Math.min(dpr, this.lite ? 1 : 2, Math.sqrt(budget / (width * height)));
  }
}

/** Reset the entire save/clip stack if a browser draw fails half way through.
 * Retry using live positions and fewer effects, even if the failure was in a replay. */
export function paintMatch(
  ctx: CanvasRenderingContext2D, width: number, height: number, state: MatchState,
  replay: GoalReplayFrame | undefined, crowd: number, quality: MatchQuality,
): boolean {
  const canvas = ctx.canvas;
  function paint(frame?: GoalReplayFrame) {
    ctx.save();
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    renderMatch(ctx, width, height, state, frame, crowd, quality.lite);
    ctx.restore();
  }
  try {
    paint(replay);
    return true;
  } catch (error) {
    quality.reduce(error);
    canvas.width = canvas.width;
    try {
      paint();
    } catch {
      canvas.width = canvas.width;
      // Last resort during a persistent canvas resource failure. Use only basic
      // shapes, with no images, gradients or offscreen allocations.
      const p = createProjection(canvas.width, canvas.height, state);
      ctx.fillStyle = '#197154';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const side of [-1, 1]) {
        const x = side * HALF_LENGTH;
        const far = project(p, x, -side * HALF_WIDTH);
        const near = project(p, x, side * HALF_WIDTH);
        ctx.lineTo(far.x, far.y);
        ctx.lineTo(near.x, near.y);
        const post = project(p, x, -HALF_GOAL_WIDTH);
        const end = project(p, x, HALF_GOAL_WIDTH);
        ctx.fillStyle = '#fff';
        ctx.fillRect(post.x, post.y, end.x - post.x + side * p.ppm, end.y - post.y);
      }
      ctx.closePath();
      ctx.stroke();
      const dot = (x: number, y: number, radius: number, color: string) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
      };
      for (const player of state.players) {
        const at = project(p, player.pos.x, player.pos.y);
        const size = Math.max(5, p.ppm * at.scale * 0.7);
        dot(at.x, at.y, size + 2, player.isUser ? '#ffe130' : '#081126');
        dot(at.x, at.y, size, player.team === 'home' ? '#50bcff' : '#ff6954');
      }
      const ball = project(p, state.ball.pos.x, state.ball.pos.y, state.ball.z);
      dot(ball.x, ball.y, Math.max(4, p.ppm * 0.4), '#fff');
    }
    return false;
  }
}
