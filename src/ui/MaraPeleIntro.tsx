import React, { useEffect, useState } from 'react';
import { PlayerProfile } from '../career/types';
import { MatchStats } from '../engine/types';
import { MangaPlayerPortrait } from './MangaPlayerPortrait';

interface GoalFlashSlide {
  goalNum: number;
  score: string;
  minute: string;
  format: 'paper' | 'web';
  outlet: string;
  urlOrEdition: string;
  badgeTag: string;
  sfxStamp: string;
  image: string;
  kicker: string;
  prefix: string;
  suffix: string;
  sub: string;
  viewers?: string;
}

function buildDreamSteps(playerName: string): GoalFlashSlide[] {
  const upper = playerName.toUpperCase();
  return [
    {
      goalNum: 1,
      score: '1 – 0',
      minute: "11'",
      format: 'paper',
      outlet: 'WORLD FOOTY DAILY · EXTRA!!',
      urlOrEdition: 'SPECIAL ISSUE · WORLD CUP FINAL',
      badgeTag: 'FRONT PAGE BREAKING',
      sfxStamp: 'BOOM!!',
      image: './assets/manga-goal.jpg',
      kicker: 'GOAL #1 · TOP-CORNER THUNDERBOLT',
      prefix: 'GOAL!! ',
      suffix: ' OPENS THE WORLD FINAL!!',
      sub: `${upper} blasts a 130 km/h rocket off the crossbar — 200/200 OVR perfection!`,
    },
    {
      goalNum: 2,
      score: '2 – 0',
      minute: "24'",
      format: 'web',
      outlet: 'WORLDFOOTY.LIVE',
      urlOrEdition: `https://worldfooty.live/breaking/${upper.toLowerCase().replace(/\s+/g, '-')}-goal-2`,
      badgeTag: '🔴 LIVE BREAKING',
      sfxStamp: 'VIRAL!!',
      image: './assets/hero-title.jpg',
      kicker: 'TRENDING #1 WORLDWIDE · GOAL #2',
      prefix: 'ANOTHER GOAL BY ',
      suffix: '!!',
      sub: `Zidane Roulette past two defenders — social media servers just crashed!`,
      viewers: '14.2M LIVE',
    },
    {
      goalNum: 3,
      score: '3 – 0',
      minute: "39'",
      format: 'paper',
      outlet: 'SHONEN PITCH WEEKLY · SPECIAL!!',
      urlOrEdition: 'EXTRA EDITION · FIRST-HALF HAT-TRICK',
      badgeTag: 'MANGA SPECIAL',
      sfxStamp: 'HAT-TRICK!!',
      image: './assets/manga-bicycle.jpg',
      kicker: 'GOAL #3 · OVERHEAD BICYCLE KICK',
      prefix: 'ANOTHER GOAL BY ',
      suffix: ' — HAT-TRICK!!',
      sub: `Defying gravity off the arena boards! Three goals before halftime!`,
    },
    {
      goalNum: 4,
      score: '4 – 0',
      minute: "58'",
      format: 'web',
      outlet: 'ARENA-PULSE.GG',
      urlOrEdition: 'https://arena-pulse.gg/world-final/live-feed',
      badgeTag: '⚡ BREAKING NEWS',
      sfxStamp: 'UNREAL!!',
      image: './assets/manga-hattrick.jpg',
      kicker: '4 GOALS IN A WORLD FINAL!!',
      prefix: 'UNSTOPPABLE! ANOTHER GOAL BY ',
      suffix: '!!',
      sub: `Dirty fake shot sends the keeper flying — fans are losing their minds!`,
      viewers: '38.7M LIVE',
    },
    {
      goalNum: 5,
      score: '5 – 0',
      minute: "73'",
      format: 'paper',
      outlet: 'GLOBAL SOCCER CHRONICLE · EXTRA!!',
      urlOrEdition: 'HISTORIC NIGHT · FIVE-STAR LEGEND',
      badgeTag: 'STOP THE PRESSES!!',
      sfxStamp: '5 GOALS!!',
      image: './assets/manga-mvp.jpg',
      kicker: 'FIVE GOALS IN THE FAREWELL FINAL!!',
      prefix: 'FIVE!! ANOTHER GOAL BY ',
      suffix: '!!',
      sub: `The entire Mega-Dome is shaking — 100,000 fans chanting "${upper}!"`,
    },
    {
      goalNum: 6,
      score: '6 – 0',
      minute: '89:30',
      format: 'web',
      outlet: 'WORLDFOOTY.LIVE · FINAL ALERT',
      urlOrEdition: 'https://worldfooty.live/FINAL-30-SECONDS',
      badgeTag: '⏱ 30 SECONDS LEFT!!',
      sfxStamp: '6–0!!',
      image: './assets/creator-manga-bg.jpg',
      kicker: 'ALL SIX GOALS SCORED BY ONE LEGEND!!',
      prefix: '6–0!! ANOTHER GOAL BY ',
      suffix: '!!',
      sub: `ONLY 30 SECONDS REMAINING IN THE FINAL — STEP IN NOW & LIFT THE TROPHY!`,
      viewers: '89.4M LIVE',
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
  const upperName = profile.name.toUpperCase();

  useEffect(() => {
    if (stepIdx >= steps.length - 1) return;
    const t = window.setTimeout(() => {
      setStepIdx((prev) => Math.min(steps.length - 1, prev + 1));
    }, 1450);
    return () => window.clearTimeout(t);
  }, [stepIdx, steps.length]);

  const current = steps[stepIdx];
  const isFinalStep = stepIdx === steps.length - 1;

  const handleAdvanceClick = () => {
    if (!isFinalStep) {
      setStepIdx((prev) => Math.min(steps.length - 1, prev + 1));
    }
  };

  return (
    <div className="manga-intro-backdrop">
      <img src={current.image} alt="" className="manga-intro-bg" />
      <div className="manga-intro-vignette" />
      <div className="manga-halftone-layer" />
      <div className="manga-speedlines-layer" />

      <div className="manga-montage-shell">
        {/* Top Live Broadcast Scoreboard */}
        <div className="manga-montage-topbar">
          <div className="montage-score-strip">
            <div className="montage-side">
              <span className="club-swatch" style={{ backgroundColor: '#facc15' }} />
              <strong>LEGENDS XI</strong>
            </div>
            <div className="montage-score-center">
              <span className="montage-clock-pill">{current.minute}</span>
              <strong className="montage-big-score" key={`score-${stepIdx}`}>
                {current.score}
              </strong>
            </div>
            <div className="montage-side">
              <strong>WORLD RIVALS</strong>
              <span className="club-swatch" style={{ backgroundColor: '#ef4444' }} />
            </div>
          </div>

          <div className="montage-progress-row">
            {steps.map((s, i) => (
              <button
                key={s.goalNum}
                type="button"
                className={`montage-goal-pill ${i === stepIdx ? 'current' : i < stepIdx ? 'done' : ''}`}
                onClick={() => setStepIdx(i)}
              >
                G{s.goalNum}
              </button>
            ))}
          </div>
        </div>

        {/* Main Crazy Manga Newspaper OR Viral Breaking Website Card */}
        <div
          key={stepIdx}
          className={`manga-media-card ${current.format === 'paper' ? 'media-paper' : 'media-web'} ${isFinalStep ? 'media-final-30' : ''}`}
          onClick={handleAdvanceClick}
          role="presentation"
        >
          {/* Newspaper Masthead OR Browser Address Bar */}
          {current.format === 'paper' ? (
            <div className="paper-masthead">
              <span className="paper-masthead-badge">{current.badgeTag}</span>
              <strong className="paper-masthead-title">{current.outlet}</strong>
              <span className="paper-masthead-ed">{current.urlOrEdition}</span>
            </div>
          ) : (
            <div className="web-browser-bar">
              <div className="web-dots">
                <span />
                <span />
                <span />
              </div>
              <div className="web-url-pill">{current.urlOrEdition}</div>
              <span className="web-live-pill">
                {current.badgeTag} {current.viewers ? `· ${current.viewers}` : ''}
              </span>
            </div>
          )}

          {/* Split Body: Action Manga Panel + Giant Emphasized Headline */}
          <div className="manga-media-body">
            <div className="manga-media-art-frame">
              <img src={current.image} alt="" className="manga-media-art-img" />
              <div className="manga-media-art-scrim" />
              <div className="manga-sfx-stamp">{current.sfxStamp}</div>
              <div className="manga-goal-counter">GOAL #{current.goalNum} · {current.minute}</div>
            </div>

            <div className="manga-media-copy">
              <div className="manga-media-kicker">{current.kicker}</div>
              <h1 className="manga-media-headline">
                <span>{current.prefix}</span>
                <span className="manga-hero-name-highlight">{upperName}</span>
                <span>{current.suffix}</span>
              </h1>
              <p className="manga-media-sub">{current.sub}</p>

              <div className="manga-media-meta-tags">
                <span className="media-chip">#{profile.number} {upperName}</span>
                <span className="media-chip">{profile.nationality}</span>
                <span className="media-chip gold-chip">200/200 OVR · GOAT</span>
              </div>
            </div>
          </div>

          {/* Final 30 Seconds Callout Banner + Giant Glowing Enter Button right inside the card! */}
          {isFinalStep && (
            <div className="final-30-alert-strip">
              <div className="final-30-clock">⏱ 00:30 LEFT</div>
              <div className="final-30-text">
                <strong>ONLY 30 SECONDS LEFT IN THE FINAL!</strong>
                <span>
                  Step in as {profile.name} (200/200 OVR) and finish the legend!
                </span>
              </div>
              <button
                type="button"
                className="manga-cta-btn montage-enter-btn"
                onClick={onStartFinale}
              >
                ⚡ ENTER THE MATCH — 30s!
              </button>
            </div>
          )}
        </div>

        {/* Bottom Action Row (only shown during Goals 1-5; on Goal 6 the big CTA is right inside the 30s alert bar!) */}
        {!isFinalStep && (
          <div className="manga-montage-cta">
            <button
              type="button"
              className="secondary-btn compact-btn"
              onClick={handleAdvanceClick}
            >
              Next Goal ({stepIdx + 2}/6) →
            </button>
            <button
              type="button"
              className="ghost-btn compact-btn"
              onClick={onStartFinale}
            >
              Skip Straight to Final 30 Seconds →
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

interface MaraPelePressScreenProps {
  profile: PlayerProfile;
  stats: MatchStats;
  startingClubName: string;
  onContinue: () => void;
}

export const MaraPelePressScreen: React.FC<MaraPelePressScreenProps> = ({
  profile,
  stats,
  startingClubName,
  onContinue,
}) => {
  const totalGoals = Math.max(6, stats.userGoals);
  const upperName = profile.name.toUpperCase();

  return (
    <div className="manga-intro-backdrop">
      <img src="./assets/manga-mvp.jpg" alt="" className="manga-intro-bg" />
      <div className="manga-intro-vignette" />
      <div className="manga-halftone-layer" />
      <div className="manga-speedlines-layer" />

      <div className="manga-farewell-shell">
        {/* Left: Player's Live Custom Manga Portrait */}
        <div className="manga-farewell-portrait-col">
          <MangaPlayerPortrait
            name={profile.name}
            number={profile.number}
            nationality={profile.nationality}
            skinTone={profile.skinTone}
            hairStyle={profile.hairStyle}
            hairColor={profile.hairColor}
            bootColor={profile.bootColor}
            jerseyColor="#facc15"
            badgeText="GREATEST OF ALL TIME · 200 OVR"
          />
        </div>

        {/* Right: Collector's Manga Farewell Newspaper Front Page */}
        <div className="manga-farewell-paper">
          <div className="farewell-masthead">
            <span className="farewell-edition-badge">★ HISTORIC SPECIAL EDITION</span>
            <span>WORLD FOOTBALL DAILY</span>
            <span>FINAL SCORE {stats.homeScore}–{stats.awayScore}</span>
          </div>

          <h1 className="farewell-giant-headline">
            THE INCREDIBLE CAREER OF THE GREATEST OF ALL TIME,{' '}
            <span className="manga-hero-name-highlight">&ldquo;{upperName}&rdquo;</span>, HAS COME
            TO AN END!
          </h1>

          <div className="farewell-origin-callout">
            <span className="farewell-origin-tag">★ WHERE IT ALL BEGAN</span>
            <p className="farewell-origin-quote">
              &ldquo;Unbelievable to think {profile.name} started it all at{' '}
              <strong>age 16</strong> with <strong>{startingClubName}</strong>!&rdquo;
            </p>
          </div>

          <p className="farewell-lead">
            <strong>
              {profile.name} (#{profile.number} · {profile.nationality} · 200/200 OVR)
            </strong>{' '}
            closes the curtain with a breathtaking{' '}
            <strong>
              {stats.homeScore}–{stats.awayScore}
            </strong>{' '}
            World Final triumph — finishing with <strong>{totalGoals} goals</strong> in the last
            match of an immortal career.
          </p>

          <div className="farewell-clips-grid">
            <div className="farewell-clip">
              <span className="farewell-outlet">ARENA SPORTS NETWORK</span>
              <strong>&ldquo;20 in Pace, 20 in Shooting, 20 in Everything — Pure Perfection.&rdquo;</strong>
              <p>The entire stadium stood in tears as {profile.name} lifted the trophy one final time.</p>
            </div>
            <div className="farewell-clip">
              <span className="farewell-outlet">GLOBAL FOOTY WIRE</span>
              <strong>&ldquo;From a 16-year-old at {startingClubName} to Eternal Legend!&rdquo;</strong>
              <p>Statues of {profile.name} are already being unveiled across {profile.nationality}.</p>
            </div>
          </div>

          <div className="farewell-cta-row">
            <button type="button" className="manga-cta-btn" onClick={onContinue}>
              ⚡ FLASHBACK TO AGE 16 — YOUR FIRST PRO CONTRACT →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface DebutNewspaperScreenProps {
  profile: PlayerProfile;
  clubName: string;
  clubColor: string;
  wage: number;
  onStartDebut: () => void;
}

export const DebutNewspaperScreen: React.FC<DebutNewspaperScreenProps> = ({
  profile,
  clubName,
  clubColor,
  wage,
  onStartDebut,
}) => {
  const upperName = profile.name.toUpperCase();

  return (
    <div className="manga-intro-backdrop">
      <img src="./assets/creator-manga-bg.jpg" alt="" className="manga-intro-bg" />
      <div className="manga-intro-vignette" />
      <div className="manga-halftone-layer" />
      <div className="manga-speedlines-layer" />

      <div className="manga-contract-shell">
        {/* Left: Player's Live Custom Manga Portrait */}
        <div className="manga-contract-portrait-col">
          <MangaPlayerPortrait
            name={profile.name}
            number={profile.number}
            nationality={profile.nationality}
            skinTone={profile.skinTone}
            hairStyle={profile.hairStyle}
            hairColor={profile.hairColor}
            bootColor={profile.bootColor}
            jerseyColor={clubColor}
            badgeText="AGE 16 · FIRST PRO CONTRACT"
          />
        </div>

        {/* Right: Crazy Manga Official First Pro Contract */}
        <div className="manga-contract-sheet">
          <div className="contract-stamp-seal">PRO CONTRACT!!</div>

          <div className="contract-top-ribbon">
            <span className="club-swatch" style={{ backgroundColor: clubColor }} />
            <span className="contract-club-label">
              {clubName.toUpperCase()} · DIVISION 4 OFFICIAL OFFER
            </span>
            <span className="contract-age-pill">AGE 16 · DAY ONE</span>
          </div>

          <h1 className="contract-mega-headline">
            <span className="manga-hero-name-highlight">{upperName}</span> RECEIVES HIS FIRST PRO
            CONTRACT!!
          </h1>

          <div className="contract-clauses-grid">
            <div className="contract-clause">
              <span>PLAYER</span>
              <strong>
                #{profile.number} {profile.name}
              </strong>
              <small>{profile.nationality}</small>
            </div>
            <div className="contract-clause">
              <span>STARTING CLUB</span>
              <strong>{clubName}</strong>
              <small>Division 4 · Senior Call-Up</small>
            </div>
            <div className="contract-clause">
              <span>ROOKIE WAGE</span>
              <strong className="clause-gold">{wage} Coins / Match</strong>
              <small>Parents&rsquo; House · Old Bicycle</small>
            </div>
            <div className="contract-clause">
              <span>STARTING RATING</span>
              <strong className="clause-cyan">20 / 200 OVR</strong>
              <small>+5 Training Points after Match 1!</small>
            </div>
          </div>

          <div className="contract-signature-bar">
            <div className="signature-slot">
              <span className="signature-label">PLAYER SIGNATURE</span>
              <span className="signature-ink">{profile.name}</span>
            </div>
            <div className="signature-approved">✓ CLUB PRESIDENT APPROVED</div>
          </div>

          <div className="contract-local-brief">
            <span className="local-brief-tag">LOCAL SPORTS GAZETTE · PAGE 12 BRIEF</span>
            <p>
              &ldquo;16-year-old wonderkid <strong>{profile.name}</strong> promoted to{' '}
              <strong>{clubName}&apos;s</strong> senior squad — let&apos;s hope he&apos;s not
              another flop.&rdquo;
            </p>
          </div>

          <button
            type="button"
            className="manga-cta-btn contract-sign-btn"
            onClick={onStartDebut}
          >
            🖋️ SIGN FIRST CONTRACT &amp; KICK OFF DEBUT MATCH! ⚡
          </button>
        </div>
      </div>
    </div>
  );
};
