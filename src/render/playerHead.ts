import { drawPortrait, type Face } from './portraits';
import { playerMaterial } from './playerMaterials';

export type HeadView = 'side' | 'effort' | 'front' | 'back';

const columns: Record<Face['hairStyle'], number> = { spiky: 0, swept: 1, band: 2, buzz: 3, floppy: 4 };
const heads = new Map<string, HTMLCanvasElement>();
let usePortraits = false;

function loadSheet(path: string) {
  if (typeof Image === 'undefined') return;
  const image = new Image();
  image.decoding = 'async';
  image.src = path;
  return image;
}

// Purple hair and teal headbands are painted separately from the skin and inks.
// Store the colourised frames once for the entire team, including instant replays.
const profiles = loadSheet('./assets/match-faces.webp');
const turns = loadSheet('./assets/match-turns.webp');
const profileEdges = [0, 406, 766, 1160, 1482, 1900];
const turnEdges = [0, 403, 744, 1158, 1468, 1899];

function recolor(pixels: Uint8ClampedArray, face: Face, stripe: string) {
  const skin = playerMaterial(face.skinTone, true).rgb;
  const hair = playerMaterial(face.hairColor).rgb;
  const band = playerMaterial(stripe).rgb;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 12) continue;
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    if (b > g + 7 && b > r && r > g + 2) {
      // Preserve the violet sheet's specular highlights, including on black hair.
      const light = Math.max(0, (g - 34) / 214);
      const strength = Math.max(0, Math.min(1, (b - 13) / 98)) * (1 - light);
      pixels[i] = hair[0] * strength + light * 215;
      pixels[i + 1] = hair[1] * strength + light * 228;
      pixels[i + 2] = hair[2] * strength + light * 255 + 7;
    } else if (r > b + 9 && r > g && g > b - 5) {
      const level = r / 245;
      const highlight = Math.max(0, (g - 178) / 77);
      pixels[i] = skin[0] * level + (255 - skin[0]) * highlight;
      pixels[i + 1] = skin[1] * (g / 174) + (177 - skin[1] * 0.65) * highlight;
      pixels[i + 2] = skin[2] * (b / 114) + (135 - skin[2] * 0.75) * highlight;
    } else if (face.hairStyle === 'band' && g > r + 24 && b > r + 25) {
      const light = g / 185;
      pixels[i] = band[0] * light;
      pixels[i + 1] = band[1] * light;
      pixels[i + 2] = band[2] * light;
    }
  }
}

function headSprite(face: Face, stripe: string, view: HeadView, lite: boolean) {
  const angle = view === 'side' || view === 'effort';
  const sheet = angle ? profiles : turns;
  if (!sheet?.complete || !sheet.naturalWidth || typeof document === 'undefined') return;
  const key = [lite, view, face.hairStyle, face.hairColor, face.skinTone, face.hairStyle === 'band' ? stripe : ''].join(':');
  const cached = heads.get(key);
  if (cached) return cached;

  const edges = angle ? profileEdges : turnEdges;
  const column = columns[face.hairStyle] ?? 0;
  const y = view === 'effort' || view === 'back' ? 412 : 0;
  const sw = edges[column + 1] - edges[column];
  const sprite = document.createElement('canvas');
  sprite.height = lite ? 64 : 144;
  sprite.width = Math.round(sw * sprite.height / 400);
  const ctx = sprite.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sheet, edges[column], y, sw, 400, 0, 0, sprite.width, sprite.height);
  const image = ctx.getImageData(0, 0, sprite.width, sprite.height);
  recolor(image.data, face, stripe);
  ctx.putImageData(image, 0, 0);
  sprite.addEventListener('contextlost', () => heads.delete(key), { once: true });
  if (heads.size >= 96) heads.delete(heads.keys().next().value!);
  heads.set(key, sprite);
  return sprite;
}

/** All views pivot at the base of the jaw, facing right in local coordinates. */
export function drawPlayerHead(
  ctx: CanvasRenderingContext2D,
  face: Face,
  stripe: string,
  view: HeadView,
  height: number,
  lite = false,
) {
  ctx.save();
  if (!usePortraits) {
    try {
      const sprite = headSprite(face, stripe, view, lite);
      if (sprite) {
        const width = height * sprite.width / sprite.height;
        const side = view === 'side' || view === 'effort';
        const pivot = side ? (face.hairStyle === 'floppy' ? 0.6 : 0.51) : 0.5;
        ctx.imageSmoothingQuality = lite ? 'low' : 'medium';
        ctx.drawImage(sprite, -width * pivot, -height, width, height);
        ctx.restore();
        return;
      }
    } catch (error) {
      // A blocked canvas readback or unavailable image must not stop the match.
      usePortraits = true;
      console.warn('Using vector player portraits', error);
    }
  }
  ctx.scale(height / 176, height / 176);
  drawPortrait(ctx, face, view === 'effort' ? 1 : 0, stripe);
  ctx.restore();
}

export function whenMatchFacesReady(): Promise<unknown> {
  return profiles?.decode().catch(() => undefined) ?? Promise.resolve();
}
