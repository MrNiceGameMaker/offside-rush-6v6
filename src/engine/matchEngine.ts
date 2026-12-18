import { goalCelebrationSeconds } from './goalMoments';
import { updateAllBotAI } from './ai';
import {
  attributesFromLegacyTier,
  attrGkSkill,
  attrSpeedMult,
  getOverallRating,
  getUserOverallRating,
  userAttrsToBotView,
} from './attributes';
import {
  BALL_RADIUS,
  DEFAULT_MATCH_CONFIG,
  FORMATION_6V6,
  getOpponentTierProfile,
  getTeamAttackDir,
  getUserTierProfile,
  HALF_LENGTH,
  HALF_WIDTH,
  PLAYER_RADIUS,
} from './constants';
import { createInitialControlState, getUserPlayer, isGuidedShot, isShotFocusActive, SHOT_FOCUS_TIME_SCALE, updateControls } from './controls';
import { stepCoach } from './academy';
import { clamp, lerp } from './math';
import {
  resolvePlayerCollisionsAndBounds,
  updateBallPhysics,
  updateParticles,
  updatePlayerTimersAndTackles,
  updateUserMovement,
} from './physics';
import { updateUserTricks } from './tricks';
import { getGoalFlavor } from './goalMoments';
import { InputState, MatchConfig, MatchMode, MatchState, Player, TeamSide } from './types';

function createTeamPlayers(
  team: TeamSide,
  config: MatchConfig,
): Player[] {
  const dir = team === 'home' ? 1 : -1;
  const hairStyles: Player['hairStyle'][] = ['buzz', 'swept', 'band', 'floppy', 'swept', 'spiky'];
  const teamTierProfile = getOpponentTierProfile(team === 'home' ? config.homeTier : config.opponentTier);
  const userProfile = getUserTierProfile(config.userTier);

  const rosterOverride = team === 'home' ? config.homeRosterAttrs : config.awayRosterAttrs;
  const rosterNames = team === 'home' ? config.homeRosterNames : config.awayRosterNames;
  const teamTier = team === 'home' ? config.homeTier : config.opponentTier;

  return FORMATION_6V6.map((slot, index) => {
    const isUser = team === 'home' && Boolean(slot.isUser);
    const rival = team === 'away' && slot.role === 'ST' ? config.awayRival : undefined;
    const userAttrs = isUser ? config.userAttrs : undefined;
    const attrs = isUser
      ? (userAttrs
          ? userAttrsToBotView(userAttrs)
          : attributesFromLegacyTier(config.userTier, slot.role, 777 + index))
      : (rival?.attrs ?? rosterOverride?.[index] ??
          attributesFromLegacyTier(teamTier, slot.role, (team === 'home' ? 100 : 500) + teamTier * 31 + index));
    const ovr = userAttrs ? getUserOverallRating(userAttrs) : getOverallRating(attrs);

    const baseSpeed = team === 'home' ? slot.homeSpeed : slot.awaySpeed;
    const useDirectAttrs = isUser ? Boolean(userAttrs) : Boolean(rival || rosterOverride);
    const accelBonus = isUser && config.userUpgrades ? 1 + config.userUpgrades.acceleration * 0.028 : 1;
    const scaledSpeed = useDirectAttrs
      ? baseSpeed * (slot.role === 'GK' ? attrGkSkill(attrs) : attrSpeedMult(attrs.pace))
      : isUser
        ? baseSpeed * userProfile.speedMult * accelBonus
        : baseSpeed * (slot.role === 'GK' ? teamTierProfile.gkSkill : teamTierProfile.speedMult);
    const uProf = isUser ? config.userProfile : rival;
    return {
      id: `${team}-${index}`,
      team,
      role: slot.role,
      personality: slot.personality,
      attrs,
      userAttrs,
      ovr,
      number: uProf ? uProf.number : slot.number,
      name: uProf ? uProf.name : (rosterNames?.[index] ?? (team === 'home' ? slot.homeName : slot.awayName)),
      isUser,
      isRival: rival ? true : undefined,
      pos: { x: slot.anchor.x * dir, y: slot.anchor.y * dir },
      vel: { x: 0, y: 0 },
      facing: { x: dir, y: 0 },
      radius: PLAYER_RADIUS,
      maxSpeed: scaledSpeed,
      touchSettleTimer: 0,
      tackleTimer: 0,
      tackleDir: { x: dir, y: 0 },
      tackleCooldown: 0,
      recoveryTimer: 0,
      callForPassTimer: 0,
      kickAnimTimer: 0,
      homeAnchor: { ...slot.anchor },
      aiDecisionTimer: 0.25,
      gkReactionTimer: 0,
      gkDiveTimer: 0,
      gkDiveDir: 0,
      aerialMove: 'none',
      aerialTimer: 0,
      aerialDuration: 0.45,
      trick: {
        active: 'none',
        timer: 0,
        duration: 0.4,
        cooldown: 0,
        dir: { x: dir, y: 0 },
      },
      stamina: 100,
      distanceRunM: 0,
      matchGoals: 0,
      matchAssists: 0,
      matchPasses: 0,
      matchShots: 0,
      matchTackles: 0,
      matchSaves: 0,
      matchRating: 6.0,
      stridePhase: index * 1.1,
      skinTone: uProf?.skinTone ?? (team === 'home' ? slot.homeSkin : slot.awaySkin),
      hairColor: uProf ? uProf.hairColor : team === 'home' ? slot.homeHair : slot.awayHair,
      bootColor: uProf ? uProf.bootColor : isUser ? '#facc15' : team === 'home' ? '#f8fafc' : '#18181b',
      hairStyle: uProf ? uProf.hairStyle : hairStyles[index % hairStyles.length],
    };
  });
}

function positionForKickoff(state: MatchState, kickoffTeam: TeamSide): void {
  // A skipped replay can cut straight from the net to the restart.
  // Don't pan across the empty end of the pitch or carry over the shot trail.
  state.camera.x = state.camera.y = 0;
  state.camera.zoom = 1;
  state.cameraShake = state.speedLinesTimer = state.goalFlashTimer = 0;
  state.ball.trail.length = 0;
  state.ball.isPowerShot = false;
  state.particles.length = 0;
  state.controls.shotRecoverySec = 0;
  for (const p of state.players) {
    const dir = getTeamAttackDir(p.team, state.half);
    // Keep players in their own half for kickoff
    const kickX = Math.min(p.homeAnchor.x, -2.5) * dir;
    p.pos = { x: kickX, y: p.homeAnchor.y * dir * 0.85 };
    p.vel = { x: 0, y: 0 };
    p.facing = { x: dir, y: 0 };
    p.tackleTimer = 0;
    p.recoveryTimer = 0;
    p.touchSettleTimer = 0;
    p.callForPassTimer = 0;
    p.trick.active = 'none';
    p.trick.timer = 0;
  }

  // Place kickoff taker near center spot
  const taker =
    state.players.find((p) => p.team === kickoffTeam && p.role === 'CM') ??
    state.players.find((p) => p.team === kickoffTeam && p.role === 'ST');
  if (taker) {
    const dir = getTeamAttackDir(kickoffTeam, state.half);
    taker.pos = { x: -1.1 * dir, y: 0 };
  }

  state.ball.pos = { x: 0, y: 0 };
  state.ball.vel = { x: 0, y: 0 };
  state.ball.z = 0;
  state.ball.vz = 0;
  state.ball.ownerId = taker ? taker.id : null;
  state.ball.lastTouchId = taker ? taker.id : null;
  state.ball.lastTouchTeam = kickoffTeam;
  state.lastCompletedPass = undefined;
  state.ball.passTargetId = null;
  state.ball.wallBouncedSinceTouch = false;
  state.ball.pickupCooldown = 0;
}

/**
 * Sets up the Section 1 Trial Match scenario:
 * 1-1 draw, 30 seconds left, teammate has the ball in midfield,
 * user starts in an attacking channel ready to move into space and call for a pass.
 */
function positionForTrialScenario(state: MatchState): void {
  for (const p of state.players) {
    const dir = p.team === 'home' ? 1 : -1;
    p.pos = { x: p.homeAnchor.x * dir, y: p.homeAnchor.y * dir };
    p.vel = { x: 0, y: 0 };
    p.facing = { x: dir, y: 0 };
    p.tackleTimer = 0;
    p.recoveryTimer = 0;
    p.touchSettleTimer = 0;
    p.callForPassTimer = 0;
  }

  const cm = state.players.find((p) => p.team === 'home' && p.role === 'CM');
  const user = getUserPlayer(state);
  if (cm) {
    cm.pos = { x: 2.0, y: 2.0 };
    cm.facing = { x: 1, y: 0 };
    cm.aiDecisionTimer = 0.65;
  }
  user.pos = { x: 15.0, y: -6.0 };
  user.facing = { x: 1, y: 0 };

  state.ball.pos = cm ? { x: cm.pos.x + 1.1, y: cm.pos.y } : { x: 3.0, y: 2.0 };
  state.ball.vel = { x: 0, y: 0 };
  state.ball.z = 0;
  state.ball.vz = 0;
  state.ball.ownerId = cm ? cm.id : null;
  state.ball.lastTouchId = cm ? cm.id : null;
  state.ball.lastTouchTeam = 'home';
  state.ball.passTargetId = null;
  state.ball.wallBouncedSinceTouch = false;
  state.ball.pickupCooldown = 0;
  state.ball.trail.length = 0;
}

export function createMatchState(
  mode: MatchMode = 'trial',
  overrides?: Partial<MatchConfig>,
): MatchState {
  const config: MatchConfig = {
    ...DEFAULT_MATCH_CONFIG,
    ...overrides,
    mode,
  };

  const initialUserGoals = config.initialUserGoals ?? 0;
  const players = [
    ...createTeamPlayers('home', config),
    ...createTeamPlayers('away', config),
  ];
  const initUser = players.find((p) => p.isUser);
  if (initUser && initialUserGoals > 0) {
    initUser.matchGoals = initialUserGoals;
  }
  const state: MatchState = {
    config,
    phase: 'playing',
    half: config.startAtHalf2 ? 2 : 1,
    clockSec: mode === 'trial' ? config.trialDurationSec : config.halfDurationSec,
    addedTimeSec: 0,
    phaseTimer: 0,
    simTimeMs: 0,
    assistedGoalHalf: null,
    players,
    ball: {
      pos: { x: 0, y: 0 },
      vel: { x: 0, y: 0 },
      z: 0,
      vz: 0,
      radius: BALL_RADIUS,
      ownerId: null,
      lastTouchId: null,
      lastTouchTeam: null,
      pickupCooldown: 0,
      passTargetId: null,
      wallBouncedSinceTouch: false,
      trail: [],
      spinAngle: 0,
      isPowerShot: false,
    },
    controls: createInitialControlState(),
    camera: { x: 4, y: 0, zoom: 1 },
    stats: {
      homeScore: config.initialScore ? config.initialScore.home : mode === 'trial' ? 1 : 0,
      awayScore: config.initialScore ? config.initialScore.away : mode === 'trial' ? 1 : 0,
      userGoals: initialUserGoals,
      userAssists: 0,
      userPassesCompleted: 0,
      userPassesAttempted: 0,
      userShots: 0,
      userShotsOnTarget: 0,
      userTacklesWon: 0,
      userWallPasses: 0,
      userPassCalls: 0,
      userRating: 6.0,
      userDistanceM: 0,
      userHeatGrid: new Array<number>(24).fill(0),
      userShotMap: [],
      playerStats: [],
      highlights: [],
    },
    trialPrompt:
      mode === 'trial'
        ? {
            step: 'move_and_call',
            visible: true,
            text: 'Get open · Tap to call for a pass',
          }
        : {
            step: 'done',
            visible: false,
            text: '',
          },
    lastScorerName: null,
    lastScorerTeam: null,
    events: [],
    particles: [],
    popups: [],
    cameraShake: 0,
    speedLinesTimer: 0,
    goalFlashTimer: 0,
    kickoffTeam: 'home',
    userSelfishness: 0,
    userHoldTimeSec: 0,
    subbedOffRows: [],
    subsRemaining: { home: 2, away: 2 },
    subCheckTimer: 5.0,
    subBannerText: null,
    subBannerTimer: 0,
  };

  if (mode === 'trial') {
    positionForTrialScenario(state);
  } else {
    positionForKickoff(state, 'home');
  }

  return state;
}

function buildHighlights(state: MatchState): string[] {
  const h: string[] = [];
  const s = state.stats;
  if (s.userGoals > 0) {
    h.push(s.userGoals === 1 ? 'Clinical finish for a goal' : `Scored ${s.userGoals} goals`);
  }
  if (s.userAssists > 0) {
    h.push(`Created ${s.userAssists} assist${s.userAssists > 1 ? 's' : ''}`);
  }
  if (s.userWallPasses > 0) {
    h.push(`Used the arena wall (${s.userWallPasses} wall play${s.userWallPasses > 1 ? 's' : ''})`);
  }
  if (s.userTacklesWon > 0) {
    h.push(`Won ${s.userTacklesWon} defensive tackle${s.userTacklesWon > 1 ? 's' : ''}`);
  }
  if (s.userPassesCompleted >= 3) {
    h.push(`Linked play with ${s.userPassesCompleted} completed passes`);
  }
  if (h.length === 0) {
    h.push('Showed movement off the ball in a tight indoor contest');
  }
  return h.slice(0, 3);
}

function updateCamera(state: MatchState, dt: number): void {
  const ball = state.ball;
  let targetX: number;
  let targetY: number;
  const showLateSave = (state.halftimeSave?.visibleUntilMs ?? 0) > state.simTimeMs;
  const followLastAttempt = state.clockSec <= 0 && (state.firstHalfShot || showLateSave);
  if (state.phase === 'goal_scored' || state.stats.userSubbedOff || followLastAttempt) {
    targetX = clamp(ball.pos.x * 0.85, -HALF_LENGTH * 0.65, HALF_LENGTH * 0.65);
    targetY = clamp(ball.pos.y * 0.68, -HALF_WIDTH * 0.45, HALF_WIDTH * 0.45);
  } else {
    const user = getUserPlayer(state);
    // Blend between user and ball with generous pan range so zoomed mobile view reaches both goals cleanly
    targetX = clamp(user.pos.x * 0.52 + ball.pos.x * 0.48, -HALF_LENGTH * 0.62, HALF_LENGTH * 0.62);
    targetY = clamp(user.pos.y * 0.48 + ball.pos.y * 0.52, -HALF_WIDTH * 0.45, HALF_WIDTH * 0.45);
  }

  const smooth = Math.min(1, dt * 5.8);
  state.camera.x = lerp(state.camera.x, targetX, smooth);
  state.camera.y = lerp(state.camera.y, targetY, smooth);
}

/**
 * Referee stoppage-time (+ET) check:
 * Do NOT blow the whistle while a shot is heading toward goal, an attacker holds possession
 * in the opponent's half, a loose ball is bouncing near either penalty box, or an aerial QTE is active!
 */
function shouldExtendForActiveAttack(state: MatchState): boolean {
  if (state.addedTimeSec >= 12) return false;

  const ball = state.ball;
  const owner = ball.ownerId ? state.players.find((p) => p.id === ball.ownerId) ?? null : null;

  if (owner) {
    // Goalkeeper catching the ball ends stoppage time cleanly
    if (owner.role === 'GK') return false;
    const attDir = getTeamAttackDir(owner.team, state.half);
    // Attacker carrying in opponent's half
    return owner.pos.x * attDir > 2.5;
  }

  // Loose ball in or around either penalty box (rebounds, crosses, scrambles!)
  if (Math.abs(ball.pos.x) > 18.5) return true;

  // Ball actively travelling toward either goal in the attacking half
  if (ball.pos.x > 6 && ball.vel.x > 3.0) return true;
  if (ball.pos.x < -6 && ball.vel.x < -3.0) return true;

  return false;
}

const HALFTIME_SAVE_DISPLAY_SEC = 0.20;

function shouldExtendPeriod(state: MatchState): boolean {
  if (isShotFocusActive(state)) return true;
  if (state.ball.guaranteedGoalShot && state.ball.ownerId === null) return true;

  if (state.config.mode === 'full' && state.half === 1) {
    const save = state.halftimeSave;
    if (save && state.simTimeMs < save.visibleUntilMs) return true;
    if (save?.secured) return false;
    if (state.firstHalfShot) return true;
    if (
      state.controls.isHoldingBallAction &&
      state.players.some((player) => player.isUser && player.id === state.ball.ownerId)
    ) {
      return true;
    }
  }
  return shouldExtendForActiveAttack(state);
}

function trackFirstHalfShot(state: MatchState): void {
  let shot = state.firstHalfShot;
  for (const event of state.events) {
    if (
      (event.type === 'quick_shot' || event.type === 'charged_shot' ||
        event.type === 'aerial_header' || event.type === 'aerial_bicycle') &&
      event.actorId && event.team
    ) {
      shot = { shooterId: event.actorId, team: event.team };
    }
  }
  if (!shot) return;

  const ball = state.ball;
  if (state.clockSec <= HALFTIME_SAVE_DISPLAY_SEC) {
    const keeper = state.players.find((player) =>
      player.id === ball.ownerId && player.role === 'GK' && player.team !== shot.team,
    );
    const save = state.events.some((event) => event.type === 'save' && event.team !== shot.team);
    if (keeper || save) {
      state.halftimeSave = {
        visibleUntilMs: state.simTimeMs + HALFTIME_SAVE_DISPLAY_SEC * 1000,
        secured: Boolean(keeper),
      };
      if (keeper) {
        keeper.aiDecisionTimer = Math.max(keeper.aiDecisionTimer, HALFTIME_SAVE_DISPLAY_SEC);
      }
    }
  }

  const attackDir = getTeamAttackDir(shot.team, state.half);
  const inFlight = ball.ownerId === null &&
    ball.lastTouchId === shot.shooterId &&
    ball.vel.x * attackDir > 0.5;
  state.firstHalfShot = inFlight ? shot : undefined;
}

const BENCH_NAMES = ['Rossi', 'Keller', 'Diallo', 'Nunez', 'Kato', 'Sorensen', 'Moura', 'Babic'];

function snapshotPlayerRow(p: Player, state: MatchState, subbedOut = false) {
  let finalRating = p.isUser ? state.stats.userRating : p.matchRating;
  if (p.role === 'GK') {
    const goalsAgainst = p.team === 'home' ? state.stats.awayScore : state.stats.homeScore;
    if (goalsAgainst === 0 && p.matchSaves >= 3) {
      finalRating = clamp(finalRating + 0.45, 4.0, 9.5);
    } else if (goalsAgainst >= 3) {
      // Conceding 3+ caps GK rating low unless facing an absolute shooting gallery (3x saves per goal)!
      const underBarrage = p.matchSaves >= goalsAgainst * 3;
      const cap = underBarrage ? Math.min(7.8, 6.9 + (p.matchSaves - goalsAgainst * 3) * 0.15) : 6.6;
      finalRating = Math.min(finalRating, cap);
    } else if (goalsAgainst === 2 && p.matchSaves < 7) {
      finalRating = Math.min(finalRating, 7.4);
    }
  }
  return {
    id: p.id,
    team: p.team,
    role: p.role,
    number: p.number,
    name: p.name,
    ovr: p.ovr,
    isUser: p.isUser,
    goals: p.isUser ? state.stats.userGoals : p.matchGoals,
    assists: p.isUser ? state.stats.userAssists : p.matchAssists,
    passes: p.isUser ? state.stats.userPassesCompleted : p.matchPasses,
    shots: p.isUser ? state.stats.userShots : p.matchShots,
    tackles: p.isUser ? state.stats.userTacklesWon : p.matchTackles,
    saves: p.matchSaves,
    distanceM: Math.round(p.distanceRunM),
    rating: Number(clamp(finalRating, 4.0, 10.0).toFixed(1)),
    subbedIn: p.subbedIn,
    subbedOut,
  };
}

/**
 * Smart coach substitution logic (2nd half):
 * Coaches sub out players who are tired AND playing poorly (or playing very poorly),
 * NEVER pulling a player who is tired but putting in a great performance (>= 7.2 rating)!
 */
export function checkCoachSubstitutions(state: MatchState): boolean {
  if (state.config.mode !== 'full' || state.half !== 2) return false;
  if (state.clockSec > 58 || state.clockSec < 8) return false;

  for (const team of ['home', 'away'] as const) {
    if (state.subsRemaining[team] <= 0) continue;

    let candidate: Player | null = null;
    let worstScore = Infinity;

    for (const p of state.players) {
      if (p.team !== team || p.role === 'GK' || p.subbedIn) continue;
      if (state.ball.ownerId === p.id) continue; // Don't sub while holding the ball!

      const rating = p.isUser ? state.stats.userRating : p.matchRating;
      // Never sub off a star who is having a great game even if tired!
      if (rating >= 7.1) continue;

      const tiredAndMediocre = p.stamina < 28 && rating < 6.8;
      const poorForm = state.clockSec < 42 && rating < 5.7;
      if (!tiredAndMediocre && !poorForm) continue;

      // User can also be substituted off in the 2nd half if exhausted + struggling, or playing very poorly
      if (p.isUser && !(p.stamina < 25 && rating < 6.4) && rating >= 5.7) continue;

      const score = rating * 10 + p.stamina * 0.25;
      if (score < worstScore) {
        worstScore = score;
        candidate = p;
      }
    }

    if (!candidate) continue;

    state.subsRemaining[team] -= 1;
    state.subbedOffRows.push(snapshotPlayerRow(candidate, state, true));

    const oldName = candidate.name;
    const wasUser = candidate.isUser;
    const subIdx = (state.subbedOffRows.length + candidate.number) % BENCH_NAMES.length;
    candidate.name = BENCH_NAMES[subIdx];
    candidate.number = 12 + state.subbedOffRows.length;
    candidate.isUser = false;
    candidate.stamina = 100;
    candidate.distanceRunM = 0;
    candidate.matchGoals = 0;
    candidate.matchAssists = 0;
    candidate.matchPasses = 0;
    candidate.matchShots = 0;
    candidate.matchTackles = 0;
    candidate.matchSaves = 0;
    candidate.matchRating = 6.2;
    candidate.subbedIn = true;

    if (wasUser) {
      // User goes to the bench and watches the fresh AI replacement finish the match (with 3x speed option)!
      state.stats.userSubbedOff = true;
      state.controls.shotMeter.active = false;
      state.controls.aerialQte.active = false;
      state.subBannerText = `🔄 YOU WERE SUBBED OFF: ${oldName} → ${candidate.name} (#${candidate.number})`;
      state.subBannerTimer = 4.2;
      continue;
    }

    const teamShort =
      team === 'home'
        ? (state.config.homeClub?.short ?? 'HOME')
        : (state.config.awayClub?.short ?? 'AWAY');
    state.subBannerText = `🔄 ${teamShort} SUB: ${oldName} → ${candidate.name} (#${candidate.number})`;
    state.subBannerTimer = 3.2;
  }
  return false;
}

function finishHalfOrMatch(state: MatchState): void {
  state.addedTimeSec = 0;
  if (state.config.mode === 'full' && state.half === 1) {
    state.firstHalfShot = undefined;
    state.halftimeSave = undefined;
    state.phase = 'halftime';
    state.phaseTimer = 2.6;
    state.events.push({ type: 'whistle', time: state.simTimeMs });
    return;
  }
  state.phase = 'fulltime';
  const activeRows = state.players.map((p) => snapshotPlayerRow(p, state, false));
  state.stats.playerStats = [...activeRows, ...state.subbedOffRows];
  state.stats.highlights = buildHighlights(state);
  state.events.push({ type: 'whistle', time: state.simTimeMs });
}

export function stepMatch(state: MatchState, input: InputState, dt: number): void {
  const dtMs = dt * 1000;
  // Widen gesture timing for a retry without changing the controls in live play.
  const retrying = state.coach?.attempts && state.coach.lesson &&
    (state.coach.mode === 'practice' || state.coach.lesson === 'burst');
  // Keep the cross in the replay history while the coach is waiting for a shot.
  const focusing = isShotFocusActive(state);
  const effectsDt = focusing ? dt * SHOT_FOCUS_TIME_SCALE : dt;
  if (!isGuidedShot(state.coach)) {
    state.simTimeMs += effectsDt * 1000 * (retrying ? 0.55 : 1);
  }
  state.events.length = 0;

  if (state.phase === 'goal_scored') {
    state.phaseTimer -= dt;
    updateParticles(state, dt);
    updateCamera(state, dt);
    if (state.phaseTimer <= 0) {
      if (state.clockSec <= 0) {
        // Goal was a dramatic +ET buzzer-beater! End half / match immediately after celebration!
        finishHalfOrMatch(state);
        return;
      }
      // Goal celebration breather: everyone recovers a bit of stamina before kickoff!
      for (const p of state.players) {
        p.stamina = Math.min(100, p.stamina + 14);
      }
      positionForKickoff(state, state.kickoffTeam);
      state.phase = 'playing';
      state.events.push({ type: 'whistle', time: state.simTimeMs });
    }
    return;
  }

  if (state.phase === 'countdown') {
    state.phaseTimer -= dt;
    updateCamera(state, dt);
    if (state.phaseTimer <= 0) {
      state.phase = 'playing';
      state.events.push({ type: 'whistle', time: state.simTimeMs });
    }
    return;
  }

  if (state.phase === 'halftime') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      state.half = 2;
      state.clockSec = state.config.halfDurationSec;
      for (const p of state.players) {
        p.stamina = Math.min(100, Math.max(p.stamina + 35, 85));
      }
      positionForKickoff(state, 'away');
      state.phase = 'countdown';
      state.phaseTimer = 3.0;
      state.events.push({ type: 'whistle', time: state.simTimeMs });
    }
    return;
  }

  if (state.phase !== 'playing') {
    return;
  }

  if (state.coach && stepCoach(state, input, dt)) {
    updateParticles(state, effectsDt);
    updateCamera(state, effectsDt);
    return;
  }

  state.clockSec = Math.max(0, state.clockSec - dt);
  if (state.clockSec <= 0) {
    if (shouldExtendPeriod(state)) {
      state.addedTimeSec += dt;
    } else {
      finishHalfOrMatch(state);
      return;
    }
  }

  const user = getUserPlayer(state);
  const userOnPitch = !state.stats.userSubbedOff && user.isUser;

  if (userOnPitch) updateControls(state, input, dtMs);
  if (isShotFocusActive(state)) {
    // Keep the strike point fixed while the real-time aiming window runs.
    updateParticles(state, dt * SHOT_FOCUS_TIME_SCALE);
    updateCamera(state, dt * SHOT_FOCUS_TIME_SCALE);
    return;
  }

  if (userOnPitch) {
    const recovery = state.controls.shotRecoverySec ?? 0;
    if (recovery > 0) {
      state.controls.shotRecoverySec = Math.max(0, recovery - dt);
    } else {
      updateUserTricks(state, user, input, dt);
      // Holding the action button off the ball lets the player jog and recover stamina.
      const holdWalk = input.actionDown && state.ball.ownerId !== user.id && user.tackleTimer <= 0;
      updateUserMovement(state, user, input.move, dt, holdWalk);
    }
  }
  updateAllBotAI(state, dt);
  updatePlayerTimersAndTackles(state, dt);
  resolvePlayerCollisionsAndBounds(state.players);
  updateParticles(state, dt);
  const scoredBy = updateBallPhysics(state, dt);
  if (state.config.mode === 'full' && state.half === 1) {
    trackFirstHalfShot(state);
  }

  // Track user distance, 6x4 Heat Zone grid, and ball-hog selfishness meter while on the pitch!
  if (userOnPitch) {
    state.stats.userDistanceM = user.distanceRunM;
    const gx = clamp(Math.floor(((user.pos.x + HALF_LENGTH) / (HALF_LENGTH * 2)) * 6), 0, 5);
    const gy = clamp(Math.floor(((user.pos.y + HALF_WIDTH) / (HALF_WIDTH * 2)) * 4), 0, 3);
    state.stats.userHeatGrid[gy * 6 + gx] += dt;

    if (state.ball.ownerId === user.id) {
      state.userHoldTimeSec += dt;
      if (state.userHoldTimeSec > 3.2) {
        state.userSelfishness = clamp(state.userSelfishness + dt * 8.5, 0, 100);
      }
    } else {
      state.userHoldTimeSec = 0;
    }
  }

  if (state.subBannerTimer > 0) {
    state.subBannerTimer = Math.max(0, state.subBannerTimer - dt);
    if (state.subBannerTimer <= 0) state.subBannerText = null;
  }

  // Periodic coach substitution check in 2nd half
  state.subCheckTimer -= dt;
  if (state.subCheckTimer <= 0 && !state.ball.guaranteedGoalShot) {
    state.subCheckTimer = 6.0;
    if (checkCoachSubstitutions(state)) return;
  }

  // 4. Handle goal
  if (scoredBy) {
    if (scoredBy === 'home') {
      state.stats.homeScore += 1;
    } else {
      state.stats.awayScore += 1;
    }

    // Penalize the conceding goalkeeper's rating on every goal allowed!
    const concedingGk = state.players.find((p) => p.team !== scoredBy && p.role === 'GK');
    if (concedingGk) {
      concedingGk.matchRating = clamp(concedingGk.matchRating - 0.55, 4.0, 10.0);
    }

    const scorer = state.ball.lastTouchId
      ? state.players.find((p) => p.id === state.ball.lastTouchId) ?? null
      : null;

    state.lastScorerName = scorer ? scorer.name : scoredBy === 'home' ? 'Harbor FC' : 'Metro United';
    state.lastScorerTeam = scoredBy;

    if (scorer && scorer.team === scoredBy) {
      scorer.matchGoals += 1;
      scorer.matchRating = clamp(scorer.matchRating + 1.0, 4.0, 10.0);
    }
    const completedPass = state.lastCompletedPass;
    const assister = completedPass && scorer?.team === scoredBy && completedPass.receiverId === scorer.id
      ? state.players.find(p => p.id === completedPass.passerId && p.team === scoredBy)
      : undefined;
    state.lastCompletedPass = undefined;
    state.lastGoalAssist = assister?.name;
    state.lastGoalViaWall = Boolean(assister && completedPass?.viaWall);
    if (assister) {
      assister.matchAssists += 1;
      assister.matchRating = clamp(assister.matchRating + 0.65, 4.0, 10.0);
    }

    const userScored = Boolean(scorer?.isUser && scoredBy === 'home');
    state.lastGoalByUser = userScored;

    if (userScored) {
      if (state.ball.guaranteedGoalShot && state.config.guaranteedFirstShotGoal) {
        state.assistedGoalHalf = state.half;
      }
      state.stats.userGoals += 1;
      state.stats.userShotsOnTarget += 1;
      state.stats.userRating = clamp(state.stats.userRating + 1.0, 4.0, 10.0);
      state.lastGoalCount = state.stats.userGoals;

      const isFinalMoments =
        (state.config.mode === 'trial' || state.half === 2) && state.clockSec <= 5.0;
      const isClutchWinner =
        isFinalMoments && state.stats.homeScore === state.stats.awayScore + 1;
      const isClutchEqualizer =
        isFinalMoments && state.stats.homeScore === state.stats.awayScore;

      if (isClutchWinner) {
        state.lastGoalKind = 'clutch_winner';
        state.stats.userFancyGoals = (state.stats.userFancyGoals ?? 0) + 3;
        state.stats.userRating = clamp(state.stats.userRating + 0.6, 4.0, 10.0);
      } else if (isClutchEqualizer) {
        state.lastGoalKind = 'clutch_equalizer';
        state.stats.userFancyGoals = (state.stats.userFancyGoals ?? 0) + 2;
        state.stats.userRating = clamp(state.stats.userRating + 0.4, 4.0, 10.0);
      } else if (state.stats.userGoals === 3) {
        state.lastGoalKind = 'hattrick';
      } else if (state.ball.lastShotKind === 'bicycle') {
        state.lastGoalKind = 'bicycle';
        state.stats.userFancyGoals = (state.stats.userFancyGoals ?? 0) + 2;
      } else if (state.ball.lastShotKind === 'header') {
        state.lastGoalKind = 'header';
        state.stats.userFancyGoals = (state.stats.userFancyGoals ?? 0) + 1;
      } else if (state.ball.lastShotKind === 'power') {
        state.lastGoalKind = 'power';
        state.stats.userFancyGoals = (state.stats.userFancyGoals ?? 0) + 1;
      } else {
        state.lastGoalKind = 'normal';
      }
      // Mark the latest recorded user shot on the Shot Map as a GOAL!
      const lastShot = state.stats.userShotMap[state.stats.userShotMap.length - 1];
      if (lastShot) {
        lastShot.scored = true;
      } else {
        state.stats.userShotMap.push({ x: user.pos.x, y: user.pos.y, scored: true });
      }
    } else {
      state.lastGoalKind = 'normal';
      if (assister?.isUser) {
        state.stats.userAssists += 1;
        state.userSelfishness = 0;
        state.stats.userRating = clamp(state.stats.userRating + 0.7, 4.0, 10.0);
      }
    }

    const isClutch =
      state.lastGoalKind === 'clutch_winner' || state.lastGoalKind === 'clutch_equalizer';
    state.ball.guaranteedGoalShot = false;
    state.kickoffTeam = scoredBy === 'home' ? 'away' : 'home';
    state.phase = 'goal_scored';
    state.phaseTimer = goalCelebrationSeconds(state);
    state.cameraShake = isClutch ? 1.35 : 0.9;
    state.speedLinesTimer = isClutch ? 1.8 : 1.1;
    state.goalFlashTimer = isClutch ? 0.72 : 0.48;
    // Goal explosion confetti/energy sparks (extra massive burst on last-5s clutch goals!)
    const sparkCount = isClutch ? 44 : 24;
    for (let i = 0; i < sparkCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 4 + Math.random() * (isClutch ? 12 : 9);
      state.particles.push({
        x: state.ball.pos.x,
        y: state.ball.pos.y,
        z: 1.0 + Math.random() * 1.2,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        vz: 3.5 + Math.random() * 5.5,
        life: isClutch ? 1.15 : 0.85,
        maxLife: isClutch ? 1.15 : 0.85,
        size: 3.5 + Math.random() * (isClutch ? 3.5 : 2.5),
        color: isClutch
          ? i % 3 === 0
            ? '#facc15'
            : i % 3 === 1
              ? '#f97316'
              : '#38bdf8'
          : i % 2 === 0
            ? '#facc15'
            : '#38bdf8',
      });
    }
    state.events.push({
      type: 'goal',
      actorId: scorer?.id,
      targetId: assister?.id,
      team: scoredBy,
      goalFlavor: getGoalFlavor(state),
      text: `${state.lastScorerName} scores!`,
      time: state.simTimeMs,
    });
  }

  updateCamera(state, dt);
}
