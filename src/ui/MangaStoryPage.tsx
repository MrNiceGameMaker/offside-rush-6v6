import { FitPanel } from './PanelLayout';
import type { PropsWithChildren, ReactNode } from 'react';
import type { PlayerProfile } from '../career/types';
import { MangaPlayerPortrait } from './MangaPlayerPortrait';
import './mangaStory.css';

interface MangaStoryPageProps {
  kind: 'match' | 'farewell' | 'debut' | 'retirement';
  masthead: string;
  edition: string;
  detail?: ReactNode;
}

export function MangaStoryPage({
  kind,
  masthead,
  edition,
  detail,
  children,
}: PropsWithChildren<MangaStoryPageProps>) {
  return (
    <div className={`story-screen story-${kind}`}>
      <div className="story-scroll">
        <FitPanel><article className="story-sheet">
          <header className="story-masthead">
            <span className="story-edition">{edition}</span>
            <strong>{masthead}</strong>
            {detail && <span className="story-edition-detail">{detail}</span>}
          </header>
          {children}
        </article></FitPanel>
      </div>
    </div>
  );
}

export function StoryPortrait({ profile, jerseyColor }: {
  profile: PlayerProfile;
  jerseyColor: string;
}) {
  return (
    <div className="story-portrait story-panel" aria-hidden="true">
      <MangaPlayerPortrait
        name={profile.name}
        number={profile.number}
        nationality={profile.nationality}
        skinTone={profile.skinTone}
        hairStyle={profile.hairStyle}
        hairColor={profile.hairColor}
        bootColor={profile.bootColor}
        jerseyColor={jerseyColor}
      />
    </div>
  );
}
