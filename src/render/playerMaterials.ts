export interface PlayerMaterial {
  base: string;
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
  const base = /^#[\da-f]{6}$/i.test(color) ? color : neutral;
  const key = skin ? `skin:${base}` : base;
  const cached = materials.get(key);
  if (cached) return cached;
  const shadow = skin ? 0x3c233d : 0x0d152f;
  const material = {
    base,
    light: blend(base, 0xffefd4, skin ? 0.26 : 0.19),
    middle: blend(base, shadow, 0.17),
    shade: blend(base, shadow, 0.38),
    deep: blend(base, shadow, 0.62),
    rim: blend(base, 0xa4e6ff, skin ? 0.38 : 0.55),
  };
  // Keep the cache bounded when browsing a long career or importing custom saves.
  if (materials.size >= 384) materials.clear();
  materials.set(key, material);
  return material;
}
