import { FitPanel } from './PanelLayout';
import React, { useState } from 'react';
import { getClub, STARTING_CLUB_ID } from '../career/clubs';
import { DEFAULT_PLAYER_NATIONALITY, WORLD_COUNTRIES } from '../career/countries';
import { PlayerProfile } from '../career/types';
import { Player } from '../engine/types';
import { BootsShowcaseCard, MangaPlayerPortrait } from './MangaPlayerPortrait';

interface CharacterCreatorProps {
  onComplete: (profile: PlayerProfile) => void;
  onMainMenu: () => void;
}

const SKIN_TONES = [
  { hex: '#fde0c8', label: 'Fair' },
  { hex: '#f1c29b', label: 'Light' },
  { hex: '#d69764', label: 'Tan' },
  { hex: '#a5673c', label: 'Brown' },
  { hex: '#764324', label: 'Deep' },
];

const HAIR_STYLES: Array<{ id: Player['hairStyle']; label: string; tag: string }> = [
  { id: 'spiky', label: 'Spiky', tag: '⚡' },
  { id: 'band', label: 'Headband', tag: '🔥' },
  { id: 'swept', label: 'Swept', tag: '💨' },
  { id: 'floppy', label: 'Long', tag: '🌊' },
  { id: 'buzz', label: 'Buzz', tag: '✂' },
];

const HAIR_COLORS = [
  { hex: '#0f172a', label: 'Jet Black' },
  { hex: '#5c2d16', label: 'Dark Brown' },
  { hex: '#c2591a', label: 'Auburn' },
  { hex: '#e2e8f0', label: 'Silver' },
  { hex: '#facc15', label: 'Blonde' },
  { hex: '#ef4444', label: 'Crimson' },
  { hex: '#3b82f6', label: 'Cobalt' },
];

const BOOT_COLORS = [
  { hex: '#facc15', label: 'Gold' },
  { hex: '#22d3ee', label: 'Neon Cyan' },
  { hex: '#ef4444', label: 'Blaze Red' },
  { hex: '#22c55e', label: 'Volt Green' },
  { hex: '#f8fafc', label: 'Pure White' },
];

export const CharacterCreator: React.FC<CharacterCreatorProps> = ({ onComplete, onMainMenu }) => {
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState(false);
  const [nationality, setNationality] = useState(DEFAULT_PLAYER_NATIONALITY);
  const [number, setNumber] = useState(10);
  const [skinTone, setSkinTone] = useState(SKIN_TONES[1].hex);
  const [hairStyle, setHairStyle] = useState<Player['hairStyle']>('spiky');
  const [hairColor, setHairColor] = useState(HAIR_COLORS[0].hex);
  const [bootColor, setBootColor] = useState(BOOT_COLORS[0].hex);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim().slice(0, 18);
    if (!trimmed) {
      setNameError(true);
      return;
    }
    onComplete({
      name: trimmed,
      age: 16,
      nationality,
      number: Math.max(1, Math.min(99, Math.round(number) || 10)),
      skinTone,
      hairStyle,
      hairColor,
      bootColor,
    });
  };

  return (
    <div className="creator-manga-screen">
      <img src="./assets/creator-manga-bg.jpg" alt="" className="creator-stage-bg" />
      <div className="creator-stage-vignette" />
      <div className="manga-halftone-layer" />

      <FitPanel><form className="creator-manga-shell" onSubmit={handleSubmit}>
        {/* Left Full-Height Column: Living Anime Striker Portrait */}
        <div className="creator-showcase-col">
          <MangaPlayerPortrait
            name={name}
            number={number}
            nationality={nationality}
            skinTone={skinTone}
            hairStyle={hairStyle}
            hairColor={hairColor}
            bootColor={bootColor}
            jerseyColor={getClub(STARTING_CLUB_ID).kit.primary}
          />
        </div>

        {/* Right Console Column: Header + Top-Right Boots Card + Zero-Scroll Controls */}
        <div className="creator-controls-col">
          <div className="creator-top-bar">
            <div className="creator-title-group">
              <h1 className="creator-manga-title">CREATE PLAYER</h1>
              <button type="button" className="creator-menu-btn" onClick={onMainMenu}>← Main Menu</button>
            </div>

            {/* Live-recoloring Signature Boots card tucked neatly in the top-right corner! */}
            <BootsShowcaseCard bootColor={bootColor} />
          </div>

          <div className="creator-identity-row">
            <label className="manga-field">
              <span>PLAYER NAME {nameError ? '— REQUIRED!' : '*'}</span>
              <input
                type="text"
                maxLength={18}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (nameError && e.target.value.trim()) setNameError(false);
                }}
                placeholder="Type your name..."
                className={`manga-input ${nameError ? 'input-error' : ''}`}
                autoFocus={typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches}
              />
            </label>

            <label className="manga-field">
              <span>SHIRT #</span>
              <input
                type="number"
                min={1}
                max={99}
                value={number}
                onChange={(e) => setNumber(Number(e.target.value))}
                className="manga-input"
              />
            </label>

            <label className="manga-field">
              <span>COUNTRY</span>
              <select
                value={nationality}
                onChange={(e) => setNationality(e.target.value)}
                className="manga-select"
              >
                {WORLD_COUNTRIES.map((country) => (
                  <option key={country} value={country}>
                    {country}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="manga-section-block">
            <span className="manga-block-label">HAIRSTYLE</span>
            <div className="manga-style-row">
              {HAIR_STYLES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  className={`manga-style-btn ${hairStyle === st.id ? 'active' : ''}`}
                  onClick={() => setHairStyle(st.id)}
                >
                  <span>{st.tag}</span> {st.label}
                </button>
              ))}
            </div>
          </div>

          <div className="creator-palettes-row">
            <div className="palette-card">
              <span className="manga-block-label">SKIN TONE</span>
              <div className="swatch-row">
                {SKIN_TONES.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    title={c.label}
                    className={`manga-dot-btn ${skinTone === c.hex ? 'active' : ''}`}
                    style={{ backgroundColor: c.hex }}
                    onClick={() => setSkinTone(c.hex)}
                    aria-label={c.label}
                  />
                ))}
              </div>
            </div>

            <div className="palette-card">
              <span className="manga-block-label">HAIR COLOR</span>
              <div className="swatch-row">
                {HAIR_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    title={c.label}
                    className={`manga-dot-btn ${hairColor === c.hex ? 'active' : ''}`}
                    style={{ backgroundColor: c.hex }}
                    onClick={() => setHairColor(c.hex)}
                    aria-label={c.label}
                  />
                ))}
              </div>
            </div>

            <div className="palette-card">
              <span className="manga-block-label">BOOTS COLOR</span>
              <div className="swatch-row">
                {BOOT_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    title={c.label}
                    className={`manga-dot-btn ${bootColor === c.hex ? 'active' : ''}`}
                    style={{ backgroundColor: c.hex }}
                    onClick={() => setBootColor(c.hex)}
                    aria-label={c.label}
                  />
                ))}
              </div>
            </div>
          </div>

          <button type="submit" className="primary-btn creator-launch-btn">
            ⚡ START MY CAREER →
          </button>
        </div>
      </form></FitPanel>
    </div>
  );
};
