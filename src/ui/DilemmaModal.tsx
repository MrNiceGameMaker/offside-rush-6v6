import { FitPanel } from './PanelLayout';
import React from 'react';
import { getClub } from '../career/clubs';
import { MANGA_DILEMMAS } from '../career/dilemmas';
import { CareerState } from '../career/types';
import { MangaPlayerPortrait } from './MangaPlayerPortrait';

interface DilemmaModalProps {
  career: CareerState;
  onChoose: (choiceId: string) => void;
}

export const DilemmaModal: React.FC<DilemmaModalProps> = ({ career, onChoose }) => {
  if (!career.activeDilemmaId) return null;
  const dilemma = MANGA_DILEMMAS.find((d) => d.id === career.activeDilemmaId);
  if (!dilemma) return null;

  return (
    <div className="overlay-backdrop manga-intro-backdrop dilemma-backdrop">
      <img src="./assets/menu-social.jpg" alt="" className="manga-intro-bg" />
      <div className="manga-intro-vignette" />
      <div className="manga-halftone-layer" />
      <div className="manga-speedlines-layer" />

      <FitPanel><div className="dilemma-manga-shell">
        <div className="dilemma-portrait-col">
          <MangaPlayerPortrait
            name={career.profile.name}
            number={career.profile.number}
            nationality={career.profile.nationality}
            skinTone={career.profile.skinTone}
            hairStyle={career.profile.hairStyle}
            hairColor={career.profile.hairColor}
            bootColor={career.profile.bootColor}
            jerseyColor={getClub(career.clubId).kit.primary}
            badgeText="⚡ CAREER CHOICE"
          />
        </div>

        <div className="dilemma-card">
          <div className="dilemma-stamp">⚡ DECISION TIME!</div>
          <span className="aaa-comic-tag hot">{dilemma.kicker}</span>
          <h2 className="dilemma-title">
            {dilemma.icon} {dilemma.title}
          </h2>
          <p className="dilemma-story">{dilemma.story}</p>

          <div className="dilemma-choices-grid">
            {dilemma.choices.map((ch) => (
              <button
                key={ch.id}
                type="button"
                className="dilemma-choice-btn"
                onClick={() => onChoose(ch.id)}
              >
                <strong>{ch.label}</strong>
                <span>{ch.detail}</span>
              </button>
            ))}
          </div>
        </div>
      </div></FitPanel>
    </div>
  );
};
