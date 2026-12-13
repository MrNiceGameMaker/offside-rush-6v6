import { FORMATION_6V6 } from '../engine/constants';
import type { MatchConfig, MatchStats, PlayerAttributes } from '../engine/types';
import type { CareerCompetition, CareerState, FeedPost } from './types';

export const RIVAL_NAME = 'Riku Vale';
export const RIVAL_ART = 'riku-vale.webp';
const RIVAL_NATION = 'nat_japan';
const STRIKER_SLOT = FORMATION_6V6.findIndex(slot => slot.role === 'ST');

export const COMPETITION_NAMES: Record<CareerCompetition, string> = {
  league: 'League',
  cup: 'Arena Cup',
  champions: 'Champions League',
  international: 'International',
};

function getRivalClub(career: CareerState): string | undefined {
  const { rivalry, season, clubId } = career;
  if (rivalry?.clubSeason === season && rivalry.clubId !== clubId) return rivalry.clubId;

  const opponents = career.leagues[career.leagueId].schedule.flatMap(round => {
    const fixture = round.matches.find(match => !match.played && (match.homeClubId === clubId || match.awayClubId === clubId));
    if (!fixture) return [];
    return [fixture.homeClubId === clubId ? fixture.awayClubId : fixture.homeClubId];
  });
  // Start the story after the three onboarding fixtures.
  const eligible = opponents.slice(season === 1 ? Math.max(0, 3 - career.seasonStats.appearances) : 0);
  if (rivalry?.clubId && eligible.includes(rivalry.clubId)) return rivalry.clubId;
  return eligible[0];
}

export function isRivalMatch(career: CareerState, opponentId: string, competition: CareerCompetition): boolean {
  if (competition === 'international') return opponentId === RIVAL_NATION;
  if (career.season === 1 && career.seasonStats.appearances < 3) return false;
  return opponentId === getRivalClub(career);
}

export function getMatchRival(
  career: CareerState,
  opponentId: string,
  competition: CareerCompetition,
  roster: PlayerAttributes[],
): MatchConfig['awayRival'] {
  const striker = roster[STRIKER_SLOT];
  if (!striker || !isRivalMatch(career, opponentId, competition)) return undefined;
  const growth = Math.min(5, Math.floor((career.season - 1) / 2));
  return {
    name: RIVAL_NAME,
    number: FORMATION_6V6[STRIKER_SLOT].number,
    hairStyle: 'swept',
    hairColor: '#e5e7eb',
    skinTone: '#bc7951',
    bootColor: '#ef4444',
    attrs: {
      ...striker,
      pace: Math.min(20, striker.pace + 1 + growth),
      finishing: Math.min(20, striker.finishing + 2 + growth),
      dribbling: Math.min(20, striker.dribbling + 1 + growth),
      composure: Math.min(20, striker.composure + growth),
    },
  };
}

export function recordRivalMeeting(
  next: CareerState,
  before: CareerState,
  opponent: { id: string; name: string },
  competition: CareerCompetition,
  round: number,
  stats: MatchStats,
): void {
  if (!isRivalMatch(before, opponent.id, competition)) return;
  const former = before.rivalry;
  const home = stats.homeScore;
  const away = stats.awayScore;
  const meetings = (former?.meetings ?? 0) + 1;
  const cupResult = home === away ? stats.penaltyShootout?.userWon : undefined;
  const won = home > away || cupResult === true;
  const lost = home < away || cupResult === false;
  next.rivalry = {
    clubId: competition === 'international' ? former?.clubId : opponent.id,
    clubSeason: competition === 'international' ? former?.clubSeason : before.season,
    meetings,
    wins: (former?.wins ?? 0) + Number(won),
    draws: (former?.draws ?? 0) + Number(!won && !lost),
    losses: (former?.losses ?? 0) + Number(lost),
    last: { season: before.season, competition, opponent: opponent.name, home, away },
  };

  const rivalGoals = stats.playerStats?.find(player => player.team === 'away' && player.name === RIVAL_NAME)?.goals ?? 0;
  const prev = former?.last;
  const chapter = prev
    ? `Last time it ended ${prev.home}–${prev.away} in Season ${prev.season}. The rivals meet again!`
    : `A new rivalry begins. ${RIVAL_NAME} steps onto the pitch to face ${before.profile.name}.`;
  const finish = cupResult === undefined ? '' : won ? ' Won on penalties.' : ' Lost on penalties.';
  const article: FeedPost = {
    id: `rival-${before.season}-${meetings}`,
    author: 'Arena Manga Press',
    handle: '@arenamangapress',
    role: 'media',
    body: `${chapter} ${COMPETITION_NAMES[competition]} today: ${before.profile.name}’s side ${home}–${away} ${opponent.name}.${finish}${rivalGoals ? ` ${RIVAL_NAME} scored ${rivalGoals}.` : ''}`,
    matchTag: `RIVALRY · CHAPTER ${meetings}`,
    createdAtRound: round,
    season: before.season,
  };
  next.feed = [article, ...next.feed].slice(0, 24);
}
