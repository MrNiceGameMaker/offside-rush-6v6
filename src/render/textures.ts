import type { Projection } from './projection';
import { project, Y_SQUASH } from './projection';

let turf: CanvasPattern | null = null;
let matteTurf: CanvasPattern | null = null;
let supporters: HTMLImageElement | undefined;

export function getGrandstand(): HTMLImageElement | undefined {
  if (!supporters && typeof Image !== 'undefined') {
    supporters = new Image();
    supporters.decoding = 'async';
    supporters.src = './assets/grandstand.webp';
  }
  return supporters?.complete && supporters.naturalWidth ? supporters : undefined;
}

// Bake a repeatable turf grain once. Avoid thousands of moving blades or a
// screen-space noise filter that slides over the pitch as the camera pans.
function createGrass(ctx: CanvasRenderingContext2D, matte: boolean): CanvasPattern | null {
  const tile = document.createElement('canvas');
  const size = 384;
  tile.width = tile.height = size;
  const g = tile.getContext('2d');
  if (!g) return null;
  let seed = 829;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }

  const grain = g.createImageData(size, size);
  const lightGrain = matte ? [132, 132, 156] : [203, 255, 160];
  const darkGrain = matte ? [0, 0, 0] : [0, 40, 72];
  for (let i = 0; i < grain.data.length; i += 4) {
    const color = rand() > 0.5 ? lightGrain : darkGrain;
    grain.data[i] = color[0];
    grain.data[i + 1] = color[1];
    grain.data[i + 2] = color[2];
    grain.data[i + 3] = Math.floor(rand() * 25);
  }
  g.putImageData(grain, 0, 0);
  const blades = matte ? ['#00000028', '#a4b3d21c'] : ['#0038461b', '#eeffa81e'];
  for (let i = 0; i < 9000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 1 + rand() * 4;
    g.fillStyle = blades[rand() > 0.5 ? 0 : 1];
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + len * 0.4, y - len);
    g.lineTo(x + 1.8, y);
    g.fill();
  }
  return ctx.createPattern(tile, 'repeat');
}

export function paintGrass(ctx: CanvasRenderingContext2D, p: Projection, matte = false): void {
  if (typeof document === 'undefined') return;
  const pattern = matte ? (matteTurf ??= createGrass(ctx, true)) : (turf ??= createGrass(ctx, false));
  if (!pattern) return;
  const origin = project(p, 0, 0);
  const scale = p.ppm / 23;
  pattern.setTransform(new DOMMatrix().translate(origin.x, origin.y).scale(scale, scale * Y_SQUASH));
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, p.width, p.height);
}
