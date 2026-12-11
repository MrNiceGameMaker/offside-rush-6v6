import React, { useState } from 'react';
import { getClub, LEAGUE_NAMES } from '../career/clubs';
import { CareerState } from '../career/types';
import { getAgeAttributeCap, getUserOverallRating } from '../engine/attributes';

interface TransferWindowProps {
  career: CareerState;
  onChooseOffer: (offerId: string) => void;
}

export const TransferWindow: React.FC<TransferWindowProps> = ({ career, onChooseOffer }) => {
  const [step, setStep] = useState<'recap' | 'offers'>('recap');
  const summary = career.lastSeasonSummary;
  const offers = career.pendingTransfers ?? [];
  const currentClub = getClub(career.clubId);
  const userOvr = getUserOverallRating(career.attributes);
  const nextAge = career.profile.age + 1;
  const currentCap = getAgeAttributeCap(career.profile.age);
  const nextCap = getAgeAttributeCap(nextAge);

  const s = career.seasonStats;
  const avgRating = s.appearances > 0 ? (s.ratingSum / s.appearances).toFixed(1) : '6.0';
  const clubStanding = career.leagues[career.leagueId].standings.find(
    (r) => r.clubId === career.clubId,
  );

  return (
    <div className="overlay-backdrop">
      <div className="overlay-card transfer-card" style={{ maxWidth: 820 }}>
        <div className="transfer-step-tabs">
          <button
            type="button"
            className={`mini-tab ${step === 'recap' ? 'active' : ''}`}
            onClick={() => setStep('recap')}
          >
            1. 🏆 Season {career.season} Recap
          </button>
          <button
            type="button"
            className={`mini-tab ${step === 'offers' ? 'active' : ''}`}
            onClick={() => setStep('offers')}
          >
            2. ✍ Transfer Offers ({offers.length})
          </button>
        </div>

        {step === 'recap' ? (
          <div className="season-recap-panel">
            <span className="eyebrow">SEASON {career.season} COMPLETE · END-OF-SEASON REPORT</span>
            <h2 style={{ margin: '4px 0 10px' }}>
              {career.profile.name} (#{career.profile.number}) · {currentClub.name}
            </h2>

            {summary && (
              <div className="season-summary-banner">
                <div style={{ fontSize: '1rem' }}>
                  <strong>{currentClub.name}</strong> finished{' '}
                  <strong style={{ color: '#fde047' }}>
                    #{summary.userClubFinalPos} in {LEAGUE_NAMES[career.leagueId].name}
                  </strong>
                  {clubStanding
                    ? ` (${clubStanding.won}W-${clubStanding.drawn}D-${clubStanding.lost}L · ${clubStanding.points} pts)`
                    : ''}
                  {summary.userWonTopLeague ? ' — 🏆 DIVISION 1 CHAMPIONS!!' : ''}
                  {summary.userClubPromoted ? ' — 🚀 PROMOTED!' : ''}
                  {summary.userClubRelegated ? ' — ⬇ Relegated' : ''}
                </div>
              </div>
            )}

            <div className="recap-stats-grid">
              <div className="recap-stat-box">
                <span>Matches</span>
                <strong>{s.appearances}</strong>
              </div>
              <div className="recap-stat-box highlight-gold">
                <span>Goals</span>
                <strong>⚽ {s.goals}</strong>
              </div>
              <div className="recap-stat-box">
                <span>Assists</span>
                <strong>🎯 {s.assists}</strong>
              </div>
              <div className="recap-stat-box highlight-cyan">
                <span>Avg Rating</span>
                <strong>{avgRating}</strong>
              </div>
              <div className="recap-stat-box highlight-gold">
                <span>Match MVPs</span>
                <strong>★ {s.mvpAwards ?? 0}</strong>
              </div>
              <div className="recap-stat-box">
                <span>Best Match</span>
                <strong>{(s.bestRating ?? Number(avgRating)).toFixed(1)}</strong>
              </div>
              <div className="recap-stat-box">
                <span>Hat-Tricks</span>
                <strong>🔥 {s.hatTricks ?? 0}</strong>
              </div>
              <div className="recap-stat-box">
                <span>Current OVR</span>
                <strong>{userOvr}/200</strong>
              </div>
            </div>

            <div className="age-up-banner">
              <span>🎂</span>
              <div>
                <strong>
                  Season {career.season + 1} Progression: Age {career.profile.age} → {nextAge}
                </strong>
                <div style={{ fontSize: '0.8rem', color: '#cbd5e1' }}>
                  {nextCap > currentCap
                    ? `Stat Cap UNLOCKED: ${currentCap}/20 → ${nextCap}/20 per attribute!`
                    : `Age ${nextAge} Stat Cap: ${nextCap}/20 per attribute (raises every 2 years).`}
                </div>
              </div>
            </div>

            {summary && (
              <div className="promo-releg-line" style={{ marginBottom: 14 }}>
                <span>
                  🚀 Promoted:{' '}
                  {summary.promotions
                    .map((p) => `${getClub(p.clubId).name} (${LEAGUE_NAMES[p.toLeague].shortName})`)
                    .join(' · ')}
                </span>
                <span>
                  ⬇ Relegated:{' '}
                  {summary.relegations
                    .map((r) => `${getClub(r.clubId).name} (${LEAGUE_NAMES[r.toLeague].shortName})`)
                    .join(' · ')}
                </span>
              </div>
            )}

            <button
              type="button"
              className="primary-btn"
              style={{ width: '100%' }}
              onClick={() => setStep('offers')}
            >
              ✍ Continue to Transfer Window ({offers.length} Offers) →
            </button>
          </div>
        ) : (
          <>
            <span className="eyebrow">SEASON {career.season + 1} · TRANSFER WINDOW (AGE {nextAge})</span>
            <h2>Choose Your Next Club</h2>

            <div className="offers-grid">
              {offers.map((offer) => {
                const club = getClub(offer.clubId);
                const clubAvg = Math.round(club.teamBudget / 6);
                const startsAsSub =
                  offer.squadRole === 'sub' || (!offer.isStayOption && userOvr < clubAvg - 12);
                return (
                  <div
                    key={offer.id}
                    className={`offer-card ${offer.isStayOption ? 'stay-offer' : 'external-offer'}`}
                  >
                    <div className="offer-head">
                      <span className="club-swatch" style={{ backgroundColor: club.kit.primary }} />
                      <div>
                        <strong>{club.name}</strong>
                        <div className="offer-meta">
                          {LEAGUE_NAMES[offer.leagueId].name} · {club.styleLabel} · Squad {club.teamBudget} (Avg {clubAvg} OVR)
                        </div>
                      </div>
                    </div>
                    <div className="offer-details">
                      <span>
                        Role:{' '}
                        <strong style={{ color: startsAsSub ? '#fb923c' : '#4ade80' }}>
                          {startsAsSub ? 'Impact Sub (2nd Half)' : offer.roleTitle}
                        </strong>
                      </span>
                      <strong>{offer.wage} Coins / match</strong>
                    </div>
                    <p className="offer-reason">
                      {startsAsSub && !offer.isStayOption
                        ? `Step up to ${LEAGUE_NAMES[offer.leagueId].name} (Avg ${clubAvg} OVR vs your ${userOvr} OVR). You start on the bench as a 2nd-half Impact Sub — earn 70+ Coach Trust to claim a starting spot!`
                        : offer.reason}
                    </p>
                    <button
                      type="button"
                      className={offer.isStayOption ? 'secondary-btn' : 'primary-btn'}
                      onClick={() => onChooseOffer(offer.id)}
                    >
                      {offer.isStayOption ? `Stay at ${club.name}` : `Sign for ${club.name}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
