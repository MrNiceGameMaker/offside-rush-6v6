import type { ArenaTheme } from './arenaTheme';
import type { ReplayRecording } from './replayArchive';

export type TeamSide = 'home' | 'away';

export type PlayerRole = 'GK' | 'LD' | 'RD' | 'CM' | 'W' | 'ST';

export type PlayerPersonality = 'selfish' | 'balanced' | 'playmaker';

/** Football Manager-style 10-category ratings for AI bots (each 1..20, sum = 10..200 OVR) */
export interface PlayerAttributes {
  pace: number;
  acceleration: number;
  dribbling: number;
  passing: number;
  vision: number;
  finishing: number;
  composure: number;
  offTheBall: number;
  tackling: number;
  marking: number;
}

/** 10 directly-felt attributes for the User's own player (each 1..20, sum = 10..200 OVR) */
export interface UserAttributes {
  pace: number;
  acceleration: number;
  burstPower: number;
  stamina: number;
  recovery: number;
  dribbling: number;
  tricks: number;
  shotPower: number;
  finishing: number;
  leadership: number;
}

export type MatchMode = 'trial' | 'full';
export type MatchDifficulty = 'rookie' | 'standard' | 'elite';
export type OpponentPlan = 'high_press' | 'counter_attack' | 'wall_play';

export type TrickType = 'none' | 'burst' | 'feint' | 'roulette' | 'croqueta' | 'fake_shot';

export type Drill = Exclude<TrickType, 'none'>;
export type Lesson = 'run' | 'call' | 'shoot' | 'pass' | 'tackle' | 'recover' | 'header' | 'bicycle' | Drill;

/** Plain match data so the same drill can resume after a refresh. */
export interface CoachState {
  mode: 'dream' | 'league' | 'practice';
  lesson: Lesson | null;
  phase: 'prompt' | 'trying' | 'release' | 'success' | 'retry' | 'menu' | 'complete';
  elapsed: number;
  attempts: number;
  learned: Lesson[];
  medals: Drill[];
  targetId?: string;
  waitForNeutral?: boolean;
}

export interface TrickState {
  active: TrickType;
  timer: number;
  duration: number;
  cooldown: number;
  dir: Vec2;
}

export type OpponentTier = 1 | 2 | 3 | 4 | 5;

export interface OpponentTierProfile {
  tier: OpponentTier;
  label: string;
  tagline: string;
  clubName: string;
  clubShort: string;
  primary: string;
  stripe: string;
  shorts: string;
  socks: string;
  gkColor: string;
  /** Multiplier on away player maxSpeed */
  speedMult: number;
  /** Angular error (rad) applied to away passes */
  passErrorRad: number;
  /** Angular error (rad) applied to away shots */
  shotErrorRad: number;
  /** Base AI decision cooldown (s) — lower = sharper/faster */
  decisionCooldown: number;
  /** Presser speed fraction (0.72..1.04) */
  pressSpeedFactor: number;
  /** Marking cushion distance (m) — larger = looser/easier */
  markCushion: number;
  /** Distance at which nearby goal-side defenders step up */
  personalZoneDist: number;
  /** Tackle cooldown extra delay (s) */
  tackleExtraCooldown: number;
  /** Whether a second defender actively double-teams in the defensive half */
  enableDoubleTeam: boolean;
  /** Whether defenders drift back loosely like beginner AI */
  looseBackpedal: boolean;
  /** GK reaction & sweep skill multiplier */
  gkSkill: number;
  /** How easily defenders bite on Feint / Fake Shot (1.0 = always, 0.18 = ice-cold elite) */
  feintSusceptibility: number;
  /** Max distance (m) from goal at which GK will buy a Fake Shot and dive early */
  gkFakeBiteRange: number;
  /** How long GK commits to a bought Fake Shot dive (s) */
  gkFakeBiteDuration: number;
  /** Probability [0..1] that bots of this tier use skill-move tricks in suitable situations */
  trickChance: number;
}

export type MatchPhase =
  | 'title'
  | 'trial_intro'
  | 'countdown'
  | 'kickoff'
  | 'playing'
  | 'goal_scored'
  | 'halftime'
  | 'fulltime';

export interface Vec2 {
  x: number;
  y: number;
}

export interface Player {
  id: string;
  team: TeamSide;
  role: PlayerRole;
  personality: PlayerPersonality;
  attrs: PlayerAttributes;
  /** User-specific 10 attributes (only set on the user-controlled player) */
  userAttrs?: UserAttributes;
  ovr: number;
  number: number;
  name: string;
  isUser: boolean;
  isRival?: boolean;
  pos: Vec2;
  vel: Vec2;
  facing: Vec2;
  radius: number;
  maxSpeed: number;
  /** Time remaining before player can smoothly turn/kick after a heavy touch */
  touchSettleTimer: number;
  /** Active lunge window during tackle */
  tackleTimer: number;
  /** Direction locked during tackle lunge */
  tackleDir: Vec2;
  /** Cooldown before next tackle */
  tackleCooldown: number;
  /** Exposure window after a missed tackle */
  recoveryTimer: number;
  /** Visual confirmation timer when user calls for a pass */
  callForPassTimer: number;
  /** Kick animation decay */
  kickAnimTimer: number;
  /** Base tactical anchor (in home attacking +x coordinates) */
  homeAnchor: Vec2;
  /** Brief AI decision cooldown to avoid jitter */
  aiDecisionTimer: number;
  /** Human reaction delay for goalkeeper on sudden fast shots */
  gkReactionTimer: number;
  /** Active athletic dive timer for GK */
  gkDiveTimer: number;
  /** Dive vertical direction (-1 up, +1 down) */
  gkDiveDir: number;
  /** Mid-air acrobatic move (MISL diving header, jumping header, or overhead bicycle flip) */
  aerialMove: 'none' | 'header' | 'jump_header' | 'bicycle';
  aerialTimer: number;
  aerialDuration: number;
  /** Active skill-move trick state */
  trick: TrickState;
  /** Current match stamina [0..100]; low stamina slows sprints, disables Burst, and narrows shot accuracy */
  stamina: number;
  /** Cumulative distance run during this match (meters) — increases stamina drain & slows recharge! */
  distanceRunM: number;
  /** Per-match individual box-score stats for every player on both teams */
  matchGoals: number;
  matchAssists: number;
  matchPasses: number;
  matchShots: number;
  matchTackles: number;
  matchSaves: number;
  matchRating: number;
  subbedIn?: boolean;
  /** Animation phase for running legs/arms */
  stridePhase: number;
  /** Visual appearance */
  skinTone: string;
  hairColor: string;
  bootColor: string;
  hairStyle: 'spiky' | 'swept' | 'band' | 'buzz' | 'floppy';
}

export interface BallTrailPoint {
  x: number;
  y: number;
  z: number;
}

export interface Ball {
  pos: Vec2;
  vel: Vec2;
  z: number;
  vz: number;
  radius: number;
  ownerId: string | null;
  lastTouchId: string | null;
  lastTouchTeam: TeamSide | null;
  /** Prevents kicker from immediately re-capturing their own kick */
  pickupCooldown: number;
  /** Optional teammate ID targeted by a pass */
  passTargetId: string | null;
  /** Tracks whether ball bounced off a wall since last touch (for wall-pass feedback) */
  wallBouncedSinceTouch: boolean;
  /** Short history for motion trail rendering */
  trail: BallTrailPoint[];
  /** Visual spin angle in radians */
  spinAngle: number;
  /** Highlights blazing manga energy trail on charged shots */
  isPowerShot: boolean;
  /** Shot category for manga goal celebration cut-ins */
  lastShotKind?: 'normal' | 'power' | 'header' | 'bicycle';
  /** Set true on a guaranteed first-shot goal (career matches 1–3) so defenders/GK never block it */
  guaranteedGoalShot?: boolean;
}

export interface ComicPopup {
  text: string;
  x: number;
  y: number;
  z: number;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface InputState {
  move: Vec2;
  actionDown: boolean;
}

export interface PassTargetPreview {
  targetId: string | null;
  score: number;
  isNeutralInput: boolean;
}

export interface ShotMeterState {
  active: boolean;
  /** 0..1 cursor position oscillating across the bar */
  cursor: number;
  /** Direction of cursor travel (+1 or -1) */
  cursorDir: 1 | -1;
  /** Center of sweet spot (0.5) */
  sweetSpotCenter: number;
  /** Width of sweet spot (0.12..0.38), narrows under sprint, hard angle, or pressure */
  sweetSpotWidth: number;
  /** 0..1 power charge */
  power: number;
  /** Normalized pressure/difficulty factor (0 = easy, 1 = very tough) */
  difficulty: number;
  aimY?: number;
}

export interface ControlState {
  prevActionDown: boolean;
  isHoldingBallAction: boolean;
  holdElapsedMs: number;
  cancelledByLoss: boolean;
  shotMeter: ShotMeterState;
  shotRecoverySec?: number;
  passPreview: PassTargetPreview;
  /** Label shown on action button / HUD */
  actionLabel: 'Pass' | 'Quick Shot' | 'Shoot' | 'Call' | 'Tackle' | 'Header' | 'Bicycle' | 'Action';
  /** Recent discrete 8-way direction history for trick gesture detection */
  dirHistory: Array<{ dir: Vec2; timeMs: number; facing?: Vec2 }>;
  lastMoveActive: boolean;
  lastMoveDir: Vec2;
  /** Per-axis tap tracking so double-tapping one key while holding the other triggers diagonal Burst */
  prevAxisX: -1 | 0 | 1;
  prevAxisY: -1 | 0 | 1;
  lastAxisXTap: { sign: -1 | 1; timeMs: number } | null;
  lastAxisYTap: { sign: -1 | 1; timeMs: number } | null;
  /** Timestamp of user's last kick/pass for Double-Tap Space Fake Shot detection */
  lastUserKickTimeMs: number;
  lastUserKickDir: Vec2;
  /** Brief one-touch input buffer when user taps Space right before a pass arrives */
  oneTouchBufferTimer: number;
  oneTouchBufferDir: Vec2;
  /** Slow-motion timing & aiming QTE for diving headers and overhead bicycle kicks */
  aerialQte: {
    active: boolean;
    kind: 'header' | 'bicycle';
    timer: number;
    maxDuration: number;
    cursor: number;
    cursorDir: 1 | -1;
    aimY?: number;
  };
}

export interface PlayerMatchStatRow {
  id: string;
  team: TeamSide;
  role: PlayerRole;
  number: number;
  name: string;
  ovr: number;
  isUser: boolean;
  goals: number;
  assists: number;
  passes: number;
  shots: number;
  tackles: number;
  saves: number;
  distanceM: number;
  rating: number;
  subbedIn?: boolean;
  subbedOut?: boolean;
}

export interface ShotMapPoint {
  x: number;
  y: number;
  scored: boolean;
}

export interface MatchStats {
  homeScore: number;
  awayScore: number;
  userGoals: number;
  userFancyGoals?: number;
  userAssists: number;
  userPassesCompleted: number;
  userPassesAttempted: number;
  userShots: number;
  userShotsOnTarget: number;
  userTacklesWon: number;
  userWallPasses: number;
  userPassCalls: number;
  userRating: number;
  /** Total distance covered by user in meters */
  userDistanceM: number;
  /** 6x4 pitch heat-zone grid (24 cells, row-major y=0..3, x=0..5) */
  userHeatGrid: number[];
  /** Every user shot location and whether it resulted in a goal */
  userShotMap: ShotMapPoint[];
  /** Full box-score rows for every player on both teams (including subs) */
  playerStats: PlayerMatchStatRow[];
  /** True if the coach subbed the user off for poor form + fatigue */
  userSubbedOff?: boolean;
  /** Optional real interactive Penalty Shootout result for drawn knockout matches */
  penaltyShootout?: {
    homePens: number;
    awayPens: number;
    userWon: boolean;
  };
  highlights: string[];
}

export type GameEventType =
  | 'pass'
  | 'quick_shot'
  | 'charged_shot'
  | 'aerial_header'
  | 'aerial_bicycle'
  | 'pass_call'
  | 'tackle'
  | 'tackle_win'
  | 'trick'
  | 'wall_bounce'
  | 'goal'
  | 'save'
  | 'whistle'
  | 'action_cancelled';

export type GoalFlavor = 'normal' | 'power' | 'header' | 'bicycle' | 'hattrick' |
  'clutch_winner' | 'clutch_equalizer' | 'team' | 'wall';

export interface GameEvent {
  type: GameEventType;
  actorId?: string;
  targetId?: string;
  team?: TeamSide;
  quality?: 'perfect' | 'good' | 'wide';
  goalFlavor?: GoalFlavor;
  surface?: 'woodwork';
  text?: string;
  time: number;
}

export interface MatchClubVisual {
  name: string;
  short: string;
  primary: string;
  stripe: string;
  shorts: string;
  socks: string;
  gkColor: string;
  style?: 'short_pass' | 'direct_wall';
  leagueId?: 'div4' | 'div3' | 'div2' | 'div1';
  venueName?: string;
  venueSeed?: number;
  arenaTheme?: ArenaTheme;
}

export interface MatchUserProfileOverride {
  name: string;
  nationality?: string;
  number: number;
  bootColor: string;
  hairColor: string;
  hairStyle: Player['hairStyle'];
  skinTone?: string;
}

export interface MatchUserUpgrades {
  firstTouch: number;
  passing: number;
  finishing: number;
  acceleration: number;
}

export interface MatchConfig {
  mode: MatchMode;
  difficulty?: MatchDifficulty;
  opponentPlan?: OpponentPlan;
  awayRival?: MatchUserProfileOverride & { attrs: PlayerAttributes };
  userTier: OpponentTier;
  homeTier: OpponentTier;
  opponentTier: OpponentTier;
  passHoldThresholdMs: number;
  halfDurationSec: number;
  trialDurationSec: number;
  /** Optional starting score override (e.g. 6-0 for the farewell finale or 2nd-half sub) */
  initialScore?: { home: number; away: number };
  /** Optional starting user goal count (e.g. 6 in the 6-0 farewell finale so next goals are #7, #8, #9!) */
  initialUserGoals?: number;
  /** Protect the opening shot of the match, or the opening shot of each half on debut. */
  guaranteedFirstShotGoal?: boolean | 'each-half';
  /** If true, match begins directly at 2nd Half kickoff (for Impact Sub role!) */
  startAtHalf2?: boolean;
  homeClub?: MatchClubVisual;
  awayClub?: MatchClubVisual;
  homeRosterAttrs?: PlayerAttributes[];
  awayRosterAttrs?: PlayerAttributes[];
  homeRosterNames?: string[];
  awayRosterNames?: string[];
  userAttrs?: UserAttributes;
  userProfile?: MatchUserProfileOverride;
  userUpgrades?: MatchUserUpgrades;
}

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

export interface TrialPromptState {
  step: 'move_and_call' | 'pass_or_shoot' | 'done';
  visible: boolean;
  text: string;
}

export interface MatchState {
  coach?: CoachState;
  recordedReplays?: ReplayRecording[];
  config: MatchConfig;
  phase: MatchPhase;
  half: 1 | 2;
  clockSec: number;
  addedTimeSec: number;
  phaseTimer: number;
  simTimeMs: number;
  /** Last half in which the player scored with the opening shot assist. */
  assistedGoalHalf?: 1 | 2 | null;
  /** Shot still travelling when the first-half clock runs out. */
  firstHalfShot?: { shooterId: string; team: TeamSide };
  /** Brief visibility window for a save before the halftime overlay. */
  halftimeSave?: { visibleUntilMs: number; secured: boolean };
  players: Player[];
  ball: Ball;
  controls: ControlState;
  camera: CameraState;
  stats: MatchStats;
  trialPrompt: TrialPromptState;
  lastScorerName: string | null;
  lastScorerTeam: TeamSide | null;
  lastGoalByUser?: boolean;
  lastGoalKind?:
    | 'normal'
    | 'power'
    | 'header'
    | 'bicycle'
    | 'hattrick'
    | 'clutch_winner'
    | 'clutch_equalizer';
  lastGoalCount?: number;
  lastGoalAssist?: string;
  lastGoalViaWall?: boolean;
  lastCompletedPass?: { passerId: string; receiverId: string; viaWall?: boolean };
  events: GameEvent[];
  particles: Particle[];
  popups: ComicPopup[];
  cameraShake: number;
  speedLinesTimer: number;
  goalFlashTimer: number;
  /** Team that takes the next kickoff */
  kickoffTeam: TeamSide;
  /** Tracks selfish play [0..100]: high values make teammates frustrated & pass less to the user! */
  userSelfishness: number;
  /** Continuous seconds user has held possession without passing */
  userHoldTimeSec: number;
  /** Players who were substituted off during the match (kept for full-time box score) */
  subbedOffRows: PlayerMatchStatRow[];
  /** Remaining substitutions per team (up to 2 per team per match) */
  subsRemaining: { home: number; away: number };
  /** Timer for periodic coach substitution checks */
  subCheckTimer: number;
  /** Live substitution banner message (e.g. "SUB: Vega → Rossi") */
  subBannerText: string | null;
  subBannerTimer: number;
}
