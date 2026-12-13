import type { MatchStats } from '../engine/types';
import type { ReplayKind, ReplayRecording } from '../engine/replayArchive';
import type { CareerCompetition, CareerState } from './types';

export interface CareerReplay extends ReplayRecording {
  id: string;
  season: number;
  competition: CareerCompetition;
  winner: boolean;
}

export const REPLAY_ALBUM_LIMIT = 10;
export const REPLAY_LABELS: Record<ReplayKind, string> = {
  goal: 'Goal',
  team_goal: 'Team Goal',
  bicycle: 'Bicycle Kick',
  header: 'Header',
};

export function archiveMatchReplays(
  career: CareerState,
  before: CareerState,
  competition: CareerCompetition,
  recordings: ReplayRecording[] | undefined,
  stats: MatchStats,
): void {
  if (!recordings?.length || career === before) return;
  const homeWon = stats.homeScore > stats.awayScore;
  const match = career.careerTotalMatches ?? career.seasonStats.appearances;
  const clips = recordings.map((clip): CareerReplay => ({
    ...clip,
    id: `s${before.season}-m${match}-g${clip.score[0]}`,
    season: before.season,
    competition,
    winner: homeWon && clip.score[0] === stats.awayScore + 1,
  })).reverse();
  const priority = (clip: CareerReplay) =>
    (clip.winner ? 3 : 0) + (clip.kind === 'bicycle' ? 4 : clip.kind === 'goal' ? 0 : 2);
  clips.sort((left, right) => priority(right) - priority(left));
  const best = clips.slice(0, 3);
  const added = new Set(best.map(clip => clip.id));
  career.replays = [...best, ...(career.replays ?? []).filter(clip => !added.has(clip.id))].slice(0, REPLAY_ALBUM_LIMIT);
}
