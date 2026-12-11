import React, { useEffect, useRef, useState } from 'react';
import { getClub } from '../career/clubs';
import { PlayerProfile } from '../career/types';
import {
  createRookieUserAttributes,
  getUserOverallRating,
  userAttrsToBotView,
} from '../engine/attributes';
import { Player } from '../engine/types';
import { drawArticulatedAnimePlayer } from '../render/animeRig';

interface CharacterCreatorProps {
  onComplete: (profile: PlayerProfile) => void;
}

const QUICK_NATIONS = [
  '🇮🇱 Israel',
  '🇧🇷 Brazil',
  '🇦🇷 Argentina',
  '🇫🇷 France',
  '🏴󠁧󠁢󠁥󠁮󠁧󠁿 England',
  '🇪🇸 Spain',
  '🇩🇪 Germany',
  '🇯🇵 Japan',
];

const SKIN_TONES = ['#fbd3b6', '#f1c29b', '#d99b6c', '#a86b42', '#6e4228'];
const HAIR_STYLES: Array<{ id: Player['hairStyle']; label: string }> = [
  { id: 'spiky', label: 'Spiky' },
  { id: 'band', label: 'Headband' },
  { id: 'swept', label: 'Swept' },
  { id: 'floppy', label: 'Long' },
  { id: 'buzz', label: 'Buzz' },
];
const HAIR_COLORS = ['#0f172a', '#451a03', '#b45309', '#e2e8f0', '#facc15'];
const BOOT_COLORS = ['#facc15', '#22d3ee', '#ef4444', '#f8fafc'];

export const CharacterCreator: React.FC<CharacterCreatorProps> = ({ onComplete }) => {
  const [name, setName] = useState('Leo Kid');
  const [nationality, setNationality] = useState('🇮🇱 Israel');
  const [number, setNumber] = useState(9);
  const [skinTone, setSkinTone] = useState(SKIN_TONES[1]);
  const [hairStyle, setHairStyle] = useState<Player['hairStyle']>('spiky');
  const [hairColor, setHairColor] = useState(HAIR_COLORS[0]);
  const [bootColor, setBootColor] = useState(BOOT_COLORS[0]);

  const previewRef = useRef<HTMLCanvasElement | null>(null);
  const club = getClub('harbor_fc');

  // Live animated anime character preview!
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const userAttrs = createRookieUserAttributes();
    const attrs = userAttrsToBotView(userAttrs);
    const ovr = getUserOverallRating(userAttrs);

    const draw = (now: number) => {
      const canvas = previewRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          // Pitch spotlight backdrop
          const grad = ctx.createRadialGradient(w / 2, h * 0.78, 12, w / 2, h * 0.6, w * 0.65);
          grad.addColorStop(0, 'rgba(56, 189, 248, 0.35)');
          grad.addColorStop(1, 'rgba(15, 23, 42, 0.92)');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);

          // Ground oval shadow
          ctx.fillStyle = 'rgba(2, 6, 23, 0.65)';
          ctx.beginPath();
          ctx.ellipse(w / 2, h * 0.82, 42, 14, 0, 0, Math.PI * 2);
          ctx.fill();

          const elapsed = (now - start) / 1000;
          const mockPlayer: Player = {
            id: 'preview',
            team: 'home',
            role: 'ST',
            personality: 'selfish',
            attrs,
            ovr,
            number: Math.max(1, Math.min(99, number || 9)),
            name: name.trim() || 'Wonderkid',
            isUser: true,
            pos: { x: 0, y: 0 },
            vel: { x: 4.5, y: 0 },
            facing: { x: 1, y: 0 },
            radius: 0.72,
            maxSpeed: 8.5,
            touchSettleTimer: 0,
            tackleTimer: 0,
            tackleDir: { x: 1, y: 0 },
            tackleCooldown: 0,
            recoveryTimer: 0,
            callForPassTimer: 0,
            kickAnimTimer: 0,
            homeAnchor: { x: 0, y: 0 },
            aiDecisionTimer: 0,
            gkReactionTimer: 0,
            gkDiveTimer: 0,
            gkDiveDir: 0,
            aerialMove: 'none',
            aerialTimer: 0,
            aerialDuration: 0.45,
            trick: { active: 'none', timer: 0, duration: 0.4, cooldown: 0, dir: { x: 1, y: 0 } },
            stamina: 100,
            distanceRunM: 0,
            matchGoals: 0,
            matchAssists: 0,
            matchPasses: 0,
            matchShots: 0,
            matchTackles: 0,
            matchSaves: 0,
            matchRating: 6.0,
            stridePhase: elapsed * 7.5,
            skinTone,
            hairColor,
            bootColor,
            hairStyle,
          };

          drawArticulatedAnimePlayer(
            ctx,
            w / 2,
            h * 0.8,
            34,
            mockPlayer,
            2,
            false,
            0,
            now,
            { name: club.name, short: club.short, ...club.kit },
          );
        }
      }
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [name, number, skinTone, hairStyle, hairColor, bootColor, club]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onComplete({
      name: name.trim().slice(0, 18) || 'Wonderkid',
      age: 16,
      nationality: nationality.trim().slice(0, 24) || '🇮🇱 Israel',
      number: Math.max(1, Math.min(99, Math.round(number) || 9)),
      skinTone,
      hairStyle,
      hairColor,
      bootColor,
    });
  };

  return (
    <div className="overlay-backdrop">
      <form className="overlay-card creator-card" onSubmit={handleSubmit}>
        <div className="badge-row">
          <span className="pill-badge">NEW PRODIGY · AGE 16</span>
          <span className="pill-badge subtle">HARBOR FC · DIVISION 4</span>
        </div>
        <h2 className="creator-title">Create Your Player</h2>

        <div className="creator-layout">
          <div className="creator-preview-col">
            <canvas ref={previewRef} width={190} height={210} className="creator-canvas" />
            <div className="creator-preview-meta">
              <strong>
                #{number || 9} {name.trim() || 'Wonderkid'}
              </strong>
              <span>{nationality || 'International'} · Age 16 · 20/200 OVR</span>
            </div>
          </div>

          <div className="creator-fields-col">
            <div className="creator-row-2">
              <label>
                <span>Player Name</span>
                <input
                  type="text"
                  maxLength={18}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                />
              </label>
              <label>
                <span>Shirt #</span>
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={number}
                  onChange={(e) => setNumber(Number(e.target.value))}
                />
              </label>
            </div>

            <label className="creator-nation-label">
              <span>Favorite National Team (Free text or pick a flag)</span>
              <input
                type="text"
                maxLength={24}
                value={nationality}
                onChange={(e) => setNationality(e.target.value)}
                placeholder="e.g. 🇮🇱 Israel, 🇧🇷 Brazil..."
              />
            </label>
            <div className="flag-chips">
              {QUICK_NATIONS.map((nat) => (
                <button
                  key={nat}
                  type="button"
                  className={`flag-chip ${nationality === nat ? 'active' : ''}`}
                  onClick={() => setNationality(nat)}
                >
                  {nat}
                </button>
              ))}
            </div>

            <div className="creator-swatch-group">
              <span>Skin Tone</span>
              <div className="swatch-row">
                {SKIN_TONES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`color-dot-btn ${skinTone === c ? 'active' : ''}`}
                    style={{ backgroundColor: c }}
                    onClick={() => setSkinTone(c)}
                    aria-label="Skin tone"
                  />
                ))}
              </div>
            </div>

            <div className="creator-swatch-group">
              <span>Hairstyle</span>
              <div className="style-chip-row">
                {HAIR_STYLES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    className={`mini-tab ${hairStyle === st.id ? 'active' : ''}`}
                    onClick={() => setHairStyle(st.id)}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="creator-row-2">
              <div className="creator-swatch-group">
                <span>Hair Color</span>
                <div className="swatch-row">
                  {HAIR_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`color-dot-btn ${hairColor === c ? 'active' : ''}`}
                      style={{ backgroundColor: c }}
                      onClick={() => setHairColor(c)}
                      aria-label="Hair color"
                    />
                  ))}
                </div>
              </div>
              <div className="creator-swatch-group">
                <span>Boots</span>
                <div className="swatch-row">
                  {BOOT_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`color-dot-btn ${bootColor === c ? 'active' : ''}`}
                      style={{ backgroundColor: c }}
                      onClick={() => setBootColor(c)}
                      aria-label="Boot color"
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="cta-row">
          <button type="submit" className="primary-btn">
            Sign Senior Contract (Age 16) →
          </button>
        </div>
      </form>
    </div>
  );
};
