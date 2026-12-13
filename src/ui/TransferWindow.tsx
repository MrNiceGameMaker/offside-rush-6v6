import React, { useState } from 'react';
import { formatCompactCount } from '../career/careerEngine';
import { getClub, LEAGUE_NAMES } from '../career/clubs';
import { CareerState } from '../career/types';
import { getAgeAttributeCap, getUserOverallRating } from '../engine/attributes';
import { MangaPlayerPortrait } from './MangaPlayerPortrait';

interface TransferWindowProps {
  career: CareerState;
  onChooseOffer: (offerId: string) => void;
}

export const TransferWindow: React.FC<TransferWindowProps> = ({ career, onChooseOffer }) => {
  const [step, setStep] = useState<'recap' | 'offers'>('recap');
  const [hoveredOfferKit, setHoveredOfferKit] = useState<string | null>(null);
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
    <div className="manga-intro-backdrop transfer-manga-backdrop">
      <img src="./assets/career-locker.jpg" alt="" className="manga-intro-bg" />
      <div className="manga-intro-vignette" />
      <div className="manga-halftone-layer" />
      <div className="manga-speedlines-layer" />

      <div className="ft-manga-shell transfer-manga-shell">
        {/* Left Showcase: Live Recolored Anime Striker Portrait */}
        <div className="ft-manga-portrait-col">
          <div className="ft-portrait-wrap">
            <MangaPlayerPortrait
              name={career.profile.name}
              number={career.profile.number}
              nationality={career.profile.nationality}
              skinTone={career.profile.skinTone}
              hairStyle={career.profile.hairStyle}
              hairColor={career.profile.hairColor}
              bootColor={career.profile.bootColor}
              jerseyColor={hoveredOfferKit ?? currentClub.kit.primary}
              badgeText={`AGE ${career.profile.age} → ${nextAge} · ${userOvr} OVR`}
            />
          </div>
          <div className="ft-rating-plaque">
            <span>SEASON {career.season} AVG</span>
            <strong>{avgRating}</strong>
            <small>
              ⚽ {s.goals}G · 🎯 {s.assists}A · ★ {s.mvpAwards ?? 0} MVPs
            </small>
          </div>
        </div>

        {/* Right Showcase: End-of-Season Trophy Gala & Club Contract Offers */}
        <div className="ft-manga-card transfer-manga-card">
          <div className="ft-result-stamp stamp-victory">
            {step === 'recap' ? `🏆 SEASON ${career.season} WRAP` : '✍ CONTRACT OFFERS'}
          </div>

          <div className="ft-tab-row">
            <button
              type="button"
              className={`ft-tab-btn ${step === 'recap' ? 'active' : ''}`}
              onClick={() => setStep('recap')}
            >
              1. 🏆 Season {career.season} Gala Recap
            </button>
            <button
              type="button"
              className={`ft-tab-btn ${step === 'offers' ? 'active' : ''}`}
              onClick={() => setStep('offers')}
            >
              2. ✍ Club Contract Offers ({offers.length})
            </button>
          </div>

          <div className="ft-scroll-body">
            {step === 'recap' ? (
              <div className="season-recap-panel">
                <span className="eyebrow">
                  SEASON {career.season} COMPLETE · END-OF-SEASON REPORT
                </span>
                <h2 className="aaa-poster-title" style={{ margin: '2px 0 8px' }}>
                  {career.profile.name} (#{career.profile.number}) · {currentClub.name}
                </h2>

                {summary && (
                  <div className="season-summary-banner aaa-season-standing-box">
                    <div>
                      <strong>{currentClub.name}</strong> finished{' '}
                      <strong style={{ color: '#fde047' }}>
                        #{summary.userClubFinalPos} in {LEAGUE_NAMES[career.leagueId].name}
                      </strong>
                      {clubStanding
                        ? ` (${clubStanding.won}W-${clubStanding.drawn}D-${clubStanding.lost}L · ${clubStanding.points} pts)`
                        : ''}
                      {summary.userWonTopLeague ? ' — 🏆 WORLD DIVISION 1 CHAMPIONS!!' : ''}
                      {summary.userClubPromoted ? ' — 🚀 PROMOTED!' : ''}
                      {summary.userClubRelegated ? ' — ⬇ Relegated' : ''}
                    </div>
                  </div>
                )}

                {summary?.awards &&
                  (summary.awards.wonGoldenBoot ||
                    summary.awards.wonPlayerOfSeason ||
                    summary.awards.wonBallonDor) && (
                    <div className="season-awards-gala-strip">
                      <div className="awards-gala-head">
                        <span>🏅 SEASON {career.season} INDIVIDUAL AWARDS</span>
                        <small>
                          +🪙 {formatCompactCount(summary.awards.awardsCoinsBonus)} · +
                          {summary.awards.awardsTpBonus} TP · +
                          {formatCompactCount(summary.awards.awardsFollowersBonus)} Fans
                        </small>
                      </div>
                      <div className="awards-pills-row">
                        {summary.awards.wonBallonDor && (
                          <span className="award-trophy-pill ballon-dor">
                            🌕 WORLD BALLON D&rsquo;OR!!
                          </span>
                        )}
                        {summary.awards.wonGoldenBoot && (
                          <span className="award-trophy-pill">
                            👟 GOLDEN BOOT ({summary.awards.goldenBootGoals}G)
                          </span>
                        )}
                        {summary.awards.wonPlayerOfSeason && (
                          <span className="award-trophy-pill cyan">⭐ PLAYER OF THE SEASON</span>
                        )}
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
                  <div className="recap-stat-box highlight-cyan">
                    <span>Current OVR</span>
                    <strong>{userOvr}/200</strong>
                  </div>
                </div>

                <div className="age-up-banner">
                  <span>🎂</span>
                  <div style={{ textAlign: 'left' }}>
                    <strong>
                      Season {career.season + 1} Evolution: Age {career.profile.age} → {nextAge}
                    </strong>
                    <div style={{ fontSize: '0.8rem', color: '#cbd5e1' }}>
                      {nextCap > currentCap
                        ? `🔥 STAT CAP UNLOCKED: ${currentCap}/20 → ${nextCap}/20 per attribute!`
                        : `Age ${nextAge} Stat Cap: ${nextCap}/20 per attribute (raises every 2 years).`}
                    </div>
                  </div>
                </div>

                {summary && (
                  <div className="promo-releg-line">
                    <span>
                      🚀 Promoted:{' '}
                      {summary.promotions
                        .map(
                          (p) => `${getClub(p.clubId).name} (${LEAGUE_NAMES[p.toLeague].shortName})`,
                        )
                        .join(' · ')}
                    </span>
                    <span>
                      ⬇ Relegated:{' '}
                      {summary.relegations
                        .map(
                          (r) => `${getClub(r.clubId).name} (${LEAGUE_NAMES[r.toLeague].shortName})`,
                        )
                        .join(' · ')}
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  className="manga-cta-btn ft-continue-btn"
                  style={{ marginTop: 10 }}
                  onClick={() => setStep('offers')}
                >
                  ✍ OPEN TRANSFER OFFERS ({offers.length}) →
                </button>
              </div>
            ) : (
              <div style={{ textAlign: 'left' }}>
                <span className="eyebrow">
                  SEASON {career.season + 1} · CONTRACT NEGOTIATIONS (AGE {nextAge})
                </span>
                <h2 className="aaa-poster-title" style={{ margin: '2px 0 10px' }}>
                  CHOOSE YOUR CLUB FOR SEASON {career.season + 1}
                </h2>

                <p className="sponsor-locked">⚡ Check the role as well as the pay. Starters play from kick-off. Subs usually join at half-time.</p>
                <div className="offers-grid aaa-offers-grid">
                  {offers.map((offer) => {
                    const club = getClub(offer.clubId);
                    const clubAvg = Math.round(club.teamBudget / 6);
                    const startsAsSub =
                      offer.squadRole === 'sub' || (!offer.isStayOption && userOvr < clubAvg - 12);
                    return (
                      <div
                        key={offer.id}
                        className={`offer-card aaa-offer-dossier ${offer.isStayOption ? 'stay-offer' : 'external-offer'}`}
                        onMouseEnter={() => setHoveredOfferKit(club.kit.primary)}
                        onMouseLeave={() => setHoveredOfferKit(null)}
                      >
                        <div className="offer-head">
                          <span
                            className="aaa-club-crest mini"
                            style={{ backgroundColor: club.kit.primary }}
                          >
                            {club.short}
                          </span>
                          <div>
                            <strong>{club.name}</strong>
                            <div className="offer-meta">
                              {LEAGUE_NAMES[offer.leagueId].name} · {club.styleLabel} · PWR{' '}
                              {club.teamBudget}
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
                          <strong title={offer.fameWageBonus ? `Includes +${offer.fameWageBonus} coins per match from fame` : undefined}>
                            🪙 {offer.wage} / match
                          </strong>
                        </div>

                        <p className="offer-reason">
                          {startsAsSub && !offer.isStayOption
                            ? `Step up to ${LEAGUE_NAMES[offer.leagueId].name} (Avg ${clubAvg} OVR vs your ${userOvr} OVR). Start on the bench as a 2nd-half Impact Sub — earn 70% Trust to claim a starting spot!`
                            : offer.reason}
                        </p>

                        <button
                          type="button"
                          data-sfx="cash"
                          className={
                            offer.isStayOption
                              ? 'secondary-btn compact-btn'
                              : 'manga-cta-btn aaa-sign-offer-btn'
                          }
                          onClick={() => onChooseOffer(offer.id)}
                        >
                          {offer.isStayOption
                            ? `🤝 STAY AT ${club.name.toUpperCase()}`
                            : `✍ SIGN FOR ${club.name.toUpperCase()}!`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
