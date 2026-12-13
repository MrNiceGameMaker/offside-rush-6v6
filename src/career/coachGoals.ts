import type { MatchStats } from '../engine/types';
import type { ClubInfo, LeagueId } from './types';

type CoachGoalMetric =
  | 'userPassesCompleted'
  | 'userAssists'
  | 'userGoals'
  | 'userWallPasses'
  | 'userTacklesWon'
  | 'userRating';

export type CoachGoalStats = Pick<MatchStats, CoachGoalMetric>;

export interface CoachGoalTarget {
  metric: CoachGoalMetric;
  amount: number;
  label: string;
  instruction: string;
}

export interface CoachGoal {
  title: string;
  targets: readonly CoachGoalTarget[];
}

const passes: CoachGoalTarget = {
  metric: 'userPassesCompleted', amount: 3, label: 'Passes', instruction: 'complete 3 passes',
};
const assist: CoachGoalTarget = {
  metric: 'userAssists', amount: 1, label: 'Assists', instruction: 'make an assist',
};
const goal: CoachGoalTarget = {
  metric: 'userGoals', amount: 1, label: 'Goals', instruction: 'score a goal',
};
const wallPass: CoachGoalTarget = {
  metric: 'userWallPasses', amount: 1, label: 'Wall passes', instruction: 'complete a wall pass',
};
const tackle: CoachGoalTarget = {
  metric: 'userTacklesWon', amount: 1, label: 'Tackles', instruction: 'win a tackle',
};
const rating = (amount: number): CoachGoalTarget => ({
  metric: 'userRating', amount, label: 'Rating', instruction: `reach a ${amount} match rating`,
});

const passingGoal: CoachGoal = { title: 'Coach bonus', targets: [passes, assist] };
const wallGoal: CoachGoal = { title: 'Coach bonus', targets: [wallPass, goal] };
const tackleGoal: CoachGoal = { title: 'Coach bonus', targets: [tackle, rating(7.2)] };
const ratingGoal: CoachGoal = { title: 'Coach bonus', targets: [rating(7.5)] };
const attackingGoal: CoachGoal = { title: 'Coach bonus', targets: [goal, assist, passes] };

export const CUP_BOUNTY_GOAL: CoachGoal = { title: 'Cup bounty', targets: [goal] };
export const LEAGUE_BONUS_SCALE: Record<LeagueId, number> = { div4: 1, div3: 2.4, div2: 6, div1: 18 };

export function getCoachGoal(club: ClubInfo): CoachGoal {
  const brief = club.coachGoal.toLowerCase();
  if (brief.includes('tackle')) return tackleGoal;
  if (brief.includes('board') || brief.includes('wall')) return wallGoal;
  if (brief.includes('pass') || brief.includes('combination') || brief.includes('tempo')) return passingGoal;
  if (brief.includes('7.5')) return ratingGoal;
  return attackingGoal;
}

export function coachGoalReached(goal: CoachGoal, stats: CoachGoalStats): boolean {
  return goal.targets.some(target => stats[target.metric] >= target.amount);
}

export function getCoachGoalBonus(league: LeagueId): number {
  return Math.round(30 * LEAGUE_BONUS_SCALE[league]);
}
