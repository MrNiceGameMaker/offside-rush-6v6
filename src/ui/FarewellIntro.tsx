import { useEffect, useState } from 'react';
import type { PlayerProfile } from '../career/types';
import type { MatchStats } from '../engine/types';
import { MangaStoryPage, StoryPortrait } from './MangaStoryPage';

const REPORT_DURATION_MS = 3_000;

const DREAM_REPORTS = [
  {
    minute: '11′',
    headline: 'rocket off the bar!',
    possessive: true,
    reaction: '“The whole goal shook!”',
    caption: 'Legends XI take the lead.',
    sound: 'KRAK!',
    image: 'manga-goal.jpg',
  },
  {
    minute: '24′',
    headline: 'spun past both defenders!',
    reaction: '“They never saw it coming!”',
    caption: 'A roulette makes it two.',
    sound: 'WHOOSH!',
    image: 'hero-title.jpg',
  },
  {
    minute: '39′',
    headline: 'bags a hat-trick!',
    reaction: '“He scored upside down!”',
    caption: 'An overhead kick makes it three.',
    sound: 'THWACK!',
    image: 'manga-bicycle.jpg',
  },
  {
    minute: '58′',
    headline: 'fools the keeper!',
    reaction: '“He dived the wrong way!”',
    caption: 'A fake shot leaves the net open.',
    sound: 'BAM!',
    image: 'manga-hattrick.jpg',
  },
  {
    minute: '73′',
    headline: 'scores five!',
    reaction: '“Listen to that crowd!”',
    caption: 'The whole stadium is on its feet.',
    sound: 'ROAR!',
    image: 'manga-mvp.jpg',
  },
  {
    minute: '89:30',
    headline: 'has one last chance!',
    reaction: '“Get into space. I’ll find you!”',
    caption: 'Six goals already. Can you score one more?',
    sound: 'TICK…',
    image: 'stadium-bg.jpg',
  },
];

interface FarewellMontageProps {
  profile: PlayerProfile;
  onStartFinale: () => void;
  optionsOpen: boolean;
}

export function FarewellMontage({ profile, onStartFinale, optionsOpen }: FarewellMontageProps) {
  const [reportIndex, setReportIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const report = DREAM_REPORTS[reportIndex];
  const goal = reportIndex + 1;
  const isLast = goal === DREAM_REPORTS.length;

  useEffect(() => {
    const nextReport = DREAM_REPORTS[reportIndex + 1];
    if (nextReport) {
      const image = new Image();
      image.src = `./assets/${nextReport.image}`;
    }
  }, [reportIndex]);

  useEffect(() => {
    if (paused || isLast || optionsOpen) return;

    const timer = window.setTimeout(() => {
      setReportIndex(current => current === reportIndex ? current + 1 : current);
    }, REPORT_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [isLast, optionsOpen, paused, reportIndex]);

  return (
    <MangaStoryPage
      kind="match"
      masthead="World Football Daily"
      edition="World final"
      detail={<><b>{goal}–0</b><span>{report.minute}</span></>}
    >
      <div className="story-match-spread story-stamped" key={goal}>
        <figure className="story-match-art story-panel">
          <img src={`./assets/${report.image}`} alt="" />
          <span className="story-sfx" aria-hidden="true">{report.sound}</span>
          <figcaption className="story-panel-label">Goal {goal}</figcaption>
        </figure>
        <div className="story-match-copy">
          <h1 className="story-headline">
            <em><bdi>{profile.name}</bdi>{report.possessive && '’s'}</em> {report.headline}
          </h1>
          <p className="story-balloon">{report.reaction}</p>
          <p className="story-caption">{report.caption}</p>
        </div>
      </div>

      <footer className="story-match-footer">
        <nav className="story-pages" aria-label="Goal reports">
          {DREAM_REPORTS.map((entry, i) => (
            <button
              key={entry.minute}
              type="button"
              aria-label={`Read goal ${i + 1}`}
              aria-current={i === reportIndex ? 'page' : undefined}
              onClick={() => setReportIndex(i)}
            >
              {i + 1}
              {i === reportIndex && !paused && !isLast && !optionsOpen && (
                <span
                  className="story-report-time"
                  style={{ animationDuration: `${REPORT_DURATION_MS}ms` }}
                  aria-hidden="true"
                />
              )}
            </button>
          ))}
          {!isLast && (
            <button
              type="button"
              className="story-playback"
              aria-label={paused ? 'Resume automatic reports' : 'Pause automatic reports'}
              onClick={() => setPaused(current => !current)}
            >
              <span className={paused ? 'story-play-symbol' : 'story-pause-symbol'} aria-hidden="true" />
            </button>
          )}
        </nav>
        <div className="story-actions">
          <button
            type="button"
            className={`story-button ${isLast ? 'story-primary' : 'story-secondary'}`}
            aria-label={isLast ? undefined : 'Skip straight to final 30 seconds'}
            onClick={onStartFinale}
          >
            {isLast ? <>Play the final 30 seconds <span aria-hidden="true">→</span></> : 'Skip to match'}
          </button>
          {!isLast && (
            <button type="button" className="story-button story-primary" onClick={() => setReportIndex(reportIndex + 1)}>
              Next goal <span aria-hidden="true">→</span>
            </button>
          )}
        </div>
      </footer>
    </MangaStoryPage>
  );
}

interface FarewellPressScreenProps {
  profile: PlayerProfile;
  stats: MatchStats;
  startingClubName: string;
  onContinue: () => void;
}

export function FarewellPressScreen({ profile, stats, startingClubName, onContinue }: FarewellPressScreenProps) {
  return (
    <MangaStoryPage
      kind="farewell"
      masthead="World Football Daily"
      edition="Farewell edition"
      detail={<><span>Final score</span><b>{stats.homeScore}–{stats.awayScore}</b></>}
    >
      <div className="story-title-row">
        <h1 className="story-headline">The best player <em>in history</em></h1>
        <p><strong>{profile.name}</strong> bows out after lifting the World Cup one last time.</p>
      </div>

      <div className="story-farewell-spread story-stamped">
        <figure className="story-cup-art story-panel">
          <img src="./assets/story-farewell.webp" alt="A footballer lifts the cup in front of a roaring stadium" />
          <figcaption className="story-panel-label">{stats.userGoals} goals in the final</figcaption>
        </figure>
        <div className="story-farewell-aside">
          <div className="story-record-panel">
            <StoryPortrait profile={profile} jerseyColor="#facc15" />
            <ul className="story-records" aria-label="Career records">
              <li>Fastest ever</li>
              <li>Most goals</li>
              <li>Most trophies</li>
            </ul>
          </div>
          <p className="story-balloon">“I was 16 when {startingClubName} gave me a chance.”</p>
        </div>
      </div>

      <footer className="story-actions">
        <button type="button" className="story-button story-primary" onClick={onContinue}>
          Flashback to age 16 <span aria-hidden="true">→</span>
        </button>
      </footer>
    </MangaStoryPage>
  );
}

interface DebutNewspaperScreenProps {
  profile: PlayerProfile;
  clubName: string;
  clubColor: string;
  wage: number;
  onStartDebut: () => void;
}

export function DebutNewspaperScreen({ profile, clubName, clubColor, wage, onStartDebut }: DebutNewspaperScreenProps) {
  return (
    <MangaStoryPage
      kind="debut"
      masthead="Local Sports Gazette"
      edition="The first signing"
      detail="Division 4"
    >
      <div className="story-title-row">
        <h1 className="story-headline">Your first pro contract</h1>
        <p>At 16, <strong>{profile.name}</strong> joins <strong>{clubName}</strong>.</p>
      </div>

      <div className="story-debut-spread story-stamped">
        <StoryPortrait profile={profile} jerseyColor={clubColor} />
        <figure className="story-signing-art story-panel">
          <img src="./assets/story-debut.webp" alt="A young footballer signs their first contract in the locker room" />
          <span className="story-sfx" aria-hidden="true">SCRITCH…</span>
          <figcaption className="story-panel-label">{clubName} · First team</figcaption>
        </figure>
        <aside className="story-debut-aside">
          <p className="story-balloon">“You’re starting today!”</p>
          <dl className="story-contract-facts">
            <div><dt>Match pay</dt><dd>{wage} coins</dd></div>
            <div><dt>After your debut</dt><dd>5 training points</dd></div>
          </dl>
        </aside>
      </div>

      <footer className="story-actions">
        <button type="button" className="story-button story-primary" onClick={onStartDebut}>
          Sign first contract &amp; kick off <span aria-hidden="true">→</span>
        </button>
      </footer>
    </MangaStoryPage>
  );
}
