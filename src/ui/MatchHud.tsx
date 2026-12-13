import React from 'react';
import { coachGoalReached, type CoachGoal, type CoachGoalStats } from '../career/coachGoals';
import { getOpponentTierProfile, HOME_CLUB } from '../engine/constants';
import { CoachState, ControlState, MatchMode, MatchPhase, OpponentTier } from '../engine/types';

import { ClubShield, MatchButton, Striker, StrikerPanel } from './MatchStatus';
import './match.css';

export interface HudSnapshot extends CoachGoalStats {
  coach?: CoachState;
  striker: Striker;
  mode: MatchMode;
  opponentTier: OpponentTier;
  phase: MatchPhase;
  phaseTimer: number;
  half: 1 | 2;
  clockSec: number;
  addedTimeSec: number;
  homeScore: number;
  awayScore: number;
  actionLabel: ControlState['actionLabel'];
  isShooting: boolean;
  shotPower: number;
  userStamina: number;
  lastScorerName: string | null;
  lastScorerTeam: 'home' | 'away' | null;
  lastGoalByUser?: boolean;
  lastGoalKind?:
    | 'normal'
    | 'power'
    | 'header'
    | 'bicycle'
    | 'hattrick'
    | 'clutch_winner'
    | 'clutch_equalizer';
  lastGoalCount?: number;
  venueName?: string;
  subBannerText?: string | null;
  userSubbedOff?: boolean;
  homeShort?: string;
  homeColor?: string;
  awayShort?: string;
  awayColor?: string;
}

interface MatchHudProps {
  hud: HudSnapshot;
  muted: boolean;
  replaying: boolean;
  paused?: boolean;
  isFullscreen?: boolean;
  showTouchControls: boolean;
  coachGoal?: CoachGoal;
  onToggleMute: () => void;
  onSkipReplay: () => void;
  onTogglePause?: () => void;
  onToggleFullscreen?: () => void;
  onExitTraining?: () => void;
  onOpenSettings?: () => void;
  opponentPlan?: { label: string; advice: string };
  rivalName?: string;
  benchSpeed?: 1 | 3;
  onToggleBenchSpeed?: () => void;
  onSkipToFulltime?: () => void;
}

function formatClock(sec: number): string {
  const s = Math.ceil(Math.max(0, sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export const MatchHud: React.FC<MatchHudProps> = ({
  hud,
  muted,
  replaying,
  paused = false,
  isFullscreen = false,
  showTouchControls,
  coachGoal,
  onToggleMute,
  onSkipReplay,
  onTogglePause,
  onToggleFullscreen,
  onExitTraining,
  onOpenSettings,
  opponentPlan,
  rivalName,
  benchSpeed = 3,
  onToggleBenchSpeed,
  onSkipToFulltime,
}) => {
  const awayClub = getOpponentTierProfile(hud.opponentTier);
  const homeShort = hud.homeShort ?? HOME_CLUB.short;
  const homeColor = hud.homeColor ?? HOME_CLUB.primary;
  const awayShort = hud.awayShort ?? awayClub.clubShort;
  const awayColor = hud.awayColor ?? awayClub.primary;
  const awayGoal = hud.lastScorerTeam === 'away';
  const activity = onExitTraining ? 'Training' : 'Match';

  return (
    <div className="hud-layer">
      <div className={showTouchControls ? 'hud-top touch' : 'hud-top'}>
        {hud.coach?.mode === 'practice' ? (
          <div className="dojo-score">⚡ Trick Lab <b>{hud.coach.medals.length}/5</b></div>
        ) : <div className="scoreboard">
          <div className="direction-tag" title="Attack Direction">
            {hud.half === 1 ? 'ATTACK  ❯❯' : '❮❮  ATTACK'}
          </div>
          <div className="team-pill home" style={{ '--team': homeColor } as React.CSSProperties}>
            <ClubShield color={homeColor} />
            <span>{homeShort}</span>
            <strong>{hud.homeScore}</strong>
          </div>
          <div className="clock-pill">
            <span
              className="half-tag"
              style={hud.addedTimeSec > 0 ? { color: '#facc15', fontWeight: 900 } : undefined}
            >
              {hud.addedTimeSec > 0
                ? '+ET'
                : hud.mode === 'trial'
                  ? 'TRIAL'
                  : hud.half === 1
                    ? '1ST'
                    : '2ND'}
            </span>
            <span
              className="clock-time"
              style={hud.addedTimeSec > 0 ? { color: '#fde047' } : undefined}
            >
              {hud.addedTimeSec > 0
                ? `+${formatClock(hud.addedTimeSec)}`
                : formatClock(hud.clockSec)}
            </span>
          </div>
          <div className="team-pill away" style={{ '--team': awayColor } as React.CSSProperties}>
            <strong>{hud.awayScore}</strong>
            <span>{awayShort}</span>
            <ClubShield color={awayColor} away />
          </div>
        </div>}

        {!hud.userSubbedOff && !replaying && (
          <StrikerPanel striker={hud.striker} stamina={hud.userStamina} rating={hud.userRating}
            shooting={hud.isShooting} />
        )}

        <div className="hud-actions">
          <MatchButton label={muted ? 'Unmute Sound' : 'Mute Sound'} icon={muted ? 'muted' : 'sound'} onClick={onToggleMute} />
          {onToggleFullscreen && (
            <MatchButton label={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen & Landscape'}
              icon={isFullscreen ? 'collapse' : 'expand'} onClick={onToggleFullscreen} />
          )}
          {onTogglePause && (
            <MatchButton label={`${paused ? 'Resume' : 'Pause'} ${activity}`}
              icon={paused ? 'play' : 'pause'} onClick={onTogglePause} />
          )}
        </div>
      </div>

      {coachGoal && !paused && !replaying && hud.phase !== 'fulltime' && (
        <aside className="live-coach-bonus" aria-label={coachGoal.title}>
          <strong className="live-coach-bonus-title">
            {coachGoal.title}
            {coachGoalReached(coachGoal, hud) && <span aria-label="Complete"> ✓</span>}
          </strong>
          <ul>
            {coachGoal.targets.map((target, index) => {
              const reached = hud[target.metric] >= target.amount;
              const progress = Math.min(hud[target.metric], target.amount);
              const displayProgress = target.metric === 'userRating'
                ? (Math.floor(progress * 10) / 10).toFixed(1) : progress;
              return (
                <li key={target.metric} className={reached ? 'complete' : undefined}>
                  {index > 0 && <span className="coach-bonus-or"> or </span>}
                  {target.label} <b>{displayProgress}/{target.amount}{reached && ' ✓'}</b>
                </li>
              );
            })}
          </ul>
        </aside>
      )}

      {paused && hud.phase !== 'fulltime' && (
        <div className="manga-intro-backdrop" style={{ zIndex: 45, pointerEvents: 'auto', background: 'rgba(5, 8, 20, 0.84)' }}>
          <div className="manga-halftone-layer" />
          <div className="manga-speedlines-layer" />
          <div className="ft-manga-card aaa-pause-card">
            {onExitTraining ? (
              <span className="eyebrow">TRAINING PAUSED</span>
            ) : (
              <>
                <div className="ft-result-stamp stamp-draw">⏸ TIMEOUT</div>
                <span className="eyebrow">TACTICAL PAUSE · MATCH SAVED</span>
                <div className="ft-scoreboard-strip" style={{ margin: '4px 0' }}>
                  <span className="ft-club-name">{homeShort}</span>
                  <strong className="ft-score-digits">
                    {hud.homeScore} – {hud.awayScore}
                  </strong>
                  <span className="ft-club-name">{awayShort}</span>
                </div>
                <p className="career-muted" style={{ margin: '0 0 8px', textAlign: 'center' }}>
                  {hud.addedTimeSec > 0
                    ? `🔥 STOPPAGE TIME +${formatClock(hud.addedTimeSec)}`
                    : `${hud.half === 1 ? '1st Half' : '2nd Half'} · ${formatClock(hud.clockSec)} remaining`}
                </p>
              </>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button type="button" className="manga-cta-btn" style={{ width: '100%' }} onClick={onTogglePause}>
                ▶ RESUME {activity.toUpperCase()}! ⚡
              </button>
              {onExitTraining && (
                <button type="button" className="secondary-btn" onClick={onExitTraining}>
                  Exit to menu
                </button>
              )}
              <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                {onOpenSettings && <button type="button" className="secondary-btn compact-btn" onClick={onOpenSettings}>Options</button>}
                <button type="button" className="secondary-btn compact-btn" onClick={onToggleMute}>
                  {muted ? '🔇 Unmute SFX' : '🔊 Sound ON'}
                </button>
                {onToggleFullscreen && (
                  <button
                    type="button"
                    className="secondary-btn compact-btn"
                    onClick={onToggleFullscreen}
                  >
                    {isFullscreen ? 'Exit Fullscreen' : '⛶ Fullscreen'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {hud.subBannerText && hud.phase === 'playing' && (
        <div
          style={{
            position: 'absolute',
            top: 56,
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '6px 14px',
            borderRadius: 999,
            background: 'rgba(8, 12, 22, 0.9)',
            border: '2px solid #38bdf8',
            color: '#fef08a',
            fontWeight: 800,
            fontSize: '0.82rem',
            zIndex: 24,
            pointerEvents: 'none',
          }}
        >
          {hud.subBannerText}
        </div>
      )}

      {hud.phase === 'countdown' && (
        <div className="countdown-overlay">
          {rivalName && <strong className="countdown-rival">Rival Match · {rivalName} #9</strong>}
          {opponentPlan && <span className="countdown-tactic">{opponentPlan.label} · {opponentPlan.advice}</span>}
          {hud.venueName && <div className="match-venue">{hud.venueName}</div>}
          <div className="countdown-number" key={Math.ceil(hud.phaseTimer)}>{Math.max(1, Math.ceil(hud.phaseTimer))}</div>
          <div className="countdown-attack-banner">
            {hud.half === 1
              ? 'YOU ATTACK RIGHT  ▶▶'
              : '◀◀  YOU ATTACK LEFT'}
          </div>
          <div className="countdown-sub">
            <span className="marker-you">▼</span> You
            <span className="marker-team">▼</span> Teammates
          </div>
        </div>
      )}

      {replaying && !paused && (
        <div className="goal-replay-hud">
          <span className="goal-replay-badge" role="status">Instant Replay · Slow Motion</span>
          <button
            type="button"
            className="hud-icon-btn"
            onClick={onSkipReplay}
          >
            Skip Replay
          </button>
        </div>
      )}

      {!replaying && hud.phase === 'goal_scored' &&
        (hud.lastGoalByUser ? (
          (() => {
            const kind = hud.lastGoalKind ?? 'normal';
            const goalNum = hud.lastGoalCount ?? 1;
            const isMegaHaul = goalNum >= 4;
            const artSrc =
              kind === 'clutch_winner' || kind === 'clutch_equalizer' || kind === 'hattrick' || goalNum >= 4
                ? './assets/manga-hattrick.jpg'
                : kind === 'bicycle'
                  ? './assets/manga-bicycle.jpg'
                  : './assets/manga-goal.jpg';
            const headline =
              kind === 'clutch_winner'
                ? 'LAST-SECOND WINNER!!'
                : kind === 'clutch_equalizer'
                  ? 'CLUTCH EQUALIZER!!'
                  : kind === 'hattrick'
                    ? 'HAT-TRICK!!'
                    : kind === 'bicycle'
                      ? 'OVERHEAD MIRACLE!!'
                      : kind === 'header'
                        ? 'BULLET HEADER!!'
                        : isMegaHaul
                          ? `GOAL #${goalNum}!!`
                          : kind === 'power'
                            ? 'BOOM!!'
                            : 'GOOOAL!!';
            const countTag = goalNum >= 2 ? `GOAL #${goalNum} · ` : '';
            const subline =
              kind === 'clutch_winner'
                ? `⚡ BUZZER-BEATER VICTORY GOAL!! (${countTag}${hud.lastScorerName ?? 'YOU'})`
                : kind === 'clutch_equalizer'
                  ? `🔥 DRAMATIC FINAL-SECONDS EQUALIZER!! (${countTag}${hud.lastScorerName ?? 'YOU'})`
                  : kind === 'hattrick'
                    ? `🔥 3 GOALS — HAT-TRICK HERO!! · ${hud.lastScorerName ?? 'YOU'}`
                    : kind === 'bicycle'
                      ? `⚡ ${countTag}ACROBATIC BICYCLE SCREAMER!! · ${hud.lastScorerName ?? 'YOU'}`
                      : kind === 'header'
                        ? `💥 ${countTag}DOMINANT AERIAL FINISH!! · ${hud.lastScorerName ?? 'YOU'}`
                        : isMegaHaul
                          ? `🔥 ${goalNum} GOALS IN ONE MATCH — LIVING LEGEND!! · ${hud.lastScorerName ?? 'YOU'}`
                          : kind === 'power'
                            ? `🔥 ${countTag}GREEN-ZONE ROCKET!! · ${hud.lastScorerName ?? 'YOU'}`
                            : `⚽ ${countTag}${hud.lastScorerName ?? 'YOU'} FINDS THE NET!!`;
            return (
              <div className={`manga-goal-splash kind-${kind}`}>
                <div className="manga-panel-frame">
                  <img src={artSrc} alt={headline} className="manga-panel-img" />
                  <div className="manga-panel-scrim" />
                  <div className="manga-panel-caption">
                    <div className="manga-shout">{headline}</div>
                    <div className="manga-sub">{subline}</div>
                  </div>
                </div>
              </div>
            );
          })()
        ) : (
          <div className="match-call goal-banner" role="status">
            <div className="match-call-title">GOAL!</div>
            <div className="match-call-sub">
              <ClubShield color={awayGoal ? awayColor : homeColor} away={awayGoal} />
              {awayGoal ? awayShort : homeShort} · {hud.lastScorerName ?? 'Goal scored'}
            </div>
          </div>
        ))}

      {hud.phase === 'halftime' && (
        <div className="match-call" role="status">
          <div className="match-call-title">HALF TIME</div>
          <div className="match-call-sub">
            <ClubShield color={homeColor} />
            {homeShort} {hud.homeScore} – {hud.awayScore} {awayShort}
            <ClubShield color={awayColor} away />
          </div>
        </div>
      )}

      {hud.userSubbedOff && hud.phase !== 'fulltime' && (
        <div className="bench-spectate-bar">
          <div className="bench-spectate-title">🪑 SUBBED OFF — WATCHING FROM THE BENCH</div>
          <div className="bench-spectate-actions">
            {onToggleBenchSpeed && (
              <button type="button" className="bench-btn speed-btn" onClick={onToggleBenchSpeed}>
                {benchSpeed === 3 ? '⏩ 3x Speed (Tap for 1x)' : '▶ 1x Speed (Tap for 3x)'}
              </button>
            )}
            {onSkipToFulltime && (
              <button type="button" className="bench-btn skip-btn" onClick={onSkipToFulltime}>
                ⏭ Skip to Full Time
              </button>
            )}
          </div>
        </div>
      )}

      {!replaying && !showTouchControls && hud.phase === 'playing' && !hud.userSubbedOff && (
        <div className={`desktop-action-pill ${hud.isShooting ? 'shooting' : ''}`}>
          <span className="keycap">SPACE</span>
          <span className="action-text">{hud.isShooting ? 'Release' : hud.actionLabel}</span>
        </div>
      )}
    </div>
  );
};
