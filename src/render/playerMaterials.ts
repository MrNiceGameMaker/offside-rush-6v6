export interface PlayerMaterial {
  base: string;
  rgb: number[];
  light: string;
  middle: string;
  shade: string;
  deep: string;
  rim: string;
}

const materials = new Map<string, PlayerMaterial>();
const neutral = '#667586';

function blend(hex: string, tint: number, amount: number): string {
  const rgb = Number.parseInt(hex.slice(1), 16);
  const channels = [16, 8, 0].map(shift => {
    const start = (rgb >> shift) & 255;
    const end = (tint >> shift) & 255;
    return Math.round(start + (end - start) * amount).toString(16).padStart(2, '0');
  });
  return '#' + channels.join('');
}

/** Reuse each kit or appearance colour across every joint and animation frame. */
export function playerMaterial(color: string, skin = false): PlayerMaterial {
  const key = skin ? `skin:${color}` : color;
  const cached = materials.get(key);
  if (cached) return cached;
  const base = /^#[\da-f]{6}$/i.test(color) ? color : neutral;
  const shadow = skin ? 0x441d32 : 0x050923;
  const material = {
    base,
    rgb: [1, 3, 5].map(offset => Number.parseInt(base.slice(offset, offset + 2), 16)),
    light: blend(base, skin ? 0xffebcc : 0xc1dcff, 0.29),
    middle: blend(base, shadow, 0.2),
    shade: blend(base, shadow, 0.45),
    deep: blend(base, shadow, 0.73),
    rim: blend(base, 0xacefff, skin ? 0.5 : 0.76),
  };
  // Keep the cache bounded when browsing a long career or importing custom saves.
  if (materials.size >= 384) materials.clear();
  materials.set(key, material);
  return material;
}

// Gradients live in joint space, so the highlight travels with the curved
// surface. The same stops can be reused for every player in the same kit.
const highlights = new WeakMap<PlayerMaterial, Map<number, CanvasGradient>>();

export function volume(ctx: CanvasRenderingContext2D, color: PlayerMaterial, halfWidth: number): CanvasGradient {
  let paints = highlights.get(color);
  if (!paints) {
    paints = new Map();
    highlights.set(color, paints);
  }
  let gradient = paints.get(halfWidth);
  if (!gradient) {
    gradient = ctx.createLinearGradient(-halfWidth, 0, halfWidth, 0);
    gradient.addColorStop(0, color.rim);
    gradient.addColorStop(0.1, color.shade);
    gradient.addColorStop(0.34, color.middle);
    gradient.addColorStop(0.58, color.base);
    gradient.addColorStop(0.82, color.light);
    gradient.addColorStop(1, color.base);
    paints.set(halfWidth, gradient);
  }
  return gradient;
}
