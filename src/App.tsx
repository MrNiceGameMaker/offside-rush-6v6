import { internationalArenaTheme } from './engine/arenaTheme';
import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { LandscapeGate } from './ui/LandscapeGate';
import {
  acceptTransferChoice,
  applyTrainingUpgrade,
  buyOrEquipShopItem,
  clearSavedCareer,
  completeChampionsLeagueMatch,
  completeCupMatch,
  completeInternationalMatch,
  completeLeagueMatch,
  createNewCareer,
  dismissInternationalTournament,
  getNextUserFixture,
  getPendingFirstPressQuestion,
  getUserLeaguePosition,
  loadCareer,
  replyToFeedPost,
  resolveMangaDilemma,
  retireCareer,
  saveCareer,
  signSponsorDeal,
  simulateFirstHalfForSub,
  updatePlayerProfile,
} from './career/careerEngine';
import {
  getClub,
  getClubRosterAttributes,
  getClubRosterNames,
  resolveContrastingAwayKit,
  STARTING_CLUB_ID,
} from './career/clubs';
import { nationalTeamToClubInfo, resolveNationalTeam } from './career/tournaments';
import { getMatchRival } from './career/rivalry';
import { archiveMatchReplays } from './career/replayAlbum';
import { CareerState, ClubInfo, PlayerProfile, UpgradeKey } from './career/types';
import { CUP_BOUNTY_GOAL, getCoachGoal, getCoachGoalBonus } from './career/coachGoals';
import { resumeLesson, selectDrill, skipLesson, startDreamGuide, startLeagueGuide, startPractice } from './engine/academy';
import { CoachHud, TrickGift } from './ui/Academy';
import { createFarewellAttributes, getUserOverallRating } from './engine/attributes';
import { SoundEngine } from './engine/audio';
import { FIXED_DT, HOME_CLUB } from './engine/constants';
import { cancelShotFocus, getUserPlayer, isShotFocusActive, shotFocusRemaining } from './engine/controls';
import { GoalReplay } from './engine/goalReplay';
import { GOAL_IMPACT_SECONDS, getGoalCelebration, goalImpactElapsed } from './engine/goalMoments';
import { createMatchState, stepMatch } from './engine/matchEngine';
import { getClubMatchPlan, OPPONENT_PLANS } from './engine/opponentPlans';
import { CareerReplayRecorder } from './engine/replayArchive';
import { triggerUserBurst } from './engine/tricks';
import {
  InputState,
  MatchClubVisual,
  MatchConfig,
  MatchMode,
  MatchState,
  MatchStats,
  Vec2,
} from './engine/types';
import { loadGameSettings, saveGameSettings, type GameSettings } from './gameSettings';
import { CRAZYGAMES_BUILD } from './platformBuild';
import { renderMatch } from './render/renderer';
import { getCareerEntryTab, type HubTab } from './ui/CareerCoach';
import { GameOptions } from './ui/GameOptions';
import { CareerSaveImport } from './ui/CareerSaveTransfer';
import { CharacterCreator } from './ui/CharacterCreator';
import { DilemmaModal } from './ui/DilemmaModal';
import { InternationalModal } from './ui/InternationalModal';
import { MangaClickJuice } from './ui/MangaClickJuice';
import { PenaltyShootoutModal } from './ui/PenaltyShootoutModal';
import { RetirementModal } from './ui/RetirementModal';
import {
  DebutNewspaperScreen,
  FarewellMontage,
  FarewellPressScreen,
} from './ui/FarewellIntro';
import { HudSnapshot, MatchHud } from './ui/MatchHud';
import { MobileControls, type TouchAction } from './ui/MobileControls';
import { FulltimeScreen, KickoffRushResult, TitleScreen } from './ui/OverlayScreens';
import { TransferWindow } from './ui/TransferWindow';

const CareerHub = React.lazy(() => import('./ui/CareerHub').then(module => ({ default: module.CareerHub })));
const ReplayAlbum = React.lazy(() => import('./ui/ReplayAlbum'));

type AppScreen =
  | 'title'
  | 'farewell_montage'
  | 'farewell_press'
  | 'character_creator'
  | 'debut_newspaper'
  | 'trick_gift'
  | 'career'
  | 'match';

type MatchContext =
  | 'academy'
  | 'kickoff_rush'
  | 'farewell_finale'
  | 'career_league'
  | 'career_cup'
  | 'career_cl'
  | 'career_intl';

const LEAGUE_CROWD_SIZE = { div4: 0.1, div3: 0.28, div2: 0.49, div1: 0.68 };
const KICKOFF_RUSH_ROUNDS = [
  { awayId: 'westgate_sc', score: { home: 0, away: 0 }, brief: 'Even score · Take the lead' },
  { awayId: 'dockside_rovers', score: { home: 0, away: 1 }, brief: 'One goal down · Turn it around' },
  { awayId: 'brickyard_utd', score: { home: 1, away: 0 }, brief: 'One goal up · Protect your lead' },
] as const;

function getMatchCrowdSize(
  context: MatchContext,
  config: MatchConfig,
  career: CareerState | null,
): number {
  const venueLeague = config.homeClub?.leagueId ?? career?.leagueId ?? 'div3';
  const venueCrowd = LEAGUE_CROWD_SIZE[venueLeague] ?? LEAGUE_CROWD_SIZE.div3;

  switch (context) {
    case 'academy':
      return 0.05;
    case 'kickoff_rush':
      return 0.47;
    case 'farewell_finale':
      return 1;
    case 'career_cup':
      return Math.max(venueCrowd, 0.40 + 0.14 * (career?.cupMatch?.stageIndex ?? 0));
    case 'career_cl':
      return 0.73 + 0.09 * (career?.championsLeague?.stageIndex ?? 0);
    case 'career_intl': {
      const tournament = career?.internationalTournament;
      const stage = tournament?.stageIndex ?? 0;
      return tournament?.isWorldCup ? 0.84 + 0.08 * stage : 0.77 + 0.10 * stage;
    }
    default:
      return Math.min(1, venueCrowd + (config.awayRival ? 0.16 : 0));
  }
}

const ACTIVE_MATCH_STORAGE_KEY = 'offside_rush_active_match_v1';
const MENU_MUSIC_MUTED_KEY = 'offside_rush_menu_music_muted';
const SFX_MUTED_KEY = 'goal_giant_sfx_muted';

function loadMuteSetting(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === 'true';
  } catch {
    return false;
  }
}

function saveMuteSetting(key: string, muted: boolean): void {
  try {
    window.localStorage.setItem(key, String(muted));
  } catch {
    // Audio preferences still apply in memory.
  }
}

interface SavedActiveMatch {
  context: MatchContext;
  state: MatchState;
}

function saveActiveMatch(context: MatchContext, state: MatchState): void {
  if (context === 'kickoff_rush') return;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const payload: SavedActiveMatch = { context, state };
      window.localStorage.setItem(ACTIVE_MATCH_STORAGE_KEY, JSON.stringify(payload));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function loadActiveMatch(career: CareerState | null): SavedActiveMatch | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(ACTIVE_MATCH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedActiveMatch;
    if (!parsed?.state?.players || parsed.state.phase === 'fulltime') return null;
    const { state } = parsed;
    // The opening dream is the only saved trial outside the Academy.
    if (state.config.mode === 'trial' && parsed.context !== 'academy') {
      parsed.context = 'farewell_finale';
      if (state.config.homeClub) state.config.homeClub.arenaTheme = 'world-cup-final';
    }
    const venue = state.config.homeClub;
    if (venue && !venue.arenaTheme) {
      if (parsed.context === 'career_league' && career) {
        venue.arenaTheme = career.leagueId;
      }
      if (parsed.context === 'career_cup') venue.arenaTheme = 'arena-cup';
      if (parsed.context === 'career_cl') venue.arenaTheme = 'champions-league';
      const intl = career?.internationalTournament;
      if (parsed.context === 'career_intl' && intl) {
        venue.arenaTheme = internationalArenaTheme(intl.season, intl.isWorldCup);
      }
    }
    if (parsed.context === 'career_league' && state.config.guaranteedFirstShotGoal === true &&
        state.assistedGoalHalf === undefined) {
      // Older active matches only stored the original match-wide allowance.
      const isDebut = career?.season === 1 && career.seasonStats.appearances === 0;
      if (isDebut) state.config.guaranteedFirstShotGoal = 'each-half';
      const usedOpeningShot = state.stats.userShots > 0 && !state.ball.guaranteedGoalShot;
      state.assistedGoalHalf = usedOpeningShot ? (isDebut ? 1 : state.half) : null;
    }
    cancelShotFocus(state);
    resumeLesson(state);
    return parsed;
  } catch {
    return null;
  }
}

function clearActiveMatch(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(ACTIVE_MATCH_STORAGE_KEY);
    }
  } catch {
    // Ignore
  }
}

function buildVenueName(club: ClubInfo, league = club.leagueId): string {
  const suffix =
    league === 'div1'
      ? 'Mega-Dome'
      : league === 'div2'
        ? 'City Arena'
        : league === 'div3'
          ? 'Indoor Hall'
          : 'Community Cage';
  return `${club.name} ${suffix}`;
}

function toClubVisual(
  club: ClubInfo,
  kitOverride?: ClubInfo['kit'],
  venueClub?: ClubInfo,
): MatchClubVisual {
  const host = venueClub ?? club;
  return {
    name: club.name,
    short: club.short,
    style: club.style,
    leagueId: host.leagueId,
    venueName: buildVenueName(host),
    arenaTheme: host.leagueId,
    venueSeed: host.rosterSeed,
    ...(kitOverride ?? club.kit),
  };
}

function buildFarewellDreamMatchConfig(profile: PlayerProfile): Partial<MatchConfig> {
  const homeKit: MatchClubVisual = {
    name: 'Legends XI',
    short: 'LGD',
    leagueId: 'div1',
    arenaTheme: 'world-cup-final',
    venueName: 'World Cup Mega-Dome',
    venueSeed: 77,
    primary: '#facc15',
    stripe: '#fef08a',
    shorts: '#0f172a',
    socks: '#facc15',
    gkColor: '#22c55e',
  };
  const awayKit: MatchClubVisual = {
    name: 'World Rivals',
    short: 'WRL',
    leagueId: 'div1',
    venueName: 'World Cup Mega-Dome',
    venueSeed: 77,
    primary: '#0f172a',
    stripe: '#ef4444',
    shorts: '#f8fafc',
    socks: '#ef4444',
    gkColor: '#38bdf8',
  };
  return {
    trialDurationSec: 30,
    initialScore: { home: 6, away: 0 },
    initialUserGoals: 6,
    userTier: 5,
    homeTier: 5,
    opponentTier: 3,
    homeClub: homeKit,
    awayClub: awayKit,
    homeRosterAttrs: getClubRosterAttributes('olympus_elite'),
    awayRosterAttrs: getClubRosterAttributes('cobalt_rovers'),
    homeRosterNames: getClubRosterNames('olympus_elite'),
    awayRosterNames: getClubRosterNames('cobalt_rovers'),
    userAttrs: createFarewellAttributes(),
    userProfile: {
      name: profile.name,
      nationality: profile.nationality,
      number: profile.number,
      bootColor: profile.bootColor,
      hairColor: profile.hairColor,
      hairStyle: profile.hairStyle,
      skinTone: profile.skinTone,
    },
  };
}

function buildCareerMatchConfig(
  career: CareerState,
  cupOpponentId?: string,
  clOpponentId?: string,
): Partial<MatchConfig> {
  const club = getClub(career.clubId);
  const fix = getNextUserFixture(career);
  const specialOppId = cupOpponentId ?? clOpponentId;
  const opp = specialOppId
    ? getClub(specialOppId)
    : fix
      ? fix.opponent
      : getClub('dockside_rovers');
  const resolvedAwayKit = resolveContrastingAwayKit(club.kit, opp.kit);

  const isSubEntry =
    !specialOppId && (career.squadRole === 'sub' || Boolean(career.benchedNextMatch));
  const subFirstHalf = isSubEntry
    ? simulateFirstHalfForSub(club, opp, career.season * 100 + career.currentRound * 17)
    : undefined;

  const venueClub = specialOppId ? opp : fix && !fix.isHome ? opp : club;
  const isFirstThreeCareerMatches =
    !specialOppId && career.season === 1 && career.seasonStats.appearances < 3;

  const homeVisual = toClubVisual(club, undefined, venueClub);
  const awayVisual = toClubVisual(opp, resolvedAwayKit, venueClub);
  // Clubs keep their identities when promoted. The fixture's current division sets the arena.
  const arenaTheme = clOpponentId ? 'champions-league' : cupOpponentId ? 'arena-cup' : career.leagueId;
  const venueName = clOpponentId ? 'Champions League Mega-Dome'
    : cupOpponentId ? 'Arena Cup Stadium' : buildVenueName(venueClub, career.leagueId);
  for (const visual of [homeVisual, awayVisual]) {
    visual.venueName = venueName;
    visual.arenaTheme = arenaTheme;
    if (clOpponentId) visual.leagueId = 'div1';
    if (!specialOppId) visual.leagueId = career.leagueId;
  }
  const awayRoster = getClubRosterAttributes(opp.id);

  return {
    userTier: 3,
    homeTier: club.tier,
    opponentTier: opp.tier,
    opponentPlan: getClubMatchPlan(opp),
    startAtHalf2: isSubEntry,
    initialScore: subFirstHalf,
    guaranteedFirstShotGoal: isFirstThreeCareerMatches && career.seasonStats.appearances === 0
      ? 'each-half'
      : isFirstThreeCareerMatches,
    homeClub: homeVisual,
    awayClub: awayVisual,
    homeRosterAttrs: getClubRosterAttributes(club.id),
    awayRosterAttrs: awayRoster,
    awayRival: getMatchRival(career, opp.id, cupOpponentId ? 'cup' : clOpponentId ? 'champions' : 'league', awayRoster),
    homeRosterNames: getClubRosterNames(club.id),
    awayRosterNames: getClubRosterNames(opp.id),
    userAttrs: { ...career.attributes },
    userProfile: { ...career.profile },
  };
}

function buildInternationalMatchConfig(career: CareerState): Partial<MatchConfig> {
  const intl = career.internationalTournament!;
  const userNat = resolveNationalTeam(career.profile.nationality);
  const homeClubInfo = nationalTeamToClubInfo(userNat);
  const oppClubInfo = getClub(intl.opponent!.id);
  const resolvedAwayKit = resolveContrastingAwayKit(homeClubInfo.kit, oppClubInfo.kit);
  const arenaTheme = internationalArenaTheme(intl.season, intl.isWorldCup);
  const venueLabel = intl.isWorldCup
    ? 'World Cup Mega-Dome'
    : `${intl.title} Mega-Dome`;

  const homeVisual: MatchClubVisual = {
    ...toClubVisual(homeClubInfo, undefined, homeClubInfo),
    leagueId: 'div1',
    venueName: venueLabel,
    arenaTheme,
    venueSeed: 700 + intl.season,
  };
  const awayVisual: MatchClubVisual = {
    ...toClubVisual(oppClubInfo, resolvedAwayKit, homeClubInfo),
    leagueId: 'div1',
    venueName: venueLabel,
    arenaTheme,
    venueSeed: 700 + intl.season,
  };
  const awayRoster = getClubRosterAttributes(oppClubInfo.id);

  return {
    userTier: 5,
    homeTier: 5,
    opponentTier: 5,
    opponentPlan: getClubMatchPlan(oppClubInfo),
    homeClub: homeVisual,
    awayClub: awayVisual,
    homeRosterAttrs: getClubRosterAttributes(homeClubInfo.id),
    awayRosterAttrs: awayRoster,
    awayRival: getMatchRival(career, oppClubInfo.id, 'international', awayRoster),
    homeRosterNames: getClubRosterNames(homeClubInfo.id),
    awayRosterNames: getClubRosterNames(oppClubInfo.id),
    userAttrs: { ...career.attributes },
    userProfile: { ...career.profile },
  };
}

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  if (CRAZYGAMES_BUILD) return Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  return (
    window.matchMedia?.('(any-pointer: coarse)').matches ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0
  );
}

function viewportIsPortrait(): boolean {
  return window.matchMedia('(orientation: portrait)').matches;
}

function snapshotHud(state: MatchState): HudSnapshot {
  const player = getUserPlayer(state);
  const lesson = state.coach?.lesson;
  const cue = lesson === 'pass' ? 'Pass' : lesson === 'call' ? 'Call' : lesson === 'bicycle' ? 'Bicycle'
    : lesson === 'header' ? 'Header' : lesson === 'shoot' ? 'Shoot' : lesson === 'tackle' ? 'Tackle' : null;
  return {
    mode: state.config.mode,
    coach: state.coach ? { ...state.coach } : undefined,
    opponentTier: state.config.opponentTier,
    phase: state.phase,
    phaseTimer: state.phaseTimer,
    half: state.half,
    clockSec: state.clockSec,
    addedTimeSec: state.addedTimeSec,
    homeScore: state.stats.homeScore,
    awayScore: state.stats.awayScore,
    actionLabel: cue ?? state.controls.actionLabel,
    isShooting: isShotFocusActive(state),
    shotTime: shotFocusRemaining(state),
    userRating: state.stats.userRating,
    userPassesCompleted: state.stats.userPassesCompleted,
    userShots: state.stats.userShots,
    userDistanceM: state.stats.userDistanceM,
    userAssists: state.stats.userAssists,
    userGoals: state.stats.userGoals,
    userWallPasses: state.stats.userWallPasses,
    userTacklesWon: state.stats.userTacklesWon,
    userStamina: player.stamina,
    striker: {
      name: player.name,
      number: player.number,
      hairStyle: player.hairStyle,
      hairColor: player.hairColor,
      skinTone: player.skinTone,
      trim: state.config.homeClub?.stripe ?? HOME_CLUB.stripe,
    },
    lastScorerName: state.lastScorerName,
    lastScorerTeam: state.lastScorerTeam,
    celebration: getGoalCelebration(state),
    showingGoalImpact: state.phase === 'goal_scored' && goalImpactElapsed(state) < GOAL_IMPACT_SECONDS,
    venueName: state.config.homeClub?.venueName,
    subBannerText: state.subBannerText,
    userSubbedOff: Boolean(state.stats.userSubbedOff),
    homeShort: state.config.homeClub?.short,
    homeColor: state.config.homeClub?.primary,
    awayShort: state.config.awayClub?.short,
    awayColor: state.config.awayClub?.primary,
  };
}

export const App: React.FC = () => {
  const [career, setCareer] = useState<CareerState | null>(loadCareer);
  const savedMatchInit = useRef<SavedActiveMatch | null | undefined>(undefined);
  if (savedMatchInit.current === undefined) {
    savedMatchInit.current = loadActiveMatch(career);
  }

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [initialMatch] = useState(() => savedMatchInit.current?.state ?? createMatchState('trial'));
  const stateRef = useRef<MatchState>(initialMatch);
  const [soundEngine] = useState(() => new SoundEngine());
  const soundRef = useRef(soundEngine);

  const keysRef = useRef<Set<string>>(new Set());
  const touchMoveRef = useRef<Vec2>({ x: 0, y: 0 });
  const touchActionRef = useRef({ down: false, edges: [] as boolean[] });

  const [draftProfile, setDraftProfile] = useState<PlayerProfile | null>(() => {
    const saved = savedMatchInit.current;
    const profile = saved?.state.config.userProfile;
    if (saved?.context !== 'farewell_finale' || !profile) return null;
    return { ...profile, age: 16, nationality: profile.nationality ?? 'Brazil', skinTone: profile.skinTone ?? '#e9b580' };
  });
  const careerRef = useRef<CareerState | null>(career);
  careerRef.current = career;
  const [screen, setScreen] = useState<AppScreen>(() =>
    savedMatchInit.current ? 'match' : 'title',
  );
  const [paused, setPaused] = useState<boolean>(() => Boolean(savedMatchInit.current));
  const [settings, setSettings] = useState(loadGameSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [albumOpen, setAlbumOpen] = useState(false);
  const lite = settings.graphics === 'lite';
  const changeSettings = (patch: Partial<GameSettings>) =>
    setSettings(previous => ({ ...previous, ...patch }));
  useEffect(() => saveGameSettings(settings), [settings]);
  const [careerEntryTab, setCareerEntryTab] = useState<HubTab>('home');
  const [careerViewVersion, setCareerViewVersion] = useState(0);
  const [saveImportOpen, setSaveImportOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState<boolean>(false);
  const matchContextRef = useRef<MatchContext>(savedMatchInit.current?.context ?? 'farewell_finale');
  const kickoffRushIndex = useRef(0);
  const [kickoffBrief, setKickoffBrief] = useState<string>(KICKOFF_RUSH_ROUNDS[0].brief);
  const careerAppliedRef = useRef<boolean>(false);

  const [muted, setMuted] = useState(() => loadMuteSetting(SFX_MUTED_KEY));
  const [musicMuted, setMusicMuted] = useState(() => loadMuteSetting(MENU_MUSIC_MUTED_KEY));
  const [showTouchControls, setShowTouchControls] = useState<boolean>(() => detectTouchDevice());
  const [showRotatePrompt, setShowRotatePrompt] = useState(() => detectTouchDevice() && viewportIsPortrait());
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const matchPaused = paused || showRotatePrompt;
  const [benchSpeed, setBenchSpeed] = useState<1 | 3>(3);
  const benchSpeedRef = useRef<1 | 3>(3);
  const [installPrompt, setInstallPrompt] = useState<{ prompt: () => Promise<void> } | null>(null);
  const [updateStatus, setUpdateStatus] = useState<string | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(() => snapshotHud(stateRef.current));
  const [finalStats, setFinalStats] = useState<MatchStats | null>(null);
  const [reportedStats, setReportedStats] = useState<MatchStats | null>(null);
  const [pendingShootoutStats, setPendingShootoutStats] = useState<MatchStats | null>(null);
  const [goalReplay] = useState(() => new GoalReplay());
  const [replayRecorder] = useState(() => new CareerReplayRecorder());
  const [isReplaying, setIsReplaying] = useState(false);

  useEffect(() => {
    const sound = soundRef.current;
    sound.setMusicMuted(loadMuteSetting(MENU_MUSIC_MUTED_KEY));
    sound.setSfxMuted(loadMuteSetting(SFX_MUTED_KEY));
    return () => sound.suspend();
  }, []);

  useEffect(() => {
    const sound = soundRef.current;
    const unlock = (event: Event) => {
      if (event.isTrusted && !document.hidden && !showRotatePrompt) sound.unlock();
    };
    const silence = () => sound.suspend();
    const updateAudioScene = () => {
      const inMatch = screen === 'match';
      if (document.hidden) {
        silence();
      } else if (showRotatePrompt || (inMatch && (paused || (!finalStats && hud.phase === 'fulltime')))) {
        sound.setScene('quiet');
      } else if (inMatch && !finalStats) {
        sound.setScene('arena', getMatchCrowdSize(
          matchContextRef.current,
          stateRef.current.config,
          careerRef.current,
        ));
      } else {
        sound.setScene('menu');
      }
    };
    updateAudioScene();
    window.addEventListener('pointerup', unlock, true);
    window.addEventListener('keydown', unlock, true);
    window.addEventListener('pagehide', silence);
    window.addEventListener('pageshow', updateAudioScene);
    document.addEventListener('visibilitychange', updateAudioScene);
    return () => {
      window.removeEventListener('pointerup', unlock, true);
      window.removeEventListener('keydown', unlock, true);
      window.removeEventListener('pagehide', silence);
      window.removeEventListener('pageshow', updateAudioScene);
      document.removeEventListener('visibilitychange', updateAudioScene);
    };
  }, [screen, paused, hud.phase, finalStats, showRotatePrompt]);

  const commitCareer = useCallback((next: CareerState) => {
    careerRef.current = next;
    setCareer(next);
    saveCareer(next);
  }, []);

  const importCareer = (next: CareerState): boolean => {
    if (!saveCareer(next)) return false;
    clearActiveMatch();
    careerRef.current = next;
    setCareer(next);
    setDraftProfile(null);
    setFinalStats(null);
    setReportedStats(null);
    setPendingShootoutStats(null);
    setTransferOpen(false);
    setCareerViewVersion(version => version + 1);
    setCareerEntryTab(getCareerEntryTab(next));
    setScreen(next.academy.giftPending ? 'trick_gift' : 'career');
    return true;
  };

  const startFarewellFinale = useCallback(() => {
    const prof = draftProfile ?? careerRef.current?.profile;
    if (!prof) return;
    const nextState = createMatchState('trial', buildFarewellDreamMatchConfig(prof));
    nextState.phase = 'countdown';
    nextState.phaseTimer = 3.0;
    startDreamGuide(nextState);
    matchContextRef.current = 'farewell_finale';
    careerAppliedRef.current = false;
    stateRef.current = nextState;
    setFinalStats(null);
    setPaused(false);
    setHud(snapshotHud(nextState));
    saveActiveMatch('farewell_finale', nextState);
    setScreen('match');
  }, [draftProfile]);

  const startKickoffRush = useCallback(() => {
    const home = getClub(STARTING_CLUB_ID);
    const round = KICKOFF_RUSH_ROUNDS[kickoffRushIndex.current % KICKOFF_RUSH_ROUNDS.length];
    kickoffRushIndex.current += 1;
    const away = getClub(round.awayId);
    const match = createMatchState('trial', {
      trialDurationSec: 45,
      initialScore: { ...round.score },
      userTier: 4,
      homeTier: 2,
      opponentTier: 2,
      opponentPlan: getClubMatchPlan(away),
      difficulty: settings.difficulty,
      homeClub: toClubVisual(home),
      awayClub: toClubVisual(away, resolveContrastingAwayKit(home.kit, away.kit)),
      userProfile: careerRef.current?.profile,
    });
    const player = getUserPlayer(match);
    player.pos = { x: 12, y: -1 };
    match.ball.ownerId = player.id;
    match.ball.lastTouchId = player.id;
    match.ball.lastTouchTeam = 'home';
    match.ball.pos = { x: 13, y: -1 };
    match.camera = { x: 12, y: -1, zoom: 1 };
    match.phase = 'playing';
    match.trialPrompt.visible = false;
    matchContextRef.current = 'kickoff_rush';
    careerAppliedRef.current = false;
    stateRef.current = match;
    setFinalStats(null);
    setReportedStats(null);
    setPaused(false);
    setKickoffBrief(round.brief);
    setHud(snapshotHud(match));
    setScreen('match');
  }, [settings.difficulty]);

  const startLeagueMatch = useCallback(
    (c: CareerState) => {
      const mode: MatchMode = 'full';
      const isCup = Boolean(c.cupMatch?.active);
      const isCl = !isCup && Boolean(c.championsLeague?.active && c.championsLeague.opponentClubId);
      const nextState = createMatchState(
        mode,
        { ...buildCareerMatchConfig(
          c,
          isCup ? c.cupMatch!.opponentClubId : undefined,
          isCl ? c.championsLeague!.opponentClubId : undefined,
        ), difficulty: settings.difficulty },
      );
      nextState.phase = 'countdown';
      nextState.phaseTimer = 3.0;
      const ctxType: MatchContext = isCup
        ? 'career_cup'
        : isCl
          ? 'career_cl'
          : 'career_league';
      if (ctxType === 'career_league') {
        startLeagueGuide(nextState, c.academy.learned, c.season === 1 && c.seasonStats.appearances === 0);
      }
      matchContextRef.current = ctxType;
      careerAppliedRef.current = false;
      stateRef.current = nextState;
      setFinalStats(null);
      setPaused(false);
      setHud(snapshotHud(nextState));
      saveActiveMatch(ctxType, nextState);
      setScreen('match');
    },
    [settings.difficulty],
  );

  const startInternationalMatch = useCallback(
    (c: CareerState) => {
      if (!c.internationalTournament?.active || !c.internationalTournament.opponent) return;
      const nextState = createMatchState('full', {
        ...buildInternationalMatchConfig(c), difficulty: settings.difficulty,
      });
      nextState.phase = 'countdown';
      nextState.phaseTimer = 3.0;
      matchContextRef.current = 'career_intl';
      careerAppliedRef.current = false;
      stateRef.current = nextState;
      setFinalStats(null);
      setPaused(false);
      setHud(snapshotHud(nextState));
      saveActiveMatch('career_intl', nextState);
      setScreen('match');
    },
    [settings.difficulty],
  );

  const enterAcademy = useCallback((mode: 'menu' | 'course' | 'later' | 'dream' | 'league') => {
    const player = careerRef.current;
    if (!player) return;
    if (player.academy.giftPending) {
      commitCareer({ ...player, academy: { ...player.academy, giftPending: false } });
    }
    if (mode === 'later') {
      setCareerEntryTab('home');
      setScreen('career');
      return;
    }
    const match = mode === 'dream'
      ? createMatchState('trial', buildFarewellDreamMatchConfig(player.profile))
      : createMatchState('full', {
        userAttrs: { ...player.attributes },
        userProfile: { ...player.profile },
        homeClub: toClubVisual(getClub(player.clubId)),
      });
    match.phase = 'playing';
    if (mode === 'dream') startDreamGuide(match);
    else if (mode === 'league') startLeagueGuide(match, [], true);
    else startPractice(match, player.academy.medals, mode === 'menu');
    matchContextRef.current = 'academy';
    stateRef.current = match;
    setFinalStats(null);
    setHud(snapshotHud(match));
    setPaused(false);
    saveActiveMatch('academy', match);
    setScreen('match');
  }, [commitCareer]);

  const exitTraining = () => {
    if (matchContextRef.current !== 'academy') return;
    clearActiveMatch();
    goalReplay.stop();
    setIsReplaying(false);
    setPaused(false);
    setCareerEntryTab('training');
    setScreen(career ? 'career' : 'title');
  };

  const exitKickoffRush = () => {
    goalReplay.stop();
    setIsReplaying(false);
    setPaused(false);
    setFinalStats(null);
    setScreen('title');
  };

  const changeLesson = (change: (match: MatchState) => void) => {
    change(stateRef.current);
    setHud(snapshotHud(stateRef.current));
    saveActiveMatch(matchContextRef.current, stateRef.current);
  };

  const handleOpenCareer = useCallback(() => {
    if (career) {
      setCareerEntryTab(getCareerEntryTab(career));
      setScreen(career.academy.giftPending ? 'trick_gift' : 'career');
    } else {
      // Brand new player -> start directly in the Manga Character Creator!
      setScreen('character_creator');
    }
  }, [career]);

  const handleCompleteCharacterCreation = useCallback(
    (profile: PlayerProfile) => {
      setDraftProfile(profile);
      stateRef.current = createMatchState('trial', buildFarewellDreamMatchConfig(profile));
      setScreen('farewell_montage');
    },
    [],
  );

  const handleWakeUpFromDream = useCallback(() => {
    const prof = draftProfile;
    if (!prof) {
      setScreen('character_creator');
      return;
    }
    const created = createNewCareer(prof.name, prof);
    created.trialCompleted = true;
    created.trialSummary = `Dreamed of lifting the World Cup as the best player in history. The story starts at age 16 with ${getClub(created.clubId).name}.`;
    commitCareer(created);
    setScreen('debut_newspaper');
  }, [draftProfile, commitCareer]);

  // Handle full time in the opening dream and in career fixtures.
  useEffect(() => {
    if (!finalStats || careerAppliedRef.current) return;
    careerAppliedRef.current = true;
    if (matchContextRef.current === 'kickoff_rush') return;
    clearActiveMatch();
    if (matchContextRef.current === 'farewell_finale') {
      setScreen('farewell_press');
      return;
    }
    if (matchContextRef.current === 'academy') return;
    if (career) {
      try {
        const ctx = matchContextRef.current;
        const result = ctx === 'career_cup'
          ? completeCupMatch(career, finalStats)
          : ctx === 'career_cl'
            ? completeChampionsLeagueMatch(career, finalStats)
            : ctx === 'career_intl'
              ? completeInternationalMatch(career, finalStats)
              : completeLeagueMatch(career, finalStats);
        const coach = stateRef.current.coach;
        if (coach?.mode === 'league') result.academy.learned = coach.learned;
        const competition = ctx === 'career_cup' ? 'cup'
          : ctx === 'career_cl' ? 'champions'
            : ctx === 'career_intl' ? 'international'
              : 'league';
        archiveMatchReplays(result, career, competition, stateRef.current.recordedReplays, finalStats);
        commitCareer(result);
      } catch (err) {
        console.error('Failed to commit career match result:', err);
      }
      setReportedStats(finalStats);
    }
  }, [finalStats, career, commitCareer]);

  const handleTogglePause = useCallback(() => {
    if (!paused) {
      const match = stateRef.current;
      cancelShotFocus(match);
      resumeLesson(match);
      keysRef.current.delete('Space');
      touchActionRef.current.down = false;
      touchActionRef.current.edges.length = 0;
    }
    setPaused((prev) => {
      const next = !prev;
      if (next && stateRef.current.phase !== 'fulltime') {
        saveActiveMatch(matchContextRef.current, stateRef.current);
      }
      return next;
    });
  }, [paused]);

  // Persist active match immediately on browser Refresh / tab close!
  useEffect(() => {
    const onBeforeUnload = () => {
      if (screen === 'match' && stateRef.current.phase !== 'fulltime') {
        saveActiveMatch(matchContextRef.current, stateRef.current);
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pagehide', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('pagehide', onBeforeUnload);
    };
  }, [screen]);

  const enterFullscreenAndLandscape = useCallback(async () => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    try {
      const el = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void>;
      };
      if (!standalone && !document.fullscreenElement) {
        if (el.requestFullscreen) {
          await el.requestFullscreen();
        } else if (el.webkitRequestFullscreen) {
          await el.webkitRequestFullscreen();
        }
      }
    } catch {
      // Some mobile browsers (e.g. iOS Safari) block requestFullscreen
    }

    try {
      const orient = window.screen.orientation as ScreenOrientation & {
        lock?: (orientation: string) => Promise<void>;
      };
      await orient?.lock?.('landscape');
    } catch {
      // Some browsers do not allow a native orientation lock.
    }
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // Ignore
      }
    } else {
      await enterFullscreenAndLandscape();
    }
  }, [enterFullscreenAndLandscape]);

  const handleTouchMove = useCallback((v: Vec2) => {
    touchMoveRef.current = v;
  }, []);

  const handleTouchAction = useCallback((action: TouchAction) => {
    const touch = touchActionRef.current;
    if (action === 'cancel') {
      if ((touch.down || touch.edges.length) && !keysRef.current.has('Space')) {
        // An interrupted touch should discard a charge instead of releasing a shot.
        const match = stateRef.current;
        cancelShotFocus(match);
        soundRef.current.setShotFocus(false);
        resumeLesson(match);
      }
      touch.edges.length = 0;
    } else if (touch.down !== (action === 'press')) touch.edges.push(action === 'press');
    touch.down = action === 'press';
  }, []);

  const handleQuickBurst = useCallback((dir: Vec2) => {
    const state = stateRef.current;
    if (state.phase !== 'playing' || isShotFocusActive(state) || (state.controls.shotRecoverySec ?? 0) > 0) return;
    const guide = state.coach;
    if ((guide?.lesson || guide?.mode === 'practice') &&
        (guide.lesson !== 'burst' || guide.waitForNeutral || guide.phase !== 'trying')) return;
    const user = getUserPlayer(state);
    triggerUserBurst(state, user, dir);
  }, []);

  const handleToggleMute = useCallback(() => {
    const next = !muted;
    soundRef.current.setSfxMuted(next);
    setMuted(next);
    saveMuteSetting(SFX_MUTED_KEY, next);
  }, [muted]);

  const handleToggleMusic = useCallback(() => {
    const next = !musicMuted;
    soundRef.current.setMusicMuted(next);
    setMusicMuted(next);
    saveMuteSetting(MENU_MUSIC_MUTED_KEY, next);
  }, [musicMuted]);

  const resumeAfterGoalReplay = useCallback(() => {
    const match = stateRef.current;
    // Let the normal match step handle kickoff, halftime or full time.
    if (match.phase === 'goal_scored') match.phaseTimer = 0;
  }, []);

  const handleSkipReplay = useCallback(() => {
    goalReplay.stop();
    resumeAfterGoalReplay();
  }, [goalReplay, resumeAfterGoalReplay]);

  const handleToggleBenchSpeed = useCallback(() => {
    setBenchSpeed((prev) => {
      const next: 1 | 3 = prev === 3 ? 1 : 3;
      benchSpeedRef.current = next;
      return next;
    });
  }, []);

  const handleSkipToFulltime = useCallback(() => {
    const state = stateRef.current;
    if (state.phase === 'fulltime') return;
    const neutral: InputState = { move: { x: 0, y: 0 }, actionDown: false };
    let guard = 0;
    while ((state.phase as string) !== 'fulltime' && guard < 12000) {
      stepMatch(state, neutral, FIXED_DT);
      guard += 1;
    }
    clearActiveMatch();
    setHud(snapshotHud(state));
    const snap: MatchStats = {
      ...state.stats,
      userHeatGrid: [...(state.stats.userHeatGrid ?? [])],
      userShotMap: (state.stats.userShotMap ?? []).map((s) => ({ ...s })),
      playerStats: (state.stats.playerStats ?? []).map((r) => ({ ...r })),
      highlights: [...(state.stats.highlights ?? [])],
    };
    const isKnockoutDraw =
      snap.homeScore === snap.awayScore &&
      (matchContextRef.current === 'career_cup' ||
        matchContextRef.current === 'career_cl' ||
        matchContextRef.current === 'career_intl');
    if (isKnockoutDraw) {
      setPendingShootoutStats(snap);
    } else {
      setFinalStats(snap);
    }
  }, []);

  // Capture PWA Install prompt on mobile browsers (Android Chrome/Edge)
  useEffect(() => {
    if (CRAZYGAMES_BUILD) return;
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as unknown as { prompt: () => Promise<void> });
    };
    const onInstalled = () => setInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const handleInstallApp = useCallback(async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      setInstallPrompt(null);
    } catch {
      // Ignore
    }
  }, [installPrompt]);

  const handleUpdateApp = useCallback(async () => {
    setUpdateStatus('Checking for an update…');
    try {
      const registration = await navigator.serviceWorker?.getRegistration();
      if (!registration) {
        window.location.reload();
        return;
      }
      const updated = await registration.update();
      const pending = updated.installing ?? updated.waiting;
      setUpdateStatus(pending ? 'Downloading the update…' : 'Game is up to date.');
      pending?.addEventListener('statechange', () => {
        if (pending.state === 'redundant') setUpdateStatus('The update did not finish. Try again while online.');
      });
    } catch {
      setUpdateStatus('Could not check for updates. Try again while online.');
    }
  }, []);

  useEffect(() => {
    const portraitQuery = window.matchMedia('(orientation: portrait)');
    const checkOrientation = () => {
      const touch = detectTouchDevice();
      // A fullscreen or orientation request can succeed while the viewport is still upright.
      setShowRotatePrompt(touch && portraitQuery.matches);
      if (touch) setShowTouchControls(true);
    };
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
      checkOrientation();
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    window.addEventListener('pageshow', checkOrientation);
    window.screen.orientation?.addEventListener?.('change', checkOrientation);
    document.addEventListener('visibilitychange', checkOrientation);
    portraitQuery.addEventListener?.('change', checkOrientation);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
      window.removeEventListener('pageshow', checkOrientation);
      window.screen.orientation?.removeEventListener?.('change', checkOrientation);
      document.removeEventListener('visibilitychange', checkOrientation);
      portraitQuery.removeEventListener?.('change', checkOrientation);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showRotatePrompt || settingsOpen || albumOpen) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if ((!CRAZYGAMES_BUILD && e.code === 'Escape') || e.code === 'KeyP') {
        if (!e.repeat && screen === 'match') handleTogglePause();
        return;
      }
      if (
        e.code === 'Space' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight'
      ) {
        e.preventDefault();
      }
      keysRef.current.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const onBlur = () => {
      if (keysRef.current.has('Space')) {
        cancelShotFocus(stateRef.current);
        resumeLesson(stateRef.current);
      }
      soundRef.current.setShotFocus(false);
      keysRef.current.clear();
      handleTouchAction('cancel');
      touchMoveRef.current = { x: 0, y: 0 };
    };

    if (showRotatePrompt) onBlur();
    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    const onVisibilityChange = () => { if (document.hidden) onBlur(); };
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [handleTouchAction, handleTogglePause, screen, settingsOpen, albumOpen, showRotatePrompt]);

  useEffect(() => {
    if (screen !== 'match' || showRotatePrompt) return;
    let rafId = 0;
    let lastTime = performance.now();
    let accumulator = 0;
    let lastHudSync = 0;
    let lastAutoSave = 0;
    let lastDraw = -Infinity;

    const readInput = (): InputState => {
      const keys = keysRef.current;
      let kx = 0;
      let ky = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) kx -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) kx += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) ky -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) ky += 1;

      const tMove = touchMoveRef.current;
      const useTouchMove = Math.hypot(tMove.x, tMove.y) > 0.05;
      const move: Vec2 = useTouchMove ? tMove : { x: kx, y: ky };
      // Deliver each press and release, even a full double-tap between frames.
      const touch = touchActionRef.current;
      const actionDown = (touch.edges.shift() ?? touch.down) || keys.has('Space');

      return { move, actionDown };
    };

    const frame = (now: number) => {
      const frameMs = now - lastTime;
      const dt = Math.min(0.05, frameMs / 1000);
      lastTime = now;

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, lite ? 1 : 2);
        const cssW = canvas.clientWidth;
        const cssH = canvas.clientHeight;
        const targetW = Math.max(1, Math.floor(cssW * dpr));
        const targetH = Math.max(1, Math.floor(cssH * dpr));
        const resized = canvas.width !== targetW || canvas.height !== targetH;
        if (resized) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        const state = stateRef.current;
        const previousReplayFrame = goalReplay.frame;
        goalReplay.followMatch(state);
        if (previousReplayFrame && !goalReplay.frame) setIsReplaying(false);

        const canPlay = !matchPaused && !document.hidden;
        if (canPlay && goalReplay.frame) {
          goalReplay.advance(frameMs);
          if (!goalReplay.frame) resumeAfterGoalReplay();
        } else if (canPlay) {
          const simMult = state.stats.userSubbedOff ? benchSpeedRef.current : 1;
          accumulator += dt * simMult;
          while (accumulator >= FIXED_DT) {
            const prevPhase = state.phase;
            const prevLesson = state.coach?.lesson;
            const medals = state.coach?.medals;
            const inLab = matchContextRef.current === 'academy';
            const reviewing = inLab && state.coach?.mode !== 'practice';
            const input = readInput();
            if (reviewing && !prevLesson) input.actionDown = false;
            stepMatch(state, input, FIXED_DT);
            soundRef.current.setShotFocus(isShotFocusActive(state));
            if (inLab) {
              // A replayed tutorial has no fixture, rewards or effect on career stats.
              if (state.phase === 'fulltime' || (reviewing && state.phase === 'playing' &&
                  !state.coach?.lesson && !state.ball.guaranteedGoalShot)) {
                enterAcademy('menu');
                accumulator = 0;
                rafId = requestAnimationFrame(frame);
                return;
              }
              const player = careerRef.current;
              if (player && state.coach?.mode === 'practice' && medals !== state.coach.medals) {
                commitCareer({ ...player, academy: { ...player.academy, medals: state.coach.medals } });
                saveActiveMatch('academy', state);
              }
            }
            if (prevLesson !== state.coach?.lesson) {
              saveActiveMatch(matchContextRef.current, state);
              setHud(snapshotHud(state));
              lastAutoSave = now;
            }
            if (state.events.length > 0) {
              soundRef.current.playEvents(state.events, state.phase);
              if (showTouchControls && settings.vibration && state.events.some(event =>
                (event.type === 'quick_shot' || event.type === 'charged_shot' ||
                  event.type === 'aerial_bicycle' || event.type === 'aerial_header') &&
                event.actorId === getUserPlayer(state).id)) {
                navigator.vibrate?.(22);
              }
            }
            if (matchContextRef.current.startsWith('career_') && replayRecorder.record(state, prevPhase)) {
              saveActiveMatch(matchContextRef.current, state);
              lastAutoSave = now;
            }
            if (prevPhase !== 'goal_scored' && state.phase === 'goal_scored') setHud(snapshotHud(state));
            if (prevPhase === 'goal_scored' && state.phase !== 'goal_scored') {
              setHud(snapshotHud(state));
              setIsReplaying(false);
            }
            if (goalReplay.recordStep(state, prevPhase, lite ? 30 : 0)) {
              saveActiveMatch(matchContextRef.current, state);
              setHud(snapshotHud(state));
              setIsReplaying(true);
              accumulator = 0;
              break;
            }
            if (prevPhase !== 'fulltime' && state.phase === 'fulltime') {
              if (matchContextRef.current !== 'kickoff_rush') clearActiveMatch();
              setHud(snapshotHud(state));
              const snap: MatchStats = {
                ...state.stats,
                userHeatGrid: [...(state.stats.userHeatGrid ?? [])],
                userShotMap: (state.stats.userShotMap ?? []).map((s) => ({ ...s })),
                playerStats: (state.stats.playerStats ?? []).map((r) => ({ ...r })),
                highlights: [...(state.stats.highlights ?? [])],
              };
              const isKnockoutDraw =
                snap.homeScore === snap.awayScore &&
                (matchContextRef.current === 'career_cup' ||
                  matchContextRef.current === 'career_cl' ||
                  matchContextRef.current === 'career_intl');
              if (isKnockoutDraw) {
                setPendingShootoutStats(snap);
              } else {
                setFinalStats(snap);
              }
            }
            accumulator -= FIXED_DT;
          }

          if (now - lastHudSync > 70) {
            lastHudSync = now;
            setHud(snapshotHud(state));
            soundRef.current.updateCrowd(state.ball.pos, state.phase === 'playing');
          }
          if (now - lastAutoSave > 1500 && state.phase !== 'fulltime') {
            lastAutoSave = now;
            saveActiveMatch(matchContextRef.current, state);
          }
        }

        // Skip continuous 60fps canvas repaints while fulltime or menu overlays are open
        // (prevents mobile GPU compositor black-screen bugs & saves battery!)
        if (state.phase !== 'fulltime' && (!lite || resized || now - lastDraw >= 32.5)) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            lastDraw = now;
            ctx.save();
            ctx.scale(dpr, dpr);
            renderMatch(ctx, cssW, cssH, state, goalReplay.frame,
              getMatchCrowdSize(matchContextRef.current, state.config, careerRef.current), lite);
            ctx.restore();
          }
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [screen, showRotatePrompt, matchPaused, goalReplay, resumeAfterGoalReplay, replayRecorder, enterAcademy, commitCareer, lite, showTouchControls, settings.vibration]);

  return (
    <LandscapeGate blocked={showRotatePrompt}>
      <canvas ref={canvasRef} className="pitch-canvas" />
      <MangaClickJuice sound={soundRef.current} />

      {screen === 'match' && (
        <>
          <MatchHud
            hud={hud}
            muted={muted}
            replaying={isReplaying}
            compactEffects={lite}
            kickoffBrief={matchContextRef.current === 'kickoff_rush' ? kickoffBrief : undefined}
            paused={paused}
            isFullscreen={isFullscreen}
            showTouchControls={showTouchControls}
            coachGoal={matchContextRef.current === 'career_league' && career
              ? getCoachGoal(career)
              : matchContextRef.current === 'career_cup' && stateRef.current.config.awayClub?.leagueId === 'div1'
                ? CUP_BOUNTY_GOAL : undefined}
            onToggleMute={handleToggleMute}
            onSkipReplay={handleSkipReplay}
            onTogglePause={handleTogglePause}
            onToggleFullscreen={CRAZYGAMES_BUILD ? undefined : handleToggleFullscreen}
            onExitToMenu={matchContextRef.current === 'academy' ? exitTraining
              : matchContextRef.current === 'kickoff_rush' ? exitKickoffRush : undefined}
            onOpenSettings={() => setSettingsOpen(true)}
            opponentPlan={stateRef.current.config.opponentPlan && OPPONENT_PLANS[stateRef.current.config.opponentPlan]}
            rivalName={stateRef.current.config.awayRival?.name}
            benchSpeed={benchSpeed}
            onToggleBenchSpeed={handleToggleBenchSpeed}
            onSkipToFulltime={handleSkipToFulltime}
          />

          {showTouchControls && hud.phase === 'playing' && !matchPaused && !isReplaying && !hud.userSubbedOff &&
            !(hud.coach?.mode === 'practice' && !hud.coach.lesson) && (
            <MobileControls
              moveSide={settings.moveSide}
              sensitivity={settings.sensitivity}
              actionLabel={hud.actionLabel}
              coachingHold={hud.coach?.phase === 'trying' && hud.isShooting}
              isShooting={hud.isShooting}
              shotTime={hud.shotTime}
              onMoveChange={handleTouchMove}
              onActionChange={handleTouchAction}
              onQuickBurst={handleQuickBurst}
            />
          )}
          {hud.coach && hud.phase === 'playing' && !matchPaused && !isReplaying && (
            <CoachHud coach={hud.coach} touch={showTouchControls} stamina={hud.userStamina}
              onSkip={() => matchContextRef.current === 'academy' && hud.coach?.mode !== 'practice'
                ? enterAcademy('menu') : changeLesson(skipLesson)}
              onExit={exitTraining} onReview={enterAcademy}
              onDrill={(drill) => changeLesson(match => selectDrill(match, drill))} />
          )}
        </>
      )}

      {screen === 'trick_gift' && career && (
        <TrickGift onTrain={() => enterAcademy('course')} onLater={() => enterAcademy('later')} />
      )}
      {screen === 'title' && (
        <TitleScreen
          hasCareerSave={Boolean(career)}
          careerLabel={
            career
              ? `${career.profile.name} (${career.profile.nationality}, Age ${career.profile.age}) · ${getClub(career.clubId).name} · ${career.leagues[career.leagueId].shortName} · S${career.season} · ${getUserOverallRating(career.attributes)}/200 OVR · #${getUserLeaguePosition(career)}`
              : null
          }
          onCareer={handleOpenCareer}
          onKickoffRush={startKickoffRush}
          portalFirstPlay={CRAZYGAMES_BUILD}
          onImportSave={() => setSaveImportOpen(true)}
          musicMuted={musicMuted}
          onToggleMusic={handleToggleMusic}
          canInstallApp={!CRAZYGAMES_BUILD && Boolean(installPrompt)}
          onInstallApp={handleInstallApp}
          onUpdateApp={CRAZYGAMES_BUILD ? undefined : handleUpdateApp}
          onOpenSettings={() => setSettingsOpen(true)}
          updateStatus={updateStatus}
        />
      )}

      {screen === 'farewell_montage' && draftProfile && (
        <FarewellMontage profile={draftProfile} onStartFinale={startFarewellFinale} />
      )}

      {screen === 'farewell_press' && finalStats && (draftProfile || career?.profile) && (
        <FarewellPressScreen
          profile={(draftProfile ?? career!.profile)!}
          stats={finalStats}
          startingClubName={getClub(STARTING_CLUB_ID).name}
          onContinue={handleWakeUpFromDream}
        />
      )}

      {screen === 'character_creator' && (
        <CharacterCreator onComplete={handleCompleteCharacterCreation} />
      )}

      {screen === 'debut_newspaper' && career && (
        <DebutNewspaperScreen
          profile={career.profile}
          clubName={getClub(career.clubId).name}
          clubColor={getClub(career.clubId).kit.primary}
          wage={career.wage}
          onStartDebut={() => startLeagueMatch(career)}
        />
      )}

      {screen === 'career' && career && (
        <Suspense fallback={<div className="game-view-loading" role="status">Opening the locker room…</div>}>
          <CareerHub
            key={careerViewVersion}
            initialTab={careerEntryTab}
            onPractice={() => enterAcademy('menu')}
            onDismissTip={tip => {
              if (!career.academy.tips.includes(tip)) commitCareer({
                ...career, academy: { ...career.academy, tips: [...career.academy.tips, tip] },
              });
            }}
            career={career}
            onPlayNextMatch={() => startLeagueMatch(career)}
            onOpenTransfers={() => setTransferOpen(true)}
            onUpgrade={(key: UpgradeKey) => {
              const next = applyTrainingUpgrade(career, key);
              if (next === career) return null;
              commitCareer(next);
              return next;
            }}
            onBuyOrEquip={(itemId) => commitCareer(buyOrEquipShopItem(career, itemId))}
            onReplyPost={(postId, replyId) => commitCareer(replyToFeedPost(career, postId, replyId))}
            onSignSponsor={(brandId) => commitCareer(signSponsorDeal(career, brandId))}
            onRetireCareer={() => commitCareer(retireCareer(career))}
            onUpdateProfile={(patch) => commitCareer(updatePlayerProfile(career, patch))}
            onOpenReplayAlbum={() => setAlbumOpen(true)}
            onReturnTitle={() => setScreen('title')}
            onImportSave={() => setSaveImportOpen(true)}
            musicMuted={musicMuted}
            onToggleMusic={handleToggleMusic}
            canInstallApp={!CRAZYGAMES_BUILD && Boolean(installPrompt)}
            onInstallApp={handleInstallApp}
            onUpdateApp={CRAZYGAMES_BUILD ? undefined : handleUpdateApp}
            onOpenSettings={() => setSettingsOpen(true)}
            updateStatus={updateStatus}
            onResetCareer={() => {
              if (window.confirm('Reset your career save and create a new player?')) {
                clearSavedCareer();
                setCareer(null);
                setDraftProfile(null);
                setScreen('title');
              }
            }}
          />
        </Suspense>
      )}

      {screen === 'career' && career && transferOpen && career.pendingTransfers && (
        <TransferWindow
          career={career}
          onChooseOffer={(offerId) => {
            commitCareer(acceptTransferChoice(career, offerId));
            setTransferOpen(false);
          }}
        />
      )}

      {screen === 'career' && career && !transferOpen && career.internationalTournament && (
        <InternationalModal
          career={career}
          onPlayMatch={() => startInternationalMatch(career)}
          onDismiss={() => commitCareer(dismissInternationalTournament(career))}
        />
      )}

      {screen === 'career' &&
        career &&
        !transferOpen &&
        !career.internationalTournament &&
        !career.retired &&
        !(careerEntryTab === 'feed' && getPendingFirstPressQuestion(career)) &&
        career.activeDilemmaId && (
          <DilemmaModal
            career={career}
            onChoose={(choiceId) => commitCareer(resolveMangaDilemma(career, choiceId))}
          />
        )}

      {screen === 'career' && career && career.retired && (
        <RetirementModal
          career={career}
          onStartNewCareer={() => {
            clearSavedCareer();
            setCareer(null);
            setDraftProfile(null);
            setScreen('character_creator');
          }}
          onKeepPlaying={() => commitCareer({ ...career, retired: false })}
        />
      )}

      {screen === 'match' && pendingShootoutStats && career && (
        <PenaltyShootoutModal
          homeName={stateRef.current.config.homeClub?.name ?? 'Your Club'}
          awayName={stateRef.current.config.awayClub?.name ?? 'Opponent'}
          homeScore={pendingShootoutStats.homeScore}
          awayScore={pendingShootoutStats.awayScore}
          userFinishing={career.attributes.finishing}
          opponentTier={hud.opponentTier}
          tournamentLabel={
            matchContextRef.current === 'career_cl'
              ? 'Champions League'
              : matchContextRef.current === 'career_intl'
                ? career.internationalTournament?.title ?? 'International Cup'
                : 'Arena Cup'
          }
          onComplete={(penRes) => {
            const resolved: MatchStats = {
              ...pendingShootoutStats,
              penaltyShootout: penRes,
            };
            setPendingShootoutStats(null);
            setFinalStats(resolved);
          }}
        />
      )}

      {screen === 'match' &&
        matchContextRef.current !== 'farewell_finale' &&
        finalStats &&
        reportedStats === finalStats &&
        career && (
          <FulltimeScreen
            mode={hud.mode}
            opponentTier={hud.opponentTier}
            stats={finalStats}
            homeName={stateRef.current.config.homeClub?.name}
            awayName={stateRef.current.config.awayClub?.name}
            homeJerseyColor={stateRef.current.config.homeClub?.primary}
            playerProfile={career.profile}
            lastMatchReward={career.lastMatchReward}
            onOpenReplayAlbum={career.replays?.length ? () => setAlbumOpen(true) : undefined}
            careerContinue={() => {
              setCareerEntryTab(getCareerEntryTab(career));
              setScreen(career.academy.giftPending ? 'trick_gift' : 'career');
              if (career.pendingTransfers) {
                setTransferOpen(true);
              }
            }}
            careerRewardLine={
              career.lastMatchReward
                ? `+${career.lastMatchReward.coinsEarned} Coins · +${career.lastMatchReward.tpEarned} TP · +${career.lastMatchReward.followersDelta} Fans${
                    career.lastMatchReward.coachGoalMet ? ` · Coach Goal ✓ (+${getCoachGoalBonus(career.leagueId)})` : ''
                  }${
                    career.lastMatchReward.scoutUpdate ? ` · ${career.lastMatchReward.scoutUpdate}` : ''
                  }`
                : null
            }
          />
        )}
      {screen === 'match' && matchContextRef.current === 'kickoff_rush' && finalStats && (
        <KickoffRushResult stats={finalStats} onAgain={startKickoffRush}
          onCareer={handleOpenCareer} onExit={exitKickoffRush} hasCareer={Boolean(career)} />
      )}

      {saveImportOpen && (
        <CareerSaveImport hasCareer={Boolean(career)} onImport={importCareer}
          onClose={() => setSaveImportOpen(false)} />
      )}
      {settingsOpen && <GameOptions settings={settings} musicMuted={musicMuted} sfxMuted={muted}
        onChange={changeSettings} onToggleMusic={handleToggleMusic} onToggleSfx={handleToggleMute}
        onClose={() => setSettingsOpen(false)} />}
      {albumOpen && career && (
        <Suspense fallback={<div className="game-view-loading" role="status">Opening the replay album…</div>}>
          <ReplayAlbum clips={career.replays ?? []} lite={lite} onClose={() => setAlbumOpen(false)}
            onRemove={id => commitCareer({ ...career, replays: career.replays?.filter(clip => clip.id !== id) })} />
        </Suspense>
      )}
    </LandscapeGate>
  );
};
