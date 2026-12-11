import { UserAttributeKey } from '../engine/attributes';
import { OpponentTier, Player, UserAttributes } from '../engine/types';

export type ClubStyle = 'short_pass' | 'direct_wall';

export type LeagueId = 'div4' | 'div3' | 'div2' | 'div1';

export type UpgradeKey = UserAttributeKey;

export interface ClubKit {
  primary: string;
  stripe: string;
  shorts: string;
  socks: string;
  gkColor: string;
}

export interface ClubInfo {
  id: string;
  name: string;
  short: string;
  leagueId: LeagueId;
  /** Total 6-player squad rating budget (e.g. 160 in Div 4 up to 1135 in Div 1) */
  teamBudget: number;
  /** Coarse tier approximation (1..5) derived from teamBudget */
  tier: OpponentTier;
  style: ClubStyle;
  styleLabel: string;
  kit: ClubKit;
  baseWage: number;
  coachGoal: string;
  /** Deterministic seed for generating this club's 6-player roster attributes */
  rosterSeed: number;
}

export interface StandingRow {
  clubId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
}

export interface FixtureMatch {
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeScore?: number;
  awayScore?: number;
}

export interface ScheduleRound {
  round: number; // 1..14
  matches: FixtureMatch[];
  byeClubId: string;
}

export interface TopScorerEntry {
  playerId: string;
  name: string;
  clubId: string;
  goals: number;
  isUser?: boolean;
}

export interface LeagueState {
  id: LeagueId;
  name: string;
  shortName: string;
  rank: number; // 4 = Div 4, 3 = Div 3, 2 = Div 2, 1 = Div 1
  clubIds: string[];
  standings: StandingRow[];
  schedule: ScheduleRound[];
  topScorers: TopScorerEntry[];
}

export interface PlayerProfile {
  name: string;
  age: number;
  nationality: string;
  number: number;
  skinTone: string;
  hairStyle: Player['hairStyle'];
  hairColor: string;
  bootColor: string;
}

export interface FeedReplyOption {
  id: string;
  text: string;
  followerBonus: number;
}

export interface FeedPost {
  id: string;
  author: string;
  handle: string;
  role: 'club' | 'teammate' | 'fan' | 'scout' | 'media';
  body: string;
  matchTag: string;
  createdAtRound: number;
  season: number;
  replyOptions?: FeedReplyOption[];
  selectedReply?: string;
}

export interface TransferOffer {
  id: string;
  clubId: string;
  leagueId: LeagueId;
  roleTitle: string;
  squadRole: 'starter' | 'sub';
  wage: number;
  style: ClubStyle;
  reason: string;
  isStayOption?: boolean;
}

export interface SeasonStats {
  appearances: number;
  goals: number;
  assists: number;
  ratingSum: number;
  bestRating?: number;
  mvpAwards?: number;
  hatTricks?: number;
  wallPlays: number;
  tacklesWon: number;
  passesCompleted: number;
}

export interface MvpAwardReward {
  won: boolean;
  rating: number;
  coinsBonus: number;
  followersBonus: number;
  tpBonus: number;
  coachTrustBonus: number;
}

export interface LastMatchReward {
  round: number;
  opponentName: string;
  homeScore: number;
  awayScore: number;
  result: 'W' | 'D' | 'L';
  rating: number;
  coinsEarned: number;
  tpEarned: number;
  followersDelta: number;
  scoutUpdate: string | null;
  coachGoalMet?: boolean;
  coachTrustDelta?: number;
  mvpAward?: MvpAwardReward;
  isTrial?: boolean;
  isCup?: boolean;
}

export interface CupBracketMatch {
  id: string;
  homeClubId: string;
  awayClubId: string;
  homeScore?: number;
  awayScore?: number;
  winnerClubId?: string;
  isUserMatch?: boolean;
}

export interface CupMatchState {
  active: boolean;
  playedThisSeason: boolean;
  opponentClubId: string;
  roundName: string;
  stageIndex?: 0 | 1 | 2;
  quarterFinals?: CupBracketMatch[];
  semiFinals?: CupBracketMatch[];
  finalMatch?: CupBracketMatch | null;
  championClubId?: string | null;
}

export interface LeagueMovement {
  fromLeague: LeagueId;
  toLeague: LeagueId;
  clubId: string;
}

export interface SeasonSummary {
  season: number;
  promotions: LeagueMovement[];
  relegations: LeagueMovement[];
  userClubFinalPos: number;
  userClubPromoted: boolean;
  userClubRelegated: boolean;
  userWonTopLeague: boolean;
}

export type ShopCategory =
  | 'boot'
  | 'hairStyle'
  | 'hairColor'
  | 'home'
  | 'car'
  | 'furniture'
  | 'electronics'
  | 'hobby'
  | 'luxury'
  | 'aviation'
  | 'pet'
  | 'fashion'
  | 'investment';

export interface ShopItem {
  id: string;
  name: string;
  category: ShopCategory;
  price: number;
  value: string;
  icon?: string;
  previewColor?: string;
  followerBonus?: number;
  tierTag?: string;
  description: string;
}

export interface SocialNetworksState {
  /** Lifestyle, goal celebrations & luxury flexes */
  instaPitch: number;
  /** Short viral clips — explodes on bicycle kicks, hat-tricks & green-zone rockets */
  kickTok: number;
  /** Football news, media debates & scout buzz */
  chirpX: number;
  /** Full match highlights & MVP award videos */
  pitchTube: number;
}

export interface CareerState {
  saveVersion: number;
  trialCompleted: boolean;
  trialSummary: string | null;
  season: number;
  currentRound: number; // 1..14, or 15 when season finished & transfer window open
  lastClosedRoundKey: string | null;
  clubId: string;
  leagueId: LeagueId;
  wage: number;
  roleTitle: string;
  squadRole: 'starter' | 'sub';
  /** Coach trust [0..100]; reaching 70 promotes an Impact Sub into the Starting XI */
  coachTrust: number;
  /** Consecutive matches with a poor rating (<6.0); 2 in a row benches a starter for 1 match */
  poorFormStreak?: number;
  /** True when coach drops a starter to the bench for 1 match (never 2 in a row!) */
  benchedNextMatch?: boolean;
  coins: number;
  trainingPoints: number;
  followers: number;
  /** Breakdown of followers across the 4 in-game social networks */
  socials?: SocialNetworksState;
  /** Currently equipped home (starts at Parents' House) */
  activeHomeId?: string;
  /** Currently equipped ride (starts with Old Bicycle) */
  activeRideId?: string;
  profile: PlayerProfile;
  /** 10 player-focused ratings (each 1..20, sum = 10..200 OVR) */
  attributes: UserAttributes;
  ownedItemIds: string[];
  clubHistory: Array<{
    season: number;
    clubId: string;
    leagueId: LeagueId;
    goals: number;
    avgRating: number;
  }>;
  seasonStats: SeasonStats;
  scoutInterest: {
    active: boolean;
    scoutClubId: string | null;
    scoutLeagueId: LeagueId | null;
    note: string;
  };
  leagues: Record<LeagueId, LeagueState>;
  feed: FeedPost[];
  pendingTransfers: TransferOffer[] | null;
  lastSeasonSummary: SeasonSummary | null;
  lastMatchReward: LastMatchReward | null;
  /** Special mid-season Arena Cup knockout tournament */
  cupMatch: CupMatchState | null;
  /** Total Arena Cup trophies won in career */
  cupTrophies?: number;
}
