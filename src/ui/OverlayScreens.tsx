import React, { useState } from 'react';
import { MvpAwardReward, PlayerProfile } from '../career/types';
import { getOpponentTierProfile, HALF_LENGTH, HALF_WIDTH, HOME_CLUB } from '../engine/constants';
import { MatchMode, MatchStats, OpponentTier } from '../engine/types';
import { MangaPlayerPortrait } from './MangaPlayerPortrait';

interface TitleScreenProps {
  hasCareerSave: boolean;
  careerLabel: string | null;
  onCareer: () => void;
  canInstallApp?: boolean;
  onInstallApp?: () => void;
  onUpdateApp?: () => void;
  updateStatus?: string | null;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hasCareerSave,
  careerLabel,
  onCareer,
  canInstallApp,
  onInstallApp,
  onUpdateApp,
  updateStatus,
}) => {
  return (
    <div className="title-hero-screen">
      <img src="./assets/hero-title.jpg" alt="" className="title-hero-bg" />
      <div className="title-hero-vignette" />
      <div className="manga-halftone-layer" />

      <div className="title-hero-content">
        <div className="title-hero-badges">
          <span className="pill-badge hot-badge">⚡ 6v6 INDOOR ARENA</span>
          <span className="pill-badge subtle">🔥 4 DIVISIONS</span>
          <span className="pill-badge cyan-badge">★ ANIME CAREER</span>
        </div>

        <div className="hero-logo-lockup">
          <h1 className="hero-logo-main">OFFSIDE RUSH</h1>
          <span className="hero-logo-6v6">6v6</span>
        </div>

        <p className="hero-tagline">
          Wall rebounds · Overhead bicycle kicks · Skill tricks · Climb from Age 16 Rookie to 200 OVR Legend
        </p>

        <div className="hero-cta-panel">
          <div className="hero-cta-info">
            <span className="hero-cta-kicker">
              {hasCareerSave ? '★ ACTIVE CAREER SAVE' : '⚡ START YOUR LEGEND'}
            </span>
            <strong>{hasCareerSave ? 'Ready for Matchday!' : 'From Div 4 Rookie to World GOAT'}</strong>
            <span>
              {hasCareerSave && careerLabel
                ? careerLabel
                : 'Create your striker, live your 200 OVR World Cup farewell dream, then climb from Age 16 in Division 4 to Legend.'}
            </span>
          </div>
          <button type="button" className="primary-btn hero-play-btn" onClick={onCareer}>
            {hasCareerSave ? '⚡ CONTINUE' : '⚡ PLAY NOW'}
          </button>
        </div>

        <div className="hero-utility-row">
          {canInstallApp && onInstallApp && (
            <button type="button" className="secondary-btn compact-btn" onClick={onInstallApp}>
              📲 Install App
            </button>
          )}
          {onUpdateApp && (
            <button type="button" className="ghost-btn compact-btn" onClick={onUpdateApp}>
              ↻ Update Game
            </button>
          )}
          {updateStatus && <span className="hero-update-status">{updateStatus}</span>}
        </div>

        <div className="hero-controls-strip">
          <div className="hero-ctrl-chip">
            <span>🕹</span>
            <div>
              <strong>Move</strong>
              <small>WASD / Stick</small>
            </div>
          </div>
          <div className="hero-ctrl-chip">
            <span>⚡</span>
            <div>
              <strong>Tap Action</strong>
              <small>Pass / Snap Shot</small>
            </div>
          </div>
          <div className="hero-ctrl-chip">
            <span>🔥</span>
            <div>
              <strong>Hold Action</strong>
              <small>Green-Zone Rocket</small>
            </div>
          </div>
          <div className="hero-ctrl-chip">
            <span>🌀</span>
            <div>
              <strong>Tricks</strong>
              <small>2x Dir · Spin · 2x Space</small>
            </div>
          </div>
          <div className="hero-ctrl-chip">
            <span>🤸</span>
            <div>
              <strong>Aerial QTE</strong>
              <small>Header / Bicycle</small>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface FulltimeScreenProps {
  mode: MatchMode;
  opponentTier: OpponentTier;
  stats: MatchStats;
  homeName?: string;
  awayName?: string;
  playerProfile?: PlayerProfile;
  mvpAward?: MvpAwardReward | null;
  careerContinue: () => void;
  careerRewardLine?: string | null;
}

export const FulltimeScreen: React.FC<FulltimeScreenProps> = ({
  mode,
  opponentTier,
  stats,
  homeName,
  awayName,
  playerProfile,
  mvpAward,
  careerContinue,
  careerRewardLine,
}) => {
  const [ftTab, setFtTab] = useState<'summary' | 'players'>('summary');
  const awayProfile = getOpponentTierProfile(opponentTier);
  const resultLabel =
    stats.homeScore > stats.awayScore
      ? 'VICTORY'
      : stats.homeScore < stats.awayScore
        ? 'DEFEAT'
        : 'DRAW';

  const allPlayers = stats.playerStats ?? [];
  const motmRow = allPlayers.reduce<(typeof allPlayers)[number] | null>(
    (best, p) => (!best || p.rating > best.rating ? p : best),
    null,
  );
  const motmId = motmRow?.id;
  const isUserMvp = Boolean(motmRow?.isUser || mvpAward?.won);
  const [showMvpCeremony, setShowMvpCeremony] = useState<boolean>(isUserMvp);
  const homeRows = allPlayers.filter((p) => p.team === 'home');
  const awayRows = allPlayers.filter((p) => p.team === 'away');
  const highlights = stats.highlights ?? [];

  const mvpName = playerProfile?.name ?? motmRow?.name ?? 'YOU';
  const mvpRating = mvpAward?.rating ?? motmRow?.rating ?? stats.userRating;
  const mvpCoins = mvpAward?.coinsBonus ?? 75;
  const mvpFollowers = mvpAward?.followersBonus ?? 180;
  const mvpTp = mvpAward?.tpBonus ?? 2;
  const mvpTrust = mvpAward?.coachTrustBonus ?? 8;

  if (showMvpCeremony && isUserMvp) {
    return (
      <div className="manga-intro-backdrop mvp-ceremony-backdrop">
        <img src="./assets/manga-mvp.jpg" alt="" className="manga-intro-bg" />
        <div className="manga-intro-vignette" />
        <div className="manga-halftone-layer" />
        <div className="manga-speedlines-layer" />

        <div className="mvp-ceremony-shell">
          {playerProfile && (
            <div className="mvp-ceremony-portrait">
              <MangaPlayerPortrait
                name={playerProfile.name}
                number={playerProfile.number}
                nationality={playerProfile.nationality}
                skinTone={playerProfile.skinTone}
                hairStyle={playerProfile.hairStyle}
                hairColor={playerProfile.hairColor}
                bootColor={playerProfile.bootColor}
                badgeText={`★ MAN OF THE MATCH · ${mvpRating.toFixed(1)}`}
              />
            </div>
          )}

          <div className="mvp-ceremony-card">
            <div className="mvp-ceremony-stamp">🏆 MVP AWARD!!</div>

            <div className="mvp-ceremony-kicker">
              ★ MAN OF THE MATCH · {homeName ?? HOME_CLUB.name} {stats.homeScore}–{stats.awayScore}{' '}
              {awayName ?? awayProfile.clubName}
            </div>

            <h1 className="mvp-ceremony-headline">
              <span className="manga-hero-name-highlight">{mvpName.toUpperCase()}</span> WINS MAN
              OF THE MATCH!!
            </h1>

            <div className="mvp-ceremony-perf-strip">
              <span>⭐ Rating <strong>{mvpRating.toFixed(1)}</strong></span>
              <span>⚽ Goals <strong>{stats.userGoals}</strong></span>
              <span>🎯 Assists <strong>{stats.userAssists}</strong></span>
            </div>

            <div className="mvp-rewards-title">★ EXTRA MVP REWARDS UNLOCKED</div>
            <div className="mvp-rewards-grid">
              <div className="mvp-reward-tile reward-coins">
                <span className="mvp-reward-icon">💰</span>
                <div>
                  <strong>+{mvpCoins.toLocaleString()} Coins</strong>
                  <small>MVP Cash Bonus</small>
                </div>
              </div>
              <div className="mvp-reward-tile reward-fans">
                <span className="mvp-reward-icon">📣</span>
                <div>
                  <strong>+{mvpFollowers.toLocaleString()} Followers</strong>
                  <small>Viral MVP Fame Boost</small>
                </div>
              </div>
              <div className="mvp-reward-tile reward-tp">
                <span className="mvp-reward-icon">⚡</span>
                <div>
                  <strong>+{mvpTp} Training Points</strong>
                  <small>Boost Your Abilities!</small>
                </div>
              </div>
              <div className="mvp-reward-tile reward-trust">
                <span className="mvp-reward-icon">🤝</span>
                <div>
                  <strong>+{mvpTrust}% Coach Trust</strong>
                  <small>Lock In Starting Role</small>
                </div>
              </div>
            </div>

            <div className="mvp-ceremony-actions">
              <button
                type="button"
                className="manga-cta-btn"
                onClick={() => setShowMvpCeremony(false)}
              >
                📊 View Full Match Stats &amp; Heat Map →
              </button>
              <button
                type="button"
                className="secondary-btn"
                onClick={careerContinue}
              >
                ⚡ Claim Rewards &amp; Continue Career
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="overlay-backdrop">
      <div className="overlay-card fulltime-card" style={{ maxHeight: '92%', overflowY: 'auto' }}>
        <div className="badge-row">
          <span className="pill-badge">{mode === 'trial' ? 'TRIAL COMPLETE' : 'FULL TIME'}</span>
          <span className="pill-badge subtle">{resultLabel}</span>
          {isUserMvp && <span className="pill-badge mvp-pill">★ MATCH MVP ★</span>}
          {stats.userSubbedOff && <span className="pill-badge subtle">SUBBED OFF</span>}
        </div>

        <div className="final-score">
          <span>{homeName ?? HOME_CLUB.name}</span>
          <strong>
            {stats.homeScore} – {stats.awayScore}
          </strong>
          <span>{awayName ?? awayProfile.clubName}</span>
        </div>

        {isUserMvp && motmRow ? (
          <div className="manga-mvp-banner" onClick={() => setShowMvpCeremony(true)} style={{ cursor: 'pointer' }}>
            <img src="./assets/manga-mvp.jpg" alt="Match MVP" className="manga-mvp-img" />
            <div className="manga-mvp-scrim" />
            <div className="manga-mvp-content">
              <span className="manga-mvp-kicker">★ MAN OF THE MATCH · MVP BONUS EARNED ★</span>
              <strong className="manga-mvp-name">{motmRow.name}</strong>
              <span className="manga-mvp-meta">
                💰 +{mvpCoins.toLocaleString()} Coins · 📣 +{mvpFollowers.toLocaleString()} Fans · ⚡ +{mvpTp} TP · 🤝 +{mvpTrust}% Trust
              </span>
            </div>
          </div>
        ) : motmRow ? (
          <div className="mvp-other-strip">
            ★ Match MVP: <strong>{motmRow.name}</strong> ({motmRow.rating.toFixed(1)} RTG)
          </div>
        ) : null}

        {allPlayers.length > 0 && (
          <div className="league-toggle" style={{ justifyContent: 'center', margin: '8px 0 10px' }}>
            <button
              type="button"
              className={`mini-tab ${ftTab === 'summary' ? 'active' : ''}`}
              onClick={() => setFtTab('summary')}
            >
              Summary &amp; Heat Map
            </button>
            <button
              type="button"
              className={`mini-tab ${ftTab === 'players' ? 'active' : ''}`}
              onClick={() => setFtTab('players')}
            >
              All Players ({allPlayers.length})
            </button>
          </div>
        )}

        {ftTab === 'players' ? (
          <div style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 12 }}>
            {(
              [
                [homeName ?? HOME_CLUB.name, homeRows],
                [awayName ?? awayProfile.clubName, awayRows],
              ] as const
            ).map(([tName, rows]) => (
              <div key={tName} className="highlights-box" style={{ margin: 0, padding: 10 }}>
                <h3 style={{ marginBottom: 6 }}>{tName}</h3>
                <table className="standings-table" style={{ fontSize: '0.75rem' }}>
                  <thead>
                    <tr>
                      <th>Pos</th>
                      <th>Player</th>
                      <th>G</th>
                      <th>A</th>
                      <th>Sh</th>
                      <th>Pas</th>
                      <th>Dist</th>
                      <th>RTG</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={`${r.id}_${i}`} className={r.isUser ? 'user-row' : ''}>
                        <td>{r.role}</td>
                        <td>
                          {r.name}
                          {r.id === motmId && !r.subbedOut ? ' ★' : ''}
                          {r.subbedIn ? ' ↑' : r.subbedOut ? ' ↓' : ''}
                        </td>
                        <td>{r.goals}</td>
                        <td>{r.assists}</td>
                        <td>{r.shots}</td>
                        <td>{r.passes}</td>
                        <td>{r.distanceM}m</td>
                        <td><strong>{r.rating.toFixed(1)}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        ) : (
        <>

        <div className="rating-banner">
          <span>Match Rating</span>
          <strong>{stats.userRating.toFixed(1)}</strong>
        </div>

        <div className="stats-strip">
          <div>
            <span>Goals</span>
            <strong>{stats.userGoals}</strong>
          </div>
          <div>
            <span>Assists</span>
            <strong>{stats.userAssists}</strong>
          </div>
          <div>
            <span>Passes</span>
            <strong>
              {stats.userPassesCompleted}/{stats.userPassesAttempted}
            </strong>
          </div>
          <div>
            <span>Wall Plays</span>
            <strong>{stats.userWallPasses}</strong>
          </div>
          <div>
            <span>Tackles</span>
            <strong>{stats.userTacklesWon}</strong>
          </div>
          <div>
            <span>Distance</span>
            <strong>{Math.round(stats.userDistanceM ?? 0)}m</strong>
          </div>
        </div>

        {/* Heat Zone & Shot Map (Goals vs Misses) */}
        <div className="highlights-box" style={{ textAlign: 'center' }}>
          <h3>Heat Zone &amp; Shot Map</h3>
          {(() => {
            const grid = stats.userHeatGrid ?? [];
            const maxHeat = Math.max(0.01, ...grid);
            const shots = stats.userShotMap ?? [];
            const w = 240;
            const h = 136;
            const cellW = w / 6;
            const cellH = h / 4;
            return (
              <>
                <svg
                  viewBox={`0 0 ${w} ${h}`}
                  style={{
                    width: '100%',
                    maxWidth: 270,
                    borderRadius: 10,
                    background: '#14532d',
                    border: '2px solid rgba(255,255,255,0.28)',
                    display: 'block',
                    margin: '6px auto',
                  }}
                >
                  {/* 6x4 Heat Zone cells */}
                  {grid.map((val, idx) => {
                    const gx = idx % 6;
                    const gy = Math.floor(idx / 6);
                    const ratio = val / maxHeat;
                    if (ratio < 0.06) return null;
                    const fill =
                      ratio > 0.72
                        ? `rgba(239, 68, 68, ${0.28 + ratio * 0.48})`
                        : ratio > 0.38
                          ? `rgba(250, 204, 21, ${0.22 + ratio * 0.42})`
                          : `rgba(56, 189, 248, ${0.15 + ratio * 0.3})`;
                    return (
                      <rect
                        key={idx}
                        x={gx * cellW}
                        y={gy * cellH}
                        width={cellW}
                        height={cellH}
                        fill={fill}
                      />
                    );
                  })}
                  {/* Pitch markings */}
                  <line x1={w / 2} y1={0} x2={w / 2} y2={h} stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" />
                  <circle cx={w / 2} cy={h / 2} r={18} fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" />
                  <rect x={0} y={h * 0.25} width={28} height={h * 0.5} fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" />
                  <rect x={w - 28} y={h * 0.25} width={28} height={h * 0.5} fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" />
                  {/* Shot Map points: Green/Gold circle = Goal, Red X = Missed / Saved */}
                  {shots.map((s, idx) => {
                    const sx = Math.max(6, Math.min(w - 6, ((s.x + HALF_LENGTH) / (HALF_LENGTH * 2)) * w));
                    const sy = Math.max(6, Math.min(h - 6, ((s.y + HALF_WIDTH) / (HALF_WIDTH * 2)) * h));
                    if (s.scored) {
                      return (
                        <circle
                          key={idx}
                          cx={sx}
                          cy={sy}
                          r={5.5}
                          fill="#4ade80"
                          stroke="#facc15"
                          strokeWidth="2"
                        />
                      );
                    }
                    return (
                      <g key={idx} stroke="#f87171" strokeWidth="2.2" strokeLinecap="round">
                        <line x1={sx - 4} y1={sy - 4} x2={sx + 4} y2={sy + 4} />
                        <line x1={sx + 4} y1={sy - 4} x2={sx - 4} y2={sy + 4} />
                      </g>
                    );
                  })}
                </svg>
                <div style={{ fontSize: '0.72rem', color: '#cbd5e1', display: 'flex', justifyContent: 'center', gap: 12 }}>
                  <span><strong style={{ color: '#4ade80' }}>●</strong> Goal</span>
                  <span><strong style={{ color: '#f87171' }}>✕</strong> Miss / Saved</span>
                  <span><strong style={{ color: '#facc15' }}>■</strong> Heat Zone</span>
                </div>
              </>
            );
          })()}
        </div>

        <div className="highlights-box">
          <h3>Key Moments</h3>
          <ul>
            {highlights.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
        </>
        )}

        {careerRewardLine && <div className="career-reward-line">{careerRewardLine}</div>}
        <div className="cta-row">
          <button type="button" className="primary-btn" onClick={careerContinue}>
            Continue Career
          </button>
        </div>
      </div>
    </div>
  );
};
