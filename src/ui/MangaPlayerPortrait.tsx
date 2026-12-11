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
  spiky: './assets/portrait-spiky.jpg',
  band: './assets/portrait-band.jpg',
  swept: './assets/portrait-swept.jpg',
  floppy: './assets/portrait-floppy.jpg',
  buzz: './assets/portrait-buzz.jpg',
};

/** Calibrated normalized hair & face bounding ellipses for each studio portrait */
const STYLE_REGIONS: Record<
  Player['hairStyle'],
  {
    hairEllipses: Array<{ cx: number; cy: number; rx: number; ry: number }>;
    excludeEllipses?: Array<{ cx: number; cy: number; rx: number; ry: number }>;
    hairMaxVal: number;
  }
> = {
  spiky: {
    hairEllipses: [{ cx: 0.47, cy: 0.16, rx: 0.19, ry: 0.135 }],
    excludeEllipses: [{ cx: 0.49, cy: 0.235, rx: 0.1, ry: 0.065 }],
    hairMaxVal: 0.45,
  },
  band: {
    hairEllipses: [
      { cx: 0.54, cy: 0.19, rx: 0.18, ry: 0.12 },
      { cx: 0.77, cy: 0.23, rx: 0.15, ry: 0.11 }, // headband ribbon
    ],
    excludeEllipses: [{ cx: 0.53, cy: 0.305, rx: 0.11, ry: 0.065 }],
    hairMaxVal: 0.46,
  },
  swept: {
    hairEllipses: [{ cx: 0.56, cy: 0.19, rx: 0.165, ry: 0.115 }],
    excludeEllipses: [{ cx: 0.57, cy: 0.255, rx: 0.095, ry: 0.06 }],
    hairMaxVal: 0.44,
  },
  floppy: {
    hairEllipses: [
      { cx: 0.57, cy: 0.2, rx: 0.18, ry: 0.135 },
      { cx: 0.39, cy: 0.155, rx: 0.22, ry: 0.115 },
    ],
    excludeEllipses: [{ cx: 0.6, cy: 0.245, rx: 0.085, ry: 0.055 }],
    hairMaxVal: 0.52,
  },
  buzz: {
    hairEllipses: [{ cx: 0.385, cy: 0.145, rx: 0.145, ry: 0.095 }],
    excludeEllipses: [{ cx: 0.38, cy: 0.235, rx: 0.11, ry: 0.07 }],
    hairMaxVal: 0.42,
  },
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

// Cache decoded source pixels per portrait URL so color switches happen in ~5ms!
const sourcePixelCache = new Map<string, { w: number; h: number; data: Uint8ClampedArray }>();

function loadPortraitSource(
  url: string,
  targetW: number,
  targetH: number,
): Promise<{ w: number; h: number; data: Uint8ClampedArray }> {
  const cached = sourcePixelCache.get(url);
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
      // Cover-crop cleanly aligned to top-center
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
      const entry = { w: targetW, h: targetH, data: new Uint8ClampedArray(imgData.data) };
      sourcePixelCache.set(url, entry);
      resolve(entry);
    };
    img.onerror = reject;
    img.src = url;
  });
}

function renderRecoloredPortrait(
  canvas: HTMLCanvasElement,
  src: { w: number; h: number; data: Uint8ClampedArray },
  hairStyle: Player['hairStyle'],
  skinTone: string,
  hairColor: string,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const { w, h, data } = src;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }

  const out = ctx.createImageData(w, h);
  const dst = out.data;

  const [skinR, skinG, skinB] = hexToRgb(skinTone);
  const [hairR, hairG, hairB] = hexToRgb(hairColor);
  const isDefaultBlackHair = hairColor.toLowerCase() === '#0f172a';
  const region = STYLE_REGIONS[hairStyle] ?? STYLE_REGIONS.spiky;

  // Reference skin luminance of the studio anime portraits (~light peach #f1c29b)
  const refSkinLum = 0.78;
  const targetSkinLum = (0.299 * skinR + 0.587 * skinG + 0.114 * skinB) / 255;

  for (let y = 0; y < h; y++) {
    const ny = y / h;
    for (let x = 0; x < w; x++) {
      const nx = x / w;
      const idx = (y * w + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];

      let outR = r;
      let outG = g;
      let outB = b;

      const [hue, sat, val] = rgbToHsv(r, g, b);
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

      // 1. SOFT SKIN MASK (face, neck, arms, legs — preserves cel-shading & excludes bright gold fire!)
      let skinW = 0;
      if (r > g && g >= b - 4 && r - b > 14 && hue >= 8 && hue <= 38 && sat >= 0.12 && sat <= 0.62 && val >= 0.36 && val <= 0.96) {
        const hueScore = 1 - smoothstep(14, 22, Math.abs(hue - 23));
        const satScore = (1 - smoothstep(0.46, 0.62, sat)) * smoothstep(0.11, 0.2, sat);
        const valScore = smoothstep(0.35, 0.48, val) * (1 - smoothstep(0.9, 0.97, val));
        // Avoid tinting stadium crowd/grass at extreme outer corners
        const bodyZone = nx > 0.08 && nx < 0.94 && ny > 0.12 && ny < 0.98 ? 1 : 0;
        skinW = hueScore * satScore * valScore * bodyZone;
      }

      if (skinW > 0.02) {
        // Preserve original studio cel-shading ratio relative to reference skin tone!
        const shadeRatio = Math.max(0.32, Math.min(1.22, lum / refSkinLum));
        // Blend dark tones smoothly without crushing highlights
        const highlightLift = shadeRatio > 1.0 ? (shadeRatio - 1.0) * 65 * (0.45 + targetSkinLum * 0.55) : 0;
        const tR = skinR * shadeRatio + highlightLift;
        const tG = skinG * shadeRatio + highlightLift;
        const tB = skinB * shadeRatio + highlightLift;

        outR = r * (1 - skinW) + tR * skinW;
        outG = g * (1 - skinW) + tG * skinW;
        outB = b * (1 - skinW) + tB * skinW;
      }

      // 2. SOFT HAIR MASK (calibrated per portrait, preserves black ink lines & studio hair shine!)
      if (!isDefaultBlackHair && skinW < 0.3 && ny < 0.44) {
        let inHairZone = 0;
        for (const el of region.hairEllipses) {
          const dx = (nx - el.cx) / el.rx;
          const dy = (ny - el.cy) / el.ry;
          const d2 = dx * dx + dy * dy;
          if (d2 < 1.15) {
            const wEl = 1 - smoothstep(0.72, 1.15, d2);
            if (wEl > inHairZone) inHairZone = wEl;
          }
        }
        if (inHairZone > 0.02 && region.excludeEllipses) {
          for (const ex of region.excludeEllipses) {
            const dx = (nx - ex.cx) / ex.rx;
            const dy = (ny - ex.cy) / ex.ry;
            const d2 = dx * dx + dy * dy;
            if (d2 < 1.0) {
              inHairZone *= smoothstep(0.55, 1.0, d2);
            }
          }
        }

        // Hair pixels are dark-to-mid values (exclude bright white sky/spotlights and pure black ink)
        if (inHairZone > 0.02 && val < region.hairMaxVal && lum > 0.045) {
          // Exclude bright golden/cyan energy aura wisps crossing near hair
          const isBrightAura = sat > 0.58 && val > 0.34;
          if (!isBrightAura) {
            const inkPreserve = smoothstep(0.045, 0.12, lum);
            const brightFalloff = 1 - smoothstep(region.hairMaxVal - 0.1, region.hairMaxVal, val);
            const hairW = inHairZone * inkPreserve * brightFalloff * 0.92;
            if (hairW > 0.02) {
              // Remap dark anime hair luminance [0.06..0.38] into rich cel-shaded hair range!
              const shade = Math.max(0.24, Math.min(1.22, (lum - 0.04) / 0.27));
              const spec = shade > 0.95 ? (shade - 0.95) * 95 : 0;
              const tR = hairR * shade + spec;
              const tG = hairG * shade + spec;
              const tB = hairB * shade + spec;

              outR = outR * (1 - hairW) + tR * hairW;
              outG = outG * (1 - hairW) + tG * hairW;
              outB = outB * (1 - hairW) + tB * hairW;
            }
          }
        }
      }

      dst[idx] = clampByte(outR);
      dst[idx + 1] = clampByte(outG);
      dst[idx + 2] = clampByte(outB);
      dst[idx + 3] = a;
    }
  }

  ctx.putImageData(out, 0, 0);
}

/**
 * Living AAA Anime Striker Card:
 * Pairs studio-grade Blue Lock-style character art with real-time pixel-level Skin Tone & Hair Color
 * recoloring, 60fps Canvas energy embers, lightning crackles, holographic sweep & 3D tilt!
 */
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
  const [artLoaded, setArtLoaded] = useState(false);

  const displayName = (name.trim() || 'YOUR NAME').toUpperCase();
  const displayNum = Math.max(1, Math.min(99, number || 10));
  const artSrc = PORTRAIT_BY_STYLE[hairStyle] ?? PORTRAIT_BY_STYLE.spiky;

  // Trigger dramatic manga flash whenever the player customizes their look!
  useEffect(() => {
    setFlashKey((k) => k + 1);
  }, [hairStyle, hairColor, skinTone, bootColor]);

  // Real-time studio-grade Skin Tone & Hair Color pixel recoloring onto the portrait canvas!
  useEffect(() => {
    let cancelled = false;
    loadPortraitSource(artSrc, 420, 560)
      .then((src) => {
        if (cancelled || !artCanvasRef.current) return;
        renderRecoloredPortrait(artCanvasRef.current, src, hairStyle, skinTone, hairColor);
        setArtLoaded(true);
      })
      .catch(() => {
        // Fallback handled by underlying <img>
      });
    return () => {
      cancelled = true;
    };
  }, [artSrc, hairStyle, skinTone, hairColor]);

  // 60fps live energy embers, speed sparks, and Blue Lock lightning arcs!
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
    const embers: Ember[] = Array.from({ length: 34 }, (_, i) => ({
      x: Math.random() * W,
      y: Math.random() * H,
      vx: (Math.random() - 0.5) * 24,
      vy: -(28 + Math.random() * 58),
      r: 1.4 + Math.random() * 2.8,
      alpha: 0.4 + Math.random() * 0.6,
      life: Math.random(),
      maxLife: 1.2 + Math.random() * 1.4,
      color: palette[i % palette.length],
    }));

    let raf = 0;
    let last = performance.now();
    let boltCooldown = 0.6;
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
    setTilt({ rx: -ny * 10, ry: nx * 12 });
  };

  return (
    <div
      className="living-manga-card"
      style={{
        outlineColor: bootColor,
        boxShadow: `10px 10px 0 #050814, 0 0 38px ${bootColor}66`,
        transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
      }}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setTilt({ rx: 0, ry: 0 })}
    >
      {/* Fallback raw image while first canvas decode runs */}
      {!artLoaded && (
        <img
          src={artSrc}
          alt={`Anime striker ${displayName}`}
          className="living-manga-art"
        />
      )}

      {/* Real-time recolored studio anime portrait canvas with breathing animation! */}
      <canvas ref={artCanvasRef} className="living-manga-art" />

      {/* Dynamic boots/aura energy glow */}
      <div
        className="living-aura-wash"
        style={{
          background: `radial-gradient(circle at 50% 85%, ${bootColor}58 0%, transparent 52%)`,
        }}
      />

      {/* Holographic foil shimmer sweep */}
      <div className="living-holo-sweep" />

      {/* 60fps Canvas embers & lightning */}
      <canvas ref={fxCanvasRef} className="living-fx-canvas" />

      {/* Crisp Manga Impact Flash on customization change */}
      <div key={flashKey} className="living-impact-flash" />

      {/* Top HUD Pills: Jersey # & Custom Boot Swatch */}
      <div className="living-card-top">
        <span className="living-num-badge" style={{ borderColor: bootColor }}>
          #{displayNum}
        </span>
        <span className="living-style-pill" style={{ borderColor: bootColor }}>
          <svg width="20" height="12" viewBox="0 0 24 14" aria-hidden="true">
            <path
              d="M2 11 L16 11 C20 11 23 9.5 23 7 L16 6 L10 2 L3 4 Z"
              fill={bootColor}
              stroke="#050814"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          </svg>
          BOOTS
        </span>
      </div>

      {/* Bottom Manga Nameplate */}
      <div className="living-card-footer">
        <span className="living-kicker">{badgeText}</span>
        <strong className="living-name">{displayName}</strong>
        <span className="living-nation">{nationality}</span>
      </div>
    </div>
  );
};
