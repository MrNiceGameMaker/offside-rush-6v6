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
  badgeText?: string;
}

const PORTRAIT_BY_STYLE: Record<Player['hairStyle'], string> = {
  spiky: './assets/portrait-spiky-c.jpg',
  band: './assets/portrait-band-c.jpg',
  swept: './assets/portrait-swept-c.jpg',
  floppy: './assets/portrait-floppy-c.jpg',
  buzz: './assets/portrait-buzz-c.jpg',
};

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

interface CachedPortrait {
  w: number;
  h: number;
  data: Uint8ClampedArray;
  hairMask: Float32Array;
  skinMask: Float32Array;
}

const portraitCache = new Map<string, CachedPortrait>();

/**
 * Builds 100% pixel-exact Chroma-Magenta Hair Mask & Warm Skin Mask once per portrait!
 * Because each portrait's hair is studio-painted in pure neon magenta (#FF00AA) with zero
 * magenta anywhere else in the scene, every single hair strand is captured cleanly with zero sky bleed!
 */
function buildChromaMasks(
  w: number,
  h: number,
  data: Uint8ClampedArray,
): { hairMask: Float32Array; skinMask: Float32Array } {
  const total = w * h;
  const rawHair = new Float32Array(total);
  const skinMask = new Float32Array(total);

  for (let y = 0; y < h; y++) {
    const ny = y / h;
    for (let x = 0; x < w; x++) {
      const nx = x / w;
      const p = y * w + x;
      const idx = p * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      const [hue, sat, val] = rgbToHsv(r, g, b);

      // 1. CHROMA-MAGENTA HAIR DETECTOR (Hue ~268..360 or 0..7 where Blue >= Green — 100% isolated from skin where Green > Blue!)
      const magentaDominance = (Math.min(r, b * 1.45) - g) / 255;
      const isMagentaHue = (hue >= 268 && hue <= 360) || (hue <= 7 && b >= g - 4);
      if (isMagentaHue && sat >= 0.14 && val >= 0.07 && r > g + 8 && b >= g - 6) {
        const hueW = hue >= 268 && hue < 282 ? smoothstep(268, 282, hue) : 1;
        const satW = smoothstep(0.12, 0.26, sat);
        const domW = smoothstep(0.02, 0.13, magentaDominance + (r - g) / 510);
        rawHair[p] = Math.min(1, Math.max(hueW * satW, domW * hueW));
        if (rawHair[p] > 0.35) continue;
      }

      // 2. NATURAL SKIN DETECTOR (excludes magenta hair & bright golden fire)
      if (
        rawHair[p] < 0.2 &&
        r > g - 2 &&
        g >= b - 4 &&
        r - b > 12 &&
        hue >= 5 &&
        hue <= 40 &&
        sat >= 0.1 &&
        sat <= 0.64 &&
        val >= 0.26 &&
        val <= 0.97
      ) {
        const hueScore = 1 - smoothstep(14, 24, Math.abs(hue - 22));
        const satScore = (1 - smoothstep(0.48, 0.64, sat)) * smoothstep(0.09, 0.18, sat);
        const valScore = smoothstep(0.24, 0.36, val) * (1 - smoothstep(0.91, 0.97, val));
        const bodyZone = nx > 0.06 && nx < 0.95 && ny > 0.1 && ny < 0.98 ? 1 : 0;
        skinMask[p] = hueScore * satScore * valScore * bodyZone;
      }
    }
  }

  // Soft 1px edge dilation/feathering on hairMask to completely eliminate any 1px JPEG magenta fringe next to black ink!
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
      // Pull anti-aliased border pixels cleanly into the hair mask so zero pink outline ever shows!
      hairMask[p] = Math.min(1, Math.max(rawHair[p], (sum / 9) * 0.85 + maxN * 0.35));
    }
  }

  return { hairMask, skinMask };
}

function loadPortraitSource(
  url: string,
  targetW: number,
  targetH: number,
): Promise<CachedPortrait> {
  const cached = portraitCache.get(url);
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
      const { hairMask, skinMask } = buildChromaMasks(targetW, targetH, data);
      const entry: CachedPortrait = { w: targetW, h: targetH, data, hairMask, skinMask };
      portraitCache.set(url, entry);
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
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const { w, h, data, hairMask, skinMask } = src;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }

  const out = ctx.createImageData(w, h);
  const dst = out.data;

  const [skinR, skinG, skinB] = hexToRgb(skinTone);
  const [rawHairR, rawHairG, rawHairB] = hexToRgb(hairColor);
  const isJetBlack = hairColor.toLowerCase() === '#0f172a';
  // Give Jet Black rich anime navy-charcoal body so black ink outlines & hair shine stay crisp!
  const hairR = isJetBlack ? 26 : rawHairR;
  const hairG = isJetBlack ? 36 : rawHairG;
  const hairB = isJetBlack ? 58 : rawHairB;

  const refSkinLum = 0.77;
  const targetSkinLum = (0.299 * skinR + 0.587 * skinG + 0.114 * skinB) / 255;
  const isDarkSkin = targetSkinLum < 0.48;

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

    // 1. CHROMA-KEY HAIR RECOLORING (100% exact hair strands, preserves black ink & white anime highlights!)
    const hw = hairMask[p];
    if (hw > 0.01) {
      // Magenta brightness comes from max(R, B); G holds the white specular hair-shine!
      const magTone = (r * 0.62 + b * 0.38) / 255;
      const whiteSpec = g / 255;
      // Preserve crisp black ink lines where overall pixel is very dark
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

      // Also despill any residual pink on faint edge pixels
      const despilledR = Math.min(r, Math.max(g, b));
      const baseR = hw > 0.3 ? despilledR : r;

      outR = baseR * (1 - hw) + tR * hw;
      outG = g * (1 - hw) + tG * hw;
      outB = b * (1 - hw) + tB * hw;
    }

    // 2. WARM NATURAL SKIN SHADING
    const sw = skinMask[p] * (1 - hw);
    if (sw > 0.02) {
      const rawRatio = Math.max(0.28, Math.min(1.22, lum / refSkinLum));
      const shadeRatio = isDarkSkin
        ? Math.pow(rawRatio, 0.62) * 0.92 + 0.16
        : Math.pow(rawRatio, 0.88);

      const warmSpec = rawRatio > 0.96 ? (rawRatio - 0.96) * (isDarkSkin ? 135 : 70) : 0;
      const warmShadowBoostR = isDarkSkin && rawRatio < 0.7 ? (0.7 - rawRatio) * 32 : 0;
      const warmShadowBoostG = isDarkSkin && rawRatio < 0.7 ? (0.7 - rawRatio) * 14 : 0;

      const tR = skinR * shadeRatio + warmSpec * 1.05 + warmShadowBoostR;
      const tG = skinG * shadeRatio + warmSpec * 0.85 + warmShadowBoostG;
      const tB = skinB * shadeRatio + warmSpec * 0.65;

      outR = outR * (1 - sw) + tR * sw;
      outG = outG * (1 - sw) + tG * sw;
      outB = outB * (1 - sw) + tB * sw;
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
 * Recolors the cyan boot pixels cleanly into the player's chosen Signature Boot color!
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
  }, [hairStyle, hairColor, skinTone, bootColor]);

  useEffect(() => {
    let cancelled = false;
    loadPortraitSource(artSrc, 420, 560)
      .then((src) => {
        if (cancelled || !artCanvasRef.current) return;
        renderRecoloredPortrait(artCanvasRef.current, src, skinTone, hairColor);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [artSrc, skinTone, hairColor]);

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
