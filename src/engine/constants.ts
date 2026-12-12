import { MatchConfig, OpponentTier, OpponentTierProfile, PlayerPersonality, PlayerRole, TeamSide, Vec2 } from './types';

/** Returns +1 if team attacks right (+x), -1 if team attacks left (-x). Flips in 2nd half! */
export function getTeamAttackDir(team: TeamSide, half: 1 | 2): 1 | -1 {
  const firstHalfDir: 1 | -1 = team === 'home' ? 1 : -1;
  return half === 1 ? firstHalfDir : firstHalfDir === 1 ? -1 : 1;
}

/** Spacious indoor 6v6 arena dimensions in logical meters */
export const PITCH_LENGTH = 72;
export const PITCH_WIDTH = 44;
export const HALF_LENGTH = PITCH_LENGTH / 2; // 36
export const HALF_WIDTH = PITCH_WIDTH / 2;   // 22

export const GOAL_WIDTH = 7.0;
export const HALF_GOAL_WIDTH = GOAL_WIDTH / 2; // 3.5
export const GOAL_HEIGHT = 2.55;
export const GOAL_DEPTH = 2.6;

export const PENALTY_AREA_LENGTH = 11.5;
export const PENALTY_AREA_WIDTH = 19.0;
/** MISL hockey-rink rounded corner board radius (m) */
export const CORNER_RADIUS = 7.5;

/** Core simulation timing */
export const FIXED_DT = 1 / 60;
export const FIXED_DT_MS = FIXED_DT * 1000;

/** Control system defaults (Section 2 of spec) */
export const DEFAULT_PASS_HOLD_THRESHOLD_MS = 180;
export const INPUT_DEADZONE = 0.16;

/** Pass target selection tuning */
export const PASS_MAX_RANGE = 42;
export const PASS_MIN_RANGE = 1.8;
export const PASS_MAX_ANGLE_RAD = (62 * Math.PI) / 180;

/** Physics constants */
export const PLAYER_RADIUS = 0.72;
export const BALL_RADIUS = 0.35;
export const GRAVITY = 12.2;

export const OUTFIELD_MAX_SPEED = 8.4;
export const USER_MAX_SPEED = 9.6;
export const GK_MAX_SPEED = 7.3;
export const DRIBBLE_SPEED_FACTOR = 0.89;

export const PLAYER_ACCEL = 36;
export const PLAYER_FRICTION = 14;

export const BALL_GROUND_DRAG = 0.8;
export const BALL_AIR_DRAG = 0.2;
export const WALL_RESTITUTION = 0.82;
export const GROUND_BOUNCE_RESTITUTION = 0.58;

/** Shot & pass speeds (m/s) */
export const PASS_MIN_SPEED = 18.0;
export const PASS_MAX_SPEED = 35.0;
export const QUICK_SHOT_SPEED = 24.0;
export const CHARGED_SHOT_MIN_SPEED = 26.0;
export const CHARGED_SHOT_MAX_SPEED = 34.5;

/** Tackle tuning */
export const TACKLE_DURATION = 0.24;
export const TACKLE_SPEED = 13.8;
export const TACKLE_COOLDOWN = 0.72;
export const TACKLE_MISS_RECOVERY = 0.42;
export const TACKLE_REACH = 1.75;

/** Default match configuration (Tier 3 = current middle for Player, Team & Opponent) */
export const DEFAULT_MATCH_CONFIG: MatchConfig = {
  mode: 'trial',
  userTier: 3,
  homeTier: 3,
  opponentTier: 3,
  passHoldThresholdMs: DEFAULT_PASS_HOLD_THRESHOLD_MS,
  halfDurationSec: 75,
  trialDurationSec: 30,
};

/** 5-Tier scaling for the User's own player (Tier 3 = 1.0x current baseline) */
export interface UserTierProfile {
  tier: OpponentTier;
  label: string;
  speedMult: number;
  shotWindowBonus: number;
  shotPowerBonus: number;
}

export const USER_TIERS: Record<OpponentTier, UserTierProfile> = {
  1: { tier: 1, label: 'Lv 1 · Rookie', speedMult: 0.82, shotWindowBonus: -0.07, shotPowerBonus: -0.1 },
  2: { tier: 2, label: 'Lv 2 · Prospect', speedMult: 0.91, shotWindowBonus: -0.03, shotPowerBonus: -0.05 },
  3: { tier: 3, label: 'Lv 3 · Starter', speedMult: 1.0, shotWindowBonus: 0, shotPowerBonus: 0 },
  4: { tier: 4, label: 'Lv 4 · Star', speedMult: 1.08, shotWindowBonus: 0.04, shotPowerBonus: 0.05 },
  5: { tier: 5, label: 'Lv 5 · Legend', speedMult: 1.16, shotWindowBonus: 0.08, shotPowerBonus: 0.1 },
};

export function getUserTierProfile(tier: OpponentTier): UserTierProfile {
  return USER_TIERS[tier] ?? USER_TIERS[3];
}

/** 5 Selectable Opponent Tiers (Tier 3 = Current Balanced Middle) */
export const OPPONENT_TIERS: Record<OpponentTier, OpponentTierProfile> = {
  1: {
    tier: 1,
    label: 'Lv 1 · Amateur',
    tagline: 'Slow pace, loose positioning, sloppy passes & wild shots',
    clubName: 'Dockside Rovers',
    clubShort: 'DKR',
    primary: '#ea580c',
    stripe: '#fb923c',
    shorts: '#1e293b',
    socks: '#ea580c',
    gkColor: '#a855f7',
    speedMult: 0.78,
    passErrorRad: 0.28,
    shotErrorRad: 0.34,
    decisionCooldown: 0.85,
    pressSpeedFactor: 0.72,
    markCushion: 4.8,
    personalZoneDist: 2.2,
    tackleExtraCooldown: 1.05,
    enableDoubleTeam: false,
    looseBackpedal: true,
    gkSkill: 0.76,
    feintSusceptibility: 1.0,
    gkFakeBiteRange: 26,
    gkFakeBiteDuration: 0.5,
    trickChance: 0,
  },
  2: {
    tier: 2,
    label: 'Lv 2 · Division 4',
    tagline: 'Below-average speed, wide gaps, inconsistent passing & finishing',
    clubName: 'Milltown FC',
    clubShort: 'MLT',
    primary: '#db2777',
    stripe: '#f472b6',
    shorts: '#f8fafc',
    socks: '#db2777',
    gkColor: '#14b8a6',
    speedMult: 0.88,
    passErrorRad: 0.15,
    shotErrorRad: 0.2,
    decisionCooldown: 0.66,
    pressSpeedFactor: 0.81,
    markCushion: 3.5,
    personalZoneDist: 3.0,
    tackleExtraCooldown: 0.72,
    enableDoubleTeam: false,
    looseBackpedal: true,
    gkSkill: 0.88,
    feintSusceptibility: 0.85,
    gkFakeBiteRange: 23,
    gkFakeBiteDuration: 0.44,
    trickChance: 0.12,
  },
  3: {
    tier: 3,
    label: 'Lv 3 · Balanced',
    tagline: 'Current middle ground — solid 1v1 defending and fair pace',
    clubName: 'Metro United',
    clubShort: 'MTU',
    primary: '#dc2626',
    stripe: '#ef4444',
    shorts: '#f8fafc',
    socks: '#dc2626',
    gkColor: '#0ea5e9',
    speedMult: 1.0,
    passErrorRad: 0.03,
    shotErrorRad: 0.05,
    decisionCooldown: 0.48,
    pressSpeedFactor: 0.9,
    markCushion: 2.45,
    personalZoneDist: 3.8,
    tackleExtraCooldown: 0.45,
    enableDoubleTeam: false,
    looseBackpedal: false,
    gkSkill: 1.0,
    feintSusceptibility: 0.65,
    gkFakeBiteRange: 19,
    gkFakeBiteDuration: 0.38,
    trickChance: 0.3,
  },
  4: {
    tier: 4,
    label: 'Lv 4 · Division 2',
    tagline: 'Fast, tight marking, crisp passing and clinical finishing',
    clubName: 'Apex Athletic',
    clubShort: 'APX',
    primary: '#7c3aed',
    stripe: '#a78bfa',
    shorts: '#0f172a',
    socks: '#7c3aed',
    gkColor: '#eab308',
    speedMult: 1.07,
    passErrorRad: 0.01,
    shotErrorRad: 0.02,
    decisionCooldown: 0.32,
    pressSpeedFactor: 0.98,
    markCushion: 1.7,
    personalZoneDist: 5.2,
    tackleExtraCooldown: 0.25,
    enableDoubleTeam: true,
    looseBackpedal: false,
    gkSkill: 1.08,
    feintSusceptibility: 0.38,
    gkFakeBiteRange: 13.5,
    gkFakeBiteDuration: 0.26,
    trickChance: 0.55,
  },
  5: {
    tier: 5,
    label: 'Lv 5 · Elite',
    tagline: 'Explosive pace, relentless press, laser passes & elite keeper',
    clubName: 'Crown City',
    clubShort: 'CRW',
    primary: '#0284c7',
    stripe: '#38bdf8',
    shorts: '#0f172a',
    socks: '#0284c7',
    gkColor: '#f43f5e',
    speedMult: 1.14,
    passErrorRad: 0,
    shotErrorRad: 0,
    decisionCooldown: 0.22,
    pressSpeedFactor: 1.04,
    markCushion: 1.25,
    personalZoneDist: 6.5,
    tackleExtraCooldown: 0.14,
    enableDoubleTeam: true,
    looseBackpedal: false,
    gkSkill: 1.16,
    feintSusceptibility: 0.18,
    gkFakeBiteRange: 9.5,
    gkFakeBiteDuration: 0.2,
    trickChance: 0.8,
  },
};

export function getOpponentTierProfile(tier: OpponentTier): OpponentTierProfile {
  return OPPONENT_TIERS[tier] ?? OPPONENT_TIERS[3];
}

/** 6v6 indoor formation anchors for home team attacking +x, with distinct pace per role */
export interface RosterSlot {
  role: PlayerRole;
  personality: PlayerPersonality;
  number: number;
  homeName: string;
  awayName: string;
  anchor: Vec2;
  homeSpeed: number;
  awaySpeed: number;
  homeSkin: string;
  awaySkin: string;
  homeHair: string;
  awayHair: string;
  isUser?: boolean;
}

export const FORMATION_6V6: RosterSlot[] = [
  {
    role: 'GK',
    personality: 'playmaker',
    number: 1,
    homeName: 'Keller',
    awayName: 'Varga',
    anchor: { x: -33.2, y: 0 },
    homeSpeed: 7.6,
    awaySpeed: 7.5,
    homeSkin: '#f1c27d',
    awaySkin: '#e0ac69',
    homeHair: '#4a3728',
    awayHair: '#1f2937',
  },
  {
    role: 'LD',
    personality: 'balanced',
    number: 4,
    homeName: 'Silva',
    awayName: 'Novak',
    anchor: { x: -17.0, y: -9.0 },
    homeSpeed: 8.3,
    awaySpeed: 7.75,
    homeSkin: '#c68642',
    awaySkin: '#f5cfa0',
    homeHair: '#18181b',
    awayHair: '#713f12',
  },
  {
    role: 'RD',
    personality: 'balanced',
    number: 5,
    homeName: 'Bauer',
    awayName: 'Costa',
    anchor: { x: -17.0, y: 9.0 },
    homeSpeed: 8.25,
    awaySpeed: 7.7,
    homeSkin: '#f5cfa0',
    awaySkin: '#c68642',
    homeHair: '#92400e',
    awayHair: '#18181b',
  },
  {
    role: 'CM',
    personality: 'playmaker',
    number: 8,
    homeName: 'Mendes',
    awayName: 'Kovacs',
    anchor: { x: -2.5, y: 0 },
    homeSpeed: 8.6,
    awaySpeed: 8.05,
    homeSkin: '#d99b66',
    awaySkin: '#f1c27d',
    homeHair: '#1c1917',
    awayHair: '#57534e',
  },
  {
    role: 'W',
    personality: 'balanced',
    number: 11,
    homeName: 'Okafor',
    awayName: 'Sato',
    anchor: { x: 11.5, y: -12.0 },
    homeSpeed: 9.3,
    awaySpeed: 8.4,
    homeSkin: '#8d5524',
    awaySkin: '#f1c27d',
    homeHair: '#09090b',
    awayHair: '#111827',
  },
  {
    role: 'ST',
    personality: 'selfish',
    number: 9,
    homeName: 'You',
    awayName: 'Moretti',
    anchor: { x: 14.5, y: 3.5 },
    homeSpeed: USER_MAX_SPEED,
    awaySpeed: 8.35,
    homeSkin: '#e0ac69',
    awaySkin: '#f5cfa0',
    homeHair: '#292524',
    awayHair: '#3f2e21',
    isUser: true,
  },
];

export const HOME_CLUB = {
  name: 'Harbor FC',
  short: 'HBR',
  primary: '#16a34a',
  stripe: '#22c55e',
  shorts: '#0f172a',
  socks: '#16a34a',
  accent: '#bbf7d0',
  gkColor: '#f59e0b',
};

export const AWAY_CLUB = {
  name: 'Metro United',
  short: 'MTU',
  primary: '#dc2626',
  stripe: '#ef4444',
  shorts: '#f8fafc',
  socks: '#dc2626',
  accent: '#fecaca',
  gkColor: '#0ea5e9',
};

export const TRICK_BOOTS = '#03f5db';
export const TRICK_BOOTS_ID = 'boot_trick_master';
