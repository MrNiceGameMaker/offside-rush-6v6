import { useState } from 'react';
import type { PlayerProfile } from '../career/types';
import type { MatchStats } from '../engine/types';
import { MangaStoryPage, StoryPortrait } from './MangaStoryPage';

const DREAM_REPORTS = [
  {
    minute: '11′',
    headline: 'A rocket off the bar!',
    reaction: '“Did you hear that? The whole goal shook!”',
    caption: 'The first goal flies in off the crossbar.',
    sound: 'KRAK!',
    image: 'manga-goal.jpg',
  },
  {
    minute: '24′',
    headline: 'Too fast to catch!',
    reaction: '“He spun right past both defenders!”',
    caption: 'A roulette opens the way for goal number two.',
    sound: 'WHOOSH!',
    image: 'hero-title.jpg',
  },
  {
    minute: '39′',
    headline: 'A hat-trick upside down!',
    reaction: '“He hit it before he even landed!”',
    caption: 'An overhead bicycle kick makes it three before half-time.',
    sound: 'THWACK!',
    image: 'manga-bicycle.jpg',
  },
  {
    minute: '58′',
    headline: 'The keeper fell for it!',
    reaction: '“The keeper went the wrong way!”',
    caption: 'A fake shot leaves an open goal.',
    sound: 'BAM!',
    image: 'manga-hattrick.jpg',
  },
  {
    minute: '73′',
    headline: 'Five goals. One player.',
    reaction: '“Listen! The whole stadium is chanting his name!”',
    caption: 'The fifth goal brings the crowd to its feet.',
    sound: 'ROAR!',
    image: 'manga-mvp.jpg',
  },
  {
    minute: '89:30',
    headline: 'One last chance!',
    reaction: '“Get into space. I’ll find you!”',
    caption: 'Six goals already. Can you score one more?',
    sound: 'TICK…',
    image: 'stadium-bg.jpg',
  },
];

interface MaraPeleMontageProps {
  profile: PlayerProfile;
  onStartFinale: () => void;
}

export function MaraPeleMontage({ profile, onStartFinale }: MaraPeleMontageProps) {
  const [reportIndex, setReportIndex] = useState(0);
  const report = DREAM_REPORTS[reportIndex];
  const goal = reportIndex + 1;
  const isLast = goal === DREAM_REPORTS.length;

  return (
    <MangaStoryPage
      kind="match"
      masthead="World Football Daily"
      edition="World final"
      detail={<><b>{goal}–0</b><span>{report.minute}</span></>}
    >
      <div className="story-match-spread" key={goal}>
        <figure className="story-match-art story-panel">
          <img src={`./assets/${report.image}`} alt="" />
          <span className="story-sfx" aria-hidden="true">{report.sound}</span>
          <figcaption className="story-panel-label">Goal {goal} · {profile.name}</figcaption>
        </figure>
        <div className="story-match-copy">
          <h1 className="story-headline">{report.headline}</h1>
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
            </button>
          ))}
        </nav>
        <div className="story-actions">
          {isLast ? (
            <button type="button" className="story-button story-primary" onClick={onStartFinale}>
              Play the final 30 seconds <span aria-hidden="true">→</span>
            </button>
          ) : (
            <>
              <button type="button" className="story-button story-secondary" onClick={onStartFinale}>
                Skip straight to final 30 seconds
              </button>
              <button type="button" className="story-button story-primary" onClick={() => setReportIndex(i => i + 1)}>
                Next goal <span aria-hidden="true">→</span>
              </button>
            </>
          )}
        </div>
      </footer>
    </MangaStoryPage>
  );
}

interface MaraPelePressScreenProps {
  profile: PlayerProfile;
  stats: MatchStats;
  startingClubName: string;
  onContinue: () => void;
}

export function MaraPelePressScreen({ profile, stats, startingClubName, onContinue }: MaraPelePressScreenProps) {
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

      <div className="story-farewell-spread">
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

      <div className="story-debut-spread">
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
