import type { MatchDifficulty } from './engine/types';

export interface GameSettings {
  moveSide: 'left' | 'right';
  sensitivity: 'low' | 'normal' | 'high';
  vibration: boolean;
  graphics: 'full' | 'lite';
  difficulty: MatchDifficulty;
}

const SETTINGS_KEY = 'goal_giant_options_v1';
export const DEFAULT_SETTINGS: GameSettings = {
  moveSide: 'left',
  sensitivity: 'normal',
  vibration: true,
  graphics: 'full',
  difficulty: 'standard',
};

export const JOYSTICK_TRAVEL: Record<GameSettings['sensitivity'], number> = {
  low: 64,
  normal: 48,
  high: 34,
};

export function loadGameSettings(): GameSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Partial<GameSettings>;
    return {
      moveSide: saved.moveSide === 'right' ? 'right' : 'left',
      sensitivity: saved.sensitivity === 'high' || saved.sensitivity === 'low' ? saved.sensitivity : 'normal',
      vibration: saved.vibration !== false,
      graphics: saved.graphics === 'lite' ? 'lite' : 'full',
      difficulty: saved.difficulty === 'rookie' || saved.difficulty === 'elite' ? saved.difficulty : 'standard',
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveGameSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // The options still apply for the current session.
  }
}
