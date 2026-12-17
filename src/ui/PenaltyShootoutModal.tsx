import { FitPanel } from './PanelLayout';
import { SpaceKey } from './KeyboardDemo';
import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface PenaltyShootoutResult {
  homePens: number;
  awayPens: number;
  userWon: boolean;
}

interface PenaltyShootoutModalProps {
  homeName: string;
  awayName: string;
  homeScore: number;
  awayScore: number;
  userFinishing: number;
  opponentTier: number;
  tournamentLabel: string;
  onComplete: (result: PenaltyShootoutResult) => void;
}

type TargetCorner = 'tl' | 'tr' | 'mid' | 'bl' | 'br';
type DiveSide = 'left' | 'center' | 'right';
type Phase = 'pick_corner' | 'aim_bar' | 'kick_result' | 'defend_dive' | 'defend_result' | 'done';

const CORNER_TO_SIDE: Record<TargetCorner, DiveSide> = {
  tl: 'left',
  bl: 'left',
  mid: 'center',
  tr: 'right',
  br: 'right',
};

const CORNER_POS: Record<TargetCorner, { x: number; y: number; label: string }> = {
  tl: { x: 18, y: 24, label: '↖ Top-L' },
  tr: { x: 82, y: 24, label: '↗ Top-R' },
  mid: { x: 50, y: 42, label: '🎯 Mid' },
  bl: { x: 18, y: 74, label: '↙ Low-L' },
  br: { x: 82, y: 74, label: '↘ Low-R' },
};

function isShootoutDecided(homeKicks: boolean[], awayKicks: boolean[]): boolean {
  const hGoals = homeKicks.filter(Boolean).length;
  const aGoals = awayKicks.filter(Boolean).length;
  const hTaken = homeKicks.length;
  const aTaken = awayKicks.length;

  if (hTaken <= 5 && aTaken <= 5) {
    const hLeft = 5 - hTaken;
    const aLeft = 5 - aTaken;
    if (hGoals > aGoals + aLeft) return true;
    if (aGoals > hGoals + hLeft) return true;
    return hTaken === 5 && aTaken === 5 && hGoals !== aGoals;
  }
  // Sudden death: decided only after both teams took the same number of kicks
  return hTaken === aTaken && hGoals !== aGoals;
}

export const PenaltyShootoutModal: React.FC<PenaltyShootoutModalProps> = ({
  homeName,
  awayName,
  homeScore,
  awayScore,
  userFinishing,
  opponentTier,
  tournamentLabel,
  onComplete,
}) => {
  const [phase, setPhase] = useState<Phase>('pick_corner');
  const [homeKicks, setHomeKicks] = useState<boolean[]>([]);
  const [awayKicks, setAwayKicks] = useState<boolean[]>([]);
  const [selectedCorner, setSelectedCorner] = useState<TargetCorner>('tr');
  const [cursor, setCursor] = useState<number>(50);
  const cursorRef = useRef<number>(50);
  const dirRef = useRef<1 | -1>(1);
  const [gkDive, setGkDive] = useState<DiveSide>('center');
  const [ballTarget, setBallTarget] = useState<TargetCorner | null>(null);
  const [bannerText, setBannerText] = useState<string>('Choose a corner to aim your penalty!');

  // Sweet-spot half-width scales with user's Finishing (1..20)
  const greenHalfWidth = Math.min(24, 12 + userFinishing * 0.58);
  const goldHalfWidth = Math.min(9, 4 + userFinishing * 0.25);

  // Oscillate timing needle during 'aim_bar'
  useEffect(() => {
    if (phase !== 'aim_bar') return;
    let raf = 0;
    let last = performance.now();
    const speed = 115 + opponentTier * 14; // % per second
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let next = cursorRef.current + dirRef.current * speed * dt;
      if (next >= 98) {
        next = 98;
        dirRef.current = -1;
      } else if (next <= 2) {
        next = 2;
        dirRef.current = 1;
      }
      cursorRef.current = next;
      setCursor(next);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase, opponentTier]);

  const handleStrike = useCallback(() => {
    if (phase !== 'aim_bar') return;
    const dist = Math.abs(cursorRef.current - 50);
    const isGold = dist <= goldHalfWidth;
    const isGreen = dist <= greenHalfWidth;
    const sides: DiveSide[] = ['left', 'center', 'right'];
    const oppGkDive = sides[Math.floor(Math.random() * 3)];
    const userSide = CORNER_TO_SIDE[selectedCorner];
    const gkGuessedRight = oppGkDive === userSide;

    let scored = false;
    let msg = '';
    if (isGold) {
      // Gold top-bins strike beats almost every dive!
      scored = !gkGuessedRight || Math.random() > 0.18;
      msg = scored ? '⚡ UNSTOPPABLE TOP-BINS ROCKET!!' : '😱 MIRACLE FINGERTIP SAVE!!';
    } else if (isGreen) {
      const saveChance = gkGuessedRight ? 0.42 + opponentTier * 0.06 : 0.06;
      scored = Math.random() > saveChance;
      msg = scored ? '⚽ CLINICAL PENALTY GOAL!!' : '🧤 KEEPER READ IT & SAVED!!';
    } else {
      scored = Math.random() < 0.14;
      msg = scored ? '😅 SCRAPES IN OFF THE POST!!' : '💥 BLAZED OVER THE CROSSBAR!!';
    }

    setGkDive(oppGkDive);
    setBallTarget(selectedCorner);
    setBannerText(msg);

    setHomeKicks([...homeKicks, scored]);
    setPhase('kick_result');
  }, [phase, goldHalfWidth, greenHalfWidth, selectedCorner, opponentTier, homeKicks]);

  // Stop the result timer while the orientation prompt hides the shootout.
  useEffect(() => {
    if (phase !== 'kick_result' && phase !== 'defend_result') return;
    const timer = window.setTimeout(() => {
      if (isShootoutDecided(homeKicks, awayKicks)) {
        setPhase('done');
        return;
      }
      setBallTarget(null);
      setGkDive('center');
      if (phase === 'kick_result') {
        setBannerText(`Defend! Pick where your GK dives against ${awayName}!`);
        setPhase('defend_dive');
      } else {
        setBannerText('Your turn! Pick your target corner!');
        setPhase('pick_corner');
      }
    }, 1050);
    return () => window.clearTimeout(timer);
  }, [phase, homeKicks, awayKicks, awayName]);

  // Support pressing Spacebar to shoot during aim_bar
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && phase === 'aim_bar') {
        e.preventDefault();
        handleStrike();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, handleStrike]);

  const handleChooseCorner = (c: TargetCorner) => {
    if (phase !== 'pick_corner') return;
    setSelectedCorner(c);
    cursorRef.current = 12;
    dirRef.current = 1;
    setCursor(12);
    setBannerText('STOP THE BAR IN THE GREEN OR GOLD ZONE!');
    setPhase('aim_bar');
  };

  const handleDefendDive = (dive: DiveSide) => {
    if (phase !== 'defend_dive') return;
    const corners: TargetCorner[] = ['tl', 'tr', 'mid', 'bl', 'br'];
    const oppCorner = corners[Math.floor(Math.random() * corners.length)];
    const oppSide = CORNER_TO_SIDE[oppCorner];
    const guessedRight = dive === oppSide;
    const missChance = Math.max(0.08, 0.22 - opponentTier * 0.025);
    const saveChance = guessedRight ? Math.max(0.45, 0.72 - opponentTier * 0.05) : 0;
    const scored = Math.random() > missChance + saveChance;

    setGkDive(dive);
    setBallTarget(oppCorner);
    setBannerText(
      scored
        ? `⚽ ${awayName} bury their spot-kick.`
        : guessedRight
          ? '🧤 MASSIVE PENALTY SAVE BY YOUR KEEPER!!'
          : `💥 ${awayName} MISSES WIDE!!`,
    );

    setAwayKicks([...awayKicks, scored]);
    setPhase('defend_result');
  };

  const homePens = homeKicks.filter(Boolean).length;
  const awayPens = awayKicks.filter(Boolean).length;
  const userWon = homePens > awayPens;
  const slotsCount = Math.max(5, homeKicks.length, awayKicks.length);

  return (
    <div className="overlay-backdrop manga-intro-backdrop shootout-backdrop">
      <img src="./assets/hero-title.jpg" alt="" className="manga-intro-bg" />
      <div className="manga-intro-vignette" />
      <div className="manga-halftone-layer" />

      <FitPanel><div className="shootout-shell">
        <div className="shootout-header">
          <span className="aaa-comic-tag hot">⚽ {tournamentLabel.toUpperCase()} · PENALTY SHOOTOUT!!</span>
          <div className="shootout-scoreboard">
            <div className="so-team">
              <strong>{homeName}</strong>
              <div className="so-dots">
                {Array.from({ length: slotsCount }, (_, i) => (
                  <span
                    key={i}
                    className={`so-dot ${i < homeKicks.length ? (homeKicks[i] ? 'scored' : 'missed') : ''}`}
                  />
                ))}
              </div>
            </div>
            <div className="so-score-box">
              <small>
                FT {homeScore}–{awayScore}
              </small>
              <strong>
                {homePens} – {awayPens}
              </strong>
            </div>
            <div className="so-team right">
              <strong>{awayName}</strong>
              <div className="so-dots">
                {Array.from({ length: slotsCount }, (_, i) => (
                  <span
                    key={i}
                    className={`so-dot ${i < awayKicks.length ? (awayKicks[i] ? 'scored' : 'missed') : ''}`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Visual Manga Goal Frame */}
        <div className="shootout-goal-stage">
          <div className="shootout-goal-frame">
            <div className="shootout-net-pattern" />

            {/* Animated Keeper Silhouette */}
            <div className={`shootout-gk dive-${gkDive}`}>🧤</div>

            {/* Ball Target Indicator */}
            {ballTarget && (
              <div
                className="shootout-ball-hit"
                style={{
                  left: `${CORNER_POS[ballTarget].x}%`,
                  top: `${CORNER_POS[ballTarget].y}%`,
                }}
              >
                ⚽
              </div>
            )}

            {/* 5 Interactive Target Corners */}
            {phase === 'pick_corner' &&
              (Object.keys(CORNER_POS) as TargetCorner[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  className="shootout-target-btn"
                  style={{ left: `${CORNER_POS[key].x}%`, top: `${CORNER_POS[key].y}%` }}
                  onClick={() => handleChooseCorner(key)}
                >
                  {CORNER_POS[key].label}
                </button>
              ))}
          </div>
        </div>

        {/* Status Banner */}
        <div className={`shootout-banner ${phase === 'done' ? (userWon ? 'win' : 'lose') : ''}`}>
          {phase === 'done'
            ? userWon
              ? `🏆 ${homeName.toUpperCase()} WIN ${homePens}–${awayPens} ON PENALTIES!!`
              : `💔 ${awayName.toUpperCase()} WIN ${awayPens}–${homePens} ON PENALTIES`
            : bannerText}
        </div>

        {/* Action Bar: Aim Timing Bar | GK Dive Picker | Finish CTA */}
        <div className="shootout-controls">
          {phase === 'aim_bar' && (
            <div className="shootout-aim-wrap">
              <div className="shootout-meter-track">
                <div
                  className="shootout-meter-green"
                  style={{
                    left: `${50 - greenHalfWidth}%`,
                    width: `${greenHalfWidth * 2}%`,
                  }}
                />
                <div
                  className="shootout-meter-gold"
                  style={{
                    left: `${50 - goldHalfWidth}%`,
                    width: `${goldHalfWidth * 2}%`,
                  }}
                />
                <div className="shootout-meter-needle" style={{ left: `${cursor}%` }} />
              </div>
              <button type="button" className="manga-cta-btn" onClick={handleStrike}>
                ⚡ SHOOT NOW! <SpaceKey />
              </button>
            </div>
          )}

          {phase === 'defend_dive' && (
            <div className="shootout-dive-row">
              <button
                type="button"
                className="manga-cta-btn"
                onClick={() => handleDefendDive('left')}
              >
                ⬅ DIVE LEFT
              </button>
              <button
                type="button"
                className="manga-cta-btn"
                onClick={() => handleDefendDive('center')}
              >
                🧤 STAY CENTER
              </button>
              <button
                type="button"
                className="manga-cta-btn"
                onClick={() => handleDefendDive('right')}
              >
                ➡ DIVE RIGHT
              </button>
            </div>
          )}

          {phase === 'done' && (
            <button
              type="button"
              className="manga-cta-btn"
              onClick={() => onComplete({ homePens, awayPens, userWon })}
            >
              {userWon ? '🏆 CLAIM SHOOTOUT VICTORY →' : '📊 CONTINUE TO FULLTIME REPORT →'}
            </button>
          )}
        </div>
      </div></FitPanel>
    </div>
  );
};
