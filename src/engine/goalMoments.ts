import type { GoalFlavor, MatchState } from './types';

export const GOAL_IMPACT_SECONDS = 0.64;

export function goalCelebrationSeconds(state: Pick<MatchState, 'lastGoalKind' | 'lastGoalByUser'>): number {
  const clutch = state.lastGoalKind === 'clutch_winner' || state.lastGoalKind === 'clutch_equalizer';
  return clutch ? 3.1 : state.lastGoalByUser ? 2.4 : 1.9;
}

export function goalImpactElapsed(state: Pick<MatchState, 'lastGoalKind' | 'lastGoalByUser' | 'phaseTimer'>): number {
  return Math.max(0, goalCelebrationSeconds(state) - state.phaseTimer);
}

const MOMENTS: Record<Exclude<GoalFlavor, 'normal'>, { art: string; title: string; color: string }> = {
  power: { art: 'goals/rocket.webp', title: 'ROCKET SHOT!', color: '#fb923c' },
  header: { art: 'goals/header.webp?v=2', title: 'TOWERING HEADER!', color: '#5eead4' },
  bicycle: { art: 'manga-bicycle.jpg', title: 'BICYCLE KICK!', color: '#38bdf8' },
  hattrick: { art: 'manga-hattrick.jpg', title: 'HAT-TRICK!', color: '#facc15' },
  clutch_winner: { art: 'goals/winner.webp', title: 'LAST-SECOND WINNER!', color: '#facc15' },
  clutch_equalizer: { art: 'goals/fist.webp', title: 'BACK IN IT!', color: '#f8b4e9' },
  team: { art: 'goals/team.webp', title: 'TEAM GOAL!', color: '#67e8f9' },
  wall: { art: 'goals/team.webp', title: 'BOUNCE PLAY!', color: '#5eead4' },
};

const REGULAR_MOMENTS = [
  { art: 'goals/slide.webp', title: 'GOOOAL!', color: '#facc15' },
  { art: 'goals/fist.webp', title: 'WHAT A FINISH!', color: '#f8b4e9' },
  { art: 'manga-goal.jpg', title: 'GOAL!', color: '#a5f3fc' },
];

export interface GoalCelebration {
  flavor: GoalFlavor;
  art: string;
  title: string;
  color: string;
  scorer: string;
  assist?: string;
  goalCount?: number;
}

export function getGoalFlavor(state: MatchState): GoalFlavor {
  if (state.lastScorerTeam !== 'home') return 'normal';
  const kind = state.lastGoalKind;
  if (kind === 'clutch_winner' || kind === 'clutch_equalizer' || kind === 'hattrick') return kind;
  const finalMoments = (state.half === 2 || state.config.mode === 'trial') && state.clockSec <= 5;
  if (finalMoments && state.stats.homeScore === state.stats.awayScore + 1) return 'clutch_winner';
  if (finalMoments && state.stats.homeScore === state.stats.awayScore) return 'clutch_equalizer';
  if (state.ball.lastShotKind === 'bicycle' || state.ball.lastShotKind === 'header' || state.ball.lastShotKind === 'power') {
    return state.ball.lastShotKind;
  }
  if (state.lastGoalViaWall) return 'wall';
  if (state.lastGoalAssist) return 'team';
  return 'normal';
}

export function getGoalCelebration(state: MatchState): GoalCelebration | null {
  if (state.phase !== 'goal_scored' || state.lastScorerTeam !== 'home') return null;
  const flavor = getGoalFlavor(state);
  // Small routine teammate goals stay on the scoreboard. Special goals still get a panel.
  if (flavor === 'normal' && !state.lastGoalByUser) return null;
  const away = state.config.awayClub?.short ?? '';
  const fixture = [...away].reduce((total, char) => total + char.charCodeAt(0), 0);
  const index = (fixture + state.stats.homeScore - 1 + REGULAR_MOMENTS.length) % REGULAR_MOMENTS.length;
  const scene = flavor === 'normal' ? REGULAR_MOMENTS[index] : MOMENTS[flavor];
  return {
    ...scene,
    flavor,
    art: `./assets/${scene.art}`,
    scorer: state.lastScorerName ?? 'Goal scored',
    assist: state.lastGoalAssist,
    goalCount: state.lastGoalByUser ? state.lastGoalCount : undefined,
  };
}
