import React, { useEffect, useState } from 'react';
import { SoundEngine } from '../engine/audio';

interface ClickBurst {
  id: number;
  x: number;
  y: number;
  color: string;
  word: string | null;
  big: boolean;
}

interface MangaClickJuiceProps {
  sound: SoundEngine;
}

/**
 * Global AAA Manga UI Feedback Layer:
 * Intercepts pointerdown on any interactive button/tab/swatch across the menus and triggers:
 * 1) Context-aware procedural anime arcade SFX (CTA power slash, level-up chime, cash ring, tab whoosh, crisp snap)
 * 2) Comic starburst + radial speed-sparks + manga impact callout right at the click point!
 */
export const MangaClickJuice: React.FC<MangaClickJuiceProps> = ({ sound }) => {
  const [bursts, setBursts] = useState<ClickBurst[]>([]);

  useEffect(() => {
    let seq = 1;

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      // Ignore in-match virtual joystick & action pad touches so match gameplay stays distraction-free
      if (target.closest('.mobile-controls-layer') || target.closest('.pitch-canvas')) {
        return;
      }

      const clickable = target.closest(
        'button, select, .living-manga-card, .manga-media-card, .manga-mvp-banner',
      ) as HTMLElement | null;
      if (!clickable) return;
      if ((clickable as HTMLButtonElement).disabled) return;

      const cls = clickable.className || '';
      const txt = (clickable.textContent || '').toUpperCase();

      let soundKind: 'click' | 'cta' | 'tab' | 'upgrade' | 'cash' = 'click';
      let color = '#38bdf8';
      let word: string | null = null;
      let big = false;

      if (clickable.dataset.sfx === 'upgrade' || txt.includes('+1 ')) {
        soundKind = 'upgrade';
        color = '#4ade80';
        word = 'LEVEL UP!';
        big = true;
      } else if (
        clickable.dataset.sfx === 'cash' ||
        txt.startsWith('BUY ') ||
        txt.includes('SIGN FOR ') ||
        txt.includes('SIGN FIRST')
      ) {
        soundKind = 'cash';
        color = '#facc15';
        word = txt.includes('SIGN') ? 'SIGNED!!' : 'CASH!!';
        big = true;
      } else if (
        cls.includes('manga-cta-btn') ||
        cls.includes('primary-btn') ||
        cls.includes('play-next-btn')
      ) {
        soundKind = 'cta';
        color = '#facc15';
        word =
          txt.includes('KICK OFF') || txt.includes('PLAY') || txt.includes('ENTER THE MATCH')
            ? 'LET’S GO!!'
            : 'BAM!';
        big = true;
      } else if (
        cls.includes('career-tab-btn') ||
        cls.includes('ft-tab-btn') ||
        cls.includes('shop-cat-pill') ||
        cls.includes('mini-tab') ||
        cls.includes('manga-style-btn')
      ) {
        soundKind = 'tab';
        color = '#38bdf8';
      } else if (cls.includes('manga-dot-btn') || cls.includes('color-dot-btn')) {
        soundKind = 'click';
        color = '#f472b6';
      }

      sound.playUiSound(soundKind);

      const id = seq++;
      const x = e.clientX || window.innerWidth * 0.5;
      const y = e.clientY || window.innerHeight * 0.5;
      setBursts((prev) => [...prev.slice(-6), { id, x, y, color, word, big }]);

      window.setTimeout(() => {
        setBursts((prev) => prev.filter((b) => b.id !== id));
      }, 460);
    };

    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [sound]);

  if (bursts.length === 0) return null;

  return (
    <div className="manga-click-fx-layer" aria-hidden="true">
      {bursts.map((b) => (
        <div
          key={b.id}
          className={`manga-click-burst ${b.big ? 'burst-big' : ''}`}
          style={{ left: b.x, top: b.y, '--burst-col': b.color } as React.CSSProperties}
        >
          <span className="burst-ring" />
          <span className="burst-spikes" />
          {b.word && <span className="burst-word">{b.word}</span>}
        </div>
      ))}
    </div>
  );
};
