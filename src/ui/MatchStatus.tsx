import { useEffect, useRef } from 'react';
import type { Face } from '../render/portraits';
import { drawPlayerHead, whenMatchFacesReady } from '../render/playerHead';

export type Striker = Face & { name: string; number: number; trim: string };

export function StrikerPanel({
  striker,
  shooting,
  stamina,
  rating,
}: {
  striker: Striker;
  shooting: boolean;
  stamina: number;
  rating: number;
}) {
  const portrait = useRef<HTMLCanvasElement>(null);
  const { hairColor, hairStyle, skinTone, trim } = striker;
  useEffect(() => {
    const ctx = portrait.current?.getContext('2d');
    if (!ctx) return;
    let active = true;
    const paint = () => {
      if (!active) return;
      ctx.clearRect(0, 0, 192, 176);
      ctx.save();
      ctx.translate(hairStyle === 'floppy' ? 112 : 96, 174);
      ctx.lineJoin = 'round';
      drawPlayerHead(ctx, { hairColor, hairStyle, skinTone }, trim, shooting ? 'effort' : 'side', 170);
      ctx.restore();
    };
    paint();
    void whenMatchFacesReady().then(paint);
    return () => { active = false; };
  }, [hairColor, hairStyle, skinTone, shooting, trim]);

  const color = stamina < 30 ? '#ff5f75' : stamina < 60 ? '#ffd333' : '#58f7b4';
  return (
    <div className={`striker-panel${shooting ? ' charging' : ''}`}>
      <div className="striker-art">
        <canvas ref={portrait} width={192} height={176} aria-hidden="true" />
      </div>
      <div className="striker-data">
        <div className="striker-id">
          <b>#{striker.number}</b>
          <span>{striker.name}</span>
          <strong title="Live Match Rating">★ {rating.toFixed(1)}</strong>
        </div>
        <div className="striker-stamina" title="Stamina" style={{ color }}>
          <svg viewBox="0 0 16 20" width="14" height="18" fill="currentColor" aria-hidden="true">
            <path d="M7 1H15L9 8H15L3 20L6 12H1Z" />
          </svg>
          <div>
            <i style={{ width: `${stamina}%` }} />
          </div>
          <span>{Math.round(stamina)}%</span>
        </div>
      </div>
    </div>
  );
}

export function ClubShield({ away, color }: { away?: boolean; color: string }) {
  return (
    <svg className="club-shield" viewBox="0 0 32 36" aria-hidden="true">
      <path d="M2 4L16 1L30 4V16Q30 27 16 34Q2 27 2 16Z" fill={color} stroke="#fff" strokeWidth="2.3" />
      <path d="M3 16L29 6V12L4 22Z" fill="#fff" opacity=".25" />
      <path d="M16 3V32Q29 25 29 15V5Z" fill="#0d1b4a" opacity=".28" />
      <path
        d={
          away
            ? 'M16 6L19 13L26 14L21 19L22 26L16 22L10 26L11 19L6 14L13 13Z'
            : 'M16 5H24L17 14H24L10 29L14 19H8Z'
        }
        stroke="#09112c"
        strokeWidth="1.8"
        fill="white"
      />
    </svg>
  );
}

const paths = {
  sound: 'M3 9H7L12 5V19L7 15H3Z M16 8Q20 12 16 16 M19 5Q26 12 19 19',
  muted: 'M3 9H7L12 5V19L7 15H3Z M16 9L22 15 M22 9L16 15',
  expand: 'M4 9V4H9 M15 4H20V9 M20 15V20H15 M9 20H4V15',
  collapse: 'M9 4V9H4 M20 9H15V4 M15 20V15H20 M4 15H9V20',
  pause: 'M6 4H10V20H6Z M14 4H18V20H14Z',
  play: 'M6 3L21 12L6 21Z',
  settings: 'M10 3h4l.6 2.5 2 .9 2.2-1.2 2 3.5-1.9 1.8v3l1.9 1.8-2 3.5-2.2-1.2-2 .9-.6 2.5h-4l-.6-2.5-2-.9-2.2 1.2-2-3.5 1.9-1.8v-3L3.2 8.7l2-3.5 2.2 1.2 2-.9L10 3Z M14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
};

export function MatchButton({
  label,
  icon,
  onClick,
}: {
  label: string;
  icon: keyof typeof paths;
  onClick: () => void;
}) {
  const pause = icon === 'pause' || icon === 'play';
  return (
    <button
      className={`hud-icon-btn match-button${pause ? ' match-pause' : ''}`}
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
    >
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill={pause ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth={pause ? 1 : 2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={paths[icon]} />
      </svg>
    </button>
  );
}
