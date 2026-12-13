import React, { useEffect, useState } from 'react';
import { LastMatchReward, PlayerProfile } from '../career/types';
import { getOpponentTierProfile, HALF_LENGTH, HALF_WIDTH, HOME_CLUB } from '../engine/constants';
import { MatchMode, MatchStats, OpponentTier } from '../engine/types';
import { MangaPlayerPortrait } from './MangaPlayerPortrait';

interface TitleScreenProps {
  hasCareerSave: boolean;
  careerLabel: string | null;
  onCareer: () => void;
  onKickoffRush?: () => void;
  portalFirstPlay?: boolean;
  landscapeLayout?: boolean;
  onImportSave: () => void;
  onOpenSettings: () => void;
  musicMuted: boolean;
  onToggleMusic: () => void;
  canInstallApp?: boolean;
  onInstallApp?: () => void;
  onUpdateApp?: () => void;
  updateStatus?: string | null;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hasCareerSave,
  careerLabel,
  onCareer,
  onKickoffRush,
  portalFirstPlay = false,
  landscapeLayout = false,
  onImportSave,
  onOpenSettings,
  musicMuted,
  onToggleMusic,
  canInstallApp,
  onInstallApp,
  onUpdateApp,
  updateStatus,
}) => {
  return (
    <div className="title-hero-screen">
      <picture className="title-hero-art">
        {!landscapeLayout && <source media="(orientation: portrait)" srcSet="./assets/goal-giant-celebration-mobile.webp" />}
        <img
          src="./assets/goal-giant-celebration.webp"
          alt="A footballer in a number 10 jersey marked Goal Giant celebrating in front of a packed stadium"
          className="title-hero-bg"
          width={1672}
          height={941}
          fetchPriority="high"
        />
      </picture>

      <div className="title-hero-content">
        <div className="title-hero-badges">
          <span className="pill-badge hot-badge">⚡ 6v6 INDOOR ARENA</span>
          <span className="pill-badge subtle">🔥 4 DIVISIONS</span>
          <span className="pill-badge cyan-badge">★ ANIME CAREER</span>
        </div>

        <h1 className="hero-logo-main">
          Goal <span>Giant</span>
        </h1>

        <p className="hero-tagline">
          Wall rebounds · Overhead bicycle kicks · Skill tricks · Climb from Age 16 Rookie to 200 OVR Legend
        </p>

        {portalFirstPlay && onKickoffRush ? (
          <div className="hero-cta-panel kickoff-rush-launch">
            <button type="button" className="manga-cta-btn quick-play-btn" onClick={onKickoffRush}>
              ⚡ PLAY 45-SECOND MATCH
            </button>
            <button type="button" className="secondary-btn compact-btn" onClick={onCareer}>
              {hasCareerSave ? 'Continue Career' : 'Start Career'}
            </button>
          </div>
        ) : <div className="hero-cta-panel">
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
          <button type="button" className="manga-cta-btn hero-play-btn" onClick={onCareer}>
            {hasCareerSave ? '⚡ CONTINUE CAREER!' : '⚡ START YOUR LEGEND!'}
          </button>
        </div>}

        <div className="hero-utility-row">
          {!portalFirstPlay && onKickoffRush && (
            <button type="button" className="secondary-btn compact-btn" onClick={onKickoffRush}>
              ⚡ Kickoff Rush
            </button>
          )}
          <button type="button" className="secondary-btn compact-btn" onClick={onImportSave}>
            Import Save Code
          </button>
          <button type="button" className="ghost-btn compact-btn" onClick={onOpenSettings}>
            Options
          </button>
          <button
            type="button"
            className="ghost-btn compact-btn"
            aria-label="Menu music"
            aria-pressed={!musicMuted}
            onClick={onToggleMusic}
          >
            ♫ Music {musicMuted ? 'Off' : 'On'}
          </button>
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
          {updateStatus && <span className="hero-update-status" role="status">{updateStatus}</span>}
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
              <strong>Header / Bicycle</strong>
              <small>Hold · Release on green</small>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export function KickoffRushResult({ stats, onAgain, onCareer, onExit, hasCareer }: {
  stats: MatchStats;
  onAgain: () => void;
  onCareer: () => void;
  onExit: () => void;
  hasCareer: boolean;
}) {
  const won = stats.homeScore > stats.awayScore;
  const title = won ? 'VICTORY!' : stats.homeScore < stats.awayScore ? 'FULL TIME' : 'DRAW!';
  return (
    <div className="manga-intro-backdrop kickoff-rush-result">
      <img src={won ? './assets/goals/winner.webp' : './assets/goal-giant-celebration.webp'} alt="" className="manga-intro-bg" />
      <div className="manga-intro-vignette" />
      <section className="ft-manga-card kickoff-rush-card" aria-label="45-second match result">
        <h2>{title}</h2>
        <strong className="ft-score-digits">{stats.homeScore}–{stats.awayScore}</strong>
        <p>{stats.userGoals} {stats.userGoals === 1 ? 'goal' : 'goals'} · {stats.userAssists} {stats.userAssists === 1 ? 'assist' : 'assists'}</p>
        <button type="button" className="manga-cta-btn" onClick={onAgain}>PLAY AGAIN</button>
        <div className="cta-row">
          <button type="button" className="secondary-btn" onClick={onCareer}>{hasCareer ? 'Continue Career' : 'Start Career'}</button>
          <button type="button" className="ghost-btn" onClick={onExit}>Title</button>
        </div>
      </section>
    </div>
  );
}

const MVP_SPLASH_MS = 2_000;

interface FulltimeScreenProps {
  mode: MatchMode;
  opponentTier: OpponentTier;
  stats: MatchStats;
  homeName?: string;
  awayName?: string;
  homeJerseyColor?: string;
  playerProfile?: PlayerProfile;
  lastMatchReward?: LastMatchReward | null;
  careerContinue: () => void;
  onOpenReplayAlbum?: () => void;
  careerRewardLine?: string | null;
}

export const FulltimeScreen: React.FC<FulltimeScreenProps> = ({
  mode,
  opponentTier,
  stats,
  homeName,
  awayName,
  homeJerseyColor,
  playerProfile,
  lastMatchReward,
  careerContinue,
  onOpenReplayAlbum,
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
  const isUserMvp = motmRow?.isUser ?? Boolean(lastMatchReward?.mvpAward?.won);
  const milestone = lastMatchReward?.tournamentMilestone ?? null;
  const [showMilestoneCeremony, setShowMilestoneCeremony] = useState<boolean>(Boolean(milestone));
  const [showMvpCeremony, setShowMvpCeremony] = useState<boolean>(isUserMvp);
  const homeRows = allPlayers.filter((p) => p.team === 'home');
  const awayRows = allPlayers.filter((p) => p.team === 'away');
  const highlights = stats.highlights ?? [];

  const milestoneVisible = showMilestoneCeremony && Boolean(milestone);
  const mvpVisible = showMvpCeremony && isUserMvp && !milestoneVisible;

  useEffect(() => {
    if (!mvpVisible) return;
    const timer = window.setTimeout(() => setShowMvpCeremony(false), MVP_SPLASH_MS);
    return () => window.clearTimeout(timer);
  }, [mvpVisible]);

  if (showMilestoneCeremony && milestone) {
    const isWin = milestone.kind === 'won_trophy';
    const themeCls =
      milestone.tournament === 'ucl'
        ? 'milestone-ucl'
        : milestone.tournament === 'intl'
          ? 'milestone-intl'
          : 'milestone-cup';
    return (
      <div className={`manga-intro-backdrop milestone-ceremony-backdrop ${themeCls}`}>
        <img src={milestone.artPath} alt="" className="manga-intro-bg" />
        <div className="manga-intro-vignette" />
        <div className="manga-halftone-layer" />
        <div className="manga-speedlines-layer" />

        <div className="mvp-ceremony-shell milestone-ceremony-shell">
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
                jerseyColor={homeJerseyColor}
                badgeText={isWin ? `${milestone.stamp} · ${stats.userRating.toFixed(1)}` : milestone.stamp}
              />
            </div>
          )}

          <div className={`mvp-ceremony-card milestone-ceremony-card ${themeCls}`}>
            <div className="mvp-ceremony-stamp milestone-stamp">{milestone.stamp}</div>

            <div className="milestone-art-frame">
              <img src={milestone.artPath} alt={milestone.title} className="milestone-art-img" />
              <div className="milestone-art-scrim" />
              <div className="milestone-art-caption">
                <span>
                  {homeName ?? HOME_CLUB.name} {stats.homeScore} – {stats.awayScore}{' '}
                  {awayName ?? awayProfile.clubName}
                </span>
              </div>
            </div>

            <div className="mvp-ceremony-kicker">
              {isWin ? '★ HISTORIC TROPHY LIFT ★' : '🔥 KNOCKOUT MILESTONE UNLOCKED 🔥'}
            </div>

            <h1 className="mvp-ceremony-headline">{milestone.title}</h1>
            <p className="milestone-subline">{milestone.subtitle}</p>

            {lastMatchReward && (
              <div className="mvp-ceremony-perf-strip milestone-payout-strip">
                <span>
                  🪙 <strong>+{lastMatchReward.coinsEarned.toLocaleString()}</strong> Coins
                </span>
                <span>
                  ⚡ <strong>+{lastMatchReward.tpEarned}</strong> TP
                </span>
                <span>
                  🔥 <strong>+{lastMatchReward.followersDelta.toLocaleString()}</strong> Fans
                </span>
                <span>
                  ⚽ <strong>{stats.userGoals}G</strong> · ⭐{' '}
                  <strong>{stats.userRating.toFixed(1)}</strong>
                </span>
              </div>
            )}

            <div className="mvp-ceremony-actions">
              <button
                type="button"
                className="manga-cta-btn"
                onClick={() => setShowMilestoneCeremony(false)}
              >
                {isUserMvp
                  ? '🏆 See MVP →'
                  : '📊 View Full Match Report & Heat Map →'}
              </button>
              <button type="button" className="secondary-btn" onClick={careerContinue}>
                ⚡ Continue Career
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (mvpVisible) {
    return (
      <section className="manga-intro-backdrop mvp-splash">
        <img src="./assets/manga-mvp.jpg" alt="" className="mvp-splash-art" />
        <h1 className="mvp-splash-title" aria-label="MVP, player of the match">MVP</h1>
        <button
          type="button"
          className="mvp-splash-skip"
          aria-label="View match summary"
          onClick={() => setShowMvpCeremony(false)}
        />
      </section>
    );
  }

  const resultStampClass =
    resultLabel === 'VICTORY'
      ? 'stamp-victory'
      : resultLabel === 'DEFEAT'
        ? 'stamp-defeat'
        : 'stamp-draw';
  const fulltimeBg = lastMatchReward?.tournamentMilestone?.artPath
    ? lastMatchReward.tournamentMilestone.artPath
    : lastMatchReward?.isChampionsLeague
      ? './assets/ucl-banner.jpg'
      : lastMatchReward?.isInternational
        ? './assets/intl-callup.jpg'
        : lastMatchReward?.isCup
          ? './assets/cup-banner.jpg'
          : resultLabel === 'VICTORY'
            ? './assets/hero-title.jpg'
            : './assets/career-locker.jpg';

  return (
    <div className="manga-intro-backdrop fulltime-manga-backdrop">
      <img src={fulltimeBg} alt="" className="manga-intro-bg" />
      <div className="manga-intro-vignette" />
      <div className="manga-halftone-layer" />
      <div className="manga-speedlines-layer" />

      <div className="ft-manga-shell">
        {/* Left Column: Live Custom Anime Portrait + Match Rating Plaque */}
        {playerProfile && (
          <div className="ft-manga-portrait-col">
            <div className="ft-portrait-wrap">
              <MangaPlayerPortrait
                name={playerProfile.name}
                number={playerProfile.number}
                nationality={playerProfile.nationality}
                skinTone={playerProfile.skinTone}
                hairStyle={playerProfile.hairStyle}
                hairColor={playerProfile.hairColor}
                bootColor={playerProfile.bootColor}
                jerseyColor={homeJerseyColor}
                badgeText={`${resultLabel} · ${stats.userRating.toFixed(1)} RTG`}
              />
            </div>
            <div className="ft-rating-plaque">
              <span>MATCH RATING</span>
              <strong>{stats.userRating.toFixed(1)}</strong>
              <small>
                {stats.userGoals}G · {stats.userAssists}A · {Math.round(stats.userDistanceM ?? 0)}m
              </small>
            </div>
          </div>
        )}

        {/* Right Column: AAA Manga Broadcast Full-Time Report */}
        <div className="ft-manga-card">
          <div className={`ft-result-stamp ${resultStampClass}`}>
            {resultLabel === 'VICTORY' ? '🏆 VICTORY!!' : resultLabel === 'DEFEAT' ? '💥 DEFEAT' : '⚡ DRAW'}
          </div>

          {/* Scoreboard Banner */}
          <div className="ft-top-meta">
            <span className="ft-kicker">
              {mode === 'trial' ? 'TRIAL COMPLETE' : 'FULL TIME REPORT'}
              {stats.userSubbedOff ? ' · SUBBED OFF' : ''}
            </span>
            {isUserMvp && (
              <button
                type="button"
                className="ft-mvp-reopen-pill"
                aria-label="Replay MVP celebration"
                onClick={() => setShowMvpCeremony(true)}
              >
                🏆 MVP
              </button>
            )}
          </div>

          <div className="ft-scoreboard-strip">
            <span className="ft-club-name">{homeName ?? HOME_CLUB.name}</span>
            <strong className="ft-score-digits">
              {stats.homeScore} – {stats.awayScore}
            </strong>
            <span className="ft-club-name">{awayName ?? awayProfile.clubName}</span>
          </div>

          {!isUserMvp && motmRow && (
            <div className="ft-other-mvp-bar">
              ★ Match MVP: <strong>{motmRow.name}</strong> ({motmRow.rating.toFixed(1)} RTG)
            </div>
          )}

          {/* Tab Switcher */}
          {allPlayers.length > 0 && (
            <div className="ft-tab-row">
              <button
                type="button"
                className={`ft-tab-btn ${ftTab === 'summary' ? 'active' : ''}`}
                onClick={() => setFtTab('summary')}
              >
                📊 Overview &amp; Heat Map
              </button>
              <button
                type="button"
                className={`ft-tab-btn ${ftTab === 'players' ? 'active' : ''}`}
                onClick={() => setFtTab('players')}
              >
                👥 All Players ({allPlayers.length})
              </button>
            </div>
          )}

          {/* Body Content */}
          <div className="ft-scroll-body">
            {ftTab === 'players' ? (
              <div className="ft-players-grid">
                {(
                  [
                    [homeName ?? HOME_CLUB.name, homeRows],
                    [awayName ?? awayProfile.clubName, awayRows],
                  ] as const
                ).map(([tName, rows]) => (
                  <div key={tName} className="ft-box-card">
                    <h4>{tName}</h4>
                    <table className="standings-table" style={{ fontSize: '0.74rem' }}>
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
                            <td>
                              <strong>{r.rating.toFixed(1)}</strong>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            ) : (
              <>
                <div className="ft-overview-split">
                  {/* Left: 6 Manga Stat Tiles + Highlights */}
                  <div className="ft-stats-col">
                    <div className="ft-stat-tiles">
                      <div className="ft-stat-tile">
                        <span>Goals</span>
                        <strong className="accent-gold">{stats.userGoals}</strong>
                      </div>
                      <div className="ft-stat-tile">
                        <span>Assists</span>
                        <strong className="accent-cyan">{stats.userAssists}</strong>
                      </div>
                      <div className="ft-stat-tile">
                        <span>Passes</span>
                        <strong>
                          {stats.userPassesCompleted}/{stats.userPassesAttempted}
                        </strong>
                      </div>
                      <div className="ft-stat-tile">
                        <span>Wall Plays</span>
                        <strong>{stats.userWallPasses}</strong>
                      </div>
                      <div className="ft-stat-tile">
                        <span>Tackles</span>
                        <strong>{stats.userTacklesWon}</strong>
                      </div>
                      <div className="ft-stat-tile">
                        <span>Distance</span>
                        <strong>{Math.round(stats.userDistanceM ?? 0)}m</strong>
                      </div>
                    </div>

                    {highlights.length > 0 && (
                      <div className="ft-highlights-strip">
                        <span className="ft-mini-label">⚡ KEY MOMENTS</span>
                        <ul>
                          {highlights.slice(0, 3).map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Right: Heat Zone & Shot Map */}
                  <div className="ft-heat-col">
                    <span className="ft-mini-label">🔥 HEAT ZONE &amp; SHOT MAP</span>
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
                          <svg viewBox={`0 0 ${w} ${h}`} className="ft-heat-svg">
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
                            <line
                              x1={w / 2}
                              y1={0}
                              x2={w / 2}
                              y2={h}
                              stroke="rgba(255,255,255,0.45)"
                              strokeWidth="1.2"
                            />
                            <circle
                              cx={w / 2}
                              cy={h / 2}
                              r={18}
                              fill="none"
                              stroke="rgba(255,255,255,0.45)"
                              strokeWidth="1.2"
                            />
                            <rect
                              x={0}
                              y={h * 0.25}
                              width={28}
                              height={h * 0.5}
                              fill="none"
                              stroke="rgba(255,255,255,0.45)"
                              strokeWidth="1.2"
                            />
                            <rect
                              x={w - 28}
                              y={h * 0.25}
                              width={28}
                              height={h * 0.5}
                              fill="none"
                              stroke="rgba(255,255,255,0.45)"
                              strokeWidth="1.2"
                            />
                            {shots.map((s, idx) => {
                              const sx = Math.max(
                                6,
                                Math.min(w - 6, ((s.x + HALF_LENGTH) / (HALF_LENGTH * 2)) * w),
                              );
                              const sy = Math.max(
                                6,
                                Math.min(h - 6, ((s.y + HALF_WIDTH) / (HALF_WIDTH * 2)) * h),
                              );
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
                                <g
                                  key={idx}
                                  stroke="#f87171"
                                  strokeWidth="2.2"
                                  strokeLinecap="round"
                                >
                                  <line x1={sx - 4} y1={sy - 4} x2={sx + 4} y2={sy + 4} />
                                  <line x1={sx + 4} y1={sy - 4} x2={sx - 4} y2={sy + 4} />
                                </g>
                              );
                            })}
                          </svg>
                          <div className="ft-heat-legend">
                            <span>
                              <strong style={{ color: '#4ade80' }}>●</strong> Goal
                            </span>
                            <span>
                              <strong style={{ color: '#f87171' }}>✕</strong> Miss / Saved
                            </span>
                            <span>
                              <strong style={{ color: '#facc15' }}>■</strong> Heat Zone
                            </span>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                </div>

                {/* Match rewards */}
                {lastMatchReward ? (
                  <div className="ft-rewards-strip">
                    <div className="mvp-reward-tile reward-coins">
                      <span className="mvp-reward-icon">💰</span>
                      <div>
                        <strong>+{lastMatchReward.coinsEarned.toLocaleString()} Coins</strong>
                        <small>{isUserMvp ? 'Includes MVP Bonus!' : 'Match Wage & Bonus'}</small>
                      </div>
                    </div>
                    <div className="mvp-reward-tile reward-fans">
                      <span className="mvp-reward-icon">📣</span>
                      <div>
                        <strong>+{lastMatchReward.followersDelta.toLocaleString()} Fans</strong>
                        <small>Social Media Growth</small>
                      </div>
                    </div>
                    <div className="mvp-reward-tile reward-tp">
                      <span className="mvp-reward-icon">⚡</span>
                      <div>
                        <strong>+{lastMatchReward.tpEarned} Training Pts</strong>
                        <small>Upgrade Player Skills</small>
                      </div>
                    </div>
                  </div>
                ) : (
                  careerRewardLine && <div className="career-reward-line">{careerRewardLine}</div>
                )}

                {lastMatchReward?.scoutUpdate && (
                  <div className="ft-scout-alert">🔥 {lastMatchReward.scoutUpdate}</div>
                )}
              </>
            )}
          </div>

          {onOpenReplayAlbum && <button type="button" className="secondary-btn compact-btn" onClick={onOpenReplayAlbum}>▶ Replay Album</button>}
          <button type="button" className="manga-cta-btn ft-continue-btn" onClick={careerContinue}>
            ⚡ CONTINUE CAREER →
          </button>
        </div>
      </div>
    </div>
  );
};
