export interface RenderTextures {
  turfPattern: CanvasPattern | null;
  halftonePattern: CanvasPattern | null;
}

let cachedTextures: RenderTextures | null = null;

function createTurfCanvas(): HTMLCanvasElement {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 3 + rand() * 5;
    const bright = rand() > 0.5;
    ctx.strokeStyle = bright ? 'rgba(187, 247, 208, 0.08)' : 'rgba(5, 46, 22, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 1.5, y - len);
    ctx.stroke();
  }

  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.08)';
    ctx.fillRect(rand() * size, rand() * size, 1.5, 1.5);
  }

  return c;
}

function createHalftoneCanvas(): HTMLCanvasElement {
  const size = 16;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.fillStyle = 'rgba(9, 13, 22, 0.18)';
  ctx.beginPath();
  ctx.arc(4, 4, 1.6, 0, Math.PI * 2);
  ctx.arc(12, 12, 1.6, 0, Math.PI * 2);
  ctx.fill();
  return c;
}

export function getRenderTextures(ctx: CanvasRenderingContext2D): RenderTextures {
  if (cachedTextures) return cachedTextures;
  if (typeof document === 'undefined') {
    return { turfPattern: null, halftonePattern: null };
  }

  const turfCanvas = createTurfCanvas();
  const halftoneCanvas = createHalftoneCanvas();
  cachedTextures = {
    turfPattern: ctx.createPattern(turfCanvas, 'repeat'),
    halftonePattern: ctx.createPattern(halftoneCanvas, 'repeat'),
  };
  return cachedTextures;
}
