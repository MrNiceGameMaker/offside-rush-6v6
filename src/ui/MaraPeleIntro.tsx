import React, { useEffect, useState } from 'react';
import { PlayerProfile } from '../career/types';
import { MatchStats } from '../engine/types';

const MONTAGE_STEPS = [
  { score: '1 – 0', minute: "11'", headline: 'MARAPELE OPENS THE FINAL!', sub: '200/200 OVR · Laser into the top corner!' },
  { score: '2 – 0', minute: "24'", headline: 'ANOTHER ONE BY MARAPELE!', sub: 'Zidane Roulette past two defenders!' },
  { score: '3 – 0', minute: "39'", headline: 'FIRST-HALF HAT-TRICK!!', sub: 'Overhead bicycle kick off the boards!' },
  { score: '4 – 0', minute: "58'", headline: 'UNSTOPPABLE! FOUR FOR THE GOAT!', sub: 'Fake shot sends the keeper flying!' },
  { score: '5 – 0', minute: "73'", headline: 'FIVE GOALS IN HIS FAREWELL CUP!', sub: 'The entire stadium is on its feet!' },
  { score: '6 – 0', minute: "89'", headline: '6–0!! ALL SIX BY MARAPELE!!', sub: '30 SECONDS LEFT — STEP IN AND LIFT THE CUP!' },
];

interface MaraPeleMontageProps {
  onStartFinale: () => void;
}

export const MaraPeleMontage: React.FC<MaraPeleMontageProps> = ({ onStartFinale }) => {
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    if (stepIdx >= MONTAGE_STEPS.length - 1) return;
    const t = window.setTimeout(() => {
      setStepIdx((prev) => Math.min(MONTAGE_STEPS.length - 1, prev + 1));
    }, 820);
    return () => window.clearTimeout(t);
  }, [stepIdx]);

  const current = MONTAGE_STEPS[stepIdx];
  const isFinalStep = stepIdx === MONTAGE_STEPS.length - 1;

  return (
    <div className="overlay-backdrop montage-backdrop">
      <div className="overlay-card montage-card">
        <div className="badge-row">
          <span className="pill-badge">CUP FINAL · FAST-FORWARD HIGHLIGHTS</span>
          <span className="pill-badge subtle">MARAPELE #10 · 200/200 OVR</span>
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
          {MONTAGE_STEPS.map((_, i) => (
            <span key={i} className={`montage-dot ${i <= stepIdx ? 'active' : ''}`} />
          ))}
        </div>

        <div className="cta-row">
          <button type="button" className="primary-btn" onClick={onStartFinale}>
            {isFinalStep ? 'Play Final 30 Seconds as MaraPele!' : 'Skip to Final 30s →'}
          </button>
        </div>
      </div>
    </div>
  );
};

interface MaraPelePressScreenProps {
  stats: MatchStats;
  onContinue: () => void;
}

export const MaraPelePressScreen: React.FC<MaraPelePressScreenProps> = ({ stats, onContinue }) => {
  const totalMaraGoals = 6 + stats.userGoals;
  return (
    <div className="overlay-backdrop">
      <div className="overlay-card press-card">
        <div className="press-masthead">
          <span>SPECIAL EDITION · WORLD FOOTBALL DAILY</span>
          <span>THE END OF AN ERA</span>
        </div>

        <h1 className="press-giant-headline">
          &ldquo;THE GREATEST EVER RETIRES!&rdquo;
        </h1>
        <p className="press-lead">
          <strong>MaraPele (#10 · 200/200 OVR)</strong> lifts the Indoor Cup in a breathtaking{' '}
          <strong>{stats.homeScore}–{stats.awayScore}</strong> farewell, finishing with{' '}
          <strong>{totalMaraGoals} goals</strong> in his final match.
        </p>

        <div className="press-grid">
          <div className="press-clip">
            <div className="press-outlet">ARENA SPORTS NETWORK</div>
            <strong>&ldquo;20 in Pace, 20 in Finishing, 20 in Everything — Pure Perfection.&rdquo;</strong>
            <p>Fans wept in the stands as MaraPele walked off the rink for the very last time.</p>
          </div>
          <div className="press-clip">
            <div className="press-outlet">GLOBAL FOOTY WIRE</div>
            <strong>&ldquo;Will Football Ever See Another 200 OVR Legend?&rdquo;</strong>
            <p>Pundits agree it could take a generation before another prodigy comes close.</p>
          </div>
          <div className="press-clip">
            <div className="press-outlet">INDOOR TRIBUNE</div>
            <strong>&ldquo;Every Kid on Earth Is Watching Tonight.&rdquo;</strong>
            <p>From stadium giants down to Division 4 academies, a new chapter begins tomorrow.</p>
          </div>
        </div>

        <div className="cta-row">
          <button type="button" className="primary-btn" onClick={onContinue}>
            Create Your 16-Year-Old Wonderkid →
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
          <span>THE NEXT MORNING · SPORTS GAZETTE</span>
          <span>DIVISION 4 KICKOFF</span>
        </div>

        <div className="press-faded-banner">
          <span className="eyebrow">FRONT PAGE</span>
          <h3>MARAPELE STATUE UNVEILED · PARADE DRAWS 2 MILLION FANS</h3>
        </div>

        <div className="wonderkid-callout-box">
          <span className="eyebrow">PAGE 12 · SMALL LOCAL BRIEF</span>
          <h2>
            &ldquo;16-year-old wonderkid {profile.name} ({profile.nationality}) promoted to{' '}
            {clubName}&apos;s senior squad — let&apos;s hope he&apos;s not another flop.&rdquo;
          </h2>
          <p className="career-muted">
            Starting at <strong>20 / 200 OVR</strong> in Division 4 · Shirt <strong>#{profile.number}</strong> ·
            Play Round 1 to earn your first <strong>+5 Training Points</strong>!
          </p>
        </div>

        <div className="cta-row">
          <button type="button" className="primary-btn" onClick={onStartDebut}>
            Play Senior Debut (Round 1)
          </button>
        </div>
      </div>
    </div>
  );
};
