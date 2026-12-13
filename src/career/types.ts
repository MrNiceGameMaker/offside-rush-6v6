import { UserAttributeKey } from '../engine/attributes';
import { Drill, Lesson, OpponentTier, Player, UserAttributes } from '../engine/types';
import type { CareerReplay } from './replayAlbum';
import type { CoachMissionProgress } from './coachGoals';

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
  /** Coins per match added to the club's base wage for fame. */
  fameWageBonus?: number;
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

export interface TournamentMilestoneReward {
  tournament: 'cup' | 'ucl' | 'intl';
  kind: 'reached_final' | 'won_trophy';
  title: string;
  subtitle: string;
  stamp: string;
  artPath: string;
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
  tournamentMilestone?: TournamentMilestoneReward;
  isTrial?: boolean;
  isCup?: boolean;
  isChampionsLeague?: boolean;
  isInternational?: boolean;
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
  /** 0 = Round 1 (24 clubs + 4 R1 byes = ALL 28!), 1 = Round of 16, 2 = Quarter-Finals, 3 = Semi-Finals, 4 = FINAL */
  stageIndex?: 0 | 1 | 2 | 3 | 4;
  /** 4 top Division 1 clubs receiving a seeded Round 1 Bye into Round of 16 */
  r1Byes?: string[];
  /** 12 opening-round ties (24 clubs) so ALL 28 domestic clubs compete in the Arena Cup! */
  round1?: CupBracketMatch[];
  /** 8 Round of 16 ties (12 R1 winners + 4 R1 byes = 16 clubs) */
  roundOf16?: CupBracketMatch[];
  quarterFinals?: CupBracketMatch[];
  semiFinals?: CupBracketMatch[];
  finalMatch?: CupBracketMatch | null;
  championClubId?: string | null;
}

export interface ChampionsLeagueState {
  /** True when the player's club qualified for this season's 16-club Arena Champions League */
  userQualified: boolean;
  /** True when the user currently has a Champions League knockout match ready to play */
  active: boolean;
  /** True once the user was eliminated or won the Final this season */
  finishedForUser: boolean;
  opponentClubId: string;
  roundName: string;
  /** 0 = Round of 16, 1 = Quarter-Finals, 2 = Semi-Finals, 3 = CHAMPIONS LEAGUE FINAL */
  stageIndex: 0 | 1 | 2 | 3;
  /** Next league appearance threshold at which the next CL tie triggers (2, 6, 9, 11) */
  nextTriggerAppearances: number;
  roundOf16: CupBracketMatch[];
  quarterFinals: CupBracketMatch[];
  semiFinals: CupBracketMatch[];
  finalMatch: CupBracketMatch | null;
  championClubId: string | null;
}

export interface InternationalTeamRef {
  id: string;
  name: string;
  short: string;
  flag: string;
  primaryColor: string;
}

export interface InternationalMatch {
  id: string;
  home: InternationalTeamRef;
  away: InternationalTeamRef;
  homeScore?: number;
  awayScore?: number;
  winnerId?: string;
  isUserMatch?: boolean;
}

export interface InternationalTournamentState {
  season: number;
  title: string;
  shortTitle: string;
  icon: string;
  isWorldCup: boolean;
  /** Only Division 1 players who meet ability/form thresholds are called up! */
  calledUp: boolean;
  callUpReason: string;
  userTeam: InternationalTeamRef;
  /** True while user still has an off-season international match to play (when calledUp) */
  active: boolean;
  /** True once tournament is finished & user can dismiss into Season N+1 */
  completed: boolean;
  /** 0 = Quarter-Final, 1 = Semi-Final, 2 = FINAL */
  stageIndex: 0 | 1 | 2;
  roundName: string;
  opponent: InternationalTeamRef | null;
  quarterFinals: InternationalMatch[];
  semiFinals: InternationalMatch[];
  finalMatch: InternationalMatch | null;
  champion: InternationalTeamRef | null;
  userWonTrophy?: boolean;
  userGoalsInTournament?: number;
}

export interface LeagueMovement {
  fromLeague: LeagueId;
  toLeague: LeagueId;
  clubId: string;
}

export interface ActiveSponsorState {
  brandId: string;
  matchesRemaining: number;
  totalEarned: number;
}

export interface SeasonAwardsSummary {
  wonGoldenBoot: boolean;
  wonPlayerOfSeason: boolean;
  wonBallonDor: boolean;
  goldenBootGoals: number;
  awardsCoinsBonus: number;
  awardsFollowersBonus: number;
  awardsTpBonus: number;
}

export interface SeasonSummary {
  season: number;
  promotions: LeagueMovement[];
  relegations: LeagueMovement[];
  userClubFinalPos: number;
  userClubPromoted: boolean;
  userClubRelegated: boolean;
  userWonTopLeague: boolean;
  awards?: SeasonAwardsSummary;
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
  icon: string;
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

export type CareerTip = 'upgrade' | 'fans' | 'shopping' | 'sponsor' | 'squad' | 'profile' | 'matchday' | 'transfers';

export type CareerCompetition = 'league' | 'cup' | 'champions' | 'international';

export interface RivalMeeting {
  season: number;
  competition: CareerCompetition;
  opponent: string;
  home: number;
  away: number;
}

export interface CareerRivalry {
  clubId?: string;
  clubSeason?: number;
  meetings: number;
  wins: number;
  draws: number;
  losses: number;
  last: RivalMeeting;
}

export interface CareerState {
  academy: { learned: Lesson[]; medals: Drill[]; giftPending: boolean; tips: CareerTip[] };
  sponsorBreakthrough?: boolean;
  rivalry?: CareerRivalry;
  replays?: CareerReplay[];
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
  /** Special mid-season Arena Cup knockout tournament (ALL 28 domestic clubs!) */
  cupMatch: CupMatchState | null;
  /** Total Arena Cup trophies won in career */
  cupTrophies?: number;
  /** 16-Club Continental Arena Champions League (Top 2 Div 1 + 14 World Giants!) */
  championsLeague?: ChampionsLeagueState | null;
  /** Total Arena Champions League trophies won in career */
  championsLeagueTrophies?: number;
  /** Off-season International National Team Championship (played between every season!) */
  internationalTournament?: InternationalTournamentState | null;
  /** Total International trophies won (Continental / Nations League / Super Cup / World Cup) */
  internationalTrophies?: number;
  /** Total 6v6 World Cups won */
  worldCupTrophies?: number;
  /** Total senior international caps */
  internationalCaps?: number;
  /** Total senior international goals */
  internationalGoals?: number;
  /** Active Brand Sponsor Endorsement contract */
  activeSponsor?: ActiveSponsorState | null;
  /** Pending Off-Pitch Manga Story Dilemma ID */
  activeDilemmaId?: string | null;
  /** Career Individual Awards & Lifetime Totals (Dossier & Age 34+ Hall of Fame) */
  leagueTitles?: number;
  goldenBootAwards?: number;
  poyAwards?: number;
  ballonDorAwards?: number;
  careerTotalGoals?: number;
  careerTotalAssists?: number;
  careerTotalMatches?: number;
  coachMissionProgress?: CoachMissionProgress;
  careerTotalMvps?: number;
  retired?: boolean;
}
