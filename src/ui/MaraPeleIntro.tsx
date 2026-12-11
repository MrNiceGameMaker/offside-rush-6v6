import React, { useEffect, useState } from 'react';
import { PlayerProfile } from '../career/types';
import { MatchStats } from '../engine/types';

function buildDreamSteps(playerName: string) {
  const upper = playerName.toUpperCase();
  return [
    {
      score: '1 – 0',
      minute: "11'",
      headline: `${upper} OPENS THE WORLD FINAL!!`,
      sub: '200/200 OVR · Laser into the top corner!',
    },
    {
      score: '2 – 0',
      minute: "24'",
      headline: `ANOTHER MASTERPIECE BY ${upper}!`,
      sub: 'Zidane Roulette past two defenders!',
    },
    {
      score: '3 – 0',
      minute: "39'",
      headline: 'FIRST-HALF HAT-TRICK!!',
      sub: 'Overhead bicycle kick off the arena boards!',
    },
    {
      score: '4 – 0',
      minute: "58'",
      headline: `UNSTOPPABLE! FOUR FOR ${upper}!`,
      sub: 'Fake shot sends the keeper flying!',
    },
    {
      score: '5 – 0',
      minute: "73'",
      headline: 'FIVE GOALS IN YOUR FAREWELL FINAL!',
      sub: 'The entire stadium is chanting your name!',
    },
    {
      score: '6 – 0',
      minute: "89'",
      headline: `6–0!! ALL SIX BY ${upper}!!`,
      sub: '30 SECONDS LEFT — STEP IN AND LIFT THE CUP!',
    },
  ];
}

interface MaraPeleMontageProps {
  profile: PlayerProfile;
  onStartFinale: () => void;
}

export const MaraPeleMontage: React.FC<MaraPeleMontageProps> = ({ profile, onStartFinale }) => {
  const [stepIdx, setStepIdx] = useState(0);
  const steps = buildDreamSteps(profile.name);

  useEffect(() => {
    if (stepIdx >= steps.length - 1) return;
    const t = window.setTimeout(() => {
      setStepIdx((prev) => Math.min(steps.length - 1, prev + 1));
    }, 820);
    return () => window.clearTimeout(t);
  }, [stepIdx, steps.length]);

  const current = steps[stepIdx];
  const isFinalStep = stepIdx === steps.length - 1;

  return (
    <div className="overlay-backdrop montage-backdrop">
      <div className="overlay-card montage-card">
        <div className="badge-row">
          <span className="pill-badge hot-badge">⚡ THE DREAM · AGE 34 FAREWELL</span>
          <span className="pill-badge subtle">
            {profile.name.toUpperCase()} #{profile.number} · 200/200 OVR
          </span>
        </div>

        <div className="montage-scoreboard">
          <div className="montage-team">
            <span className="club-swatch" style={{ backgroundColor: '#facc15' }} />
            <strong>LEGENDS XI</strong>
          </div>
          <div className="montage-score-box">
            <span className="montage-min">{current.minute}</span>
            <strong className="montage-score">{current.score}</strong>
          </div>
          <div className="montage-team">
            <span className="club-swatch" style={{ backgroundColor: '#1e293b' }} />
            <strong>WORLD RIVALS</strong>
          </div>
        </div>

        <div className="montage-headline-box" key={stepIdx}>
          <div className="montage-headline">{current.headline}</div>
          <div className="montage-sub">{current.sub}</div>
        </div>

        <div className="montage-dots">
          {steps.map((_, i) => (
            <span key={i} className={`montage-dot ${i <= stepIdx ? 'active' : ''}`} />
          ))}
        </div>

        <div className="cta-row">
          <button type="button" className="primary-btn" onClick={onStartFinale}>
            {isFinalStep
              ? `⚡ Play Final 30 Seconds as ${profile.name} (200 OVR)!`
              : 'Skip to Final 30s →'}
          </button>
        </div>
      </div>
    </div>
  );
};

interface MaraPelePressScreenProps {
  profile: PlayerProfile;
  stats: MatchStats;
  onContinue: () => void;
}

export const MaraPelePressScreen: React.FC<MaraPelePressScreenProps> = ({
  profile,
  stats,
  onContinue,
}) => {
  const totalGoals = 6 + stats.userGoals;
  return (
    <div className="overlay-backdrop">
      <div className="overlay-card press-card">
        <div className="press-masthead">
          <span>SPECIAL EDITION · WORLD FOOTBALL DAILY</span>
          <span>THE ULTIMATE DREAM · AGE 34</span>
        </div>

        <h1 className="press-giant-headline">
          &ldquo;{profile.name.toUpperCase()} — THE GREATEST EVER RETIRES!&rdquo;
        </h1>
        <p className="press-lead">
          <strong>
            {profile.name} (#{profile.number} · {profile.nationality} · 200/200 OVR)
          </strong>{' '}
          lifts the World Indoor Cup in a breathtaking{' '}
          <strong>
            {stats.homeScore}–{stats.awayScore}
          </strong>{' '}
          farewell, finishing with <strong>{totalGoals} goals</strong> in his final match!
        </p>

        <div className="press-grid">
          <div className="press-clip">
            <div className="press-outlet">ARENA SPORTS NETWORK</div>
            <strong>&ldquo;20 in Pace, 20 in Finishing, 20 in Everything — Pure Perfection.&rdquo;</strong>
            <p>
              Fans wept in the stands as {profile.name} lifted the trophy for the very last time.
            </p>
          </div>
          <div className="press-clip">
            <div className="press-outlet">GLOBAL FOOTY WIRE</div>
            <strong>&ldquo;Will Football Ever See Another 200 OVR Legend Like {profile.name}?&rdquo;</strong>
            <p>Statues are already being built across {profile.nationality}.</p>
          </div>
          <div className="press-clip">
            <div className="press-outlet">ALARM CLOCK RINGING... ⏰</div>
            <strong>&ldquo;Wait... Was That a Dream of Your Future?&rdquo;</strong>
            <p>You open your eyes — you are 16 years old, and your senior debut is TODAY.</p>
          </div>
        </div>

        <div className="cta-row">
          <button type="button" className="primary-btn" onClick={onContinue}>
            ⏰ Wake Up — 18 Years Earlier (Age 16) →
          </button>
        </div>
      </div>
    </div>
  );
};

interface DebutNewspaperScreenProps {
  profile: PlayerProfile;
  clubName: string;
  onStartDebut: () => void;
}

export const DebutNewspaperScreen: React.FC<DebutNewspaperScreenProps> = ({
  profile,
  clubName,
  onStartDebut,
}) => {
  return (
    <div className="overlay-backdrop">
      <div className="overlay-card press-card">
        <div className="press-masthead">
          <span>18 YEARS EARLIER · LOCAL SPORTS GAZETTE</span>
          <span>DIVISION 4 KICKOFF</span>
        </div>

        <div className="press-faded-banner">
          <span className="eyebrow">REALITY CHECK · AGE 16</span>
          <h3>PARENTS&rsquo; HOUSE · OLD BICYCLE · 20 / 200 OVR</h3>
        </div>

        <div className="wonderkid-callout-box">
          <span className="eyebrow">PAGE 12 · TINY LOCAL BRIEF</span>
          <h2>
            &ldquo;16-year-old wonderkid {profile.name} ({profile.nationality}) promoted to{' '}
            {clubName}&apos;s senior squad — let&apos;s hope he&apos;s not another flop.&rdquo;
          </h2>
          <p className="career-muted">
            Turn your 200 OVR farewell dream into reality! Starting at <strong>20 / 200 OVR</strong> ·
            Shirt <strong>#{profile.number}</strong> · Play Round 1 to earn your first{' '}
            <strong>+5 Training Points</strong>!
          </p>
        </div>

        <div className="cta-row">
          <button type="button" className="primary-btn" onClick={onStartDebut}>
            ⚡ Play Senior Debut (Round 1)
          </button>
        </div>
      </div>
    </div>
  );
};
