import { computeLegacySummary, formatCompactCount } from '../career/careerEngine';
import { getClub } from '../career/clubs';
import type { CareerState } from '../career/types';
import { MangaStoryPage, StoryPortrait } from './MangaStoryPage';

interface RetirementModalProps {
  career: CareerState;
  onStartNewCareer: () => void;
  onKeepPlaying: () => void;
}

export function RetirementModal({ career, onStartNewCareer, onKeepPlaying }: RetirementModalProps) {
  const legacy = computeLegacySummary(career);
  const { profile } = career;
  const seasonsPlayed = career.seasonStats.appearances > 0 ? career.season : career.season - 1;
  const records = [
    { label: 'Career goals', value: legacy.totalGoals },
    { label: 'Trophies', value: legacy.totalTrophies },
    { label: 'Matches played', value: legacy.totalMatches },
    { label: 'Match MVPs', value: legacy.totalMvps },
    { label: 'Champions Leagues / World Cups', value: `${career.championsLeagueTrophies ?? 0} / ${career.worldCupTrophies ?? 0}` },
    { label: 'Ballons d’Or', value: career.ballonDorAwards ?? 0 },
    { label: 'Golden Boots', value: career.goldenBootAwards ?? 0 },
    { label: 'Fans', value: formatCompactCount(career.followers) },
    { label: 'Net worth', value: formatCompactCount(legacy.netWorth) },
  ];

  return (
    <MangaStoryPage kind="retirement" masthead="World Football Daily" edition="Career retrospective" detail={legacy.gradeTitle}>
      <div className="story-title-row">
        <h1 className="story-headline">The final whistle</h1>
        <p><strong>{profile.name}</strong> hangs up the boots after {seasonsPlayed} {seasonsPlayed === 1 ? 'season' : 'seasons'}.</p>
      </div>

      <div className="story-legacy-spread story-stamped">
        <StoryPortrait profile={profile} jerseyColor={getClub(career.clubId).kit.primary} />
        <dl className="story-legacy-stats">
          {records.map(({ label, value }, index) => (
            <div className={index < 2 ? 'story-stat-lead' : undefined} key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <footer className="story-actions">
        <button type="button" className="story-button story-secondary" onClick={onKeepPlaying}>
          Play one more season
        </button>
        <button type="button" className="story-button story-primary" onClick={onStartNewCareer}>
          Start a new career <span aria-hidden="true">→</span>
        </button>
      </footer>
    </MangaStoryPage>
  );
}
