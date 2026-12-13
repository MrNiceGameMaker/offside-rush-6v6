import type { MatchStats } from '../engine/types';
import type { CareerState, LeagueId } from './types';

type CoachGoalMetric =
  | 'userPassesCompleted'
  | 'userTacklesWon'
  | 'userShots'
  | 'userDistanceM'
  | 'userWallPasses'
  | 'userGoals'
  | 'userAssists'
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
  rule: 'any' | 'all';
  targets: readonly CoachGoalTarget[];
}

interface CoachMission extends CoachGoal {
  id: string;
  tier: number;
}

export interface CoachMissionProgress {
  mastery: number;
  retryId?: string;
  recent: string[];
}

const RECENT_LIMIT = 16;
const MAX_TIER = 5;

function target(metric: CoachGoalMetric, amount: number, label: string, instruction: string): CoachGoalTarget {
  return { metric, amount, label, instruction };
}

function countText(amount: number, singular: string, plural = `${singular}s`): string {
  return `${amount} ${amount === 1 ? singular : plural}`;
}

interface TargetFamily {
  make: (amount: number) => CoachGoalTarget;
  // [required amount, difficulty]. Keep the highest goals within a match's normal playing time.
  levels: readonly (readonly [amount: number, tier: number])[];
}

const FAMILIES: readonly TargetFamily[] = [
  { make: n => target('userPassesCompleted', n, 'Passes', `complete ${countText(n, 'pass', 'passes')}`),
    levels: [[2, 0], [3, 1], [4, 2], [5, 2], [6, 3], [7, 3], [8, 4], [9, 4]] },
  { make: n => target('userTacklesWon', n, 'Tackles', `win ${countText(n, 'tackle')}`),
    levels: [[1, 0], [2, 1], [3, 2], [4, 3], [5, 4]] },
  { make: n => target('userGoals', n, 'Goals', `score ${countText(n, 'goal')}`),
    levels: [[1, 2], [2, 3], [3, 4], [4, 4]] },
  { make: n => target('userWallPasses', n, 'Wall plays', `make ${countText(n, 'wall play')}`),
    levels: [[1, 1], [2, 2], [3, 3], [4, 4]] },
  { make: n => target('userAssists', n, 'Assists', `make ${countText(n, 'assist')}`),
    levels: [[1, 2], [2, 3], [3, 4]] },
  { make: n => target('userRating', n, 'Rating', `earn a ${n.toFixed(1)} match rating`),
    levels: [[6.5, 1], [7, 1], [7.5, 2], [8, 2], [8.5, 3], [9, 4]] },
  { make: n => target('userShots', n, 'Shots', `take ${countText(n, 'shot')}`),
    levels: [[1, 0], [2, 1], [3, 1], [4, 2], [5, 3], [6, 4]] },
  { make: n => target('userDistanceM', n, 'Run (m)', `cover ${n} metres`),
    levels: [[140, 0], [200, 1], [280, 1], [360, 2], [450, 3], [550, 4]] },
];

function mission(tier: number, rule: CoachGoal['rule'], targets: readonly CoachGoalTarget[]): CoachMission {
  return {
    id: [rule, ...targets.map(({ metric, amount }) => `${metric}:${amount}`)].join('/'),
    title: 'Coach bonus',
    rule,
    tier,
    targets,
  };
}

function buildMissions(): CoachMission[] {
  const missions: CoachMission[] = [];
  for (const [i, family] of FAMILIES.entries()) {
    for (const [amount, tier] of family.levels) {
      const first = family.make(amount);
      missions.push(mission(tier, 'all', [first]));
      for (const other of FAMILIES.slice(i + 1)) {
        for (const [otherAmount, otherTier] of other.levels) {
          const gap = Math.abs(tier - otherTier);
          if (gap > 2) continue;
          const second = other.make(otherAmount);
          // Avoid pairs such as two goals and one shot, where one target usually implies the other.
          if (first.metric === 'userGoals' && second.metric === 'userShots' && second.amount <= first.amount) continue;
          if (first.metric === 'userPassesCompleted' && second.metric === 'userAssists' && first.amount <= second.amount) continue;
          // A choice links two similarly demanding tasks. A combined mission needs both.
          if (gap <= 1) missions.push(mission(Math.min(tier, otherTier), 'any', [first, second]));
          missions.push(mission(Math.max(tier, otherTier) + 1, 'all', [first, second]));
        }
      }
    }
  }
  return missions;
}

export const COACH_MISSIONS: readonly CoachMission[] = buildMissions();
const byId = new Map(COACH_MISSIONS.map(entry => [entry.id, entry]));
const byTier = Array.from({ length: MAX_TIER + 1 }, (_, tier) => COACH_MISSIONS.filter(entry => entry.tier === tier));
const starterMissions = byTier[0].filter(entry => entry.targets.length === 1);

const goal = target('userGoals', 1, 'Goals', 'score a goal');
export const CUP_BOUNTY_GOAL: CoachGoal = { title: 'Cup bounty', rule: 'all', targets: [goal] };
export const LEAGUE_BONUS_SCALE: Record<LeagueId, number> = { div4: 1, div3: 2.4, div2: 6, div1: 18 };

function missionProgress(career: CareerState): CoachMissionProgress {
  // Existing careers start at a reasonable point for their experience.
  return career.coachMissionProgress ?? { mastery: Math.min(16, (career.season - 1) * 2), recent: [] };
}

export function getCoachGoal(career: CareerState): CoachMission {
  const progress = missionProgress(career);
  const retry = progress.retryId && byId.get(progress.retryId);
  if (retry) return retry;

  const appearances = career.seasonStats.appearances;
  const previous = byId.get(progress.recent.at(-1) ?? '');
  if (career.season === 1 && appearances < 4) {
    const available = starterMissions.find(entry => !progress.recent.includes(entry.id));
    if (available) return available;
  }

  const played = (career.season - 1) * 14 + appearances;
  const experienceBonus = Math.min(progress.mastery, Math.floor((career.season - 1) / 3));
  const tier = Math.min(MAX_TIER, Math.floor((played + 1) / 5), Math.floor((progress.mastery + experienceBonus) / 6));
  const fresh = byTier[tier].filter(entry => !progress.recent.includes(entry.id));
  const varied = fresh.filter(entry =>
    !previous || entry.targets.some(current => !previous.targets.some(last => current.metric === last.metric)),
  );
  const pool = varied.length ? varied : fresh.length ? fresh : byTier[tier];
  const seed = career.season * 257 + career.currentRound * 97 + progress.mastery * 17;
  return pool[seed % pool.length];
}

export function recordCoachMission(career: CareerState, assigned: CoachMission, completed: boolean): CoachMissionProgress {
  const progress = missionProgress(career);
  if (!completed && progress.retryId !== assigned.id) {
    return { ...progress, retryId: assigned.id };
  }
  return {
    mastery: Math.max(0, Math.min(30, progress.mastery + (completed ? 1 : -2))),
    recent: [...progress.recent, assigned.id].slice(-RECENT_LIMIT),
  };
}

export function coachGoalReached(goal: CoachGoal, stats: CoachGoalStats): boolean {
  const reached = (entry: CoachGoalTarget) => stats[entry.metric] >= entry.amount;
  return goal.rule === 'all' ? goal.targets.every(reached) : goal.targets.some(reached);
}

export function coachGoalInstructions(goal: CoachGoal): string {
  const instruction = goal.targets.map(entry => entry.instruction).join(goal.rule === 'all' ? ' and ' : ' or ');
  return instruction.charAt(0).toUpperCase() + instruction.slice(1);
}

export function getCoachGoalBonus(league: LeagueId): number {
  return Math.round(30 * LEAGUE_BONUS_SCALE[league]);
}
