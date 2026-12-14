import { TRICK_BOOTS, TRICK_BOOTS_ID } from '../engine/constants';
import { recordRivalMeeting } from './rivalry';
import { DEFAULT_PLAYER_NATIONALITY } from './countries';
import {
  createRookieUserAttributes,
  getAgeAttributeCap,
  getAttributeUpgradeCost,
  getOverallRating,
  getUserOverallRating,
  USER_ATTRIBUTE_KEYS,
} from '../engine/attributes';
import { FORMATION_6V6 } from '../engine/constants';
import { MatchStats } from '../engine/types';
import {
  getClub,
  getClubRosterAttributes,
  getClubRosterNames,
  getHigherLeague,
  INITIAL_LEAGUE_CLUBS,
  LEAGUE_NAMES,
  LEAGUE_ORDER,
  SHOP_ITEMS,
  STARTING_CLUB_ID,
} from './clubs';
import {
  CHAMPIONS_LEAGUE_CLUB_IDS,
  getInternationalTournamentMeta,
  NationalTeamInfo,
  POWERHOUSE_NATIONS,
  resolveNationalTeam,
} from './tournaments';
import { MANGA_DILEMMAS, pickDilemmaForRound } from './dilemmas';
import { canSignSponsor, getSponsorBrand } from './sponsors';
import { coachGoalReached, CUP_BOUNTY_GOAL, getCoachGoal, getCoachGoalBonus, LEAGUE_BONUS_SCALE, recordCoachMission } from './coachGoals';
import {
  CareerState,
  ChampionsLeagueState,
  ClubInfo,
  CupBracketMatch,
  CupMatchState,
  FeedPost,
  FixtureMatch,
  InternationalMatch,
  InternationalTeamRef,
  InternationalTournamentState,
  LeagueId,
  LeagueMovement,
  LeagueState,
  PlayerProfile,
  ScheduleRound,
  SeasonSummary,
  SocialNetworksState,
  StandingRow,
  TransferOffer,
  UpgradeKey,
} from './types';

export function formatCompactCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 1 : 2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return `${Math.round(n)}`;
}

/**
 * Social-media fame directly boosts contract wages & transfer offers:
 * As you grow from 100 fans to millions across InstaPitch, KickTok, ChirpX & PitchTube,
 * clubs pay far more for your commercial pull (and future sponsors!).
 */
export function getSocialContractMultiplier(followers: number): number {
  if (followers <= 100) return 1.0;
  const logStep = Math.log10(Math.max(100, followers)) - 2;
  return Number(Math.min(16, 1 + logStep * 0.45 + logStep * logStep * 0.48).toFixed(2));
}

export function getSocialFameTier(followers: number): {
  title: string;
  contractPct: number;
  prevAt: number;
  nextAt: number | null;
  nextTitle: string | null;
} {
  const contractPct = Math.round((getSocialContractMultiplier(followers) - 1) * 100);
  if (followers >= 5_000_000)
    return { title: 'GOAT Global Brand', contractPct, prevAt: 5_000_000, nextAt: null, nextTitle: null };
  if (followers >= 1_000_000)
    return { title: 'Global Icon', contractPct, prevAt: 1_000_000, nextAt: 5_000_000, nextTitle: 'GOAT Global Brand' };
  if (followers >= 200_000)
    return { title: 'National Sensation', contractPct, prevAt: 200_000, nextAt: 1_000_000, nextTitle: 'Global Icon' };
  if (followers >= 25_000)
    return { title: 'Division Star', contractPct, prevAt: 25_000, nextAt: 200_000, nextTitle: 'National Sensation' };
  if (followers >= 3_000)
    return { title: 'Viral Prospect', contractPct, prevAt: 3_000, nextAt: 25_000, nextTitle: 'Division Star' };
  if (followers >= 500)
    return { title: 'Local Buzz', contractPct, prevAt: 500, nextAt: 3_000, nextTitle: 'Viral Prospect' };
  return { title: 'Unknown Rookie', contractPct, prevAt: 0, nextAt: 500, nextTitle: 'Local Buzz' };
}

/** Exact per-item gameplay impact (shown on Store cards, Purchase Reveal & My Crib!) */
export function getShopItemBenefit(item: (typeof SHOP_ITEMS)[number]): {
  passiveCoinsPerMatch: number;
  passiveFansPerMatch: number;
  shortTag: string;
  detailLine: string;
} {
  if (item.category === 'boot' || item.category === 'hairStyle' || item.category === 'hairColor') {
    return {
      passiveCoinsPerMatch: 0,
      passiveFansPerMatch: 0,
      shortTag: '🎨 Live Striker Look',
      detailLine: 'Updates your anime Striker Portrait & on-pitch appearance immediately!',
    };
  }
  if (item.category === 'investment') {
    const coinsPerMatch = Math.max(15, Math.round(item.price * 0.012));
    return {
      passiveCoinsPerMatch: coinsPerMatch,
      passiveFansPerMatch: Math.max(8, Math.round((item.followerBonus ?? 150) * 0.03)),
      shortTag: `📈 +${formatCompactCount(coinsPerMatch)} Coins / match`,
      detailLine: `Pays +${formatCompactCount(coinsPerMatch)} passive Coins after EVERY league match forever!`,
    };
  }
  if (item.price <= 0) {
    return {
      passiveCoinsPerMatch: 0,
      passiveFansPerMatch: 0,
      shortTag: item.category === 'home' ? '🏠 Starter Crib' : '🚲 Starter Ride',
      detailLine: 'Your starting gear at age 16 — upgrade to boost your Lifestyle Clout & fanbase!',
    };
  }
  const passiveFans = Math.max(6, Math.round((item.followerBonus ?? Math.round(item.price * 0.08)) * 0.04));
  if (item.category === 'home') {
    return {
      passiveCoinsPerMatch: 0,
      passiveFansPerMatch: passiveFans,
      shortTag: `🏠 Crib Upgrade · +${formatCompactCount(passiveFans)} Fans/m`,
      detailLine: `Upgrades your My Crib stage & Matchday status + earns +${formatCompactCount(passiveFans)} organic Fans every match!`,
    };
  }
  if (item.category === 'car') {
    return {
      passiveCoinsPerMatch: 0,
      passiveFansPerMatch: passiveFans,
      shortTag: `🚗 Garage Ride · +${formatCompactCount(passiveFans)} Fans/m`,
      detailLine: `Parked in your My Crib Garage & Matchday card + earns +${formatCompactCount(passiveFans)} organic Fans every match!`,
    };
  }
  return {
    passiveCoinsPerMatch: 0,
    passiveFansPerMatch: passiveFans,
    shortTag: `✨ My Crib Display · +${formatCompactCount(passiveFans)} Fans/m`,
    detailLine: `Displayed permanently inside My Crib + generates +${formatCompactCount(passiveFans)} organic Fans every match!`,
  };
}

/** Aggregates all owned lifestyle, luxury & business perks for a career. */
export function getLifestylePerks(career: CareerState): {
  businessDividendPerMatch: number;
  lifestyleFansPerMatch: number;
  totalNetWorth: number;
  ownedLifestyleCount: number;
} {
  let businessDividendPerMatch = 0;
  let lifestyleFansPerMatch = 0;
  let totalNetWorth = career.coins;
  let ownedLifestyleCount = 0;

  for (const id of career.ownedItemIds) {
    const item = SHOP_ITEMS.find((i) => i.id === id);
    if (!item) continue;
    totalNetWorth += item.price;
    if (item.category !== 'boot' && item.category !== 'hairStyle' && item.category !== 'hairColor') {
      ownedLifestyleCount += 1;
    }
    const b = getShopItemBenefit(item);
    businessDividendPerMatch += b.passiveCoinsPerMatch;
    lifestyleFansPerMatch += b.passiveFansPerMatch;
  }

  return {
    businessDividendPerMatch,
    lifestyleFansPerMatch,
    totalNetWorth,
    ownedLifestyleCount,
  };
}

/** Single source of truth explaining EXACTLY how Social Media affects wages, match pay & scouts! */
export function getSocialImpactSummary(career: CareerState): {
  tierTitle: string;
  nextTierTitle: string | null;
  prevAt: number;
  nextAt: number | null;
  progressPct: number;
  wageMultiplier: number;
  contractPct: number;
  matchMediaCoins: number;
  viralScoutUnlocked: boolean;
  businessDividendPerMatch: number;
  lifestyleFansPerMatch: number;
} {
  const tier = getSocialFameTier(career.followers);
  const wageMultiplier = getSocialContractMultiplier(career.followers);
  const leagueBonusScale =
    career.leagueId === 'div1' ? 18 : career.leagueId === 'div2' ? 6 : career.leagueId === 'div3' ? 2.4 : 1;
  const matchMediaCoins = Math.round((wageMultiplier - 1) * 90 * leagueBonusScale);
  const progressPct =
    tier.nextAt === null
      ? 100
      : Math.max(
          0,
          Math.min(100, Math.round(((career.followers - tier.prevAt) / Math.max(1, tier.nextAt - tier.prevAt)) * 100)),
        );
  const lifestyle = getLifestylePerks(career);

  return {
    tierTitle: tier.title,
    nextTierTitle: tier.nextTitle,
    prevAt: tier.prevAt,
    nextAt: tier.nextAt,
    progressPct,
    wageMultiplier,
    contractPct: tier.contractPct,
    matchMediaCoins,
    viralScoutUnlocked: career.followers >= 2000,
    businessDividendPerMatch: lifestyle.businessDividendPerMatch,
    lifestyleFansPerMatch: lifestyle.lifestyleFansPerMatch,
  };
}

function applySponsorMatchPayout(career: CareerState, userGoals: number, wonMvp: boolean): number {
  const sp = career.activeSponsor;
  if (!sp || sp.matchesRemaining <= 0) return 0;
  const brand = getSponsorBrand(sp.brandId);
  if (!brand) return 0;
  const payout =
    brand.perMatchCoins + userGoals * brand.perGoalCoins + (wonMvp ? brand.mvpBonusCoins : 0);
  sp.totalEarned += payout;
  sp.matchesRemaining -= 1;
  if (sp.matchesRemaining <= 0) {
    career.feed = [
      {
        id: `sponsor_done_${brand.id}_s${career.season}_${Date.now()}`,
        author: brand.name,
        handle: `@${brand.id}`,
        role: 'media' as const,
        body: `${brand.icon} SPONSORSHIP COMPLETE! ${career.profile.name} earned 🪙 ${formatCompactCount(sp.totalEarned)} total with ${brand.name}. Ready to negotiate an even bigger brand deal!`,
        matchTag: '🤝 SPONSOR COMPLETE',
        createdAtRound: career.currentRound,
        season: career.season,
      },
      ...career.feed,
    ].slice(0, 24);
    career.activeSponsor = null;
  }
  return payout;
}

/** Signs a new Sponsor Endorsement deal if follower & league requirements are met. */
export function signSponsorDeal(career: CareerState, brandId: string): CareerState {
  const brand = getSponsorBrand(brandId);
  if (!brand || !canSignSponsor(career, brand)) return career;

  const next = cloneCareer(career);
  if (!next.academy.tips.includes('sponsor')) next.academy.tips.push('sponsor');
  next.coins += brand.signingBonus;
  next.activeSponsor = {
    brandId: brand.id,
    matchesRemaining: brand.durationMatches,
    totalEarned: brand.signingBonus,
  };
  next.feed = [
    {
      id: `sponsor_sign_${brand.id}_s${next.season}_${Date.now()}`,
      author: brand.name,
      handle: `@${brand.id}`,
      role: 'media' as const,
      body: `${brand.icon} OFFICIAL ENDORSEMENT! ${next.profile.name} signs a ${brand.durationMatches}-match deal with ${brand.name} (+🪙 ${formatCompactCount(brand.signingBonus)} signing bonus + 🪙 ${formatCompactCount(brand.perGoalCoins)}/goal)!`,
      matchTag: '🤝 NEW SPONSOR',
      createdAtRound: next.currentRound,
      season: next.season,
    },
    ...next.feed,
  ].slice(0, 24);
  return next;
}

/** Resolves an Off-Pitch Manga Story Dilemma choice and applies its immediate rewards/trade-offs. */
export function resolveMangaDilemma(career: CareerState, choiceId: string): CareerState {
  if (!career.activeDilemmaId) return career;
  const dilemma = MANGA_DILEMMAS.find((d) => d.id === career.activeDilemmaId);
  if (!dilemma) return career;
  const choice = dilemma.choices.find((c) => c.id === choiceId) ?? dilemma.choices[0];
  if (!choice) return career;

  const next = cloneCareer(career);
  const scale =
    next.leagueId === 'div1' ? 8 : next.leagueId === 'div2' ? 3.5 : next.leagueId === 'div3' ? 1.8 : 1;
  const scaledCoins = Math.round((choice.coinsDelta ?? 0) * (choice.coinsDelta && choice.coinsDelta > 0 ? scale : 1));
  const scaledFans = Math.round((choice.followersDelta ?? 0) * Math.max(1, scale * 0.7));

  next.coins = Math.max(0, next.coins + scaledCoins);
  next.trainingPoints = Math.max(0, next.trainingPoints + (choice.tpDelta ?? 0));
  if (scaledFans > 0) {
    addSocialFollowers(next, scaledFans, { insta: 0.35, kick: 0.35, chirp: 0.2, tube: 0.1 });
  }
  if (choice.coachTrustDelta) {
    next.coachTrust = Math.max(0, Math.min(100, (next.coachTrust ?? 65) + choice.coachTrustDelta));
  }
  next.activeDilemmaId = null;
  next.feed = [
    {
      id: `dilemma_${dilemma.id}_s${next.season}_r${next.currentRound}`,
      author: 'Arena Lifestyle Wire',
      handle: '@arenabuzz6v6',
      role: 'media' as const,
      body: `${dilemma.icon} ${choice.outcomeHeadline}`,
      matchTag: '⚡ STORY EVENT',
      createdAtRound: next.currentRound,
      season: next.season,
    },
    ...next.feed,
  ].slice(0, 24);
  return next;
}

export function computeLegacySummary(career: CareerState): {
  grade: string;
  gradeTitle: string;
  totalTrophies: number;
  totalGoals: number;
  totalAssists: number;
  totalMatches: number;
  totalMvps: number;
  peakOvr: number;
  netWorth: number;
} {
  const totalTrophies =
    (career.leagueTitles ?? 0) +
    (career.cupTrophies ?? 0) +
    (career.championsLeagueTrophies ?? 0) +
    (career.internationalTrophies ?? 0);
  const totalGoals = Math.max(career.careerTotalGoals ?? 0, career.seasonStats.goals);
  const totalAssists = Math.max(career.careerTotalAssists ?? 0, career.seasonStats.assists);
  const totalMatches = Math.max(career.careerTotalMatches ?? 0, career.seasonStats.appearances);
  const totalMvps = Math.max(career.careerTotalMvps ?? 0, career.seasonStats.mvpAwards ?? 0);
  const peakOvr = getUserOverallRating(career.attributes);
  const netWorth = getLifestylePerks(career).totalNetWorth;

  const score =
    peakOvr +
    totalTrophies * 35 +
    (career.ballonDorAwards ?? 0) * 60 +
    (career.worldCupTrophies ?? 0) * 80 +
    (career.championsLeagueTrophies ?? 0) * 50 +
    totalGoals * 0.8;

  const [grade, gradeTitle] =
    score >= 420
      ? ['S+', 'IMMORTAL GOAT']
      : score >= 280
        ? ['S', 'WORLD FOOTBALL ICON']
        : score >= 180
          ? ['A+', 'HALL OF FAME LEGEND']
          : score >= 110
            ? ['A', 'CLUB HERO']
            : ['B+', 'CULT FAVORITE'];

  return {
    grade,
    gradeTitle,
    totalTrophies,
    totalGoals,
    totalAssists,
    totalMatches,
    totalMvps,
    peakOvr,
    netWorth,
  };
}

export function retireCareer(career: CareerState): CareerState {
  const next = cloneCareer(career);
  next.retired = true;
  return next;
}

export function getCareerSocials(career: CareerState): SocialNetworksState {
  if (career.socials) return career.socials;
  const f = Math.max(0, career.followers || 0);
  return {
    instaPitch: Math.round(f * 0.34),
    kickTok: Math.round(f * 0.32),
    chirpX: Math.round(f * 0.2),
    pitchTube: Math.max(0, f - Math.round(f * 0.34) - Math.round(f * 0.32) - Math.round(f * 0.2)),
  };
}

function addSocialFollowers(
  career: CareerState,
  totalDelta: number,
  weights: { insta: number; kick: number; chirp: number; tube: number } = {
    insta: 0.32,
    kick: 0.32,
    chirp: 0.18,
    tube: 0.18,
  },
): void {
  const s = getCareerSocials(career);
  const wSum = weights.insta + weights.kick + weights.chirp + weights.tube || 1;
  const dInsta = Math.round((totalDelta * weights.insta) / wSum);
  const dKick = Math.round((totalDelta * weights.kick) / wSum);
  const dChirp = Math.round((totalDelta * weights.chirp) / wSum);
  const dTube = Math.max(0, totalDelta - dInsta - dKick - dChirp);
  career.socials = {
    instaPitch: s.instaPitch + dInsta,
    kickTok: s.kickTok + dKick,
    chirpX: s.chirpX + dChirp,
    pitchTube: s.pitchTube + dTube,
  };
  career.followers =
    career.socials.instaPitch +
    career.socials.kickTok +
    career.socials.chirpX +
    career.socials.pitchTube;
}

export const CAREER_SAVE_VERSION = 3;
const CAREER_STORAGE_KEY = 'offside_rush_6v6_career_v3';

function cloneCareer(career: CareerState): CareerState {
  return JSON.parse(JSON.stringify(career)) as CareerState;
}

/**
 * Generates a balanced 14-round double round-robin schedule for 7 clubs:
 * Every club plays 12 matches (home & away vs 6 opponents) and has 2 bye rounds.
 */
export function generate7ClubSchedule(clubIds: string[]): ScheduleRound[] {
  const list: Array<string | null> = [...clubIds, null];
  const n = list.length;
  const firstHalf: ScheduleRound[] = [];

  const rot = [...list];
  for (let r = 0; r < n - 1; r++) {
    const matches: FixtureMatch[] = [];
    let byeClubId = '';

    for (let i = 0; i < n / 2; i++) {
      const a = rot[i];
      const b = rot[n - 1 - i];
      if (a === null && b !== null) {
        byeClubId = b;
      } else if (b === null && a !== null) {
        byeClubId = a;
      } else if (a !== null && b !== null) {
        const flip = (r + i) % 2 === 1;
        matches.push({
          homeClubId: flip ? b : a,
          awayClubId: flip ? a : b,
          played: false,
        });
      }
    }

    firstHalf.push({ round: r + 1, matches, byeClubId });
    const last = rot.pop()!;
    rot.splice(1, 0, last);
  }

  const secondHalf: ScheduleRound[] = firstHalf.map((rd, idx) => ({
    round: idx + 8,
    byeClubId: rd.byeClubId,
    matches: rd.matches.map((m) => ({
      homeClubId: m.awayClubId,
      awayClubId: m.homeClubId,
      played: false,
    })),
  }));

  return [...firstHalf, ...secondHalf];
}

function createEmptyStandings(clubIds: string[]): StandingRow[] {
  return clubIds.map((clubId) => ({
    clubId,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    points: 0,
  }));
}

export function sortStandings(rows: StandingRow[]): StandingRow[] {
  return [...rows].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const gdA = a.gf - a.ga;
    const gdB = b.gf - b.ga;
    if (gdB !== gdA) return gdB - gdA;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return getClub(a.clubId).name.localeCompare(getClub(b.clubId).name);
  });
}

function createLeagueState(id: LeagueId, clubIds: string[]): LeagueState {
  const meta = LEAGUE_NAMES[id];
  return {
    id,
    name: meta.name,
    shortName: meta.shortName,
    rank: meta.rank,
    clubIds: [...clubIds],
    standings: createEmptyStandings(clubIds),
    schedule: generate7ClubSchedule(clubIds),
    topScorers: [],
  };
}

const BOT_SCORER_SURNAMES = [
  'Silva', 'Kovacs', 'Varga', 'Mendez', 'Takeda', 'Moreau', 'Costa',
  'Novak', 'Sato', 'Bauer', 'Ramos', 'Lind', 'Bello', 'Okafor',
];

function addScorerGoals(
  league: LeagueState,
  playerId: string,
  name: string,
  clubId: string,
  goals: number,
  isUser = false,
): void {
  if (goals <= 0) return;
  let row = league.topScorers.find((s) => s.playerId === playerId);
  if (!row) {
    row = { playerId, name, clubId, goals: 0, isUser };
    league.topScorers.push(row);
  }
  row.goals += goals;
  if (isUser) row.name = name;
}

function recordSimulatedGoalsForClub(
  league: LeagueState,
  clubId: string,
  goals: number,
  seed: number,
): void {
  if (goals <= 0) return;
  const club = getClub(clubId);
  for (let g = 0; g < goals; g++) {
    const slot = (Math.floor(Math.abs(Math.sin(seed + g * 9.7)) * 100) % 3); // 0=ST, 1=W, 2=CM
    const surname = BOT_SCORER_SURNAMES[(club.rosterSeed + slot * 5) % BOT_SCORER_SURNAMES.length];
    const roleTag = slot === 0 ? 'ST' : slot === 1 ? 'W' : 'CM';
    addScorerGoals(league, `${clubId}_${roleTag}`, `${surname} (${roleTag})`, clubId, 1, false);
  }
}

/** Simulates a realistic 1st-half scoreline when the user enters at halftime as an Impact Sub */
export function simulateFirstHalfForSub(
  homeClub: ClubInfo,
  awayClub: ClubInfo,
  seed: number,
): { home: number; away: number } {
  const full = simulateBotFixtureScore(homeClub, awayClub, seed);
  return {
    home: Math.floor(full.homeScore * 0.55),
    away: Math.floor(full.awayScore * 0.55),
  };
}

/** Returns the 6-player squad overview for the user's current club (showing only OVR/200 for bots!) */
export function getUserClubSquad(
  career: CareerState,
): Array<{ name: string; role: string; number: number; ovr: number; isUser: boolean }> {
  const rosterAttrs = getClubRosterAttributes(career.clubId);
  const rosterNames = getClubRosterNames(career.clubId);
  return FORMATION_6V6.map((slot, idx) => {
    if (slot.isUser) {
      return {
        name: career.profile.name,
        role: slot.role,
        number: career.profile.number,
        ovr: getUserOverallRating(career.attributes),
        isUser: true,
      };
    }
    return {
      name: rosterNames[idx] ?? slot.homeName,
      role: slot.role,
      number: slot.number,
      ovr: getOverallRating(rosterAttrs[idx]),
      isUser: false,
    };
  });
}

function recordMatchIntoStandings(
  standings: StandingRow[],
  homeClubId: string,
  awayClubId: string,
  homeScore: number,
  awayScore: number,
): void {
  const home = standings.find((r) => r.clubId === homeClubId);
  const away = standings.find((r) => r.clubId === awayClubId);
  if (!home || !away) return;

  home.played += 1;
  away.played += 1;
  home.gf += homeScore;
  home.ga += awayScore;
  away.gf += awayScore;
  away.ga += homeScore;

  if (homeScore > awayScore) {
    home.won += 1;
    home.points += 3;
    away.lost += 1;
  } else if (awayScore > homeScore) {
    away.won += 1;
    away.points += 3;
    home.lost += 1;
  } else {
    home.drawn += 1;
    away.drawn += 1;
    home.points += 1;
    away.points += 1;
  }
}

/** Deterministic-friendly indoor 6v6 score simulation weighted by club teamBudget */
function simulateBotFixtureScore(
  homeClub: ClubInfo,
  awayClub: ClubInfo,
  seed: number,
): { homeScore: number; awayScore: number } {
  const r1 = Math.abs(Math.sin(seed * 12.9898 + 1.23)) % 1;
  const r2 = Math.abs(Math.sin(seed * 78.233 + 4.56)) % 1;
  const budgetDiff = ((homeClub.teamBudget - awayClub.teamBudget) / 180) + 0.16;

  const rawHome = 1.25 + Math.max(-0.85, Math.min(1.6, budgetDiff * 0.72)) + r1 * 2.55;
  const rawAway = 1.15 + Math.max(-0.85, Math.min(1.6, -budgetDiff * 0.72)) + r2 * 2.45;
  return {
    homeScore: Math.max(0, Math.min(7, Math.floor(rawHome))),
    awayScore: Math.max(0, Math.min(7, Math.floor(rawAway))),
  };
}

export function getUserLeaguePosition(career: CareerState): number {
  const league = career.leagues[career.leagueId];
  const sorted = sortStandings(league.standings);
  const idx = sorted.findIndex((r) => r.clubId === career.clubId);
  return idx >= 0 ? idx + 1 : 1;
}

export function getNextUserFixture(
  career: CareerState,
): { round: number; fixture: FixtureMatch; opponent: ClubInfo; isHome: boolean } | null {
  if (career.currentRound > 14) return null;
  const league = career.leagues[career.leagueId];
  const rd = league.schedule[career.currentRound - 1];
  if (!rd) return null;
  const fixture = rd.matches.find(
    (m) => m.homeClubId === career.clubId || m.awayClubId === career.clubId,
  );
  if (!fixture) return null;
  const isHome = fixture.homeClubId === career.clubId;
  const opponentId = isHome ? fixture.awayClubId : fixture.homeClubId;
  return {
    round: rd.round,
    fixture,
    opponent: getClub(opponentId),
    isHome,
  };
}

function simulateRoundFixtures(
  career: CareerState,
  roundNum: number,
  skipUserClubId: string | null,
): void {
  LEAGUE_ORDER.forEach((lid, lIdx) => {
    const league = career.leagues[lid];
    const rd = league.schedule[roundNum - 1];
    if (!rd) return;

    rd.matches.forEach((m, idx) => {
      if (m.played) return;
      if (
        skipUserClubId &&
        lid === career.leagueId &&
        (m.homeClubId === skipUserClubId || m.awayClubId === skipUserClubId)
      ) {
        return;
      }
      const homeClub = getClub(m.homeClubId);
      const awayClub = getClub(m.awayClubId);
      const seed = career.season * 1000 + roundNum * 37 + idx * 13 + (lIdx + 1) * 7;
      const { homeScore, awayScore } = simulateBotFixtureScore(homeClub, awayClub, seed);
      m.homeScore = homeScore;
      m.awayScore = awayScore;
      m.played = true;
      recordMatchIntoStandings(league.standings, m.homeClubId, m.awayClubId, homeScore, awayScore);
      recordSimulatedGoalsForClub(league, m.homeClubId, homeScore, seed + 1);
      recordSimulatedGoalsForClub(league, m.awayClubId, awayScore, seed + 2);
    });
  });
}

function advanceThroughByeRounds(career: CareerState): void {
  while (career.currentRound <= 14) {
    const league = career.leagues[career.leagueId];
    const rd = league.schedule[career.currentRound - 1];
    if (!rd || rd.byeClubId !== career.clubId) {
      break;
    }
    simulateRoundFixtures(career, career.currentRound, null);
    career.currentRound += 1;
  }
}

function computePostSeasonMemberships(career: CareerState): {
  nextClubs: Record<LeagueId, string[]>;
  promotions: LeagueMovement[];
  relegations: LeagueMovement[];
} {
  const sortedByLeague: Record<LeagueId, StandingRow[]> = {
    div4: sortStandings(career.leagues.div4.standings),
    div3: sortStandings(career.leagues.div3.standings),
    div2: sortStandings(career.leagues.div2.standings),
    div1: sortStandings(career.leagues.div1.standings),
  };

  const promotions: LeagueMovement[] = [];
  const relegations: LeagueMovement[] = [];

  const nextClubs: Record<LeagueId, string[]> = {
    div4: [...career.leagues.div4.clubIds],
    div3: [...career.leagues.div3.clubIds],
    div2: [...career.leagues.div2.clubIds],
    div1: [...career.leagues.div1.clubIds],
  };

  const pairs: Array<[LeagueId, LeagueId]> = [
    ['div4', 'div3'],
    ['div3', 'div2'],
    ['div2', 'div1'],
  ];

  for (const [lower, upper] of pairs) {
    const champ = sortedByLeague[lower][0].clubId;
    const bottom = sortedByLeague[upper][sortedByLeague[upper].length - 1].clubId;
    promotions.push({ fromLeague: lower, toLeague: upper, clubId: champ });
    relegations.push({ fromLeague: upper, toLeague: lower, clubId: bottom });

    nextClubs[lower] = nextClubs[lower].filter((id) => id !== champ).concat(bottom);
    nextClubs[upper] = nextClubs[upper].filter((id) => id !== bottom).concat(champ);
  }

  return { nextClubs, promotions, relegations };
}

function getContractPay(
  career: CareerState,
  offer: Pick<TransferOffer, 'clubId' | 'leagueId' | 'isStayOption'>,
  clubPromoted: boolean,
): { wage: number; fameWageBonus: number } {
  const baseWage = getClub(offer.clubId).baseWage;
  const fameMultiplier = getSocialContractMultiplier(career.followers);
  const avgRating = career.seasonStats.ratingSum / Math.max(1, career.seasonStats.appearances);

  let contractBonus = 8;
  let multiplier = Math.max(1, fameMultiplier * 0.9);
  if (offer.isStayOption) {
    contractBonus = clubPromoted ? 25 : avgRating >= 7 ? 15 : 5;
    multiplier = Math.min(fameMultiplier, 1.35 + (fameMultiplier - 1) * 0.85);
  } else if (offer.leagueId === getHigherLeague(career.leagueId)) {
    contractBonus = 20;
    multiplier = fameMultiplier;
  }

  const fameWageBonus = Math.round(baseWage * (multiplier - 1));
  return { wage: baseWage + fameWageBonus + contractBonus, fameWageBonus };
}

function buildEndOfSeasonTransfers(career: CareerState): {
  summary: SeasonSummary;
  offers: Omit<TransferOffer, 'wage' | 'fameWageBonus'>[];
} {
  const { nextClubs, promotions, relegations } = computePostSeasonMemberships(career);
  const userLeagueSorted = sortStandings(career.leagues[career.leagueId].standings);
  const userClubFinalPos = userLeagueSorted.findIndex((r) => r.clubId === career.clubId) + 1;
  const userClubPromoted = promotions.some((p) => p.clubId === career.clubId);
  const userClubRelegated = relegations.some((r) => r.clubId === career.clubId);
  const userWonTopLeague = career.leagueId === 'div1' && userClubFinalPos === 1;

  const nextLeagueOf = (cid: string): LeagueId => {
    for (const lid of LEAGUE_ORDER) {
      if (nextClubs[lid].includes(cid)) return lid;
    }
    return 'div4';
  };

  const currentClub = getClub(career.clubId);
  const currentClubNextLeague = nextLeagueOf(career.clubId);

  const avgRating =
    career.seasonStats.appearances > 0
      ? career.seasonStats.ratingSum / career.seasonStats.appearances
      : 6.0;

  const offers: Omit<TransferOffer, 'wage' | 'fameWageBonus'>[] = [
    {
      id: `stay_${career.clubId}`,
      clubId: career.clubId,
      leagueId: currentClubNextLeague,
      roleTitle: avgRating >= 7.2 ? 'Star Striker' : 'First-Team Forward',
      squadRole: 'starter',
      style: currentClub.style,
      reason: userWonTopLeague
        ? `Division 1 Champions! Stay to defend the crown with ${currentClub.name}.`
        : userClubPromoted
          ? `Promoted! Stay to lead ${currentClub.name} into ${LEAGUE_NAMES[currentClubNextLeague].name}.`
          : 'Your current club values your contribution and wants you to lead the attack.',
      isStayOption: true,
    },
  ];

  const higherLeague = getHigherLeague(career.leagueId);
  const viralAttention = career.followers >= 2500;
  const qualifiesHigherLeague =
    higherLeague !== null &&
    ((career.seasonStats.appearances >= 8 && avgRating >= (viralAttention ? 6.8 : 7.2)) ||
      (career.seasonStats.appearances >= 6 && career.seasonStats.goals >= (viralAttention ? 6 : 8)));

  const qualifiesSameLeague =
    career.seasonStats.appearances >= 4 &&
    (avgRating >= (viralAttention ? 6.3 : 6.6) || career.seasonStats.goals + career.seasonStats.assists >= 4);

  if (qualifiesHigherLeague && higherLeague) {
    const candidates = nextClubs[higherLeague].filter((id) => id !== career.clubId);
    const chosenId =
      (career.scoutInterest.scoutClubId && candidates.includes(career.scoutInterest.scoutClubId)
        ? career.scoutInterest.scoutClubId
        : candidates[career.season % candidates.length]) ?? candidates[0];
    if (chosenId) {
      const c = getClub(chosenId);
      const userOvr = getUserOverallRating(career.attributes);
      const clubAvgOvr = c.teamBudget / 6;
      // Moving up a division is tough: unless your OVR is already close to the new squad's average,
      // you MUST start as a 2nd-half Impact Sub and fight for a starting spot!
      const isStarterOffer = userOvr >= clubAvgOvr - 12 && avgRating >= 7.7;
      offers.push({
        id: `offer_up_${chosenId}`,
        clubId: chosenId,
        leagueId: higherLeague,
        roleTitle: isStarterOffer ? 'Key Forward' : 'Impact Sub (2nd Half)',
        squadRole: isStarterOffer ? 'starter' : 'sub',
        style: c.style,
        reason: isStarterOffer
          ? `Scouted after an elite ${avgRating.toFixed(1)} avg season. Immediate starting role in ${LEAGUE_NAMES[higherLeague].name}!`
          : `Big step up to ${LEAGUE_NAMES[higherLeague].name} (Squad avg ${Math.round(clubAvgOvr)} OVR vs your ${userOvr} OVR). You start on the bench as an Impact Sub — earn 70+ Coach Trust to break into the Starting XI!`,
      });
    }
  }

  if (qualifiesSameLeague && offers.length < 3) {
    const sameLeaguePool = nextClubs[career.leagueId].filter(
      (id) => id !== career.clubId && !offers.some((o) => o.clubId === id),
    );
    const chosenId =
      sameLeaguePool[(career.season + career.seasonStats.goals) % sameLeaguePool.length];
    if (chosenId) {
      const c = getClub(chosenId);
      offers.push({
        id: `offer_same_${chosenId}`,
        clubId: chosenId,
        leagueId: nextLeagueOf(chosenId),
        roleTitle: 'Starting Striker',
        squadRole: 'starter',
        style: c.style,
        reason:
          c.style === 'direct_wall'
            ? `Wants a direct runner who uses the boards (Squad OVR ${c.teamBudget})`
            : `Looking for a sharp link-up striker (Squad OVR ${c.teamBudget})`,
      });
    }
  }

  return {
    summary: {
      season: career.season,
      promotions,
      relegations,
      userClubFinalPos,
      userClubPromoted,
      userClubRelegated,
      userWonTopLeague,
    },
    offers,
  };
}

export const LEGEND_FAREWELL_POST_ID = 'legend_farewell_post';
export const FIRST_PRESS_QUESTION_ID = 'first_press_question';
const LEGEND_FAREWELL_TAG = 'LEGEND RETIRES';
const LEGEND_REPLY = 'Every legend starts somewhere.';

function legendFarewellNews(name: string): string {
  return `In the dream final, ${name}, the best player in football history, lifts the World Cup one last time. The fastest player ever retires with the most goals and trophies.`;
}

function createFirstPressQuestion(career: CareerState, round: number): FeedPost {
  return {
    id: FIRST_PRESS_QUESTION_ID,
    author: 'Local Footy Wire',
    handle: '@localfootywire',
    role: 'media',
    body: `${career.profile.name}, you’ve played your first three matches. What do you want to show the fans in your next game?`,
    matchTag: 'FIRST INTERVIEW',
    createdAtRound: round,
    season: career.season,
    replyOptions: [
      { id: 'team', text: 'I want to help my team win!', followerBonus: 30 },
      { id: 'score', text: 'I want to score a goal they’ll remember!', followerBonus: 30 },
    ],
  };
}

export function getPendingFirstPressQuestion(career: CareerState): FeedPost | undefined {
  return career.feed.find(post => post.id === FIRST_PRESS_QUESTION_ID && !post.selectedReply);
}

export function createNewCareer(
  customName = 'Wonderkid #9',
  profilePatch?: Partial<PlayerProfile>,
): CareerState {
  const startClub = getClub(STARTING_CLUB_ID);
  const profile: PlayerProfile = {
    name: customName,
    age: 16,
    nationality: DEFAULT_PLAYER_NATIONALITY,
    number: 9,
    skinTone: '#f1c29b',
    hairStyle: 'spiky',
    hairColor: '#0f172a',
    bootColor: '#facc15',
    ...profilePatch,
  };

  const ownedItemIds = new Set<string>([
    'boot_gold',
    'hair_spiky',
    'color_ink',
    'home_parents',
    'car_bicycle',
  ]);
  for (const item of SHOP_ITEMS) {
    if (
      (item.category === 'boot' && item.value === profile.bootColor) ||
      (item.category === 'hairStyle' && item.value === profile.hairStyle) ||
      (item.category === 'hairColor' && item.value === profile.hairColor)
    ) {
      ownedItemIds.add(item.id);
    }
  }

  const career: CareerState = {
    academy: { learned: [], medals: [], giftPending: false, tips: [] },
    saveVersion: CAREER_SAVE_VERSION,
    trialCompleted: false,
    trialSummary: null,
    season: 1,
    currentRound: 1,
    lastClosedRoundKey: null,
    clubId: startClub.id,
    leagueId: 'div4',
    wage: startClub.baseWage,
    roleTitle: '16yo Youth Call-Up',
    squadRole: 'starter',
    coachTrust: 65,
    coins: 0,
    trainingPoints: 0,
    followers: 85,
    socials: {
      instaPitch: 32,
      kickTok: 26,
      chirpX: 16,
      pitchTube: 11,
    },
    activeHomeId: 'home_parents',
    activeRideId: 'car_bicycle',
    profile,
    attributes: createRookieUserAttributes(),
    ownedItemIds: [...ownedItemIds],
    clubHistory: [],
    seasonStats: {
      appearances: 0,
      goals: 0,
      assists: 0,
      ratingSum: 0,
      bestRating: 0,
      mvpAwards: 0,
      hatTricks: 0,
      wallPlays: 0,
      tacklesWon: 0,
      passesCompleted: 0,
    },
    scoutInterest: {
      active: false,
      scoutClubId: null,
      scoutLeagueId: null,
      note: 'Play consistent Division 4 matches (7.2+ avg) to attract Division 3 scouts.',
    },
    leagues: {
      div4: createLeagueState('div4', INITIAL_LEAGUE_CLUBS.div4),
      div3: createLeagueState('div3', INITIAL_LEAGUE_CLUBS.div3),
      div2: createLeagueState('div2', INITIAL_LEAGUE_CLUBS.div2),
      div1: createLeagueState('div1', INITIAL_LEAGUE_CLUBS.div1),
    },
    feed: [
      {
        id: 'wonderkid_callout',
        author: 'Local Footy Wire',
        handle: '@localfootywire',
        role: 'media',
        body: `Small note on page 12: 16-year-old wonderkid ${profile.name} (${profile.nationality}) promoted to ${startClub.name}'s senior squad in Division 4 — let's hope he's not another flop.`,
        matchTag: 'YOUTH CALL-UP',
        createdAtRound: 0,
        season: 1,
        replyOptions: [
          { id: 'prove', text: "I'll let my feet do the talking.", followerBonus: 25 },
          { id: 'goat', text: LEGEND_REPLY, followerBonus: 35 },
        ],
      },
      {
        id: LEGEND_FAREWELL_POST_ID,
        author: 'World Arena News',
        handle: '@worldarenanews',
        role: 'media',
        body: legendFarewellNews(profile.name),
        matchTag: LEGEND_FAREWELL_TAG,
        createdAtRound: 0,
        season: 1,
      },
    ],
    pendingTransfers: null,
    lastSeasonSummary: null,
    lastMatchReward: null,
    cupMatch: null,
    championsLeague: buildSeasonChampionsLeague(1, ['olympus_elite', 'imperial_fc'], startClub.id),
    championsLeagueTrophies: 0,
    internationalTournament: null,
    internationalTrophies: 0,
    worldCupTrophies: 0,
    internationalCaps: 0,
    internationalGoals: 0,
    activeSponsor: null,
    activeDilemmaId: null,
    leagueTitles: 0,
    goldenBootAwards: 0,
    poyAwards: 0,
    ballonDorAwards: 0,
    careerTotalGoals: 0,
    careerTotalAssists: 0,
    careerTotalMatches: 0,
    careerTotalMvps: 0,
    retired: false,
  };

  advanceThroughByeRounds(career);
  return career;
}

export function completeTrialMatch(career: CareerState, stats: MatchStats): CareerState {
  const next: CareerState = cloneCareer(career);
  const club = getClub(next.clubId);
  const won = stats.homeScore > stats.awayScore;
  const result: 'W' | 'D' | 'L' = won ? 'W' : stats.homeScore === stats.awayScore ? 'D' : 'L';
  const coinsEarned = 45 + (won ? 20 : 0) + stats.userGoals * 15;
  const tpEarned = 3 + (stats.userGoals > 0 || stats.userAssists > 0 ? 1 : 0);
  const followersDelta = 35 + stats.userGoals * 40 + stats.userAssists * 25;

  next.trialCompleted = true;
  next.trialSummary = `Trial ${stats.homeScore}-${stats.awayScore} (${stats.userGoals}G, ${stats.userAssists}A, ${stats.userRating.toFixed(1)} rating)`;
  next.coins += coinsEarned;
  next.trainingPoints += tpEarned;
  next.followers += followersDelta;
  next.lastMatchReward = {
    round: 0,
    opponentName: 'Dockside Rovers (Trial)',
    homeScore: stats.homeScore,
    awayScore: stats.awayScore,
    result,
    rating: stats.userRating,
    coinsEarned,
    tpEarned,
    followersDelta,
    scoutUpdate: null,
    isTrial: true,
  };

  const trialPost: FeedPost = {
    id: `trial_s${next.season}_${Date.now()}`,
    author: club.name,
    handle: `@${club.short.toLowerCase()}indoor`,
    role: 'club',
    body:
      stats.userGoals > 0
        ? `${next.profile.name} (#${next.profile.number}, ${getUserOverallRating(next.attributes)} OVR) buries a clutch trial goal in a ${stats.homeScore}-${stats.awayScore} finish! Welcome to the Division 4 squad.`
        : `${next.profile.name} (#${next.profile.number}) completes the Harbor Arena trial (${stats.homeScore}-${stats.awayScore}). Squad number confirmed for Round 1!`,
    matchTag: `TRIAL ${stats.homeScore}-${stats.awayScore}`,
    createdAtRound: 0,
    season: next.season,
    replyOptions: [
      { id: 'r1', text: 'Ready for Round 1!', followerBonus: 18 },
      { id: 'r2', text: 'Just getting warmed up.', followerBonus: 24 },
    ],
  };

  next.feed = [trialPost, ...next.feed].slice(0, 20);
  return next;
}

export function completeLeagueMatch(career: CareerState, stats: MatchStats): CareerState {
  const roundKey = `S${career.season}-R${career.currentRound}`;
  if (career.lastClosedRoundKey === roundKey || career.currentRound > 14) {
    return career;
  }

  const next: CareerState = cloneCareer(career);
  const nextFix = getNextUserFixture(next);
  if (!nextFix) return career;

  const { round, fixture, opponent, isHome } = nextFix;
  const club = getClub(next.clubId);
  const prevPos = getUserLeaguePosition(next);

  const userGoalsTeam = stats.homeScore;
  const oppGoalsTeam = stats.awayScore;
  const fixHomeScore = isHome ? userGoalsTeam : oppGoalsTeam;
  const fixAwayScore = isHome ? oppGoalsTeam : userGoalsTeam;

  fixture.homeScore = fixHomeScore;
  fixture.awayScore = fixAwayScore;
  fixture.played = true;

  recordMatchIntoStandings(
    next.leagues[next.leagueId].standings,
    fixture.homeClubId,
    fixture.awayClubId,
    fixHomeScore,
    fixAwayScore,
  );

  // Record user's goals + teammate/opponent goals in League Top Scorers
  const userLeague = next.leagues[next.leagueId];
  if (stats.userGoals > 0) {
    addScorerGoals(userLeague, 'user', next.profile.name, next.clubId, stats.userGoals, true);
  }
  const mateGoals = Math.max(0, userGoalsTeam - stats.userGoals);
  recordSimulatedGoalsForClub(userLeague, next.clubId, mateGoals, next.season * 100 + round);
  recordSimulatedGoalsForClub(userLeague, opponent.id, oppGoalsTeam, next.season * 100 + round + 50);

  simulateRoundFixtures(next, round, next.clubId);

  const newPos = getUserLeaguePosition(next);
  const result: 'W' | 'D' | 'L' =
    userGoalsTeam > oppGoalsTeam ? 'W' : userGoalsTeam === oppGoalsTeam ? 'D' : 'L';

  next.seasonStats.appearances += 1;
  next.seasonStats.goals += stats.userGoals;
  next.seasonStats.assists += stats.userAssists;
  next.seasonStats.ratingSum += stats.userRating;
  next.careerTotalMatches = (next.careerTotalMatches ?? career.seasonStats.appearances) + 1;
  next.careerTotalGoals = (next.careerTotalGoals ?? 0) + stats.userGoals;
  next.careerTotalAssists = (next.careerTotalAssists ?? 0) + stats.userAssists;
  next.seasonStats.bestRating = Math.max(next.seasonStats.bestRating ?? 0, stats.userRating);
  if (stats.userGoals >= 3) {
    next.seasonStats.hatTricks = (next.seasonStats.hatTricks ?? 0) + 1;
  }
  const allRows = stats.playerStats ?? [];
  const motmRow = allRows.reduce<(typeof allRows)[number] | null>(
    (best, r) => (!best || r.rating > best.rating ? r : best),
    null,
  );
  const wonMvp = Boolean(motmRow?.isUser);
  if (wonMvp) {
    next.seasonStats.mvpAwards = (next.seasonStats.mvpAwards ?? 0) + 1;
    next.careerTotalMvps = (next.careerTotalMvps ?? 0) + 1;
  }
  next.seasonStats.wallPlays += stats.userWallPasses;
  next.seasonStats.tacklesWon += stats.userTacklesWon;
  next.seasonStats.passesCompleted += stats.userPassesCompleted;

  const assignedMission = getCoachGoal(career);
  const coachGoalMet = coachGoalReached(assignedMission, stats);
  next.coachMissionProgress = recordCoachMission(career, assignedMission, coachGoalMet);
  const mvpCoachTrustBonus = wonMvp ? 8 : 0;
  const coachTrustDelta =
    (coachGoalMet ? 10 : -3) +
    (stats.userRating >= 7.2 ? 8 : stats.userRating < 6.0 ? -7 : 2) +
    mvpCoachTrustBonus;
  next.coachTrust = Math.max(0, Math.min(100, (next.coachTrust ?? 65) + coachTrustDelta));

  const wasBenchedThisMatch = Boolean(next.benchedNextMatch);
  if (wasBenchedThisMatch) {
    // Never bench a starter for more than 1 match in a row!
    next.benchedNextMatch = false;
    next.poorFormStreak = 0;
  } else if (stats.userRating < 6.0) {
    next.poorFormStreak = (next.poorFormStreak ?? 0) + 1;
  } else {
    next.poorFormStreak = 0;
  }

  let roleChangedNote: string | null = null;
  if (next.squadRole === 'sub' && next.coachTrust >= 70) {
    next.squadRole = 'starter';
    next.roleTitle = 'Starting Striker';
    next.benchedNextMatch = false;
    next.poorFormStreak = 0;
    roleChangedNote = `PROMOTED TO STARTING XI! Coach Trust reached ${next.coachTrust}%!`;
  } else if (next.squadRole === 'starter' && next.coachTrust < 25) {
    next.squadRole = 'sub';
    next.roleTitle = 'Impact Sub (2nd Half)';
    next.benchedNextMatch = false;
    next.poorFormStreak = 0;
    roleChangedNote = `Dropped to the bench (Impact Sub) — rebuild Coach Trust to start again.`;
  } else if (next.squadRole === 'starter' && !wasBenchedThisMatch && (next.poorFormStreak ?? 0) >= 2) {
    next.benchedNextMatch = true;
    roleChangedNote = `BENCHED FOR NEXT MATCH after 2 straight poor games (<6.0) — come on in the 2nd half to bounce back!`;
  }

  const leagueBonusScale = LEAGUE_BONUS_SCALE[next.leagueId];
  const socialMult = getSocialContractMultiplier(next.followers);
  const winBonus = Math.round((result === 'W' ? 25 : result === 'D' ? 10 : 0) * leagueBonusScale);
  const goalBonus = coachGoalMet ? getCoachGoalBonus(next.leagueId) : 0;
  const contribBonus = Math.round(
    (stats.userGoals * 14 + stats.userAssists * 10 + (stats.userRating >= 7.5 ? 15 : 0)) *
      leagueBonusScale,
  );
  const mediaAppearBonus = Math.round((socialMult - 1) * 90 * leagueBonusScale);
  const lifestylePerks = getLifestylePerks(next);
  const sponsorCoins = applySponsorMatchPayout(next, stats.userGoals, wonMvp);
  const mvpCoinsBonus = wonMvp ? Math.round(75 * leagueBonusScale) : 0;
  const coinsEarned = Math.round(
    next.wage +
      winBonus +
      contribBonus +
      goalBonus +
      mediaAppearBonus +
      lifestylePerks.businessDividendPerMatch +
      sponsorCoins +
      mvpCoinsBonus,
  );

  // Slow, long-term career curve (Age 16 -> 34, ~15-16 elite seasons to reach 200 OVR around age 31-32):
  // First senior match ever grants a flat +5 TP debut boost so you can immediately customize your build!
  const isCareerDebut = next.season === 1 && next.seasonStats.appearances === 1;
  if (isCareerDebut && !next.ownedItemIds.includes(TRICK_BOOTS_ID)) {
    next.ownedItemIds.push(TRICK_BOOTS_ID);
    next.profile.bootColor = TRICK_BOOTS;
    next.academy.giftPending = true;
  }
  const baseTp =
    1 +
    (stats.userRating >= 7.0 ? 1 : 0) +
    (stats.userRating >= 8.0 ? 1 : 0) +
    (result === 'W' ? 1 : 0);
  const mvpTpBonus = wonMvp ? 2 : 0;
  const tpEarned = (isCareerDebut ? 5 : baseTp) + mvpTpBonus;

  const fancyGoals = stats.userFancyGoals ?? 0;
  const hatTrickViral = stats.userGoals >= 3 ? 280 : 0;
  const fameGrowthScale = 1 + Math.min(25, Math.pow(Math.max(1, next.followers / 400), 0.55));
  const mvpFollowersBonus = wonMvp
    ? Math.round(180 * (leagueBonusScale * 0.5 + 0.5) * Math.min(10, fameGrowthScale))
    : 0;
  const rawFollowers =
    (result === 'W' ? 35 : result === 'D' ? 14 : 6) +
    stats.userGoals * 55 +
    fancyGoals * 95 +
    hatTrickViral +
    stats.userAssists * 35 +
    stats.userWallPasses * 18;
  const followersDelta =
    Math.round(rawFollowers * (leagueBonusScale * 0.5 + 0.5) * Math.min(18, fameGrowthScale)) +
    lifestylePerks.lifestyleFansPerMatch +
    mvpFollowersBonus;

  next.coins += coinsEarned;
  next.trainingPoints += tpEarned;
  addSocialFollowers(next, followersDelta, {
    insta: 0.28,
    kick: fancyGoals > 0 || stats.userGoals >= 3 ? 0.44 : 0.3,
    chirp: 0.16,
    tube: stats.userRating >= 7.5 ? 0.24 : 0.14,
  });

  // Higher-league Scouting interest (Div 4 -> Div 3 -> Div 2 -> Div 1) — viral social fame draws scouts faster!
  let scoutUpdate: string | null = null;
  const higherLeague = getHigherLeague(next.leagueId);
  const avgRating = next.seasonStats.ratingSum / Math.max(1, next.seasonStats.appearances);
  const viralScoutBoost = next.followers >= 2000;
  if (
    higherLeague &&
    !next.scoutInterest.active &&
    ((next.seasonStats.appearances >= (viralScoutBoost ? 3 : 4) &&
      avgRating >= (viralScoutBoost ? 6.8 : 7.2)) ||
      next.seasonStats.goals >= (viralScoutBoost ? 4 : 5))
  ) {
    const targetIds = next.leagues[higherLeague].clubIds;
    const scoutClubId = targetIds[(next.season + round) % targetIds.length];
    const scoutClub = getClub(scoutClubId);
    const higherName = LEAGUE_NAMES[higherLeague].name;
    next.scoutInterest = {
      active: true,
      scoutClubId,
      scoutLeagueId: higherLeague,
      note: `${scoutClub.name} (${higherName}) is tracking your ${avgRating.toFixed(1)} avg rating! Keep it up for a transfer offer.`,
    };
    scoutUpdate = `Scout alert: ${scoutClub.name} (${LEAGUE_NAMES[higherLeague].shortName}) is watching you!`;
  }

  const newPosts: FeedPost[] = [];
  const scoreLine = `${userGoalsTeam}-${oppGoalsTeam}`;

  if (result === 'W' && stats.userGoals > 0) {
    newPosts.push({
      id: `post_win_s${next.season}_r${round}`,
      author: club.name,
      handle: `@${club.short.toLowerCase()}indoor`,
      role: 'club',
      body: `BIG WIN! ${club.name} beat ${opponent.name} ${scoreLine} as ${next.profile.name} nets ${stats.userGoals === 1 ? 'a decisive goal' : `${stats.userGoals} goals`}${newPos < prevPos ? ` — up to #${newPos} in the table!` : '!'}`,
      matchTag: `R${round} · ${scoreLine} vs ${opponent.short}`,
      createdAtRound: round,
      season: next.season,
      replyOptions: [
        { id: 'humble', text: 'Great team effort today!', followerBonus: 20 },
        { id: 'bold', text: 'We are coming for the title.', followerBonus: 32 },
      ],
    });
  } else if (stats.userAssists > 0 && stats.userWallPasses > 0) {
    newPosts.push({
      id: `post_wall_s${next.season}_r${round}`,
      author: 'Arena Insider',
      handle: '@arenainsider6v6',
      role: 'media',
      body: `Filthy boards play by ${next.profile.name} against ${opponent.name} (${scoreLine}) — using the wall to set up a chance.`,
      matchTag: `R${round} · ${scoreLine} vs ${opponent.short}`,
      createdAtRound: round,
      season: next.season,
      replyOptions: [{ id: 'wall', text: 'The boards are my extra teammate.', followerBonus: 28 }],
    });
  } else {
    newPosts.push({
      id: `post_recap_s${next.season}_r${round}`,
      author: club.name,
      handle: `@${club.short.toLowerCase()}indoor`,
      role: 'club',
      body:
        result === 'W'
          ? `Full time: ${club.name} ${scoreLine} ${opponent.name}. ${next.profile.name} finishes with a ${stats.userRating.toFixed(1)} rating.`
          : result === 'D'
            ? `Points shared vs ${opponent.name} (${scoreLine}). ${next.profile.name} rated ${stats.userRating.toFixed(1)} in Round ${round}.`
            : `Tough battle against ${opponent.name} (${scoreLine}), but ${next.profile.name} kept pushing (${stats.userRating.toFixed(1)} rating).`,
      matchTag: `R${round} · ${scoreLine} vs ${opponent.short}`,
      createdAtRound: round,
      season: next.season,
    });
  }

  if (scoutUpdate && next.scoutInterest.scoutClubId && next.scoutInterest.scoutLeagueId) {
    const scoutClub = getClub(next.scoutInterest.scoutClubId);
    newPosts.unshift({
      id: `post_scout_s${next.season}_r${round}`,
      author: `${scoutClub.name} Scout`,
      handle: `@${scoutClub.short.toLowerCase()}scouting`,
      role: 'scout',
      body: `Spotted in the stands watching ${next.profile.name} vs ${opponent.name}. Strong ${avgRating.toFixed(1)} season rating — on our ${LEAGUE_NAMES[next.scoutInterest.scoutLeagueId].name} shortlist.`,
      matchTag: 'SCOUT WATCH',
      createdAtRound: round,
      season: next.season,
    });
  }

  if (next.season === 1 && next.careerTotalMatches === 3) {
    newPosts.unshift(createFirstPressQuestion(next, round));
  }
  next.feed = [...newPosts, ...next.feed].slice(0, 24);
  recordRivalMeeting(next, career, opponent, 'league', round, stats);
  next.lastClosedRoundKey = roundKey;
  next.lastMatchReward = {
    round,
    opponentName: opponent.name,
    homeScore: userGoalsTeam,
    awayScore: oppGoalsTeam,
    result,
    rating: stats.userRating,
    coinsEarned,
    tpEarned,
    followersDelta,
    scoutUpdate: roleChangedNote ?? scoutUpdate,
    coachGoalMet,
    coachTrustDelta,
    mvpAward: wonMvp
      ? {
          won: true,
          rating: motmRow?.rating ?? stats.userRating,
          coinsBonus: mvpCoinsBonus,
          followersBonus: mvpFollowersBonus,
          tpBonus: mvpTpBonus,
          coachTrustBonus: mvpCoachTrustBonus,
        }
      : undefined,
  };

  next.currentRound = round + 1;
  advanceThroughByeRounds(next);

  // Trigger mid-season FULL 28-CLUB ARENA CUP after 5 league games!
  // ALL 28 domestic clubs compete: 4 top Div 1 clubs get a seeded R1 Bye, while 24 clubs play 12 Round 1 ties
  // (if you're outside Div 1, your R1 opponent is ALWAYS a Div 1 giant; R16 onward is a 100% open draw!).
  if (
    next.seasonStats.appearances === 5 &&
    !next.cupMatch?.playedThisSeason &&
    next.currentRound <= 14
  ) {
    const drawSeed = next.season * 31 + next.seasonStats.goals * 7 + round;
    const cupState = buildFull28ClubCup(next, drawSeed);
    next.cupMatch = cupState;
    const cupOpp = getClub(cupState.opponentClubId);
    const cupDrawPost: FeedPost = {
      id: `cup_draw_s${next.season}`,
      author: 'Arena Cup Official',
      handle: '@arenacup6v6',
      role: 'media',
      body: `FULL 28-CLUB ARENA CUP DRAW! All 28 clubs across 4 divisions enter! ${club.name} draw ${cupOpp.leagueId === 'div1' ? 'Division 1 powerhouse ' : ''}${cupOpp.name} (PWR ${cupOpp.teamBudget}) in Round 1!`,
      matchTag: '🏆 28-CLUB CUP DRAW',
      createdAtRound: round,
      season: next.season,
    };
    next.feed = [cupDrawPost, ...next.feed].slice(0, 24);
  }

  // Advance or trigger the 16-Club Arena Champions League alongside the league season!
  if (!next.championsLeague) {
    const div1Sorted = sortStandings(next.leagues.div1.standings).map((r) => r.clubId);
    next.championsLeague = buildSeasonChampionsLeague(
      next.season,
      div1Sorted.slice(0, 2),
      next.clubId,
    );
  }
  if (next.championsLeague) {
    const cl = next.championsLeague;
    if (!cl.userQualified) {
      // Spectator progression: simulate Champions League rounds so the player can watch Europe/World giants battle!
      advanceSpectatorChampionsLeague(cl, next.seasonStats.appearances, next.season);
    } else if (
      !cl.finishedForUser &&
      !cl.active &&
      !next.cupMatch?.active &&
      next.seasonStats.appearances >= cl.nextTriggerAppearances &&
      next.currentRound <= 14
    ) {
      cl.active = true;
    }
  }

  // Trigger an Off-Pitch Manga Story Dilemma on appearances 3, 7, 10 (when no Cup/CL tie is active)
  if (
    !next.activeDilemmaId &&
    !next.cupMatch?.active &&
    !next.championsLeague?.active &&
    next.currentRound <= 14 &&
    (next.seasonStats.appearances === 3 ||
      next.seasonStats.appearances === 7 ||
      next.seasonStats.appearances === 10)
  ) {
    next.activeDilemmaId = pickDilemmaForRound(next.season, next.seasonStats.appearances).id;
  }

  if (next.currentRound > 14) {
    // Finish any remaining spectator CL rounds before season end
    if (next.championsLeague && !next.championsLeague.userQualified) {
      advanceSpectatorChampionsLeague(next.championsLeague, 99, next.season);
    }
    const { summary, offers } = buildEndOfSeasonTransfers(next);

    // Evaluate End-of-Season Individual Awards (Golden Boot, Player of the Season, World Ballon d'Or!)
    const sortedScorers = [...(next.leagues[next.leagueId].topScorers ?? [])].sort(
      (a, b) => b.goals - a.goals,
    );
    const topGoals = sortedScorers[0]?.goals ?? 0;
    const wonGoldenBoot = next.seasonStats.goals > 0 && next.seasonStats.goals >= topGoals;
    const finalAvg =
      next.seasonStats.appearances > 0
        ? next.seasonStats.ratingSum / next.seasonStats.appearances
        : 0;
    const wonPlayerOfSeason =
      (next.seasonStats.appearances >= 8 && finalAvg >= 7.5) ||
      (next.seasonStats.mvpAwards ?? 0) >= 3;
    const wonUclThisSeason = next.championsLeague?.championClubId === next.clubId;
    const wonBallonDor =
      next.leagueId === 'div1' &&
      ((finalAvg >= 7.8 && next.seasonStats.goals >= 10) ||
        (summary.userWonTopLeague && finalAvg >= 7.5) ||
        (wonUclThisSeason && finalAvg >= 7.4));

    if (summary.userWonTopLeague) {
      next.leagueTitles = (next.leagueTitles ?? 0) + 1;
    }
    let awardsCoinsBonus = 0;
    let awardsFollowersBonus = 0;
    let awardsTpBonus = 0;
    const awardLabels: string[] = [];

    if (wonGoldenBoot) {
      next.goldenBootAwards = (next.goldenBootAwards ?? 0) + 1;
      awardsCoinsBonus += Math.round(350 * leagueBonusScale);
      awardsFollowersBonus += Math.round(600 * leagueBonusScale);
      awardsTpBonus += 2;
      awardLabels.push(`👟 Golden Boot (${next.seasonStats.goals}G)`);
    }
    if (wonPlayerOfSeason) {
      next.poyAwards = (next.poyAwards ?? 0) + 1;
      awardsCoinsBonus += Math.round(450 * leagueBonusScale);
      awardsFollowersBonus += Math.round(800 * leagueBonusScale);
      awardsTpBonus += 2;
      awardLabels.push(`⭐ Player of the Season (${finalAvg.toFixed(1)} avg)`);
    }
    if (wonBallonDor) {
      next.ballonDorAwards = (next.ballonDorAwards ?? 0) + 1;
      awardsCoinsBonus += 25000;
      awardsFollowersBonus += 85000;
      awardsTpBonus += 5;
      awardLabels.push(`🌕 WORLD BALLON D'OR!!`);
    }

    if (awardsCoinsBonus > 0) next.coins += awardsCoinsBonus;
    if (awardsTpBonus > 0) next.trainingPoints += awardsTpBonus;
    if (awardsFollowersBonus > 0) {
      addSocialFollowers(next, awardsFollowersBonus, { insta: 0.3, kick: 0.25, chirp: 0.2, tube: 0.25 });
    }
    if (awardLabels.length > 0) {
      next.feed = [
        {
          id: `season_awards_s${next.season}`,
          author: 'World Arena Awards Gala',
          handle: '@ballondor6v6',
          role: 'media' as const,
          body: `🏅 SEASON ${next.season} HONORS! ${next.profile.name} sweeps: ${awardLabels.join(' · ')}! (+🪙 ${formatCompactCount(awardsCoinsBonus)}, +${awardsTpBonus} TP!)`,
          matchTag: wonBallonDor ? "🌕 BALLON D'OR" : '🏅 SEASON AWARDS',
          createdAtRound: 14,
          season: next.season,
        },
        ...next.feed,
      ].slice(0, 24);
    }

    summary.awards = {
      wonGoldenBoot,
      wonPlayerOfSeason,
      wonBallonDor,
      goldenBootGoals: next.seasonStats.goals,
      awardsCoinsBonus,
      awardsFollowersBonus,
      awardsTpBonus,
    };

    next.lastSeasonSummary = summary;
    next.pendingTransfers = offers.map(offer => ({
      ...offer,
      ...getContractPay(next, offer, summary.userClubPromoted),
    }));
  }

  return next;
}

function simClubKnockoutTie(m: CupBracketMatch, seed: number): string {
  const h = getClub(m.homeClubId);
  const a = getClub(m.awayClubId);
  const res = simulateBotFixtureScore(h, a, seed);
  m.homeScore = res.homeScore;
  m.awayScore = res.awayScore;
  if (res.homeScore > res.awayScore) {
    m.winnerClubId = m.homeClubId;
  } else if (res.awayScore > res.homeScore) {
    m.winnerClubId = m.awayClubId;
  } else {
    m.winnerClubId = seed % 2 === 0 ? m.homeClubId : m.awayClubId;
  }
  return m.winnerClubId;
}

function deterministicShuffle<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const r = Math.abs(Math.sin(seed * 19.13 + i * 7.77)) % 1;
    const j = Math.floor(r * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Builds the FULL 28-Club Arena Cup across ALL 4 divisions:
 * - 4 top Division 1 clubs get a seeded Round 1 Bye into Round of 16
 * - All remaining 24 clubs (including the user!) play 12 Round 1 ties -> 12 winners + 4 byes = 16 in R16!
 * - If user is outside Div 1, user's R1 tie ALWAYS faces a Division 1 giant; R16 onward is 100% open draw!
 */
export function buildFull28ClubCup(career: CareerState, drawSeed: number): CupMatchState {
  const allClubs = LEAGUE_ORDER.flatMap((lid) => career.leagues[lid].clubIds);
  const div1Ranked = career.leagues.div1.clubIds
    .filter((id) => id !== career.clubId)
    .sort((a, b) => getClub(b).teamBudget - getClub(a).teamBudget);

  // Pick user's Round 1 opponent: Div 1 giant if user is in Div 2-4, else open draw
  let cupOppId: string;
  if (career.leagueId !== 'div1') {
    const giantPool = div1Ranked.slice(0, Math.min(3, div1Ranked.length));
    cupOppId = giantPool[drawSeed % giantPool.length] ?? div1Ranked[0];
  } else {
    const otherClubs = allClubs.filter((id) => id !== career.clubId);
    cupOppId = otherClubs[drawSeed % otherClubs.length];
  }

  // Top 4 remaining Div 1 clubs receive a seeded Round 1 Bye into the Round of 16
  const r1Byes = div1Ranked.filter((id) => id !== cupOppId).slice(0, 4);
  const used = new Set<string>([career.clubId, cupOppId, ...r1Byes]);
  const remaining = deterministicShuffle(
    allClubs.filter((id) => !used.has(id)),
    drawSeed,
  );

  const round1: CupBracketMatch[] = [
    { id: 'r1_0', homeClubId: career.clubId, awayClubId: cupOppId, isUserMatch: true },
  ];
  for (let i = 0; i + 1 < remaining.length; i += 2) {
    round1.push({
      id: `r1_${round1.length}`,
      homeClubId: remaining[i],
      awayClubId: remaining[i + 1],
    });
  }

  return {
    active: true,
    playedThisSeason: false,
    opponentClubId: cupOppId,
    roundName: 'Arena Cup · Round 1 (28 Clubs)',
    stageIndex: 0,
    r1Byes,
    round1,
    roundOf16: [],
    quarterFinals: [],
    semiFinals: [],
    finalMatch: null,
    championClubId: null,
  };
}

/** Auto-simulates any remaining Arena Cup rounds to crown the 28-club champion after user exits */
function finishRemainingCupRounds(cup: CupMatchState, season: number): void {
  if (!cup.roundOf16 || cup.roundOf16.length === 0) {
    const r1Winners = (cup.round1 ?? []).map((m, i) =>
      m.winnerClubId ?? simClubKnockoutTie(m, season * 73 + i * 11),
    );
    const pool = deterministicShuffle([...r1Winners, ...(cup.r1Byes ?? [])], season * 41);
    cup.roundOf16 = [];
    for (let i = 0; i + 1 < pool.length; i += 2) {
      cup.roundOf16.push({ id: `r16_${i / 2}`, homeClubId: pool[i], awayClubId: pool[i + 1] });
    }
  }
  if (!cup.quarterFinals || cup.quarterFinals.length === 0) {
    const r16Winners = cup.roundOf16.map((m, i) =>
      m.winnerClubId ?? simClubKnockoutTie(m, season * 103 + i * 13),
    );
    cup.quarterFinals = [];
    for (let i = 0; i + 1 < r16Winners.length; i += 2) {
      cup.quarterFinals.push({
        id: `qf_${i / 2}`,
        homeClubId: r16Winners[i],
        awayClubId: r16Winners[i + 1],
      });
    }
  }
  if (!cup.semiFinals || cup.semiFinals.length === 0) {
    const qfWinners = cup.quarterFinals.map((m, i) =>
      m.winnerClubId ?? simClubKnockoutTie(m, season * 151 + i * 17),
    );
    cup.semiFinals = [
      { id: 'sf_0', homeClubId: qfWinners[0], awayClubId: qfWinners[1] },
      { id: 'sf_1', homeClubId: qfWinners[2], awayClubId: qfWinners[3] },
    ];
  }
  if (!cup.finalMatch) {
    const sfWinners = cup.semiFinals.map((m, i) =>
      m.winnerClubId ?? simClubKnockoutTie(m, season * 211 + i * 19),
    );
    cup.finalMatch = { id: 'final', homeClubId: sfWinners[0], awayClubId: sfWinners[1] };
  }
  if (!cup.finalMatch.winnerClubId) {
    cup.championClubId = simClubKnockoutTie(cup.finalMatch, season * 307);
  } else {
    cup.championClubId = cup.finalMatch.winnerClubId;
  }
}

/**
 * Resolves the current match in the Full 28-Club Arena Cup (5 stages: R1 -> R16 -> QF -> SF -> FINAL).
 */
export function completeCupMatch(career: CareerState, stats: MatchStats): CareerState {
  if (!career.cupMatch || !career.cupMatch.active) {
    return career;
  }

  const next: CareerState = cloneCareer(career);
  const cup = next.cupMatch!;
  const stage = cup.stageIndex ?? 0;
  const club = getClub(next.clubId);
  const opp = getClub(cup.opponentClubId);
  const scoreLine = `${stats.homeScore}-${stats.awayScore}`;
  const result: 'W' | 'D' | 'L' =
    stats.homeScore > stats.awayScore ? 'W' : stats.homeScore === stats.awayScore ? 'D' : 'L';

  // Knockout advancement: real interactive Penalty Shootout if played, or fallback tie-breaker
  const hasRealPens = result === 'D' && Boolean(stats.penaltyShootout);
  const wonOnPens = hasRealPens
    ? Boolean(stats.penaltyShootout!.userWon)
    : result === 'D' && (stats.userGoals > 0 || stats.userRating >= 6.8);
  const userAdvanced = result === 'W' || wonOnPens;
  const isFinal = stage === 4;
  next.careerTotalMatches = (next.careerTotalMatches ?? 0) + 1;
  next.careerTotalGoals = (next.careerTotalGoals ?? 0) + stats.userGoals;
  next.careerTotalAssists = (next.careerTotalAssists ?? 0) + stats.userAssists;
  const wonTrophy = isFinal && userAdvanced;

  const scoredAgainstGiant = opp.leagueId === 'div1' && coachGoalReached(CUP_BOUNTY_GOAL, stats);
  const upsetResult = userAdvanced;
  const cupRows = stats.playerStats ?? [];
  const cupMotm = cupRows.reduce<(typeof cupRows)[number] | null>(
    (best, r) => (!best || r.rating > best.rating ? r : best),
    null,
  );
  const wonCupMvp = Boolean(cupMotm?.isUser);
  if (opp.leagueId === 'div1' && (wonCupMvp || stats.userGoals >= 2 ||
      (userAdvanced && stats.userGoals + stats.userAssists > 0))) {
    next.sponsorBreakthrough = true;
  }
  if (wonCupMvp) {
    next.seasonStats.mvpAwards = (next.seasonStats.mvpAwards ?? 0) + 1;
  }
  const cupScale =
    next.leagueId === 'div1' ? 10 : next.leagueId === 'div2' ? 4 : next.leagueId === 'div3' ? 2 : 1;
  const mvpCoinsBonus = wonCupMvp ? Math.round(120 * cupScale) : 0;
  const mvpTpBonus = wonCupMvp ? 2 : 0;
  const mvpFollowersBonus = wonCupMvp ? Math.round(280 * cupScale) : 0;
  const mvpCoachTrustBonus = wonCupMvp ? 10 : 0;
  if (wonCupMvp) {
    next.coachTrust = Math.max(0, Math.min(100, (next.coachTrust ?? 65) + mvpCoachTrustBonus));
  }

  const sponsorCoins = applySponsorMatchPayout(next, stats.userGoals, wonCupMvp);
  const coinsEarned =
    next.wage +
    (scoredAgainstGiant ? 150 + (stats.userGoals - 1) * 60 : stats.userGoals * 50) +
    (upsetResult ? 220 : 0) +
    (wonTrophy ? 1200 : 0) +
    sponsorCoins +
    mvpCoinsBonus;
  const tpEarned =
    1 +
    (scoredAgainstGiant ? 3 : 0) +
    (upsetResult ? 2 : 0) +
    (wonTrophy ? 4 : 0) +
    (stats.userRating >= 7.5 ? 1 : 0) +
    mvpTpBonus;
  const followersDelta =
    25 +
    (scoredAgainstGiant ? 450 + (stats.userGoals - 1) * 180 : stats.userGoals * 80) +
    (upsetResult ? 500 : 0) +
    (wonTrophy ? 3500 : 0) +
    mvpFollowersBonus;

  next.coins += coinsEarned;
  next.trainingPoints += tpEarned;
  addSocialFollowers(next, followersDelta, { insta: 0.3, kick: 0.35, chirp: 0.15, tube: 0.2 });

  // Advance the 5-stage 28-club bracket cleanly!
  if (stage === 0 && cup.round1 && cup.round1.length > 0) {
    const r0 = cup.round1[0];
    r0.homeScore = stats.homeScore;
    r0.awayScore = stats.awayScore;
    r0.winnerClubId = userAdvanced ? next.clubId : opp.id;

    const otherWinners: string[] = [];
    for (let i = 1; i < cup.round1.length; i++) {
      otherWinners.push(simClubKnockoutTie(cup.round1[i], next.season * 71 + i * 11));
    }
    const openPool = deterministicShuffle(
      [...otherWinners, ...(cup.r1Byes ?? [])],
      next.season * 43 + stats.homeScore,
    );
    const nextOppId = openPool.shift()!;
    const r16: CupBracketMatch[] = [
      { id: 'r16_0', homeClubId: r0.winnerClubId, awayClubId: nextOppId, isUserMatch: userAdvanced },
    ];
    for (let i = 0; i + 1 < openPool.length; i += 2) {
      r16.push({ id: `r16_${r16.length}`, homeClubId: openPool[i], awayClubId: openPool[i + 1] });
    }
    cup.roundOf16 = r16;

    if (userAdvanced) {
      cup.stageIndex = 1;
      cup.opponentClubId = nextOppId;
      cup.roundName = 'Arena Cup · Round of 16';
      cup.active = true;
    } else {
      finishRemainingCupRounds(cup, next.season);
      cup.active = false;
      cup.playedThisSeason = true;
    }
  } else if (stage === 1 && cup.roundOf16 && cup.roundOf16.length === 8) {
    const m0 = cup.roundOf16[0];
    m0.homeScore = stats.homeScore;
    m0.awayScore = stats.awayScore;
    m0.winnerClubId = userAdvanced ? next.clubId : opp.id;

    const others: string[] = [];
    for (let i = 1; i < 8; i++) {
      others.push(simClubKnockoutTie(cup.roundOf16[i], next.season * 107 + i * 13));
    }
    const openPool = deterministicShuffle(others, next.season * 61 + stats.homeScore);
    const nextOppId = openPool.shift()!;
    cup.quarterFinals = [
      { id: 'qf_0', homeClubId: m0.winnerClubId, awayClubId: nextOppId, isUserMatch: userAdvanced },
      { id: 'qf_1', homeClubId: openPool[0], awayClubId: openPool[1] },
      { id: 'qf_2', homeClubId: openPool[2], awayClubId: openPool[3] },
      { id: 'qf_3', homeClubId: openPool[4], awayClubId: openPool[5] },
    ];

    if (userAdvanced) {
      cup.stageIndex = 2;
      cup.opponentClubId = nextOppId;
      cup.roundName = 'Arena Cup · Quarter-Final';
      cup.active = true;
    } else {
      finishRemainingCupRounds(cup, next.season);
      cup.active = false;
      cup.playedThisSeason = true;
    }
  } else if (stage === 2 && cup.quarterFinals && cup.quarterFinals.length === 4) {
    const qf0 = cup.quarterFinals[0];
    qf0.homeScore = stats.homeScore;
    qf0.awayScore = stats.awayScore;
    qf0.winnerClubId = userAdvanced ? next.clubId : opp.id;

    const w1 = simClubKnockoutTie(cup.quarterFinals[1], next.season * 131 + 11);
    const w2 = simClubKnockoutTie(cup.quarterFinals[2], next.season * 131 + 23);
    const w3 = simClubKnockoutTie(cup.quarterFinals[3], next.season * 131 + 37);

    cup.semiFinals = [
      { id: 'sf_0', homeClubId: qf0.winnerClubId, awayClubId: w1, isUserMatch: userAdvanced },
      { id: 'sf_1', homeClubId: w2, awayClubId: w3 },
    ];

    if (userAdvanced) {
      cup.stageIndex = 3;
      cup.opponentClubId = w1;
      cup.roundName = 'Arena Cup · Semi-Final';
      cup.active = true;
    } else {
      finishRemainingCupRounds(cup, next.season);
      cup.active = false;
      cup.playedThisSeason = true;
    }
  } else if (stage === 3 && cup.semiFinals && cup.semiFinals.length === 2) {
    const sf0 = cup.semiFinals[0];
    sf0.homeScore = stats.homeScore;
    sf0.awayScore = stats.awayScore;
    sf0.winnerClubId = userAdvanced ? next.clubId : opp.id;
    const sf1Winner = simClubKnockoutTie(cup.semiFinals[1], next.season * 211 + 19);

    cup.finalMatch = {
      id: 'final',
      homeClubId: sf0.winnerClubId,
      awayClubId: sf1Winner,
      isUserMatch: userAdvanced,
    };

    if (userAdvanced) {
      cup.stageIndex = 4;
      cup.opponentClubId = sf1Winner;
      cup.roundName = '🏆 ARENA CUP FINAL';
      cup.active = true;
    } else {
      finishRemainingCupRounds(cup, next.season);
      cup.active = false;
      cup.playedThisSeason = true;
    }
  } else if (stage === 4 && cup.finalMatch) {
    cup.finalMatch.homeScore = stats.homeScore;
    cup.finalMatch.awayScore = stats.awayScore;
    cup.finalMatch.winnerClubId = userAdvanced ? next.clubId : opp.id;
    cup.championClubId = cup.finalMatch.winnerClubId;
    if (wonTrophy) {
      next.cupTrophies = (next.cupTrophies ?? 0) + 1;
    }
    cup.active = false;
    cup.playedThisSeason = true;
  } else {
    cup.active = false;
    cup.playedThisSeason = true;
  }

  let scoutUpdate: string | null = null;
  const higherLeague = getHigherLeague(next.leagueId);
  if (scoredAgainstGiant && higherLeague && !next.scoutInterest.active) {
    const targetIds = next.leagues[higherLeague].clubIds;
    const scoutClubId = targetIds[next.season % targetIds.length];
    const scoutClub = getClub(scoutClubId);
    const higherName = LEAGUE_NAMES[higherLeague].name;
    next.scoutInterest = {
      active: true,
      scoutClubId,
      scoutLeagueId: higherLeague,
      note: `${scoutClub.name} (${higherName}) immediately shortlisted you after scoring against Division 1 giants ${opp.name}!`,
    };
    scoutUpdate = `SCOUT SHOCK: ${scoutClub.name} (${LEAGUE_NAMES[higherLeague].shortName}) wants you after your Cup goal!`;
  }

  const cupPost: FeedPost = wonTrophy
    ? {
        id: `cup_champ_s${next.season}`,
        author: 'World Arena News',
        handle: '@worldarenanews',
        role: 'media',
        body: `🏆 ARENA CUP CHAMPIONS!! ${club.name} defeat ${opp.name} (${scoreLine}${wonOnPens ? ' on pens' : ''}) to LIFT THE TROPHY! ${next.profile.name} writes history!`,
        matchTag: `🏆 CUP CHAMPIONS`,
        createdAtRound: next.currentRound,
        season: next.season,
        replyOptions: [
          { id: 'champ1', text: 'First of many trophies!', followerBonus: 350 },
          { id: 'champ2', text: 'This is what we dreamed of!', followerBonus: 420 },
        ],
      }
    : scoredAgainstGiant || userAdvanced
      ? {
          id: `cup_hero_s${next.season}_st${stage}`,
          author: 'World Arena News',
          handle: '@worldarenanews',
          role: 'media',
          body: userAdvanced
            ? `HISTORIC CUP UPSET!! ${club.name} knock out ${opp.name} (${scoreLine}${wonOnPens ? ' on pens' : ''}) and advance to the ${cup.roundName}!!`
            : `GIANT-KILLER MOMENT!! Despite a ${scoreLine} Cup defeat to Division 1 powerhouse ${opp.name}, ${next.profile.age}-year-old ${next.profile.name} scored ${stats.userGoals === 1 ? 'a stunning goal' : `${stats.userGoals} goals`} against elite pros — everyone is talking about him!`,
          matchTag: `🏆 CUP ${scoreLine}`,
          createdAtRound: next.currentRound,
          season: next.season,
          replyOptions: [
            { id: 'cup1', text: 'I belong on the big stage.', followerBonus: 120 },
            { id: 'cup2', text: 'Wait until you see me in Division 1.', followerBonus: 160 },
          ],
        }
      : {
          id: `cup_loss_s${next.season}_st${stage}`,
          author: club.name,
          handle: `@${club.short.toLowerCase()}indoor`,
          role: 'club',
          body: `Arena Cup full time: ${club.name} ${scoreLine} ${opp.name}. Tough knockout exit, but priceless experience for ${next.profile.name}.`,
          matchTag: `🏆 CUP ${scoreLine}`,
          createdAtRound: next.currentRound,
          season: next.season,
        };

  next.feed = [cupPost, ...next.feed].slice(0, 24);
  recordRivalMeeting(next, career, opp, 'cup', career.currentRound, stats);
  next.lastMatchReward = {
    round: next.currentRound,
    opponentName: `${opp.name} (${wonTrophy ? 'CUP FINAL 🏆' : 'Arena Cup'})`,
    homeScore: stats.homeScore,
    awayScore: stats.awayScore,
    result,
    rating: stats.userRating,
    coinsEarned,
    tpEarned,
    followersDelta,
    scoutUpdate: wonTrophy ? '🏆 ARENA CUP WINNERS!!' : scoutUpdate,
    mvpAward: wonCupMvp
      ? {
          won: true,
          rating: cupMotm?.rating ?? stats.userRating,
          coinsBonus: mvpCoinsBonus,
          followersBonus: mvpFollowersBonus,
          tpBonus: mvpTpBonus,
          coachTrustBonus: mvpCoachTrustBonus,
        }
      : undefined,
    isCup: true,
    tournamentMilestone: wonTrophy
      ? {
          tournament: 'cup',
          kind: 'won_trophy',
          title: 'ARENA CUP CHAMPIONS!!',
          subtitle: `All 28 domestic clubs conquered — ${club.name} lift the Golden Arena Cup!`,
          stamp: '🏆 CUP CHAMPS!!',
          artPath: './assets/cup-win.jpg',
        }
      : stage === 3 && userAdvanced
        ? {
            tournament: 'cup',
            kind: 'reached_final',
            title: 'ARENA CUP FINALISTS!!',
            subtitle: `${club.name} punch their ticket to the 28-Club Arena Cup FINAL!`,
            stamp: '🔥 FINALISTS!!',
            artPath: './assets/cup-final.jpg',
          }
        : undefined,
  };

  return next;
}

const CL_TRIGGER_APPEARANCES: readonly number[] = [2, 6, 9, 11];

/**
 * Builds the 16-Club Arena Champions League for a season:
 * Top 2 Division 1 clubs (plus domestic reigning CL holder if not in Top 2)
 * joined by elite international super-clubs to form a 16-team knockout bracket!
 */
export function buildSeasonChampionsLeague(
  season: number,
  div1Top2Ids: string[],
  userClubId: string,
  reigningHolderId?: string | null,
): ChampionsLeagueState {
  const domesticSeeds: string[] = [];
  for (const id of div1Top2Ids) {
    if (id && !domesticSeeds.includes(id)) domesticSeeds.push(id);
  }
  if (
    reigningHolderId &&
    !reigningHolderId.startsWith('cl_') &&
    !reigningHolderId.startsWith('nat_') &&
    !domesticSeeds.includes(reigningHolderId)
  ) {
    domesticSeeds.push(reigningHolderId);
  }

  const neededIntl = Math.max(0, 16 - domesticSeeds.length);
  const intlPool = deterministicShuffle(CHAMPIONS_LEAGUE_CLUB_IDS, season * 53 + 7).slice(
    0,
    neededIntl,
  );
  const participants = [...domesticSeeds, ...intlPool].slice(0, 16);
  const userQualified = participants.includes(userClubId);

  const roundOf16: CupBracketMatch[] = [];
  if (userQualified) {
    const others = deterministicShuffle(
      participants.filter((id) => id !== userClubId),
      season * 89 + 13,
    );
    // Prefer an international super-club for the user's R16 clash!
    const intlIdx = others.findIndex((id) => id.startsWith('cl_'));
    const oppId = intlIdx >= 0 ? others.splice(intlIdx, 1)[0] : others.shift()!;
    roundOf16.push({
      id: 'cl_r16_0',
      homeClubId: userClubId,
      awayClubId: oppId,
      isUserMatch: true,
    });
    for (let i = 0; i + 1 < others.length; i += 2) {
      roundOf16.push({
        id: `cl_r16_${roundOf16.length}`,
        homeClubId: others[i],
        awayClubId: others[i + 1],
      });
    }
    return {
      userQualified: true,
      active: false,
      finishedForUser: false,
      opponentClubId: oppId,
      roundName: 'Champions League · Round of 16',
      stageIndex: 0,
      nextTriggerAppearances: CL_TRIGGER_APPEARANCES[0],
      roundOf16,
      quarterFinals: [],
      semiFinals: [],
      finalMatch: null,
      championClubId: null,
    };
  }

  const shuffled = deterministicShuffle(participants, season * 89 + 19);
  for (let i = 0; i + 1 < shuffled.length; i += 2) {
    roundOf16.push({
      id: `cl_r16_${roundOf16.length}`,
      homeClubId: shuffled[i],
      awayClubId: shuffled[i + 1],
    });
  }
  return {
    userQualified: false,
    active: false,
    finishedForUser: true,
    opponentClubId: '',
    roundName: 'Champions League · Round of 16',
    stageIndex: 0,
    nextTriggerAppearances: CL_TRIGGER_APPEARANCES[0],
    roundOf16,
    quarterFinals: [],
    semiFinals: [],
    finalMatch: null,
    championClubId: null,
  };
}

/** Progressively simulates spectator Champions League rounds alongside the domestic season. */
export function advanceSpectatorChampionsLeague(
  cl: ChampionsLeagueState,
  appearances: number,
  season: number,
): void {
  if (appearances >= CL_TRIGGER_APPEARANCES[0] && cl.quarterFinals.length === 0) {
    const r16Winners = cl.roundOf16.map(
      (m, i) => m.winnerClubId ?? simClubKnockoutTie(m, season * 127 + i * 17),
    );
    cl.quarterFinals = [];
    for (let i = 0; i + 1 < r16Winners.length; i += 2) {
      cl.quarterFinals.push({
        id: `cl_qf_${i / 2}`,
        homeClubId: r16Winners[i],
        awayClubId: r16Winners[i + 1],
      });
    }
    cl.stageIndex = 1;
    cl.roundName = 'Champions League · Quarter-Finals';
  }
  if (appearances >= CL_TRIGGER_APPEARANCES[1] && cl.semiFinals.length === 0 && cl.quarterFinals.length === 4) {
    const qfWinners = cl.quarterFinals.map(
      (m, i) => m.winnerClubId ?? simClubKnockoutTie(m, season * 173 + i * 19),
    );
    cl.semiFinals = [
      { id: 'cl_sf_0', homeClubId: qfWinners[0], awayClubId: qfWinners[1] },
      { id: 'cl_sf_1', homeClubId: qfWinners[2], awayClubId: qfWinners[3] },
    ];
    cl.stageIndex = 2;
    cl.roundName = 'Champions League · Semi-Finals';
  }
  if (appearances >= CL_TRIGGER_APPEARANCES[2] && !cl.finalMatch && cl.semiFinals.length === 2) {
    const sfWinners = cl.semiFinals.map(
      (m, i) => m.winnerClubId ?? simClubKnockoutTie(m, season * 229 + i * 23),
    );
    cl.finalMatch = { id: 'cl_final', homeClubId: sfWinners[0], awayClubId: sfWinners[1] };
    cl.stageIndex = 3;
    cl.roundName = '⭐ CHAMPIONS LEAGUE FINAL';
  }
  if (appearances >= CL_TRIGGER_APPEARANCES[3] && cl.finalMatch && !cl.finalMatch.winnerClubId) {
    cl.championClubId = simClubKnockoutTie(cl.finalMatch, season * 317);
  }
}

function finishRemainingChampionsLeagueRounds(cl: ChampionsLeagueState, season: number): void {
  advanceSpectatorChampionsLeague(cl, 99, season);
}

/** Resolves the user's current Arena Champions League knockout tie (R16 -> QF -> SF -> FINAL). */
export function completeChampionsLeagueMatch(career: CareerState, stats: MatchStats): CareerState {
  if (!career.championsLeague || !career.championsLeague.active) {
    return career;
  }

  const next: CareerState = cloneCareer(career);
  const cl = next.championsLeague!;
  const stage = cl.stageIndex;
  const club = getClub(next.clubId);
  const opp = getClub(cl.opponentClubId);
  const scoreLine = `${stats.homeScore}-${stats.awayScore}`;
  const result: 'W' | 'D' | 'L' =
    stats.homeScore > stats.awayScore ? 'W' : stats.homeScore === stats.awayScore ? 'D' : 'L';
  const hasRealPens = result === 'D' && Boolean(stats.penaltyShootout);
  const wonOnPens = hasRealPens
    ? Boolean(stats.penaltyShootout!.userWon)
    : result === 'D' && (stats.userGoals > 0 || stats.userRating >= 6.8);
  const userAdvanced = result === 'W' || wonOnPens;
  const isFinal = stage === 3;
  next.careerTotalMatches = (next.careerTotalMatches ?? 0) + 1;
  next.careerTotalGoals = (next.careerTotalGoals ?? 0) + stats.userGoals;
  next.careerTotalAssists = (next.careerTotalAssists ?? 0) + stats.userAssists;
  const wonTrophy = isFinal && userAdvanced;

  const allRows = stats.playerStats ?? [];
  const motm = allRows.reduce<(typeof allRows)[number] | null>(
    (best, r) => (!best || r.rating > best.rating ? r : best),
    null,
  );
  const wonMvp = Boolean(motm?.isUser);
  if (wonMvp) {
    next.seasonStats.mvpAwards = (next.seasonStats.mvpAwards ?? 0) + 1;
  }

  const mvpCoinsBonus = wonMvp ? 900 : 0;
  const mvpTpBonus = wonMvp ? 2 : 0;
  const mvpFollowersBonus = wonMvp ? 2400 : 0;
  const mvpCoachTrustBonus = wonMvp ? 10 : 0;
  if (wonMvp) {
    next.coachTrust = Math.max(0, Math.min(100, (next.coachTrust ?? 65) + mvpCoachTrustBonus));
  }

  const sponsorCoins = applySponsorMatchPayout(next, stats.userGoals, wonMvp);
  const stageCoinBonus = [450, 750, 1200, 3200][stage] ?? 450;
  const coinsEarned =
    next.wage +
    stats.userGoals * 220 +
    (userAdvanced ? stageCoinBonus : 180) +
    (wonTrophy ? 4000 : 0) +
    sponsorCoins +
    mvpCoinsBonus;
  const tpEarned =
    2 +
    (userAdvanced ? 2 : 0) +
    (wonTrophy ? 5 : 0) +
    (stats.userRating >= 7.5 ? 1 : 0) +
    mvpTpBonus;
  const followersDelta =
    600 +
    stats.userGoals * 480 +
    (userAdvanced ? 1400 * (stage + 1) : 250) +
    (wonTrophy ? 12000 : 0) +
    mvpFollowersBonus;

  next.coins += coinsEarned;
  next.trainingPoints += tpEarned;
  addSocialFollowers(next, followersDelta, { insta: 0.3, kick: 0.32, chirp: 0.18, tube: 0.2 });

  if (stage === 0 && cl.roundOf16.length === 8) {
    const m0 = cl.roundOf16[0];
    m0.homeScore = stats.homeScore;
    m0.awayScore = stats.awayScore;
    m0.winnerClubId = userAdvanced ? next.clubId : opp.id;

    const others: string[] = [];
    for (let i = 1; i < 8; i++) {
      others.push(simClubKnockoutTie(cl.roundOf16[i], next.season * 137 + i * 13));
    }
    const pool = deterministicShuffle(others, next.season * 79 + stats.homeScore);
    const nextOppId = pool.shift()!;
    cl.quarterFinals = [
      { id: 'cl_qf_0', homeClubId: m0.winnerClubId, awayClubId: nextOppId, isUserMatch: userAdvanced },
      { id: 'cl_qf_1', homeClubId: pool[0], awayClubId: pool[1] },
      { id: 'cl_qf_2', homeClubId: pool[2], awayClubId: pool[3] },
      { id: 'cl_qf_3', homeClubId: pool[4], awayClubId: pool[5] },
    ];
    if (userAdvanced) {
      cl.stageIndex = 1;
      cl.opponentClubId = nextOppId;
      cl.roundName = 'Champions League · Quarter-Final';
      cl.nextTriggerAppearances = CL_TRIGGER_APPEARANCES[1];
      cl.active = next.seasonStats.appearances >= cl.nextTriggerAppearances;
    } else {
      finishRemainingChampionsLeagueRounds(cl, next.season);
      cl.active = false;
      cl.finishedForUser = true;
    }
  } else if (stage === 1 && cl.quarterFinals.length === 4) {
    const qf0 = cl.quarterFinals[0];
    qf0.homeScore = stats.homeScore;
    qf0.awayScore = stats.awayScore;
    qf0.winnerClubId = userAdvanced ? next.clubId : opp.id;
    const w1 = simClubKnockoutTie(cl.quarterFinals[1], next.season * 179 + 11);
    const w2 = simClubKnockoutTie(cl.quarterFinals[2], next.season * 179 + 23);
    const w3 = simClubKnockoutTie(cl.quarterFinals[3], next.season * 179 + 37);

    cl.semiFinals = [
      { id: 'cl_sf_0', homeClubId: qf0.winnerClubId, awayClubId: w1, isUserMatch: userAdvanced },
      { id: 'cl_sf_1', homeClubId: w2, awayClubId: w3 },
    ];
    if (userAdvanced) {
      cl.stageIndex = 2;
      cl.opponentClubId = w1;
      cl.roundName = 'Champions League · Semi-Final';
      cl.nextTriggerAppearances = CL_TRIGGER_APPEARANCES[2];
      cl.active = next.seasonStats.appearances >= cl.nextTriggerAppearances;
    } else {
      finishRemainingChampionsLeagueRounds(cl, next.season);
      cl.active = false;
      cl.finishedForUser = true;
    }
  } else if (stage === 2 && cl.semiFinals.length === 2) {
    const sf0 = cl.semiFinals[0];
    sf0.homeScore = stats.homeScore;
    sf0.awayScore = stats.awayScore;
    sf0.winnerClubId = userAdvanced ? next.clubId : opp.id;
    const w1 = simClubKnockoutTie(cl.semiFinals[1], next.season * 233 + 19);

    cl.finalMatch = {
      id: 'cl_final',
      homeClubId: sf0.winnerClubId,
      awayClubId: w1,
      isUserMatch: userAdvanced,
    };
    if (userAdvanced) {
      cl.stageIndex = 3;
      cl.opponentClubId = w1;
      cl.roundName = '⭐ CHAMPIONS LEAGUE FINAL';
      cl.nextTriggerAppearances = CL_TRIGGER_APPEARANCES[3];
      cl.active = next.seasonStats.appearances >= cl.nextTriggerAppearances;
    } else {
      finishRemainingChampionsLeagueRounds(cl, next.season);
      cl.active = false;
      cl.finishedForUser = true;
    }
  } else if (stage === 3 && cl.finalMatch) {
    cl.finalMatch.homeScore = stats.homeScore;
    cl.finalMatch.awayScore = stats.awayScore;
    cl.finalMatch.winnerClubId = userAdvanced ? next.clubId : opp.id;
    cl.championClubId = cl.finalMatch.winnerClubId;
    if (wonTrophy) {
      next.championsLeagueTrophies = (next.championsLeagueTrophies ?? 0) + 1;
    }
    cl.active = false;
    cl.finishedForUser = true;
  } else {
    cl.active = false;
    cl.finishedForUser = true;
  }

  const clPost: FeedPost = wonTrophy
    ? {
        id: `cl_champ_s${next.season}`,
        author: 'World Arena News',
        handle: '@worldarenanews',
        role: 'media',
        body: `⭐ CHAMPIONS OF THE WORLD!! ${club.name} conquer ${opp.name} (${scoreLine}${wonOnPens ? ' on pens' : ''}) to LIFT THE ARENA CHAMPIONS LEAGUE!! ${next.profile.name} is immortal!`,
        matchTag: '⭐ UCL CHAMPIONS',
        createdAtRound: next.currentRound,
        season: next.season,
        replyOptions: [
          { id: 'ucl1', text: 'Kings of the continent!!', followerBonus: 1200 },
          { id: 'ucl2', text: 'Nobody can touch us under the lights!', followerBonus: 1500 },
        ],
      }
    : {
        id: `cl_s${next.season}_st${stage}`,
        author: 'Champions Arena Live',
        handle: '@arenaucl',
        role: 'media',
        body: userAdvanced
          ? `⭐ MAGIC EUROPEAN NIGHT! ${club.name} knock out ${opp.name} (${scoreLine}${wonOnPens ? ' on pens' : ''}) to march into the ${cl.roundName}!`
          : `⭐ Champions League heartache: ${club.name} fall ${scoreLine} to ${opp.name}. What a battle under the stars.`,
        matchTag: `⭐ UCL ${scoreLine}`,
        createdAtRound: next.currentRound,
        season: next.season,
      };
  next.feed = [clPost, ...next.feed].slice(0, 24);
  recordRivalMeeting(next, career, opp, 'champions', career.currentRound, stats);

  next.lastMatchReward = {
    round: next.currentRound,
    opponentName: `${opp.name} (${wonTrophy ? 'UCL FINAL ⭐' : 'Champions League'})`,
    homeScore: stats.homeScore,
    awayScore: stats.awayScore,
    result,
    rating: stats.userRating,
    coinsEarned,
    tpEarned,
    followersDelta,
    scoutUpdate: wonTrophy ? '⭐ ARENA CHAMPIONS LEAGUE WINNERS!!' : null,
    mvpAward: wonMvp
      ? {
          won: true,
          rating: motm?.rating ?? stats.userRating,
          coinsBonus: mvpCoinsBonus,
          followersBonus: mvpFollowersBonus,
          tpBonus: mvpTpBonus,
          coachTrustBonus: mvpCoachTrustBonus,
        }
      : undefined,
    isChampionsLeague: true,
    tournamentMilestone: wonTrophy
      ? {
          tournament: 'ucl',
          kind: 'won_trophy',
          title: 'CHAMPIONS LEAGUE WINNERS!!',
          subtitle: `${club.name} rule the starry Mega-Dome as Champions of the World!`,
          stamp: '⭐ UCL CHAMPS!!',
          artPath: './assets/ucl-win.jpg',
        }
      : stage === 2 && userAdvanced
        ? {
            tournament: 'ucl',
            kind: 'reached_final',
            title: 'CHAMPIONS LEAGUE FINALISTS!!',
            subtitle: `One giant night left — ${club.name} reach the Arena Champions League FINAL!`,
            stamp: '⭐ UCL FINAL!!',
            artPath: './assets/ucl-final.jpg',
          }
        : undefined,
  };

  return next;
}

function toIntlRef(nat: NationalTeamInfo): InternationalTeamRef {
  return {
    id: nat.id,
    name: nat.name,
    short: nat.short,
    flag: nat.flag,
    primaryColor: nat.kit.primary,
  };
}

function simIntlMatch(m: InternationalMatch, seed: number): InternationalTeamRef {
  const h = getClub(m.home.id);
  const a = getClub(m.away.id);
  const res = simulateBotFixtureScore(h, a, seed);
  m.homeScore = res.homeScore;
  m.awayScore = res.awayScore;
  if (res.homeScore > res.awayScore) {
    m.winnerId = m.home.id;
    return m.home;
  }
  if (res.awayScore > res.homeScore) {
    m.winnerId = m.away.id;
    return m.away;
  }
  const winner = seed % 2 === 0 ? m.home : m.away;
  m.winnerId = winner.id;
  return winner;
}

function finishRemainingInternationalRounds(intl: InternationalTournamentState): void {
  const findTeam = (m: InternationalMatch): InternationalTeamRef =>
    m.winnerId === m.away.id ? m.away : m.home;

  if (intl.semiFinals.length === 0) {
    const qfWinners = intl.quarterFinals.map((m, i) =>
      m.winnerId ? findTeam(m) : simIntlMatch(m, intl.season * 149 + i * 17),
    );
    intl.semiFinals = [
      { id: 'intl_sf_0', home: qfWinners[0], away: qfWinners[1] },
      { id: 'intl_sf_1', home: qfWinners[2], away: qfWinners[3] },
    ];
  }
  if (!intl.finalMatch) {
    const sfWinners = intl.semiFinals.map((m, i) =>
      m.winnerId ? findTeam(m) : simIntlMatch(m, intl.season * 251 + i * 23),
    );
    intl.finalMatch = { id: 'intl_final', home: sfWinners[0], away: sfWinners[1] };
  }
  if (!intl.finalMatch.winnerId) {
    intl.champion = simIntlMatch(intl.finalMatch, intl.season * 389);
  } else {
    intl.champion = findTeam(intl.finalMatch);
  }
}

/**
 * Builds the Off-Season National Team Championship played between EVERY season!
 * Strict call-up rule: ONLY Division 1 players can be called up, evaluated by OVR and form.
 */
export function buildOffSeasonInternationalTournament(
  prevSeason: number,
  prevLeagueId: LeagueId,
  userOvr: number,
  avgRating: number,
  prevGoals: number,
  nationality: string,
): InternationalTournamentState {
  const meta = getInternationalTournamentMeta(prevSeason);
  const userNat = resolveNationalTeam(nationality);
  const userTeam = toIntlRef(userNat);

  const others = deterministicShuffle(
    POWERHOUSE_NATIONS.filter((n) => n.id !== userNat.id),
    prevSeason * 67 + 11,
  )
    .slice(0, 7)
    .map(toIntlRef);

  const inDiv1 = prevLeagueId === 'div1';
  const meetsPerformance =
    userOvr >= 115 || (userOvr >= 95 && avgRating >= 7.2) || prevGoals >= 12;
  const calledUp = inDiv1 && meetsPerformance;

  const callUpReason = !inDiv1
    ? `National Team selectors ONLY call up Division 1 players (you played in ${LEAGUE_NAMES[prevLeagueId].name}). Reach Division 1 to earn your ${userTeam.flag} ${userTeam.name} jersey!`
    : calledUp
      ? `CALLED UP!! Your Division 1 brilliance (${userOvr}/200 OVR · ${avgRating.toFixed(1)} avg · ${prevGoals}G) earned you a starting spot for ${userTeam.flag} ${userTeam.name} in the ${meta.title}!`
      : `Just missed the squad! You're in Division 1, but selectors require 115+ OVR, 12+ goals, or 95+ OVR with 7.2+ avg rating (your Season ${prevSeason}: ${userOvr} OVR · ${avgRating.toFixed(1)} avg · ${prevGoals}G).`;

  const quarterFinals: InternationalMatch[] = [
    { id: 'intl_qf_0', home: userTeam, away: others[0], isUserMatch: calledUp },
    { id: 'intl_qf_1', home: others[1], away: others[2] },
    { id: 'intl_qf_2', home: others[3], away: others[4] },
    { id: 'intl_qf_3', home: others[5], away: others[6] },
  ];

  const intl: InternationalTournamentState = {
    season: prevSeason,
    title: meta.title,
    shortTitle: meta.shortTitle,
    icon: meta.icon,
    isWorldCup: meta.isWorldCup,
    calledUp,
    callUpReason,
    userTeam,
    active: calledUp,
    completed: !calledUp,
    stageIndex: 0,
    roundName: `${meta.shortTitle} · Quarter-Final`,
    opponent: calledUp ? others[0] : null,
    quarterFinals,
    semiFinals: [],
    finalMatch: null,
    champion: null,
    userWonTrophy: false,
    userGoalsInTournament: 0,
  };

  if (!calledUp) {
    finishRemainingInternationalRounds(intl);
  }
  return intl;
}

/** Resolves a playable National Team match in the Off-Season Championship (QF -> SF -> FINAL). */
export function completeInternationalMatch(career: CareerState, stats: MatchStats): CareerState {
  const intlOrig = career.internationalTournament;
  if (!intlOrig || !intlOrig.active || !intlOrig.opponent) {
    return career;
  }

  const next: CareerState = cloneCareer(career);
  const intl = next.internationalTournament!;
  const opp = intl.opponent!;
  const stage = intl.stageIndex;
  const scoreLine = `${stats.homeScore}-${stats.awayScore}`;
  const result: 'W' | 'D' | 'L' =
    stats.homeScore > stats.awayScore ? 'W' : stats.homeScore === stats.awayScore ? 'D' : 'L';
  const hasRealPens = result === 'D' && Boolean(stats.penaltyShootout);
  const wonOnPens = hasRealPens
    ? Boolean(stats.penaltyShootout!.userWon)
    : result === 'D' && (stats.userGoals > 0 || stats.userRating >= 6.8);
  const userAdvanced = result === 'W' || wonOnPens;
  const isFinal = stage === 2;
  next.careerTotalMatches = (next.careerTotalMatches ?? 0) + 1;
  next.careerTotalGoals = (next.careerTotalGoals ?? 0) + stats.userGoals;
  next.careerTotalAssists = (next.careerTotalAssists ?? 0) + stats.userAssists;
  const wonTrophy = isFinal && userAdvanced;

  next.internationalCaps = (next.internationalCaps ?? 0) + 1;
  next.internationalGoals = (next.internationalGoals ?? 0) + stats.userGoals;
  intl.userGoalsInTournament = (intl.userGoalsInTournament ?? 0) + stats.userGoals;

  const allRows = stats.playerStats ?? [];
  const motm = allRows.reduce<(typeof allRows)[number] | null>(
    (best, r) => (!best || r.rating > best.rating ? r : best),
    null,
  );
  const wonMvp = Boolean(motm?.isUser);
  const mvpCoinsBonus = wonMvp ? 1200 : 0;
  const mvpTpBonus = wonMvp ? 2 : 0;
  const mvpFollowersBonus = wonMvp ? 3800 : 0;

  const sponsorCoins = applySponsorMatchPayout(next, stats.userGoals, wonMvp);
  const wcMult = intl.isWorldCup ? 2 : 1;
  const coinsEarned =
    (400 + stats.userGoals * 260 + (userAdvanced ? 900 : 250) + (wonTrophy ? 5500 : 0)) * wcMult +
    sponsorCoins +
    mvpCoinsBonus;
  const tpEarned =
    2 + (userAdvanced ? 2 : 0) + (wonTrophy ? (intl.isWorldCup ? 6 : 4) : 0) + mvpTpBonus;
  const followersDelta =
    (1200 + stats.userGoals * 850 + (userAdvanced ? 2400 : 400) + (wonTrophy ? 20000 : 0)) *
      wcMult +
    mvpFollowersBonus;

  next.coins += coinsEarned;
  next.trainingPoints += tpEarned;
  addSocialFollowers(next, followersDelta, { insta: 0.34, kick: 0.34, chirp: 0.16, tube: 0.16 });

  if (stage === 0 && intl.quarterFinals.length === 4) {
    const qf0 = intl.quarterFinals[0];
    qf0.homeScore = stats.homeScore;
    qf0.awayScore = stats.awayScore;
    const qf0Winner = userAdvanced ? intl.userTeam : opp;
    qf0.winnerId = qf0Winner.id;

    const w1 = simIntlMatch(intl.quarterFinals[1], intl.season * 157 + 11);
    const w2 = simIntlMatch(intl.quarterFinals[2], intl.season * 157 + 23);
    const w3 = simIntlMatch(intl.quarterFinals[3], intl.season * 157 + 37);

    intl.semiFinals = [
      { id: 'intl_sf_0', home: qf0Winner, away: w1, isUserMatch: userAdvanced },
      { id: 'intl_sf_1', home: w2, away: w3 },
    ];
    if (userAdvanced) {
      intl.stageIndex = 1;
      intl.opponent = w1;
      intl.roundName = `${intl.shortTitle} · Semi-Final`;
      intl.active = true;
    } else {
      finishRemainingInternationalRounds(intl);
      intl.active = false;
      intl.completed = true;
      intl.opponent = null;
    }
  } else if (stage === 1 && intl.semiFinals.length === 2) {
    const sf0 = intl.semiFinals[0];
    sf0.homeScore = stats.homeScore;
    sf0.awayScore = stats.awayScore;
    const sf0Winner = userAdvanced ? intl.userTeam : opp;
    sf0.winnerId = sf0Winner.id;

    const w1 = simIntlMatch(intl.semiFinals[1], intl.season * 263 + 19);
    intl.finalMatch = {
      id: 'intl_final',
      home: sf0Winner,
      away: w1,
      isUserMatch: userAdvanced,
    };
    if (userAdvanced) {
      intl.stageIndex = 2;
      intl.opponent = w1;
      intl.roundName = `${intl.icon} ${intl.shortTitle} FINAL`;
      intl.active = true;
    } else {
      finishRemainingInternationalRounds(intl);
      intl.active = false;
      intl.completed = true;
      intl.opponent = null;
    }
  } else if (stage === 2 && intl.finalMatch) {
    intl.finalMatch.homeScore = stats.homeScore;
    intl.finalMatch.awayScore = stats.awayScore;
    const winner = userAdvanced ? intl.userTeam : opp;
    intl.finalMatch.winnerId = winner.id;
    intl.champion = winner;
    intl.userWonTrophy = wonTrophy;
    intl.active = false;
    intl.completed = true;
    intl.opponent = null;
    if (wonTrophy) {
      next.internationalTrophies = (next.internationalTrophies ?? 0) + 1;
      if (intl.isWorldCup) {
        next.worldCupTrophies = (next.worldCupTrophies ?? 0) + 1;
      }
    }
  } else {
    intl.active = false;
    intl.completed = true;
  }

  const intlPost: FeedPost = wonTrophy
    ? {
        id: `intl_champ_s${intl.season}`,
        author: 'Global Football Wire',
        handle: '@worldarena6v6',
        role: 'media',
        body: `${intl.icon} ${intl.userTeam.flag} ${intl.userTeam.name.toUpperCase()} WIN THE ${intl.title.toUpperCase()}!! ${next.profile.name} leads his country past ${opp.flag} ${opp.name} (${scoreLine}${wonOnPens ? ' on pens' : ''})! National hero forever!`,
        matchTag: `${intl.icon} CHAMPIONS`,
        createdAtRound: 0,
        season: next.season,
        replyOptions: [
          { id: 'nat1', text: 'For my country and my family!!', followerBonus: 2000 },
          { id: 'nat2', text: 'This trophy belongs to the whole nation!', followerBonus: 2500 },
        ],
      }
    : {
        id: `intl_s${intl.season}_st${stage}`,
        author: 'Global Football Wire',
        handle: '@worldarena6v6',
        role: 'media',
        body: userAdvanced
          ? `${intl.icon} ${intl.userTeam.flag} ${intl.userTeam.name} beat ${opp.flag} ${opp.name} ${scoreLine}${wonOnPens ? ' on pens' : ''} to reach the ${intl.roundName}!`
          : `${intl.icon} ${intl.userTeam.flag} ${intl.userTeam.name} bow out of the ${intl.title} after a ${scoreLine} clash with ${opp.flag} ${opp.name}.`,
        matchTag: `${intl.icon} ${intl.shortTitle}`,
        createdAtRound: 0,
        season: next.season,
      };
  next.feed = [intlPost, ...next.feed].slice(0, 24);
  recordRivalMeeting(next, career, opp, 'international', career.currentRound, stats);

  next.lastMatchReward = {
    round: 0,
    opponentName: `${opp.flag} ${opp.name} (${intl.title})`,
    homeScore: stats.homeScore,
    awayScore: stats.awayScore,
    result,
    rating: stats.userRating,
    coinsEarned,
    tpEarned,
    followersDelta,
    scoutUpdate: wonTrophy ? `${intl.icon} ${intl.title.toUpperCase()} CHAMPIONS!!` : null,
    mvpAward: wonMvp
      ? {
          won: true,
          rating: motm?.rating ?? stats.userRating,
          coinsBonus: mvpCoinsBonus,
          followersBonus: mvpFollowersBonus,
          tpBonus: mvpTpBonus,
          coachTrustBonus: 0,
        }
      : undefined,
    isInternational: true,
    tournamentMilestone: wonTrophy
      ? {
          tournament: 'intl',
          kind: 'won_trophy',
          title: intl.isWorldCup
            ? '6v6 WORLD CUP CHAMPIONS!!'
            : `${intl.title.toUpperCase()} CHAMPIONS!!`,
          subtitle: `${intl.userTeam.flag} ${intl.userTeam.name} stand on top of the football world!`,
          stamp: intl.isWorldCup ? '🌍 WORLD CHAMPS!!' : '🏆 INTL CHAMPS!!',
          artPath: './assets/intl-win.jpg',
        }
      : stage === 1 && userAdvanced
        ? {
            tournament: 'intl',
            kind: 'reached_final',
            title: intl.isWorldCup
              ? 'WORLD CUP FINALISTS!!'
              : `${intl.shortTitle} FINALISTS!!`,
            subtitle: `${intl.userTeam.flag} ${intl.userTeam.name} storm into the Grand Final!`,
            stamp: '🌍 FINALISTS!!',
            artPath: './assets/intl-final.jpg',
          }
        : undefined,
  };

  return next;
}

/** Dismisses the completed off-season National Team championship to start Season N+1. */
export function dismissInternationalTournament(career: CareerState): CareerState {
  if (!career.internationalTournament) return career;
  const next: CareerState = cloneCareer(career);
  const intl = next.internationalTournament!;
  if (!intl.calledUp && intl.champion) {
    next.feed = [
      {
        id: `intl_watch_s${intl.season}`,
        author: 'Global Football Wire',
        handle: '@worldarena6v6',
        role: 'media' as const,
        body: `${intl.icon} Off-Season ${intl.title}: ${intl.champion.flag} ${intl.champion.name} lift the trophy! ${next.profile.name} watched from home — reach Division 1 to earn your call-up!`,
        matchTag: `${intl.icon} ${intl.shortTitle}`,
        createdAtRound: 0,
        season: next.season,
      },
      ...next.feed,
    ].slice(0, 24);
  }
  next.internationalTournament = null;
  return next;
}

export function acceptTransferChoice(career: CareerState, offerId: string): CareerState {
  if (!career.pendingTransfers || !career.lastSeasonSummary) return career;
  const offer = career.pendingTransfers.find((o) => o.id === offerId) ?? career.pendingTransfers[0];
  if (!offer) return career;

  const next: CareerState = cloneCareer(career);
  const { nextClubs } = computePostSeasonMemberships(career);
  const avgRating =
    next.seasonStats.appearances > 0
      ? next.seasonStats.ratingSum / next.seasonStats.appearances
      : 6.0;

  next.clubHistory.push({
    season: next.season,
    clubId: next.clubId,
    leagueId: next.leagueId,
    goals: next.seasonStats.goals,
    avgRating: Number(avgRating.toFixed(2)),
  });

  const newClub = getClub(offer.clubId);
  const changedClub = offer.clubId !== next.clubId;
  const userOvr = getUserOverallRating(next.attributes);
  const newClubAvgOvr = newClub.teamBudget / 6;
  // Stepping up to a much stronger squad always starts you fighting from the bench (Impact Sub)!
  const mustEarnSpot = changedClub && userOvr < newClubAvgOvr - 12;
  const resolvedRole: 'starter' | 'sub' = mustEarnSpot ? 'sub' : offer.squadRole;

  const prevSeason = career.season;
  const prevLeagueId = career.leagueId;
  const prevGoals = career.seasonStats.goals;
  const prevDiv1Top2 = sortStandings(career.leagues.div1.standings)
    .slice(0, 2)
    .map((r) => r.clubId);
  const reigningClHolder = career.championsLeague?.championClubId ?? null;

  next.season += 1;
  next.profile.age += 1;
  next.currentRound = 1;
  next.lastClosedRoundKey = null;
  next.clubId = offer.clubId;
  next.leagueId = offer.leagueId;
  next.wage = offer.fameWageBonus == null
    ? getContractPay(career, offer, career.lastSeasonSummary.userClubPromoted).wage
    : offer.wage;
  next.roleTitle = resolvedRole === 'sub' ? 'Impact Sub (2nd Half)' : offer.roleTitle;
  next.squadRole = resolvedRole;
  next.coachTrust = resolvedRole === 'sub' ? 30 : 65;
  next.poorFormStreak = 0;
  next.benchedNextMatch = false;
  next.pendingTransfers = null;
  next.lastMatchReward = null;
  next.cupMatch = null;
  next.championsLeague = buildSeasonChampionsLeague(
    next.season,
    prevDiv1Top2,
    offer.clubId,
    reigningClHolder,
  );
  next.internationalTournament = buildOffSeasonInternationalTournament(
    prevSeason,
    prevLeagueId,
    userOvr,
    avgRating,
    prevGoals,
    next.profile.nationality,
  );
  next.seasonStats = {
    appearances: 0,
    goals: 0,
    assists: 0,
    ratingSum: 0,
    bestRating: 0,
    mvpAwards: 0,
    hatTricks: 0,
    wallPlays: 0,
    tacklesWon: 0,
    passesCompleted: 0,
  };

  const higher = getHigherLeague(next.leagueId);
  next.scoutInterest = {
    active: false,
    scoutClubId: null,
    scoutLeagueId: null,
    note: higher
      ? `Keep a 7.2+ rating to attract ${LEAGUE_NAMES[higher].name} scouts.`
      : 'You reached Division 1! Compete for the indoor championship.',
  };

  next.leagues = {
    div4: createLeagueState('div4', nextClubs.div4),
    div3: createLeagueState('div3', nextClubs.div3),
    div2: createLeagueState('div2', nextClubs.div2),
    div1: createLeagueState('div1', nextClubs.div1),
  };

  advanceThroughByeRounds(next);

  const signingPost: FeedPost = {
    id: `signing_s${next.season}_${offer.clubId}`,
    author: newClub.name,
    handle: `@${newClub.short.toLowerCase()}indoor`,
    role: 'club',
    body: changedClub
      ? `OFFICIAL: ${newClub.name} sign ${next.profile.name} (#${next.profile.number}) for Season ${next.season} in ${LEAGUE_NAMES[offer.leagueId].name}!`
      : `${next.profile.name} re-signs with ${newClub.name} for Season ${next.season} in ${LEAGUE_NAMES[offer.leagueId].name}!`,
    matchTag: `SEASON ${next.season}`,
    createdAtRound: 0,
    season: next.season,
  };
  next.feed = [signingPost, ...next.feed].slice(0, 24);

  return next;
}

export function canTrainSkill(career: CareerState, key: UpgradeKey): boolean {
  const value = career.attributes[key];
  return value < getAgeAttributeCap(career.profile.age) && getAttributeUpgradeCost(value) <= career.trainingPoints;
}

export function hasTrainingUpgrade(career: CareerState): boolean {
  return USER_ATTRIBUTE_KEYS.some(key => canTrainSkill(career, key));
}

export function applyTrainingUpgrade(career: CareerState, key: UpgradeKey): CareerState {
  if (!canTrainSkill(career, key)) return career;
  const next: CareerState = cloneCareer(career);
  next.trainingPoints -= getAttributeUpgradeCost(career.attributes[key]);
  next.attributes[key] += 1;
  if (!next.academy.tips.includes('upgrade') && !hasTrainingUpgrade(next)) next.academy.tips.push('upgrade');
  return next;
}

export function buyOrEquipShopItem(career: CareerState, itemId: string): CareerState {
  const item = SHOP_ITEMS.find((i) => i.id === itemId);
  if (!item) return career;

  const next: CareerState = cloneCareer(career);
  const owned = next.ownedItemIds.includes(item.id);
  if (!owned) {
    if (item.id === TRICK_BOOTS_ID) return career;
    if (next.coins < item.price) return career;
    next.coins -= item.price;
    if (!next.academy.tips.includes('shopping')) next.academy.tips.push('shopping');
    next.ownedItemIds.push(item.id);

    // Purchasing lifestyle/luxury items boosts your InstaPitch & KickTok clout + posts to your feed!
    if (item.followerBonus && item.followerBonus > 0) {
      addSocialFollowers(next, item.followerBonus, { insta: 0.55, kick: 0.25, chirp: 0.1, tube: 0.1 });
    }
    if (item.price >= 200) {
      next.feed = [
        {
          id: `shop_${item.id}_${Date.now()}`,
          author: `${next.profile.name} · InstaPitch`,
          handle: `@${next.profile.name.toLowerCase().replace(/\s+/g, '')}`,
          role: 'fan' as const,
          body: `${item.icon} Just picked up a brand new ${item.name}!${item.followerBonus ? ` (+${formatCompactCount(item.followerBonus)} new followers across socials!)` : ''}`,
          matchTag: 'LIFESTYLE FLEX',
          createdAtRound: next.currentRound,
          season: next.season,
        },
        ...next.feed,
      ].slice(0, 24);
    }
  }

  if (item.category === 'boot') {
    next.profile.bootColor = item.value;
  } else if (item.category === 'hairStyle') {
    next.profile.hairStyle = item.value as PlayerProfile['hairStyle'];
  } else if (item.category === 'hairColor') {
    next.profile.hairColor = item.value;
  } else if (item.category === 'home') {
    next.activeHomeId = item.id;
  } else if (item.category === 'car') {
    next.activeRideId = item.id;
  }
  return next;
}

export function replyToFeedPost(career: CareerState, postId: string, replyId: string): CareerState {
  const next: CareerState = cloneCareer(career);
  const post = next.feed.find((p) => p.id === postId);
  if (!post || post.selectedReply || !post.replyOptions) return career;
  const opt = post.replyOptions.find((o) => o.id === replyId);
  if (!opt) return career;

  post.selectedReply = opt.text;
  if (!next.academy.tips.includes('fans')) next.academy.tips.push('fans');
  addSocialFollowers(next, opt.followerBonus, { insta: 0.2, kick: 0.2, chirp: 0.45, tube: 0.15 });
  return next;
}

export function updatePlayerProfile(
  career: CareerState,
  patch: Partial<Pick<PlayerProfile, 'name' | 'number' | 'nationality'>>,
): CareerState {
  const next: CareerState = cloneCareer(career);
  if (typeof patch.name === 'string') {
    const clean = patch.name.trim().slice(0, 18);
    if (clean.length > 0) next.profile.name = clean;
  }
  if (typeof patch.nationality === 'string') {
    const clean = patch.nationality.trim().slice(0, 24);
    if (clean.length > 0) next.profile.nationality = clean;
  }
  if (typeof patch.number === 'number' && Number.isFinite(patch.number)) {
    next.profile.number = Math.max(1, Math.min(99, Math.round(patch.number)));
  }
  return next;
}

export function saveCareer(career: CareerState): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify(career));
      return true;
    }
  } catch {
    // The browser may block storage or its quota may be full.
  }
  return false;
}

export function loadCareer(): CareerState | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(CAREER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CareerState;
    if (
      !parsed ||
      parsed.saveVersion !== CAREER_SAVE_VERSION ||
      !parsed.leagues?.div1 ||
      !parsed.attributes
    ) {
      return null;
    }
    return migrateCareerSave(parsed);
  } catch {
    return null;
  }
}

/** Updates a freshly decoded save from an earlier release of this save version. */
export function migrateCareerSave(parsed: CareerState): CareerState {
  if (!parsed.academy) {
    // Returning players keep their current kit and can visit the Lab voluntarily.
    const played = parsed.season > 1 || parsed.seasonStats.appearances > 0;
    parsed.academy = {
      learned: played ? ['pass', 'bicycle', 'header', 'tackle', 'recover'] : [],
      medals: [], giftPending: false,
      tips: played ? ['upgrade', 'fans', 'shopping', 'squad', 'profile', 'matchday'] : [],
    };
    if (parsed.activeSponsor) {
      parsed.academy.tips.push('sponsor');
      parsed.sponsorBreakthrough = true;
    }
    if (played && !parsed.ownedItemIds.includes(TRICK_BOOTS_ID)) parsed.ownedItemIds.push(TRICK_BOOTS_ID);
  }
  if (!parsed.championsLeague) {
    const div1Top2 = sortStandings(parsed.leagues.div1.standings)
      .slice(0, 2)
      .map((r) => r.clubId);
    parsed.championsLeague = buildSeasonChampionsLeague(
      parsed.season,
      div1Top2.length >= 2 ? div1Top2 : ['olympus_elite', 'imperial_fc'],
      parsed.clubId,
    );
    if (!parsed.championsLeague.userQualified) {
      advanceSpectatorChampionsLeague(
        parsed.championsLeague,
        parsed.seasonStats?.appearances ?? 0,
        parsed.season,
      );
    }
  }
  parsed.championsLeagueTrophies = parsed.championsLeagueTrophies ?? 0;
  parsed.internationalTrophies = parsed.internationalTrophies ?? 0;
  parsed.worldCupTrophies = parsed.worldCupTrophies ?? 0;
  parsed.internationalCaps = parsed.internationalCaps ?? 0;
  parsed.internationalGoals = parsed.internationalGoals ?? 0;
  const farewellPost = parsed.feed?.find(post => post.matchTag === LEGEND_FAREWELL_TAG &&
    post.season === 1 && post.createdAtRound === 0);
  if (farewellPost) {
    farewellPost.id = LEGEND_FAREWELL_POST_ID;
    farewellPost.body = legendFarewellNews(parsed.profile.name);
  }
  const callup = parsed.feed?.find(post => post.id === 'wonderkid_callout');
  const legendReply = callup?.replyOptions?.find(reply => reply.id === 'goat');
  if (callup && legendReply) {
    if (callup.selectedReply === legendReply.text) callup.selectedReply = LEGEND_REPLY;
    legendReply.text = LEGEND_REPLY;
  }
  if (parsed.season === 1 && (parsed.careerTotalMatches ?? parsed.seasonStats.appearances) === 3 &&
      !parsed.feed.some(post => post.id === FIRST_PRESS_QUESTION_ID)) {
    parsed.feed = [createFirstPressQuestion(parsed, parsed.lastMatchReward?.round ?? 3), ...parsed.feed].slice(0, 24);
  }
  const seasonSummary = parsed.lastSeasonSummary;
  if (seasonSummary && parsed.pendingTransfers?.some(offer => offer.fameWageBonus == null)) {
    parsed.pendingTransfers = parsed.pendingTransfers.map(offer => offer.fameWageBonus != null ? offer : {
      ...offer,
      ...getContractPay(parsed, offer, seasonSummary.userClubPromoted),
      reason: offer.reason
        .replace(/ \(\+\d+% (social fame contract!|fame boost|social media value|wage!)\)/, '')
        .replace(/ · \+\d+% social fame wage!$/, ''),
    });
  }
  return parsed;
}

export function clearSavedCareer(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(CAREER_STORAGE_KEY);
    }
  } catch {
    // Ignore
  }
}
