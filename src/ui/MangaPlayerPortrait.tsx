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

const SKIN_FILTER_BY_HEX: Record<string, string> = {
  '#fde0c8': 'brightness(1.07) saturate(0.96)',
  '#f1c29b': 'brightness(1.02) saturate(1.04)',
  '#d99b6c': 'brightness(0.95) saturate(1.12) sepia(0.08)',
  '#a86b42': 'brightness(0.86) contrast(1.08) saturate(1.16) sepia(0.14)',
  '#6e4228': 'brightness(0.76) contrast(1.16) saturate(1.14) sepia(0.2)',
};

/**
 * Living AAA Anime Striker Card:
 * Pairs studio-grade Blue Lock-style character art with 60fps Canvas energy embers,
 * lightning crackles, holographic light sweep, breathing motion, and interactive 3D tilt!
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
  const fxCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [flashKey, setFlashKey] = useState(0);

  const displayName = (name.trim() || 'YOUR NAME').toUpperCase();
  const displayNum = Math.max(1, Math.min(99, number || 10));
  const artSrc = PORTRAIT_BY_STYLE[hairStyle] ?? PORTRAIT_BY_STYLE.spiky;
  const skinFilter = SKIN_FILTER_BY_HEX[skinTone] ?? 'brightness(1.0)';

  // Trigger dramatic manga flash whenever the player customizes their look!
  useEffect(() => {
    setFlashKey((k) => k + 1);
  }, [hairStyle, hairColor, skinTone, bootColor]);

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

      // Update & draw glowing rising sparks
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

      // Occasional Blue Lock lightning arc crackle!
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
      {/* Living breathing anime artwork */}
      <img
        key={artSrc}
        src={artSrc}
        alt={`Anime striker ${displayName}`}
        className="living-manga-art"
        style={{ filter: skinFilter }}
      />

      {/* Dynamic color aura tint matching chosen Hair & Boots */}
      <div
        className="living-aura-wash"
        style={{
          background: `radial-gradient(circle at 50% 24%, ${hairColor}44 0%, transparent 48%), radial-gradient(circle at 50% 82%, ${bootColor}55 0%, transparent 55%)`,
        }}
      />

      {/* Holographic foil shimmer sweep */}
      <div className="living-holo-sweep" />

      {/* 60fps Canvas embers & lightning */}
      <canvas ref={fxCanvasRef} className="living-fx-canvas" />

      {/* Crisp Manga Impact Flash on customization change */}
      <div key={flashKey} className="living-impact-flash" />

      {/* Top HUD Pills: Jersey # & Custom Boot Aura */}
      <div className="living-card-top">
        <span className="living-num-badge" style={{ borderColor: bootColor }}>
          #{displayNum}
        </span>
        <span className="living-style-pill">
          <span className="living-dot" style={{ backgroundColor: hairColor }} />
          <span className="living-dot" style={{ backgroundColor: bootColor }} />
          LIVE AURA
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
