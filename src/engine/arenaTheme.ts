export const ARENA_THEMES = [
  'div4', 'div3', 'div2', 'div1', 'arena-cup', 'champions-league',
  'continental-cup', 'nations-league', 'super-cup', 'world-cup-final',
] as const;

export type ArenaTheme = typeof ARENA_THEMES[number];

export function internationalArenaTheme(season: number, isWorldCup = season % 4 === 0): ArenaTheme {
  if (isWorldCup) return 'world-cup-final';
  if (season % 4 === 1) return 'continental-cup';
  if (season % 4 === 2) return 'nations-league';
  return 'super-cup';
}
