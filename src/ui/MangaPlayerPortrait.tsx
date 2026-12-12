import React, { useEffect, useRef, useState } from 'react';
import { Player } from '../engine/types';

interface MangaPlayerPortraitProps {
  name: string;
  number: number;
  nationality: string;
  skinTone: string;
  hairStyle: Player['hairStyle'];
  hairColor: string;
  bootColor: string;
  /** Optional dynamic club or national-team primary jersey color (recolors the blue kit!) */
  jerseyColor?: string;
  badgeText?: string;
}

const PORTRAIT_BY_STYLE: Record<Player['hairStyle'], string> = {
  spiky: './assets/portrait-spiky-c.jpg',
  band: './assets/portrait-band-c.jpg',
  swept: './assets/portrait-swept-c.jpg',
  floppy: './assets/portrait-floppy-c.jpg',
  buzz: './assets/portrait-buzz-c.jpg',
};

/**
 * Exact interior skin seed points (forehead, cheeks, ears, neck, arms, hands, legs) for each portrait.
 * Region-growing from these seeds captures 100% of lit forehead highlights & deep chin shadows
 * while stopping cleanly at black ink outlines around eyes, teeth, jersey, and stadium background!
 */
const SKIN_SEEDS_BY_STYLE: Record<Player['hairStyle'], Array<[number, number]>> = {
  spiky: [
    [0.48, 0.3],
    [0.42, 0.28],
    [0.55, 0.28],
    [0.49, 0.34],
    [0.62, 0.24],
    [0.53, 0.37],
    [0.5, 0.41],
    [0.31, 0.66],
    [0.27, 0.7],
    [0.12, 0.82],
    [0.16, 0.89],
    [0.84, 0.68],
    [0.86, 0.82],
    [0.84, 0.95],
  ],
  band: [
    [0.49, 0.39],
    [0.41, 0.36],
    [0.58, 0.36],
    [0.49, 0.45],
    [0.35, 0.36],
    [0.65, 0.36],
    [0.5, 0.5],
    [0.54, 0.48],
    [0.21, 0.63],
    [0.14, 0.66],
    [0.1, 0.75],
    [0.14, 0.86],
    [0.2, 0.84],
    [0.91, 0.82],
    [0.88, 0.94],
  ],
  swept: [
    [0.58, 0.36],
    [0.51, 0.34],
    [0.66, 0.35],
    [0.59, 0.41],
    [0.45, 0.32],
    [0.78, 0.32],
    [0.58, 0.5],
    [0.53, 0.47],
    [0.64, 0.5],
    [0.21, 0.61],
    [0.13, 0.68],
    [0.23, 0.75],
    [0.28, 0.68],
    [0.33, 0.7],
    [0.16, 0.91],
    [0.94, 0.94],
  ],
  floppy: [
    [0.67, 0.28],
    [0.63, 0.28],
    [0.71, 0.28],
    [0.66, 0.32],
    [0.6, 0.32],
    [0.3, 0.25],
    [0.21, 0.27],
    [0.14, 0.32],
    [0.85, 0.44],
    [0.77, 0.47],
    [0.73, 0.48],
    [0.37, 0.61],
    [0.33, 0.68],
    [0.5, 0.7],
  ],
  buzz: [
    [0.39, 0.22],
    [0.32, 0.23],
    [0.47, 0.22],
    [0.41, 0.32],
    [0.27, 0.29],
    [0.55, 0.27],
    [0.45, 0.41],
    [0.48, 0.38],
    [0.22, 0.64],
    [0.15, 0.75],
    [0.1, 0.88],
    [0.17, 0.97],
    [0.93, 0.65],
    [0.95, 0.78],
    [0.86, 0.89],
    [0.79, 0.93],
  ],
};

interface HeadExcludeEllipse {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  kind?: 'eye' | 'teeth';
}

interface HeadSkinConfig {
  /** Normalized bounding box covering face + forehead pockets between bangs + both full ears */
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** Optional curved top cutoff yMin(nx) (e.g. strictly below the gold headband on 'band') */
  topCutoff?: (nx: number) => number;
  /** Tight exclusion ellipses protecting eyes (gold/cyan irises & sclera) and white teeth */
  exclude: HeadExcludeEllipse[];
}

const HEAD_SKIN_CONFIG: Record<Player['hairStyle'], HeadSkinConfig> = {
  spiky: {
    x0: 0.36,
    x1: 0.65,
    y0: 0.16,
    y1: 0.4,
    exclude: [
      { cx: 0.425, cy: 0.264, rx: 0.038, ry: 0.019, kind: 'eye' },
      { cx: 0.536, cy: 0.246, rx: 0.04, ry: 0.019, kind: 'eye' },
    ],
  },
  band: {
    x0: 0.32,
    x1: 0.72,
    y0: 0.275,
    y1: 0.49,
    topCutoff: (nx: number) => 0.281 + 0.92 * (nx - 0.5) * (nx - 0.5),
    exclude: [
      { cx: 0.422, cy: 0.362, rx: 0.044, ry: 0.02, kind: 'eye' },
      { cx: 0.58, cy: 0.362, rx: 0.044, ry: 0.02, kind: 'eye' },
      { cx: 0.502, cy: 0.453, rx: 0.072, ry: 0.022, kind: 'teeth' },
    ],
  },
  swept: {
    x0: 0.42,
    x1: 0.82,
    y0: 0.2,
    y1: 0.47,
    exclude: [
      { cx: 0.542, cy: 0.302, rx: 0.046, ry: 0.019, kind: 'eye' },
      { cx: 0.704, cy: 0.312, rx: 0.044, ry: 0.019, kind: 'eye' },
    ],
  },
  floppy: {
    x0: 0.55,
    x1: 0.79,
    y0: 0.16,
    y1: 0.35,
    exclude: [
      { cx: 0.648, cy: 0.242, rx: 0.033, ry: 0.019, kind: 'eye' },
      { cx: 0.728, cy: 0.258, rx: 0.031, ry: 0.018, kind: 'eye' },
      { cx: 0.665, cy: 0.3, rx: 0.044, ry: 0.022, kind: 'teeth' },
    ],
  },
  buzz: {
    x0: 0.25,
    x1: 0.58,
    y0: 0.15,
    y1: 0.4,
    exclude: [
      { cx: 0.324, cy: 0.268, rx: 0.036, ry: 0.017, kind: 'eye' },
      { cx: 0.454, cy: 0.258, rx: 0.039, ry: 0.017, kind: 'eye' },
      { cx: 0.412, cy: 0.349, rx: 0.062, ry: 0.022, kind: 'teeth' },
    ],
  },
};

function isInsideEllipse(nx: number, ny: number, e: HeadExcludeEllipse): boolean {
  const dx = (nx - e.cx) / e.rx;
  const dy = (ny - e.cy) / e.ry;
  return dx * dx + dy * dy <= 1;
}

/**
 * Hand-tuned 3-tone Japanese anime studio skin palettes (Shadow -> Midtone -> Highlight).
 * Guarantees natural, warm, heroic skin tones from Fair porcelain all the way to rich Deep brown/Black skin!
 */
interface SkinRamp {
  shadow: [number, number, number];
  mid: [number, number, number];
  highlight: [number, number, number];
}

const SKIN_RAMPS: Record<string, SkinRamp> = {
  '#fde0c8': {
    shadow: [208, 146, 116],
    mid: [248, 214, 188],
    highlight: [255, 242, 230],
  },
  '#f1c29b': {
    shadow: [188, 122, 86],
    mid: [238, 189, 150],
    highlight: [253, 226, 202],
  },
  '#d69764': {
    shadow: [148, 86, 52],
    mid: [208, 144, 95],
    highlight: [238, 186, 140],
  },
  '#a5673c': {
    shadow: [104, 54, 30],
    mid: [162, 100, 59],
    highlight: [202, 142, 98],
  },
  '#764324': {
    shadow: [68, 35, 20],
    mid: [118, 68, 40],
    highlight: [164, 106, 72],
  },
};

function getSkinRamp(hex: string): SkinRamp {
  const key = hex.toLowerCase();
  if (SKIN_RAMPS[key]) return SKIN_RAMPS[key];
  const [r, g, b] = hexToRgb(hex);
  return {
    shadow: [Math.round(r * 0.62), Math.round(g * 0.56), Math.round(b * 0.52)],
    mid: [r, g, b],
    highlight: [Math.min(255, Math.round(r * 1.16 + 18)), Math.min(255, Math.round(g * 1.16 + 14)), Math.min(255, Math.round(b * 1.16 + 10))],
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [240, 194, 155];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d > 1e-5) {
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
    else if (max === gn) h = ((bn - rn) / d + 2) * 60;
    else h = ((rn - gn) / d + 4) * 60;
  }
  const s = max > 1e-5 ? d / max : 0;
  return [h, s, max];
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

const JERSEY_SEEDS_BY_STYLE: Record<Player['hairStyle'], Array<[number, number]>> = {
  spiky: [
    [0.51, 0.688],
    [0.5, 0.55],
    [0.71, 0.789],
    [0.486, 0.97],
    [0.64, 0.97],
    [0.736, 0.512],
    [0.835, 0.535],
    [0.338, 0.534],
    [0.355, 0.696],
    [0.39, 0.44],
    [0.59, 0.39],
    [0.31, 0.59],
    [0.7, 0.96],
  ],
  band: [
    [0.583, 0.684],
    [0.5, 0.65],
    [0.28, 0.52],
    [0.85, 0.62],
    [0.93, 0.68],
    [0.724, 0.889],
    [0.314, 0.954],
    [0.39, 0.92],
    [0.76, 0.96],
    [0.46, 0.96],
    [0.5, 0.54],
  ],
  swept: [
    [0.602, 0.795],
    [0.58, 0.7],
    [0.348, 0.582],
    [0.34, 0.952],
    [0.119, 0.771],
    [0.824, 0.957],
    [0.91, 0.74],
    [0.94, 0.78],
    [0.79, 0.56],
    [0.86, 0.6],
    [0.45, 0.54],
    [0.22, 0.62],
  ],
  floppy: [
    [0.571, 0.423],
    [0.502, 0.562],
    [0.55, 0.6],
    [0.236, 0.752],
    [0.27, 0.7],
    [0.462, 0.287],
    [0.764, 0.38],
    [0.812, 0.348],
    [0.438, 0.429],
    [0.65, 0.493],
    [0.417, 0.713],
    [0.305, 0.671],
  ],
  buzz: [
    [0.54, 0.6],
    [0.5, 0.52],
    [0.405, 0.939],
    [0.55, 0.95],
    [0.279, 0.504],
    [0.364, 0.775],
    [0.752, 0.605],
    [0.321, 0.646],
    [0.86, 0.51],
    [0.72, 0.42],
  ],
};

interface CachedPortrait {
  w: number;
  h: number;
  data: Uint8ClampedArray;
  hairMask: Float32Array;
  skinMask: Float32Array;
  jerseyMask: Float32Array;
}

const portraitCache = new Map<string, CachedPortrait>();

/**
 * Builds 100% pixel-exact Chroma-Magenta Hair Mask AND Seed-Guided Flood-Filled Skin Mask!
 */
function buildChromaAndSkinMasks(
  w: number,
  h: number,
  data: Uint8ClampedArray,
  hairStyle: Player['hairStyle'],
): { hairMask: Float32Array; skinMask: Float32Array; jerseyMask: Float32Array } {
  const total = w * h;
  const rawHair = new Float32Array(total);
  const skinEligible = new Uint8Array(total);
  const headSkinEligible = new Uint8Array(total);
  const jerseyEligible = new Uint8Array(total);
  const protectedMask = new Uint8Array(total);
  const headCfg = HEAD_SKIN_CONFIG[hairStyle] ?? HEAD_SKIN_CONFIG.spiky;

  for (let p = 0; p < total; p++) {
    const idx = p * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];

    const [hue, sat, val] = rgbToHsv(r, g, b);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

    const px = p % w;
    const py = (p - px) / w;
    const nx = px / w;
    const ny = py / h;

    // 0. PROTECT EYES & WHITE TEETH FROM ALL SKIN STAGES (flood-fill, head-box, close & feather)
    let isProtected = false;
    if (nx >= headCfg.x0 && nx <= headCfg.x1 && ny >= headCfg.y0 && ny <= headCfg.y1) {
      for (let ei = 0; ei < headCfg.exclude.length; ei++) {
        const ex = headCfg.exclude[ei];
        if (isInsideEllipse(nx, ny, ex)) {
          if (ex.kind === 'teeth') {
            // Color-gated teeth shield: protects every bright/shaded tooth pixel while leaving surrounding lips/skin untouched!
            if (sat < 0.22 && val > 0.45 && r - b < 42) {
              isProtected = true;
              protectedMask[p] = 1;
            }
          } else {
            isProtected = true;
            protectedMask[p] = 1;
          }
          if (isProtected) break;
        }
      }
    }

    // 1. CHROMA-MAGENTA HAIR DETECTOR (100% isolated neon magenta #FF00AA)
    const magentaDominance = (Math.min(r, b * 1.45) - g) / 255;
    const isMagentaHue = (hue >= 268 && hue <= 360) || (hue <= 7 && b >= g - 4);
    if (isMagentaHue && sat >= 0.14 && val >= 0.07 && r > g + 8 && b >= g - 6) {
      const hueW = hue >= 268 && hue < 282 ? smoothstep(268, 282, hue) : 1;
      const satW = smoothstep(0.12, 0.26, sat);
      const domW = smoothstep(0.02, 0.13, magentaDominance + (r - g) / 510);
      rawHair[p] = Math.min(1, Math.max(hueW * satW, domW * hueW));
      if (rawHair[p] > 0.32) continue;
    }

    if (isProtected) continue;

    // 2. SKIN PIXEL ELIGIBILITY FOR FLOOD-FILL:
    //    Includes bright forehead highlights (sat down to 0.04, val up to 0.99 when warm R > B + 6!)
    //    AND deep warm chin/neck shadows (lum down to 0.15), while strictly blocking:
    //    - Black ink outlines (lum < 0.15) -> seals off eyes, teeth & background!
    //    - Pure neutral white sclera/teeth (r - b < 8 && sat < 0.09)
    //    - Blue jersey / cyan eyes / green grass (b > g + 4 || g > r + 3)
    //    - Vivid yellow/gold headband, jersey trim & fire (hue >= 41 && sat > 0.44)
    if (rawHair[p] < 0.22 && lum >= 0.15) {
      const warmOrder = r >= g - 2 && g >= b - 3 && r - b >= 8;
      const notGoldTrim = !(hue >= 40 && sat > 0.45);
      const inSkinHue = hue >= 4 && hue <= 43;
      const isWarmHighlight = val >= 0.82 && sat >= 0.04 && sat <= 0.35 && r - b >= 7 && r >= g;
      const isWarmMidOrShadow = inSkinHue && sat >= 0.08 && sat <= 0.68 && val >= 0.18;

      if (warmOrder && notGoldTrim && (isWarmMidOrShadow || isWarmHighlight)) {
        skinEligible[p] = 1;
      }
    }

    // 3. HEAD-ZONE AUTO-INCLUSION (catches isolated forehead pockets between bangs,
    //    eyebrow arches, and upper ear lobes cut off from cheek flood-fill by hair/ink lines!)
    if (nx >= headCfg.x0 && nx <= headCfg.x1 && ny >= headCfg.y0 && ny <= headCfg.y1) {
      const topCut = headCfg.topCutoff ? headCfg.topCutoff(nx) : headCfg.y0;
      if (ny >= topCut && rawHair[p] < 0.32 && lum >= 0.14) {
        const notWhite = !(val > 0.88 && sat < 0.06 && r - b < 8);
        const notGoldBand = !(hairStyle === 'band' && ny < topCut + 0.022 && hue >= 36 && sat > 0.34);
        // Allow slight warm/pink bounce light right between magenta hair bangs
        const warmHead = r >= g - 1 && r - b >= 6 && g >= b - 10 && hue <= 45;
        if (skinEligible[p] === 1 || (warmHead && notWhite && notGoldBand && sat >= 0.06 && sat <= 0.72)) {
          headSkinEligible[p] = 1;
        }
      }
    }

    // 4. ROYAL-BLUE JERSEY FABRIC ELIGIBILITY (for seed-guided connected flood-fill!)
    if (
      hue >= 204 &&
      hue <= 246 &&
      sat >= 0.4 &&
      val >= 0.14 &&
      lum >= 0.085 &&
      b > r + 22 &&
      b > g + 12
    ) {
      let allowJersey = true;
      if (hairStyle === 'spiky') {
        if (nx > 0.63 && ny < 0.385 + (nx - 0.63) * 0.42) allowJersey = false;
        if (ny < 0.64 && nx > 0.84 + Math.max(0, ny - 0.41) * 0.42) allowJersey = false;
        if (ny >= 0.63 && ny <= 0.85 && nx > 0.785) allowJersey = false;
      }
      if (allowJersey) {
        jerseyEligible[p] = 1;
      }
    }
  }

  // Dilate hairMask by 1px to absorb any JPEG anti-aliased pink border
  const hairMask = new Float32Array(total);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      let maxN = rawHair[p];
      let sum = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const v = rawHair[(y + dy) * w + (x + dx)];
          sum += v;
          if (v > maxN) maxN = v;
        }
      }
      hairMask[p] = Math.min(1, Math.max(rawHair[p], (sum / 9) * 0.85 + maxN * 0.35));
    }
  }

  // Connected Flood-Fill from interior skin seeds + head-zone auto-included pockets!
  const seeds = SKIN_SEEDS_BY_STYLE[hairStyle] ?? SKIN_SEEDS_BY_STYLE.spiky;
  const rawSkin = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  // Seed all verified head-zone skin pockets (forehead between bangs, brows, upper ears)
  for (let p = 0; p < total; p++) {
    if (headSkinEligible[p]) {
      rawSkin[p] = 1;
      queue[qTail++] = p;
    }
  }

  for (const [sx, sy] of seeds) {
    const cx = Math.floor(sx * w);
    const cy = Math.floor(sy * h);
    // Search tiny 5x5 neighborhood in case a seed sits right on a thin hatching line
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx > 1 && nx < w - 2 && ny > 1 && ny < h - 2) {
          const np = ny * w + nx;
          if (skinEligible[np] && !rawSkin[np]) {
            rawSkin[np] = 1;
            queue[qTail++] = np;
          }
        }
      }
    }
  }

  const canFill = (np: number): boolean => {
    if (!skinEligible[np] || rawSkin[np]) return false;
    if (headCfg.topCutoff) {
      const fx = (np % w) / w;
      const fy = ((np - (np % w)) / w) / h;
      if (fx >= headCfg.x0 - 0.02 && fx <= headCfg.x1 + 0.02 && fy < headCfg.topCutoff(fx)) {
        return false;
      }
    }
    return true;
  };

  while (qHead < qTail) {
    const curr = queue[qHead++];
    const cx = curr % w;
    const cy = (curr - cx) / w;
    if (cx <= 1 || cx >= w - 2 || cy <= 1 || cy >= h - 2) continue;

    const n0 = curr - 1;
    const n1 = curr + 1;
    const n2 = curr - w;
    const n3 = curr + w;
    if (canFill(n0)) {
      rawSkin[n0] = 1;
      queue[qTail++] = n0;
    }
    if (canFill(n1)) {
      rawSkin[n1] = 1;
      queue[qTail++] = n1;
    }
    if (canFill(n2)) {
      rawSkin[n2] = 1;
      queue[qTail++] = n2;
    }
    if (canFill(n3)) {
      rawSkin[n3] = 1;
      queue[qTail++] = n3;
    }
  }

  // Morphological close (1px dilate inside warm skin borders + 3x3 feather) so thin neck hatching
  // lines don't leave pale gaps around them, while crisp ink lines & protected eyes/teeth stay untouched!
  const closedSkin = new Uint8Array(total);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      if (protectedMask[p]) continue;
      if (rawSkin[p]) {
        closedSkin[p] = 1;
        continue;
      }
      if (hairMask[p] > 0.25) continue;
      // Only bridge tiny 1px gaps if surrounded by >=4 skin neighbors (interior hatching/highlight!)
      let count = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          count += rawSkin[(y + dy) * w + (x + dx)];
        }
      }
      if (count >= 4) closedSkin[p] = 1;
    }
  }

  const skinMask = new Float32Array(total);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      if (protectedMask[p]) continue;
      let sum = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          sum += closedSkin[(y + dy) * w + (x + dx)];
        }
      }
      skinMask[p] = (sum / 9) * (1 - hairMask[p]);
    }
  }

  // Connected Flood-Fill for Royal-Blue Jersey, Shorts & Socks (completely isolated from sky/ball/eyes!)
  const jerseySeeds = JERSEY_SEEDS_BY_STYLE[hairStyle] ?? JERSEY_SEEDS_BY_STYLE.spiky;
  const rawJersey = new Uint8Array(total);
  let jqHead = 0;
  let jqTail = 0;
  for (const [sx, sy] of jerseySeeds) {
    const cx = Math.floor(sx * w);
    const cy = Math.floor(sy * h);
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx > 1 && nx < w - 2 && ny > 1 && ny < h - 2) {
          const np = ny * w + nx;
          if (jerseyEligible[np] && !rawJersey[np]) {
            rawJersey[np] = 1;
            queue[jqTail++] = np;
          }
        }
      }
    }
  }

  const jerseyMinY = Math.floor((hairStyle === 'floppy' ? 0.2 : 0.34) * h);
  while (jqHead < jqTail) {
    const curr = queue[jqHead++];
    const cx = curr % w;
    const cy = (curr - cx) / w;
    if (cx <= 0 || cx >= w - 1 || cy <= jerseyMinY || cy >= h - 1) continue;

    const n0 = curr - 1;
    const n1 = curr + 1;
    const n2 = curr - w;
    const n3 = curr + w;
    if (jerseyEligible[n0] && !rawJersey[n0]) {
      rawJersey[n0] = 1;
      queue[jqTail++] = n0;
    }
    if (jerseyEligible[n1] && !rawJersey[n1]) {
      rawJersey[n1] = 1;
      queue[jqTail++] = n1;
    }
    if (jerseyEligible[n2] && !rawJersey[n2]) {
      rawJersey[n2] = 1;
      queue[jqTail++] = n2;
    }
    if (jerseyEligible[n3] && !rawJersey[n3]) {
      rawJersey[n3] = 1;
      queue[jqTail++] = n3;
    }
  }

  // 1px morphological close on interior jersey seams + 3x3 feather
  const closedJersey = new Uint8Array(rawJersey);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      if (rawJersey[p] || protectedMask[p]) continue;
      const idx = p * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      if (lum < 0.08 || r > b + 20) continue;
      let count = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          count += rawJersey[(y + dy) * w + (x + dx)];
        }
      }
      if (count >= 4) closedJersey[p] = 1;
    }
  }

  const jerseyMask = new Float32Array(total);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      if (protectedMask[p]) continue;
      let sum = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          sum += closedJersey[(y + dy) * w + (x + dx)];
        }
      }
      jerseyMask[p] = (sum / 9) * (1 - hairMask[p]) * (1 - skinMask[p]);
    }
  }

  return { hairMask, skinMask, jerseyMask };
}

function loadPortraitSource(
  url: string,
  hairStyle: Player['hairStyle'],
  targetW: number,
  targetH: number,
): Promise<CachedPortrait> {
  const key = `${url}_${hairStyle}_v5`;
  const cached = portraitCache.get(key);
  if (cached) return Promise.resolve(cached);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const off = document.createElement('canvas');
      off.width = targetW;
      off.height = targetH;
      const ctx = off.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        reject(new Error('No 2D context'));
        return;
      }
      const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
      const boxRatio = targetW / targetH;
      let sx = 0;
      let sy = 0;
      let sw = img.naturalWidth;
      let sh = img.naturalHeight;
      if (imgRatio > boxRatio) {
        sw = img.naturalHeight * boxRatio;
        sx = (img.naturalWidth - sw) * 0.5;
      } else {
        sh = img.naturalWidth / boxRatio;
        sy = 0;
      }
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
      const imgData = ctx.getImageData(0, 0, targetW, targetH);
      const data = new Uint8ClampedArray(imgData.data);
      const { hairMask, skinMask, jerseyMask } = buildChromaAndSkinMasks(
        targetW,
        targetH,
        data,
        hairStyle,
      );
      const entry: CachedPortrait = { w: targetW, h: targetH, data, hairMask, skinMask, jerseyMask };
      portraitCache.set(key, entry);
      resolve(entry);
    };
    img.onerror = reject;
    img.src = url;
  });
}

function renderRecoloredPortrait(
  canvas: HTMLCanvasElement,
  src: CachedPortrait,
  skinTone: string,
  hairColor: string,
  jerseyColor?: string,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const { w, h, data, hairMask, skinMask, jerseyMask } = src;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }

  const out = ctx.createImageData(w, h);
  const dst = out.data;

  const ramp = getSkinRamp(skinTone);
  const [rawHairR, rawHairG, rawHairB] = hexToRgb(hairColor);
  const isJetBlack = hairColor.toLowerCase() === '#0f172a';
  const hairR = isJetBlack ? 26 : rawHairR;
  const hairG = isJetBlack ? 36 : rawHairG;
  const hairB = isJetBlack ? 58 : rawHairB;

  const shouldRecolorJersey = Boolean(jerseyColor);
  let jSh: [number, number, number] = [20, 44, 110];
  let jMd: [number, number, number] = [37, 99, 235];
  let jHi: [number, number, number] = [96, 165, 250];
  if (jerseyColor) {
    const [jr, jg, jb] = hexToRgb(jerseyColor);
    const jLum = (0.299 * jr + 0.587 * jg + 0.114 * jb) / 255;
    if (jLum < 0.15) {
      jSh = [12, 16, 26];
      jMd = [30, 38, 54];
      jHi = [78, 90, 114];
    } else if (jLum > 0.85) {
      jSh = [158, 170, 188];
      jMd = [232, 238, 246];
      jHi = [255, 255, 255];
    } else {
      jSh = [Math.round(jr * 0.44), Math.round(jg * 0.42), Math.round(jb * 0.48)];
      jMd = [jr, jg, jb];
      jHi = [
        Math.min(255, Math.round(jr * 1.18 + 34)),
        Math.min(255, Math.round(jg * 1.18 + 34)),
        Math.min(255, Math.round(jb * 1.18 + 34)),
      ];
    }
  }

  for (let p = 0; p < w * h; p++) {
    const idx = p * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const a = data[idx + 3];

    let outR = r;
    let outG = g;
    let outB = b;
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

    // 1. CHROMA-KEY HAIR RECOLORING
    const hw = hairMask[p];
    if (hw > 0.01) {
      const magTone = (r * 0.62 + b * 0.38) / 255;
      const whiteSpec = g / 255;
      const inkKeep = smoothstep(0.06, 0.18, Math.max(magTone, lum));

      const shade = isJetBlack
        ? 0.35 + magTone * 0.95
        : 0.26 + Math.pow(magTone, 0.85) * 0.96;
      const specBoost =
        whiteSpec > 0.36
          ? Math.pow((whiteSpec - 0.36) / 0.64, 1.25) * (isJetBlack ? 95 : 175)
          : 0;

      const tR = (hairR * shade + specBoost) * inkKeep;
      const tG = (hairG * shade + specBoost) * inkKeep;
      const tB = (hairB * shade + specBoost * (isJetBlack ? 1.25 : 1.0)) * inkKeep;

      const despilledR = Math.min(r, Math.max(g, b));
      const baseR = hw > 0.3 ? despilledR : r;

      outR = baseR * (1 - hw) + tR * hw;
      outG = g * (1 - hw) + tG * hw;
      outB = b * (1 - hw) + tB * hw;
    }

    // 2. 3-TONE STUDIO ANIME SKIN RAMP (Shadow -> Mid -> Highlight, preserving crisp ink hatching!)
    const sw = skinMask[p];
    if (sw > 0.01) {
      // Original portrait skin luminance runs roughly from ~0.32 (deep shadow) -> ~0.76 (midtone) -> ~0.95 (forehead highlight)
      const inkKeep = smoothstep(0.08, 0.24, lum);
      let tR: number;
      let tG: number;
      let tB: number;

      if (lum <= 0.74) {
        // Interpolate smoothly between warm Subsurface Shadow and Midtone
        const t = smoothstep(0.32, 0.74, lum);
        tR = ramp.shadow[0] + (ramp.mid[0] - ramp.shadow[0]) * t;
        tG = ramp.shadow[1] + (ramp.mid[1] - ramp.shadow[1]) * t;
        tB = ramp.shadow[2] + (ramp.mid[2] - ramp.shadow[2]) * t;
      } else {
        // Interpolate smoothly between Midtone and soft Warm Highlight (never chalky white on dark skin!)
        const t = smoothstep(0.74, 0.96, lum);
        tR = ramp.mid[0] + (ramp.highlight[0] - ramp.mid[0]) * t;
        tG = ramp.mid[1] + (ramp.highlight[1] - ramp.mid[1]) * t;
        tB = ramp.mid[2] + (ramp.highlight[2] - ramp.mid[2]) * t;
      }

      tR *= inkKeep;
      tG *= inkKeep;
      tB *= inkKeep;

      outR = outR * (1 - sw) + tR * sw;
      outG = outG * (1 - sw) + tG * sw;
      outB = outB * (1 - sw) + tB * sw;
    }

    // 3. 3-TONE STUDIO ANIME JERSEY FABRIC RAMP (recolors club/national kit cleanly!)
    if (shouldRecolorJersey) {
      const jw = jerseyMask[p];
      if (jw > 0.01) {
        const fabricV = (b * 0.65 + g * 0.25 + r * 0.1) / 255;
        const inkKeep = smoothstep(0.08, 0.22, fabricV);
        let tR: number;
        let tG: number;
        let tB: number;
        if (fabricV <= 0.68) {
          const t = smoothstep(0.22, 0.68, fabricV);
          tR = jSh[0] + (jMd[0] - jSh[0]) * t;
          tG = jSh[1] + (jMd[1] - jSh[1]) * t;
          tB = jSh[2] + (jMd[2] - jSh[2]) * t;
        } else {
          const t = smoothstep(0.68, 0.94, fabricV);
          tR = jMd[0] + (jHi[0] - jMd[0]) * t;
          tG = jMd[1] + (jHi[1] - jMd[1]) * t;
          tB = jMd[2] + (jHi[2] - jMd[2]) * t;
        }
        tR *= inkKeep;
        tG *= inkKeep;
        tB *= inkKeep;

        outR = outR * (1 - jw) + tR * jw;
        outG = outG * (1 - jw) + tG * jw;
        outB = outB * (1 - jw) + tB * jw;
      }
    }

    dst[idx] = clampByte(outR);
    dst[idx + 1] = clampByte(outG);
    dst[idx + 2] = clampByte(outB);
    dst[idx + 3] = a;
  }

  ctx.putImageData(out, 0, 0);
}

/**
 * Compact Top-Right Studio Anime Football Boot Showcase Card!
 */
export const BootsShowcaseCard: React.FC<{ bootColor: string }> = ({ bootColor }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const srcRef = useRef<{ w: number; h: number; data: Uint8ClampedArray } | null>(null);

  useEffect(() => {
    const paint = (src: { w: number; h: number; data: Uint8ClampedArray }) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      canvas.width = src.w;
      canvas.height = src.h;
      const out = ctx.createImageData(src.w, src.h);
      const dst = out.data;
      const [br, bg, bb] = hexToRgb(bootColor);

      for (let i = 0; i < src.data.length; i += 4) {
        const r = src.data[i];
        const g = src.data[i + 1];
        const b = src.data[i + 2];
        const a = src.data[i + 3];
        const [hue, sat, val] = rgbToHsv(r, g, b);

        let mask = 0;
        if (hue >= 165 && hue <= 232 && sat >= 0.24 && val >= 0.2) {
          const hScore = 1 - smoothstep(22, 36, Math.abs(hue - 196));
          const sScore = smoothstep(0.22, 0.42, sat);
          const vScore = smoothstep(0.18, 0.3, val);
          mask = hScore * sScore * vScore;
        }

        if (mask > 0.02) {
          const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          const shade = 0.25 + Math.min(1.2, lum * 1.45) * 0.85;
          const spec = lum > 0.72 ? (lum - 0.72) * 180 : 0;
          dst[i] = clampByte(r * (1 - mask) + (br * shade + spec) * mask);
          dst[i + 1] = clampByte(g * (1 - mask) + (bg * shade + spec) * mask);
          dst[i + 2] = clampByte(b * (1 - mask) + (bb * shade + spec) * mask);
        } else {
          dst[i] = r;
          dst[i + 1] = g;
          dst[i + 2] = b;
        }
        dst[i + 3] = a;
      }
      ctx.putImageData(out, 0, 0);
    };

    if (srcRef.current) {
      paint(srcRef.current);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      const w = 260;
      const h = 116;
      const off = document.createElement('canvas');
      off.width = w;
      off.height = h;
      const octx = off.getContext('2d', { willReadFrequently: true });
      if (!octx) return;
      octx.drawImage(img, 0, 0, w, h);
      const id = octx.getImageData(0, 0, w, h);
      const entry = { w, h, data: new Uint8ClampedArray(id.data) };
      srcRef.current = entry;
      paint(entry);
    };
    img.src = './assets/boots-showcase.jpg';
    return () => {
      cancelled = true;
    };
  }, [bootColor]);

  return (
    <div
      className="boots-showcase-card"
      style={{
        borderColor: bootColor,
        boxShadow: `4px 4px 0 #050814, 0 0 18px ${bootColor}55`,
      }}
    >
      <canvas ref={canvasRef} className="boots-showcase-canvas" />
      <span className="boots-showcase-tag" style={{ color: bootColor }}>
        ⚡ PRO BOOTS
      </span>
    </div>
  );
};

export const MangaPlayerPortrait: React.FC<MangaPlayerPortraitProps> = ({
  name,
  number,
  nationality,
  skinTone,
  hairStyle,
  hairColor,
  bootColor,
  jerseyColor,
  badgeText = 'AGE 16 · WONDERKID',
}) => {
  const artCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [flashKey, setFlashKey] = useState(0);

  const displayName = (name.trim() || 'YOUR NAME').toUpperCase();
  const displayNum = Math.max(1, Math.min(99, number || 10));
  const artSrc = PORTRAIT_BY_STYLE[hairStyle] ?? PORTRAIT_BY_STYLE.spiky;

  useEffect(() => {
    setFlashKey((k) => k + 1);
  }, [hairStyle, hairColor, skinTone, bootColor, jerseyColor]);

  useEffect(() => {
    let cancelled = false;
    loadPortraitSource(artSrc, hairStyle, 420, 560)
      .then((src) => {
        if (cancelled || !artCanvasRef.current) return;
        renderRecoloredPortrait(artCanvasRef.current, src, skinTone, hairColor, jerseyColor);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [artSrc, hairStyle, skinTone, hairColor, jerseyColor]);

  useEffect(() => {
    const canvas = fxCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 340;
    const H = 450;
    canvas.width = W;
    canvas.height = H;

    interface Ember {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      alpha: number;
      life: number;
      maxLife: number;
      color: string;
    }

    const palette = [bootColor, '#38bdf8', '#fde047', hairColor === '#0f172a' ? '#60a5fa' : hairColor];
    const embers: Ember[] = Array.from({ length: 30 }, (_, i) => ({
      x: Math.random() * W,
      y: Math.random() * H,
      vx: (Math.random() - 0.5) * 24,
      vy: -(28 + Math.random() * 58),
      r: 1.4 + Math.random() * 2.6,
      alpha: 0.4 + Math.random() * 0.6,
      life: Math.random(),
      maxLife: 1.2 + Math.random() * 1.4,
      color: palette[i % palette.length],
    }));

    let raf = 0;
    let last = performance.now();
    let boltCooldown = 0.7;
    let activeBolt: Array<{ x: number; y: number }> | null = null;
    let boltTimer = 0;

    const spawnBolt = () => {
      const startLeft = Math.random() < 0.5;
      let x = startLeft ? 10 + Math.random() * 55 : W - 10 - Math.random() * 55;
      let y = 30 + Math.random() * 90;
      const pts: Array<{ x: number; y: number }> = [{ x, y }];
      for (let i = 0; i < 6; i++) {
        x += (Math.random() - 0.5) * 44;
        y += 28 + Math.random() * 34;
        pts.push({ x, y });
      }
      activeBolt = pts;
      boltTimer = 0.16;
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      ctx.clearRect(0, 0, W, H);

      for (const e of embers) {
        e.x += e.vx * dt + Math.sin(now * 0.003 + e.y * 0.04) * 10 * dt;
        e.y += e.vy * dt;
        e.life += dt;
        if (e.y < -12 || e.life >= e.maxLife) {
          e.x = Math.random() * W;
          e.y = H + 8;
          e.life = 0;
          e.vy = -(32 + Math.random() * 62);
          e.color = palette[Math.floor(Math.random() * palette.length)];
        }
        const fade = Math.sin((e.life / e.maxLife) * Math.PI);
        ctx.save();
        ctx.globalAlpha = Math.max(0, fade * e.alpha);
        ctx.fillStyle = e.color;
        ctx.shadowColor = e.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      boltCooldown -= dt;
      if (boltCooldown <= 0) {
        spawnBolt();
        boltCooldown = 1.1 + Math.random() * 1.4;
      }
      if (boltTimer > 0 && activeBolt) {
        boltTimer -= dt;
        ctx.save();
        ctx.globalAlpha = Math.min(1, boltTimer * 7);
        ctx.strokeStyle = bootColor;
        ctx.shadowColor = bootColor;
        ctx.shadowBlur = 16;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        activeBolt.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.restore();
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [bootColor, hairColor]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
    setTilt({ rx: -ny * 9, ry: nx * 11 });
  };

  return (
    <div
      className="living-manga-card"
      style={{
        outlineColor: bootColor,
        boxShadow: `8px 8px 0 #050814, 0 0 32px ${bootColor}55`,
        transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
      }}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setTilt({ rx: 0, ry: 0 })}
    >
      <canvas ref={artCanvasRef} className="living-manga-art" />
      <div
        className="living-aura-wash"
        style={{
          background: `radial-gradient(circle at 50% 85%, ${bootColor}58 0%, transparent 52%)`,
        }}
      />
      <div className="living-holo-sweep" />
      <canvas ref={fxCanvasRef} className="living-fx-canvas" />
      <div key={flashKey} className="living-impact-flash" />

      <div className="living-card-top">
        <span className="living-num-badge" style={{ borderColor: bootColor }}>
          #{displayNum}
        </span>
      </div>

      <div className="living-card-footer">
        <span className="living-kicker">{badgeText}</span>
        <strong className="living-name">{displayName}</strong>
        <span className="living-nation">{nationality}</span>
      </div>
    </div>
  );
};
