import { getOpponentTierProfile } from './constants';
import type { MatchDifficulty, OpponentTier } from './types';

export const MATCH_DIFFICULTIES = {
  rookie: {
    label: 'Rookie',
    help: 'Slower timing bar, bigger green zone and more space to play.',
    meterSpeed: 0.73,
    shotWindow: 1.26,
    pressure: 0.82,
  },
  standard: {
    label: 'Standard',
    help: 'Classic timing and pressure for each division.',
    meterSpeed: 1,
    shotWindow: 1,
    pressure: 1,
  },
  elite: {
    label: 'Elite',
    help: 'Faster timing bar and defenders who close you down sooner.',
    meterSpeed: 1.16,
    shotWindow: 0.87,
    pressure: 1.17,
  },
} satisfies Record<MatchDifficulty, { label: string; help: string; meterSpeed: number; shotWindow: number; pressure: number }>;

export function awayDifficultyProfile(tier: OpponentTier, difficulty: MatchDifficulty = 'standard') {
  const base = getOpponentTierProfile(tier);
  if (difficulty === 'standard') return base;
  const { pressure } = MATCH_DIFFICULTIES[difficulty];
  return {
    ...base,
    pressSpeedFactor: base.pressSpeedFactor * pressure,
    personalZoneDist: base.personalZoneDist * pressure,
    markCushion: base.markCushion / pressure,
  };
}
