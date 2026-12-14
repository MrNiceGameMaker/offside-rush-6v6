import type { ArenaTheme } from '../engine/arenaTheme';

export interface ArenaStyle {
  sign: string;
  surface: string;
  frame: string;
  dark: string;
  accent: string;
  trim: string;
  banding: 'lengthwise' | 'across' | 'diagonal' | 'checker' | 'rings';
  crest: 'bolt' | 'shield' | 'diamond' | 'crown' | 'cup' | 'star' | 'globe' | 'nations' | 'sun';
  rail: 'mesh' | 'segments' | 'neon';
  matte?: boolean;
}

// Keep markings and game geometry common. Flooring, painted crests, boards and lighting carry each identity.
export const ARENA_STYLES: Record<ArenaTheme, ArenaStyle> = {
  div4: {
    sign: 'DIVISION 4', surface: '#225f49', frame: '#3b2a21', dark: '#191713',
    accent: '#ffd589', trim: '#b56f48', banding: 'across', crest: 'bolt', rail: 'mesh',
  },
  div3: {
    sign: 'DIVISION 3', surface: '#3d566e', frame: '#20324a', dark: '#101929',
    accent: '#b7ebff', trim: '#4dbbcc', banding: 'checker', crest: 'shield', rail: 'segments', matte: true,
  },
  div2: {
    sign: 'DIVISION 2', surface: '#165856', frame: '#1c363b', dark: '#101d29',
    accent: '#78ffe4', trim: '#ffb95c', banding: 'diagonal', crest: 'diamond', rail: 'segments', matte: true,
  },
  div1: {
    sign: 'DIVISION 1', surface: '#225741', frame: '#151b31', dark: '#101424',
    accent: '#ebf9ff', trim: '#fbc96c', banding: 'lengthwise', crest: 'crown', rail: 'neon',
  },
  'arena-cup': {
    sign: 'ARENA CUP', surface: '#48322f', frame: '#2d1717', dark: '#210e16',
    accent: '#ffdfa0', trim: '#ff6c4d', banding: 'diagonal', crest: 'cup', rail: 'neon', matte: true,
  },
  'champions-league': {
    sign: 'CHAMPIONS LEAGUE', surface: '#212a4d', frame: '#101636', dark: '#0d1229',
    accent: '#b2f4ff', trim: '#777aff', banding: 'rings', crest: 'star', rail: 'neon', matte: true,
  },
  'continental-cup': {
    sign: 'CONTINENTAL CUP', surface: '#184d50', frame: '#143133', dark: '#101b20',
    accent: '#b3ffdf', trim: '#eac485', banding: 'rings', crest: 'globe', rail: 'segments', matte: true,
  },
  'nations-league': {
    sign: 'NATIONS LEAGUE', surface: '#342d50', frame: '#1b1a35', dark: '#141127',
    accent: '#a0f8ff', trim: '#fd85d6', banding: 'checker', crest: 'nations', rail: 'neon', matte: true,
  },
  'super-cup': {
    sign: 'SUPER CUP', surface: '#503924', frame: '#342617', dark: '#20151b',
    accent: '#fff1a1', trim: '#f38b67', banding: 'lengthwise', crest: 'sun', rail: 'neon', matte: true,
  },
  'world-cup-final': {
    sign: 'WORLD CUP', surface: '#171922', frame: '#0c1120', dark: '#080913',
    accent: '#4cfaff', trim: '#d077ff', banding: 'lengthwise', crest: 'bolt', rail: 'neon', matte: true,
  },
};
