import type { CareerState } from './types';

export function sponsorsAvailable(career: CareerState): boolean {
  return career.season > 1 || career.currentRound > 14 || Boolean(career.sponsorBreakthrough);
}

export function canSignSponsor(career: CareerState, brand: SponsorBrand): boolean {
  return sponsorsAvailable(career) && !career.activeSponsor &&
    career.followers >= brand.minFollowers && leagueIdToNumericTier(career.leagueId) <= brand.minLeagueTier;
}

export interface SponsorBrand {
  id: string;
  name: string;
  icon: string;
  category: string;
  minFollowers: number;
  minLeagueTier: 1 | 2 | 3 | 4; // 4 = Div 4+, 3 = Div 3+, 2 = Div 2+, 1 = Div 1 only
  durationMatches: number;
  signingBonus: number;
  perMatchCoins: number;
  perGoalCoins: number;
  mvpBonusCoins: number;
  tagline: string;
}

export const SPONSOR_BRANDS: SponsorBrand[] = [
  {
    id: 'sp_streetkick',
    name: 'StreetKick Energy',
    icon: '⚡',
    category: 'Energy Drink',
    minFollowers: 120,
    minLeagueTier: 4,
    durationMatches: 10,
    signingBonus: 180,
    perMatchCoins: 45,
    perGoalCoins: 20,
    mvpBonusCoins: 60,
    tagline: 'Reliable cash every match for rising cage ballers.',
  },
  {
    id: 'sp_corner_grill',
    name: 'GoalLine Grill',
    icon: '🍔',
    category: 'Local Restaurant',
    minFollowers: 200,
    minLeagueTier: 4,
    durationMatches: 10,
    signingBonus: 120,
    perMatchCoins: 20,
    perGoalCoins: 55,
    mvpBonusCoins: 90,
    tagline: 'Goal-hunter deal: huge coin payout every time you score!',
  },
  {
    id: 'sp_voltbolt',
    name: 'VoltBolt Boots',
    icon: '👟',
    category: 'Pro Footwear',
    minFollowers: 1200,
    minLeagueTier: 3,
    durationMatches: 12,
    signingBonus: 1400,
    perMatchCoins: 140,
    perGoalCoins: 120,
    mvpBonusCoins: 280,
    tagline: 'Official boot partner — explosive bonuses for prolific strikers.',
  },
  {
    id: 'sp_pulsefit',
    name: 'PulseFit Athletic',
    icon: '💪',
    category: 'Sportswear',
    minFollowers: 2500,
    minLeagueTier: 3,
    durationMatches: 12,
    signingBonus: 2200,
    perMatchCoins: 240,
    perGoalCoins: 70,
    mvpBonusCoins: 420,
    tagline: 'High guaranteed weekly media pay + massive MVP payouts.',
  },
  {
    id: 'sp_apexchrono',
    name: 'ApexChrono Swiss',
    icon: '⌚',
    category: 'Luxury Watches',
    minFollowers: 12000,
    minLeagueTier: 2,
    durationMatches: 12,
    signingBonus: 8500,
    perMatchCoins: 720,
    perGoalCoins: 280,
    mvpBonusCoins: 1100,
    tagline: 'Prestige endorsement with elite guaranteed match retainers.',
  },
  {
    id: 'sp_nitrodrive',
    name: 'NitroDrive Motors',
    icon: '🏎',
    category: 'Supercars',
    minFollowers: 25000,
    minLeagueTier: 2,
    durationMatches: 12,
    signingBonus: 12000,
    perMatchCoins: 480,
    perGoalCoins: 650,
    mvpBonusCoins: 1600,
    tagline: 'Pure striker adrenaline — massive rewards for goals & MVPs!',
  },
  {
    id: 'sp_sovereign_air',
    name: 'Sovereign Airways',
    icon: '✈',
    category: 'Global Aviation',
    minFollowers: 120000,
    minLeagueTier: 1,
    durationMatches: 14,
    signingBonus: 65000,
    perMatchCoins: 3800,
    perGoalCoins: 1400,
    mvpBonusCoins: 5500,
    tagline: 'Division 1 flagship global airline partner.',
  },
  {
    id: 'sp_aurelia_crown',
    name: 'Aurelia Crown GOAT',
    icon: '👑',
    category: 'Global Icon Brand',
    minFollowers: 500000,
    minLeagueTier: 1,
    durationMatches: 14,
    signingBonus: 250000,
    perMatchCoins: 9500,
    perGoalCoins: 4200,
    mvpBonusCoins: 15000,
    tagline: 'The richest endorsement in world football — reserved for icons.',
  },
];

export function getSponsorBrand(id: string): SponsorBrand | undefined {
  return SPONSOR_BRANDS.find((b) => b.id === id);
}

export function leagueIdToNumericTier(leagueId: 'div4' | 'div3' | 'div2' | 'div1'): 1 | 2 | 3 | 4 {
  return leagueId === 'div1' ? 1 : leagueId === 'div2' ? 2 : leagueId === 'div3' ? 3 : 4;
}
