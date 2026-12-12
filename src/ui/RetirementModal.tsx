import React from 'react';
import { computeLegacySummary, formatCompactCount } from '../career/careerEngine';
import { getClub } from '../career/clubs';
import { CareerState } from '../career/types';
import { MangaPlayerPortrait } from './MangaPlayerPortrait';

interface RetirementModalProps {
  career: CareerState;
  onStartNewCareer: () => void;
  onKeepPlaying: () => void;
}

export const RetirementModal: React.FC<RetirementModalProps> = ({
  career,
  onStartNewCareer,
  onKeepPlaying,
}) => {
  const legacy = computeLegacySummary(career);

  return (
    <div className="overlay-backdrop manga-intro-backdrop retirement-backdrop">
      <img src="./assets/manga-mvp.jpg" alt="" className="manga-intro-bg" />
      <div className="manga-intro-vignette" />
      <div className="manga-halftone-layer" />
      <div className="manga-speedlines-layer" />

      <div className="mvp-ceremony-shell retirement-shell">
        <div className="mvp-ceremony-portrait">
          <MangaPlayerPortrait
            name={career.profile.name}
            number={career.profile.number}
            nationality={career.profile.nationality}
            skinTone={career.profile.skinTone}
            hairStyle={career.profile.hairStyle}
            hairColor={career.profile.hairColor}
            bootColor={career.profile.bootColor}
            jerseyColor={getClub(career.clubId).kit.primary}
            badgeText={`🏛 HALL OF FAME · ${legacy.grade}`}
          />
        </div>

        <div className="mvp-ceremony-card retirement-card">
          <div className="mvp-ceremony-stamp">🏛 {legacy.grade} · {legacy.gradeTitle}</div>
          <div className="mvp-ceremony-kicker">
            ★ FULL CIRCLE · THE LEGEND OF {career.profile.name.toUpperCase()} ★
          </div>
          <h1 className="mvp-ceremony-headline">
            HALL OF FAME INDUCTEE — {career.season} SEASONS OF GLORY!!
          </h1>

          <div className="retirement-stats-grid">
            <div className="ret-tile gold">
              <span>Peak OVR</span>
              <strong>{legacy.peakOvr}/200</strong>
            </div>
            <div className="ret-tile gold">
              <span>Career Goals</span>
              <strong>⚽ {legacy.totalGoals}</strong>
            </div>
            <div className="ret-tile cyan">
              <span>Matches / MVPs</span>
              <strong>
                {legacy.totalMatches} · ★{legacy.totalMvps}
              </strong>
            </div>
            <div className="ret-tile gold">
              <span>Total Trophies</span>
              <strong>🏆 {legacy.totalTrophies}</strong>
            </div>
            <div className="ret-tile gold">
              <span>Ballon d&rsquo;Ors</span>
              <strong>🌕 {career.ballonDorAwards ?? 0}</strong>
            </div>
            <div className="ret-tile cyan">
              <span>UCL / World Cups</span>
              <strong>
                ⭐{career.championsLeagueTrophies ?? 0} · 🌍{career.worldCupTrophies ?? 0}
              </strong>
            </div>
            <div className="ret-tile">
              <span>Golden Boots</span>
              <strong>👟 {career.goldenBootAwards ?? 0}</strong>
            </div>
            <div className="ret-tile gold">
              <span>Net Worth / Fans</span>
              <strong>
                🪙 {formatCompactCount(legacy.netWorth)} · 🔥 {formatCompactCount(career.followers)}
              </strong>
            </div>
          </div>

          <div className="mvp-ceremony-actions">
            <button type="button" className="manga-cta-btn" onClick={onStartNewCareer}>
              ⚡ START A NEW WONDERKID CAREER!
            </button>
            <button type="button" className="secondary-btn" onClick={onKeepPlaying}>
              ↩ Un-Retire &amp; Play One More Season!
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
