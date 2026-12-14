import { attrPassErrorRad, attrShotErrorRad } from './attributes';
import {
  BALL_AIR_DRAG,
  BALL_GROUND_DRAG,
  CHARGED_SHOT_MAX_SPEED,
  CHARGED_SHOT_MIN_SPEED,
  getOpponentTierProfile,
  getTeamAttackDir,
  GRAVITY,
  HALF_GOAL_WIDTH,
  HALF_LENGTH,
  HALF_WIDTH,
  INPUT_DEADZONE,
  PASS_MAX_SPEED,
  PASS_MIN_SPEED,
  QUICK_SHOT_SPEED,
  TACKLE_COOLDOWN,
  TACKLE_DURATION,
} from './constants';
import { clamp, dist, dot, length, normalize, rotate, scale, sub } from './math';
import { MATCH_DIFFICULTIES } from './difficulty';
import { computeShotWindow, findPassTarget } from './targeting';
import { executeFakeShot } from './tricks';
import { CoachState, ControlState, InputState, MatchDifficulty, MatchState, Player, Vec2 } from './types';

export function createInitialControlState(): ControlState {
  return {
    prevActionDown: false,
    isHoldingBallAction: false,
    holdElapsedMs: 0,
    cancelledByLoss: false,
    shotMeter: {
      active: false,
      cursor: 0.5,
      cursorDir: 1,
      sweetSpotCenter: 0.5,
      sweetSpotWidth: 0.32,
      power: 0,
      difficulty: 0,
    },
    passPreview: {
      targetId: null,
      score: Infinity,
      isNeutralInput: true,
    },
    actionLabel: 'Action',
    dirHistory: [],
    lastMoveActive: false,
    lastMoveDir: { x: 1, y: 0 },
    prevAxisX: 0,
    prevAxisY: 0,
    lastAxisXTap: null,
    lastAxisYTap: null,
    lastUserKickTimeMs: -9999,
    lastUserKickDir: { x: 1, y: 0 },
    oneTouchBufferTimer: 0,
    oneTouchBufferDir: { x: 1, y: 0 },
    aerialQte: {
      active: false,
      kind: 'header',
      timer: 0,
      maxDuration: 1.45,
      cursor: 0.1,
      cursorDir: 1,
    },
  };
}

export function getUserPlayer(state: MatchState): Player {
  const user =
    state.players.find((p) => p.isUser) ??
    state.players.find((p) => p.team === 'home' && p.role === 'ST') ??
    state.players[0];
  if (!user) throw new Error('No user-controlled player found');
  return user;
}

const SHOT_FOCUS_MS = 1450;
export const SHOT_FOCUS_TIME_SCALE = 0.14;

export function isGuidedShot(coach: CoachState | undefined): boolean {
  return coach?.lesson === 'shoot' || coach?.lesson === 'bicycle' || coach?.lesson === 'header';
}

export function isShotFocusActive(state: MatchState): boolean {
  return state.phase === 'playing' && !state.stats.userSubbedOff &&
    (state.controls.shotMeter.active || state.controls.aerialQte.active);
}

export function shotFocusRemaining(state: MatchState): number {
  const { aerialQte, holdElapsedMs } = state.controls;
  if (isGuidedShot(state.coach)) return 1;
  return aerialQte.active
    ? clamp(aerialQte.timer / aerialQte.maxDuration, 0, 1)
    : clamp(1 - (holdElapsedMs - state.config.passHoldThresholdMs) / SHOT_FOCUS_MS, 0, 1);
}

function defaultShotAimY(state: MatchState, user: Player): number {
  const keeper = state.players.find(p => p.team !== user.team && p.role === 'GK');
  return keeper ? (keeper.pos.y >= 0 ? -1 : 1) * HALF_GOAL_WIDTH * 0.54 : 0;
}

export function getShotFocusAim(state: MatchState, user: Player): Vec2 {
  const meter = state.controls.aerialQte.active ? state.controls.aerialQte : state.controls.shotMeter;
  const aimY = meter.aimY ?? defaultShotAimY(state, user);
  const attackSign = getTeamAttackDir(user.team, state.half);
  return normalize({
    x: attackSign * Math.max(1, HALF_LENGTH - state.ball.pos.x * attackSign),
    y: aimY - state.ball.pos.y,
  });
}

function getLateStrikeAim(state: MatchState, user: Player, dir: Vec2): Vec2 {
  const sign = getTeamAttackDir(user.team, state.half);
  const distance = Math.max(1, HALF_LENGTH - state.ball.pos.x * sign);
  const targetY = state.ball.pos.y + distance * dir.y / Math.max(0.05, dir.x * sign);
  const outsidePost = (Math.sign(targetY) || 1) * (HALF_GOAL_WIDTH + 2.4);
  return normalize({ x: sign * distance, y: outsidePost - state.ball.pos.y });
}

function steerShot(state: MatchState, user: Player, input: InputState, dtMs: number): void {
  const meter = state.controls.aerialQte.active ? state.controls.aerialQte : state.controls.shotMeter;
  const limit = HALF_GOAL_WIDTH + 1.2;
  const currentY = meter.aimY ?? defaultShotAimY(state, user);
  meter.aimY = Math.abs(input.move.y) >= INPUT_DEADZONE
    ? clamp(currentY + input.move.y * dtMs * 0.012, -limit, limit)
    : currentY;
}

function resetShotHold(ctrl: ControlState): void {
  ctrl.isHoldingBallAction = false;
  ctrl.holdElapsedMs = 0;
  ctrl.shotMeter.active = false;
  ctrl.shotMeter.power = 0;
  ctrl.shotMeter.aimY = undefined;
}

export function cancelShotFocus(state: MatchState): void {
  const ctrl = state.controls;
  resetShotHold(ctrl);
  if (ctrl.aerialQte.active) {
    ctrl.aerialQte.active = false;
    const user = getUserPlayer(state);
    user.aerialMove = 'none';
    user.aerialTimer = 0;
  }
  ctrl.prevActionDown = false;
  ctrl.oneTouchBufferTimer = 0;
}

function plantForShot(user: Player): void {
  user.vel = { x: 0, y: 0 };
  user.trick.active = 'none';
  user.trick.timer = 0;
  user.tackleTimer = 0;
}

function finishUserShot(state: MatchState, shooter: Player, recoverySec: number): void {
  if (!shooter.isUser) return;
  plantForShot(shooter);
  state.controls.shotRecoverySec = recoverySec;
}

function getReleaseDirection(user: Player, input: InputState, half: 1 | 2): Vec2 {
  if (length(input.move) >= INPUT_DEADZONE) {
    return normalize(input.move);
  }
  const f = normalize(user.facing);
  return length(f) > 0.1 ? f : { x: getTeamAttackDir(user.team, half), y: 0 };
}

export function executePass(
  state: MatchState,
  passer: Player,
  target: Player,
): void {
  const attackSign = getTeamAttackDir(passer.team, state.half);
  const initDist = dist(passer.pos, target.pos);
  // Only loft purposeful wing crosses into the box or long cross-court switches (>21.5m);
  // keep normal short & medium passes crisp on the turf!
  const isCrossIntoBox =
    target.pos.x * attackSign > 13 &&
    Math.abs(passer.pos.y - target.pos.y) > 6.0 &&
    initDist > 10.5;
  const isLongSwitch = initDist > 21.5 || (passer.role === 'GK' && initDist > 18.5);
  const isLofted = isCrossIntoBox || isLongSwitch;

  const k = isLofted ? BALL_AIR_DRAG * 1.15 : BALL_GROUND_DRAG;
  let leadPos = { x: target.pos.x, y: target.pos.y };
  let travelTime = 0.5;

  for (let i = 0; i < 4; i++) {
    const d = dist(passer.pos, leadPos);
    const vArrive = isLofted ? clamp(13.5 + d * 0.2, 13.5, 19.5) : clamp(9.5 + d * 0.16, 9.5, 14.5);
    const v0 = clamp(vArrive + k * d, PASS_MIN_SPEED, PASS_MAX_SPEED);
    const actualArrive = Math.max(2.5, v0 - k * d);
    travelTime = clamp(Math.log(v0 / actualArrive) / Math.max(k, 0.05), 0.06, 1.35);

    leadPos = {
      x: clamp(target.pos.x + target.vel.x * travelTime * 0.98, -HALF_LENGTH + 1.5, HALF_LENGTH - 1.5),
      y: clamp(target.pos.y + target.vel.y * travelTime * 0.98, -HALF_WIDTH + 1.5, HALF_WIDTH - 1.5),
    };
  }

  const finalDist = dist(passer.pos, leadPos);
  const finalArrive = isLofted
    ? clamp(13.5 + finalDist * 0.2, 13.5, 19.5)
    : clamp(9.5 + finalDist * 0.16, 9.5, 14.5);
  let speed = clamp(finalArrive + k * finalDist, PASS_MIN_SPEED, PASS_MAX_SPEED);
  const actualFinalArrive = Math.max(2.5, speed - k * finalDist);
  travelTime = clamp(Math.log(speed / actualFinalArrive) / Math.max(k, 0.05), 0.12, 1.35);
  let dir = normalize(sub(leadPos, passer.pos));

  // Both home bots (homeTier) and away bots (opponentTier) respect their team's passing accuracy!
  if (!passer.isUser) {
    const useAttrs = passer.team === 'home' ? Boolean(state.config.homeRosterAttrs) : Boolean(state.config.awayRosterAttrs);
    const teamTier = passer.team === 'home' ? state.config.homeTier : state.config.opponentTier;
    const passErr = useAttrs
      ? attrPassErrorRad(passer.attrs.passing)
      : getOpponentTierProfile(teamTier).passErrorRad;
    if (passErr > 0) {
      const jitter = Math.sin(state.simTimeMs * 0.017 + passer.number * 2.3) * passErr;
      dir = normalize(rotate(dir, jitter));
      speed *= 1 - passErr * 0.35;
    }
  } else {
    // User pass pace gently scales with Dribbling/Leadership or legacy upgrade
    const passLvl = state.config.userAttrs
      ? Math.max(0, (passer.attrs.passing - 4) / 3)
      : state.config.userUpgrades?.passing ?? 0;
    if (passLvl > 0) {
      speed = Math.min(PASS_MAX_SPEED * 1.08, speed * (1 + passLvl * 0.02));
    }
  }

  state.ball.ownerId = null;
  state.ball.lastTouchId = passer.id;
  state.ball.lastTouchTeam = passer.team;
  state.ball.pickupCooldown = 0.22;
  state.ball.passTargetId = target.id;
  state.ball.wallBouncedSinceTouch = false;
  state.ball.isPowerShot = false;
  state.ball.lastShotKind = 'normal';
  state.ball.vel = scale(dir, speed);

  if (isLofted) {
    const arrivalZ = isCrossIntoBox ? 0.85 : 0.5;
    state.ball.vz = clamp(0.5 * GRAVITY * travelTime + arrivalZ / travelTime, 4.2, 7.6);
  } else {
    state.ball.vz = 0;
  }
  passer.facing = dir;
  passer.kickAnimTimer = 0.28;
  passer.matchPasses += 1;
  passer.matchRating = clamp(passer.matchRating + 0.05, 4.0, 10.0);
  state.lastCompletedPass = undefined;

  if (passer.isUser) {
    state.stats.userPassesAttempted += 1;
    state.userSelfishness = clamp(state.userSelfishness - 28, 0, 100);
    state.controls.lastUserKickTimeMs = state.simTimeMs;
    state.controls.lastUserKickDir = dir;
    if (state.trialPrompt.step === 'pass_or_shoot') {
      state.trialPrompt.step = 'done';
      state.trialPrompt.visible = false;
    }
  }

  state.events.push({
    type: 'pass',
    actorId: passer.id,
    targetId: target.id,
    team: passer.team,
    time: state.simTimeMs,
  });
}

/**
 * Plays a deliberate through-ball into open space behind a high defensive line
 * so a faster attacker can out-sprint the defenders onto it 1-on-1!
 */
export function executeThroughBall(
  state: MatchState,
  passer: Player,
  runner: Player,
  spacePoint: Vec2,
  kind: 'through_ball' | 'wall_pass' = 'through_ball',
): void {
  const dir = normalize(sub(spacePoint, passer.pos));
  const d = dist(passer.pos, spacePoint);
  const lofted = kind === 'through_ball' && d > 17;
  const speed = clamp(14.5 + d * 0.55, 19.0, 32.0);

  state.ball.ownerId = null;
  state.ball.lastTouchId = passer.id;
  state.ball.lastTouchTeam = passer.team;
  state.ball.pickupCooldown = 0.24;
  state.ball.passTargetId = runner.id;
  state.lastCompletedPass = undefined;
  state.ball.wallBouncedSinceTouch = false;
  state.ball.isPowerShot = false;
  state.ball.lastShotKind = 'normal';
  state.ball.vel = scale(dir, speed);
  state.ball.vz = lofted ? clamp(4.2 + d * 0.08, 4.4, 6.4) : 1.2;
  passer.facing = dir;
  passer.kickAnimTimer = 0.3;

  state.popups.push({
    text: kind === 'wall_pass' ? 'OFF THE WALL!' : 'THROUGH!',
    x: passer.pos.x,
    y: passer.pos.y,
    z: 2.2,
    color: '#38bdf8',
    life: 0.6,
    maxLife: 0.6,
    scale: 0.92,
  });

  state.events.push({
    type: 'pass',
    actorId: passer.id,
    targetId: runner.id,
    team: passer.team,
    text: kind,
    time: state.simTimeMs,
  });
}

function getNearestDefenderDist(shooter: Player, players: Player[]): number {
  let minD = Infinity;
  for (const p of players) {
    if (p.team === shooter.team || p.role === 'GK') continue;
    const d = dist(shooter.pos, p.pos);
    if (d < minD) minD = d;
  }
  return minD;
}

/**
 * MISL-style shot direction:
 * - When open and well-timed inside attacking range, reliably puts shots on target into the
 *   desired part of the goal mouth (center / top corner / bottom corner).
 * - Under tight pressure or with poor/overpowered timing, large angular error sends the ball wild!
 */
function computeMislShotDir(
  shooter: Player,
  rawAim: Vec2,
  deviationRad: number,
  half: 1 | 2,
  openAssistStrength = 0.62,
): Vec2 {
  const dir = normalize(rawAim);
  const attackSign = getTeamAttackDir(shooter.team, half);
  const goalX = attackSign * HALF_LENGTH;
  const distToGoal = Math.hypot(goalX - shooter.pos.x, -shooter.pos.y);

  let baseDir = dir;
  if (shooter.isUser && dir.x * attackSign > 0.25 && distToGoal < 26) {
    const cornerSpan = HALF_GOAL_WIDTH - 0.45;
    const desiredGoalY = clamp(dir.y * cornerSpan, -cornerSpan, cornerSpan);
    const goalDir = normalize({
      x: goalX - shooter.pos.x,
      y: desiredGoalY - shooter.pos.y,
    });
    const assist = clamp(openAssistStrength, 0, 0.88);
    baseDir = normalize({
      x: dir.x * (1 - assist) + goalDir.x * assist,
      y: dir.y * (1 - assist) + goalDir.y * assist,
    });
  }

  return normalize(rotate(baseDir, deviationRad));
}

/** Route an eligible shot to the open corner after the player has released it. */
function maybeApplyGuaranteedFirstShotGoal(
  state: MatchState,
  shooter: Player,
  oppGk: Player | undefined,
): boolean {
  if (!shooter.isUser) return false;

  const coachedFinish = state.coach?.phase === 'release' &&
    (state.coach.lesson === 'shoot' || state.coach.lesson === 'bicycle');
  const assist = state.config.guaranteedFirstShotGoal;
  const openingShot = assist && (state.assistedGoalHalf == null ||
    (assist === 'each-half' && state.half === 2 && state.assistedGoalHalf === 1));
  if (!coachedFinish && !openingShot) return false;

  const attackSign = getTeamAttackDir(shooter.team, state.half);
  const targetY = oppGk && oppGk.pos.y >= 0 ? -HALF_GOAL_WIDTH * 0.62 : HALF_GOAL_WIDTH * 0.62;
  const targetX = attackSign * (HALF_LENGTH + state.ball.radius * 0.35);
  const strikeDir = normalize({
    x: targetX - state.ball.pos.x,
    y: targetY - state.ball.pos.y,
  });
  state.ball.vel = scale(strikeDir, 36.5);
  state.ball.vz = 1.35;
  state.ball.isPowerShot = true;
  state.ball.guaranteedGoalShot = true;
  shooter.facing = strikeDir;
  if (oppGk) {
    oppGk.gkReactionTimer = Math.max(oppGk.gkReactionTimer, 0.72);
  }
  return true;
}

export function executeQuickShot(
  state: MatchState,
  shooter: Player,
  dir: Vec2,
): void {
  const attackSign = getTeamAttackDir(shooter.team, state.half);
  const distToGoal = Math.hypot(attackSign * HALF_LENGTH - shooter.pos.x, -shooter.pos.y);
  const nearestDef = getNearestDefenderDist(shooter, state.players);
  const pressure = clamp((3.8 - nearestDef) / 2.6, 0, 1);

  // Open quick shots go cleanly on target; pressured quick shots spray wider!
  const spread =
    (Math.sin(state.simTimeMs * 0.037) * (0.03 + pressure * 0.16)) *
    (distToGoal > 20 ? 1.4 : 1.0);
  const assist = pressure < 0.25 ? 0.72 : 0.35;
  const aimDir = computeMislShotDir(shooter, dir, spread, state.half, assist);

  state.ball.ownerId = null;
  state.ball.lastTouchId = shooter.id;
  state.ball.lastTouchTeam = shooter.team;
  state.ball.pickupCooldown = 0.24;
  state.ball.passTargetId = null;
  state.ball.wallBouncedSinceTouch = false;
  state.ball.isPowerShot = false;
  state.ball.guaranteedGoalShot = false;
  state.ball.lastShotKind = 'normal';
  state.ball.vel = scale(aimDir, QUICK_SHOT_SPEED);
  state.ball.vz = 3.1 + pressure * 2.2;
  shooter.facing = aimDir;
  shooter.kickAnimTimer = 0.32;
  finishUserShot(state, shooter, 0.19);
  shooter.matchShots += 1;

  const oppGk = state.players.find((p) => p.team !== shooter.team && p.role === 'GK');
  if (!maybeApplyGuaranteedFirstShotGoal(state, shooter, oppGk) && oppGk && distToGoal < 18) {
    oppGk.gkReactionTimer = Math.max(oppGk.gkReactionTimer, 0.08);
  }

  if (shooter.isUser) {
    state.stats.userShots += 1;
    state.stats.userShotMap.push({ x: shooter.pos.x, y: shooter.pos.y, scored: false });
    if (state.stats.userPassesAttempted === 0 || state.stats.userShots > state.stats.userPassesAttempted + 1) {
      state.userSelfishness = clamp(state.userSelfishness + 18, 0, 100);
    }
    state.controls.lastUserKickTimeMs = state.simTimeMs;
    state.controls.lastUserKickDir = aimDir;
    state.cameraShake = Math.max(state.cameraShake, 0.2);
    state.popups.push({
      text: 'SNAP!',
      x: shooter.pos.x,
      y: shooter.pos.y,
      z: 2.2,
      color: '#38bdf8',
      life: 0.52,
      maxLife: 0.52,
      scale: 0.88,
    });
    if (state.trialPrompt.step === 'pass_or_shoot') {
      state.trialPrompt.step = 'done';
      state.trialPrompt.visible = false;
    }
  }

  state.events.push({
    type: 'quick_shot',
    actorId: shooter.id,
    team: shooter.team,
    quality: 'good',
    time: state.simTimeMs,
  });
}

const GOOD_MISS_FRACTION = 0.4;

/** Half-widths for the timing meter and the actual release check. */
export function chargedTiming(shooter: Player, players: Player[], sweetSpotWidth: number, power: number) {
  const pressure = clamp((3.8 - getNearestDefenderDist(shooter, players)) / 2.6, 0, 1);
  const clampedPower = clamp(power, 0.2, 1);
  const isOverpoweredUnderPressure = pressure > 0.3 && clampedPower > 0.72;
  const halfSweet = sweetSpotWidth / 2;
  const perfect = isOverpoweredUnderPressure ? halfSweet * 0.45 : halfSweet;
  const good = isOverpoweredUnderPressure ? perfect : halfSweet + (0.5 - halfSweet + 0.001) * GOOD_MISS_FRACTION;
  return { pressure, clampedPower, isOverpoweredUnderPressure, perfect, good };
}

export function aerialTiming(player: Player, difficulty: MatchDifficulty = 'standard') {
  const base = player.userAttrs ? 0.11 + (player.userAttrs.finishing / 20) * 0.08 : 0.14;
  const perfect = base * MATCH_DIFFICULTIES[difficulty].shotWindow;
  return { perfect, good: perfect + 0.14 };
}

export function executeChargedShot(
  state: MatchState,
  shooter: Player,
  dir: Vec2,
  cursor: number,
  sweetSpotCenter: number,
  sweetSpotWidth: number,
  power: number,
  focused = false,
  timedOut = false,
): void {
  const halfSweet = sweetSpotWidth / 2;
  const offset = cursor - sweetSpotCenter;
  const absOffset = Math.abs(offset);
  const attackSign = getTeamAttackDir(shooter.team, state.half);
  const distToGoal = Math.hypot(attackSign * HALF_LENGTH - shooter.pos.x, -shooter.pos.y);
  const { pressure, clampedPower, isOverpoweredUnderPressure, perfect } =
    chargedTiming(shooter, state.players, sweetSpotWidth, timedOut ? 0.12 : power);
  const rangeVariance = 1 + clamp((distToGoal - 20) / 22, 0, 1.15);

  let quality: 'perfect' | 'good' | 'wide' = 'perfect';
  let deviationRad = 0;

  if (timedOut) {
    quality = 'wide';
  } else if (isOverpoweredUnderPressure && absOffset > perfect) {
    quality = 'wide';
    const sign = offset >= 0 ? 1 : -1;
    deviationRad = sign * (0.34 + pressure * 0.28 + (clampedPower - 0.72) * 0.65);
  } else if (absOffset <= halfSweet) {
    quality = 'perfect';
    // Completely open + green timing = razor-sharp on target!
    deviationRad = (offset / Math.max(halfSweet, 0.01)) * (0.018 + pressure * 0.03) * rangeVariance;
  } else {
    const missExcess = clamp((absOffset - halfSweet) / (0.5 - halfSweet + 0.001), 0, 1);
    const sign = offset >= 0 ? 1 : -1;
    if (missExcess < GOOD_MISS_FRACTION && !isOverpoweredUnderPressure) {
      quality = 'good';
      deviationRad = sign * (0.05 + missExcess * 0.12 + pressure * 0.1) * rangeVariance;
    } else {
      quality = 'wide';
      // Red timing or pressured overpower -> sails way wide!
      deviationRad = sign * (0.24 + missExcess * 0.34 + pressure * 0.26) * rangeVariance;
    }
  }

  let botTierError = 0;
  if (!shooter.isUser) {
    const useAttrs = shooter.team === 'home' ? Boolean(state.config.homeRosterAttrs) : Boolean(state.config.awayRosterAttrs);
    const teamTier = shooter.team === 'home' ? state.config.homeTier : state.config.opponentTier;
    const shotErr = useAttrs
      ? attrShotErrorRad(shooter.attrs.finishing)
      : getOpponentTierProfile(teamTier).shotErrorRad;
    if (shotErr > 0) {
      botTierError = Math.cos(state.simTimeMs * 0.023 + shooter.number * 3.1) * shotErr;
    }
  }

  // Open & well-timed user shot gets strong goal-mouth assist; green-zone (perfect) shots
  // automatically bend toward the open corner away from the GK for lethal finishing!
  const openAssist =
    quality === 'wide'
      ? 0.08
      : quality === 'perfect'
        ? pressure < 0.25
          ? 0.94
          : 0.78
        : pressure < 0.25
          ? 0.78
          : 0.5;

  const oppGkForAim = state.players.find((p) => p.team !== shooter.team && p.role === 'GK');
  let aimInputDir = dir;
  if (!focused && shooter.isUser && quality === 'perfect' && oppGkForAim && distToGoal < 25) {
    // If user didn't strongly pick a corner, curve away from GK's position into the open corner!
    const gkSide = oppGkForAim.pos.y >= 0 ? -1 : 1;
    const cornerBiasY = Math.abs(dir.y) > 0.35 ? dir.y : gkSide * 0.78;
    aimInputDir = normalize({ x: dir.x, y: cornerBiasY });
  }

  let finalDir = timedOut
    ? getLateStrikeAim(state, shooter, dir)
    : shooter.isUser
      ? computeMislShotDir(shooter, aimInputDir, deviationRad, state.half, focused ? 0 : openAssist)
      : normalize(rotate(normalize(dir), deviationRad + botTierError));

  const dreamNearMiss = !timedOut && shooter.isUser && state.coach?.mode === 'dream' && quality === 'wide' &&
    dir.x * attackSign > 0.25 && (attackSign * HALF_LENGTH - state.ball.pos.x) * attackSign > 0;
  if (dreamNearMiss) {
    const distanceToLine = attackSign * HALF_LENGTH - state.ball.pos.x;
    const aimAtLine = finalDir.x * attackSign > 0.05
      ? state.ball.pos.y + distanceToLine * finalDir.y / finalDir.x
      : finalDir.y;
    const side = Math.sign(aimAtLine) || Math.sign(deviationRad) || 1;
    const beyondPost = 0.5 + absOffset * 1.6 + pressure * 0.5;
    finalDir = normalize({ x: distanceToLine, y: side * (HALF_GOAL_WIDTH + beyondPost) - state.ball.pos.y });
  }

  const powerMult = shooter.userAttrs
    ? 0.88 + (shooter.userAttrs.shotPower / 20) * 0.28 // Lv 1: 0.89x -> Lv 20: 1.16x!
    : 1.0;
  const perfectSpeedBoost = quality === 'perfect' ? 1.1 : 1.0;
  const speed =
    (CHARGED_SHOT_MIN_SPEED +
      (CHARGED_SHOT_MAX_SPEED - CHARGED_SHOT_MIN_SPEED) * clampedPower) *
    powerMult *
    perfectSpeedBoost * (timedOut ? 0.57 : 1);

  state.ball.ownerId = null;
  state.ball.lastTouchId = shooter.id;
  state.ball.lastTouchTeam = shooter.team;
  state.ball.pickupCooldown = 0.25;
  state.ball.passTargetId = null;
  state.ball.wallBouncedSinceTouch = false;
  state.ball.isPowerShot = quality !== 'wide';
  state.ball.guaranteedGoalShot = false;
  state.ball.lastShotKind = quality === 'perfect' ? 'power' : 'normal';
  state.ball.vel = scale(finalDir, speed);
  // Green-zone shots rocket cleanly under the crossbar; pressured/overpowered wide shots sky way over!
  state.ball.vz =
    timedOut ? 1.8 : quality === 'perfect'
      ? 2.4 + clampedPower * 1.65
      : quality === 'good'
        ? 4.0 + clampedPower * 2.4
        : dreamNearMiss
          ? 2.8 + clampedPower * 1.6
          : 7.4 + clampedPower * 3.6 + pressure * 2.5;
  shooter.facing = finalDir;
  shooter.kickAnimTimer = 0.36;
  finishUserShot(state, shooter, 0.24);
  shooter.matchShots += 1;

  const oppGk = oppGkForAim;
  if (!timedOut && maybeApplyGuaranteedFirstShotGoal(state, shooter, oppGk)) {
    quality = 'perfect';
    state.ball.lastShotKind = 'power';
  } else if (!timedOut && oppGk && distToGoal < 22) {
    const gkTier = oppGk.team === 'home' ? state.config.homeTier : state.config.opponentTier;
    // Lower-tier GKs react noticeably slower; green-zone rockets add extra reaction stun!
    const baseDelay = gkTier === 1 ? 0.26 : gkTier === 2 ? 0.19 : gkTier === 3 ? 0.12 : 0.07;
    const perfectBonus = quality === 'perfect' ? 0.09 : 0;
    oppGk.gkReactionTimer = Math.max(oppGk.gkReactionTimer, baseDelay + perfectBonus);
  }

  // Manga impact effects!
  if (shooter.isUser) {
    state.cameraShake = Math.max(state.cameraShake, quality === 'perfect' ? 0.65 : 0.35);
    if (quality === 'perfect') {
      state.speedLinesTimer = Math.max(state.speedLinesTimer, 0.42);
    }
    state.popups.push({
      text: timedOut ? 'TOO LATE!' : quality === 'perfect' ? 'BOOM!!' : quality === 'good' ? 'SHOOT!' : dreamNearMiss ? 'JUST WIDE!' : 'WIDE!',
      x: shooter.pos.x,
      y: shooter.pos.y,
      z: 2.5,
      color: quality === 'perfect' ? '#facc15' : quality === 'good' ? '#38bdf8' : '#f87171',
      life: 0.72,
      maxLife: 0.72,
      scale: quality === 'perfect' ? 1.25 : 0.95,
    });
  }

  for (let i = 0; i < 10; i++) {
    const a = Math.atan2(-finalDir.y, -finalDir.x) + (Math.random() - 0.5) * 1.2;
    const spd = 3.0 + Math.random() * 5.5;
    state.particles.push({
      x: state.ball.pos.x,
      y: state.ball.pos.y,
      z: 0.25,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      vz: 1.8 + Math.random() * 3.0,
      life: 0.38,
      maxLife: 0.38,
      size: 3.2 + Math.random() * 2.2,
      color: quality === 'perfect' ? '#facc15' : '#38bdf8',
    });
  }

  if (shooter.isUser) {
    state.stats.userShots += 1;
    state.stats.userShotMap.push({ x: shooter.pos.x, y: shooter.pos.y, scored: false });
    if (state.stats.userPassesAttempted === 0 || state.stats.userShots > state.stats.userPassesAttempted + 1) {
      state.userSelfishness = clamp(state.userSelfishness + 18, 0, 100);
    }
    state.controls.lastUserKickTimeMs = timedOut ? -9999 : state.simTimeMs;
    state.controls.lastUserKickDir = finalDir;
    if (quality === 'perfect') {
      state.stats.userRating = clamp(state.stats.userRating + 0.12, 4.0, 10.0);
    }
    if (state.trialPrompt.step === 'pass_or_shoot') {
      state.trialPrompt.step = 'done';
      state.trialPrompt.visible = false;
    }
  }

  state.events.push({
    type: 'charged_shot',
    actorId: shooter.id,
    team: shooter.team,
    quality,
    time: state.simTimeMs,
  });
}

export function detectAerialMove(
  state: MatchState,
  user: Player,
): 'header' | 'jump_header' | 'bicycle' | null {
  const ball = state.ball;
  if (ball.ownerId !== null) return null;
  if (user.aerialTimer > 0 || user.recoveryTimer > 0) return null;
  if (ball.z < 0.45 || ball.z > 2.75) return null;
  if (dist(user.pos, ball.pos) > 3.25) return null;

  const attackSign = getTeamAttackDir(user.team, state.half);
  // In midfield / defensive half, perform an athletic vertical jumping header pass/clearance!
  if (user.pos.x * attackSign < 5) {
    return 'jump_header';
  }

  const toGoal = normalize({ x: attackSign * HALF_LENGTH - user.pos.x, y: -user.pos.y });
  const facingGoal = dot(normalize(user.facing), toGoal);

  // Higher balls or back/side-to-goal balls trigger an overhead bicycle scissor kick!
  if (ball.z >= 0.9 && (facingGoal < 0.32 || ball.z >= 1.35)) {
    return 'bicycle';
  }
  return 'header';
}

export function executeAerialFinish(
  state: MatchState,
  user: Player,
  input: InputState,
  kind: 'header' | 'jump_header' | 'bicycle',
  qteOverrideDir?: Vec2,
  qteQuality?: 'perfect' | 'good' | 'wide',
  timedOut = false,
): void {
  const attackSign = getTeamAttackDir(user.team, state.half);

  // Jumping header in midfield/defense can head-pass directly to an aimed teammate!
  if (kind === 'jump_header') {
    const preview = findPassTarget(user, state.players, input.move);
    const mate = preview.targetId ? state.players.find((p) => p.id === preview.targetId) : null;
    user.aerialMove = 'jump_header';
    user.aerialDuration = 0.44;
    user.aerialTimer = user.aerialDuration;
    user.kickAnimTimer = 0.3;
    finishUserShot(state, user, user.aerialDuration);

    if (mate) {
      executePass(state, user, mate);
      state.ball.vz = Math.max(state.ball.vz, 3.8);
    } else {
      const clearDir =
        length(input.move) >= INPUT_DEADZONE
          ? normalize(input.move)
          : { x: attackSign, y: 0 };
      user.facing = clearDir;
      state.ball.ownerId = null;
      state.ball.lastTouchId = user.id;
      state.ball.lastTouchTeam = user.team;
      state.ball.pickupCooldown = 0.26;
      state.ball.passTargetId = null;
      state.lastCompletedPass = undefined;
      state.ball.vel = scale(clearDir, 23.0);
      state.ball.vz = 4.5;
    }

    state.popups.push({
      text: 'HEAD!',
      x: user.pos.x,
      y: user.pos.y,
      z: 2.5,
      color: '#38bdf8',
      life: 0.6,
      maxLife: 0.6,
      scale: 0.95,
    });
    state.events.push({
      type: 'aerial_header',
      actorId: user.id,
      team: user.team,
      quality: 'good',
      time: state.simTimeMs,
    });
    return;
  }

  // Always aim forward toward the OPPONENT goal (never allow accidental own-goals from headers/bicycles!)
  const oppGk = state.players.find((p) => p.team !== user.team && p.role === 'GK');
  const openCornerY = oppGk ? (oppGk.pos.y >= 0 ? -(HALF_GOAL_WIDTH - 0.45) : HALF_GOAL_WIDTH - 0.45) : 0;
  const toOppCorner = normalize({ x: attackSign * HALF_LENGTH - user.pos.x, y: openCornerY - user.pos.y });
  const toOppGoal = normalize({ x: attackSign * HALF_LENGTH - user.pos.x, y: -user.pos.y });
  let quality = timedOut ? 'wide' : (qteQuality ?? 'perfect');
  const chosenDir = qteOverrideDir ?? (quality === 'perfect' ? toOppCorner : toOppGoal);
  const spread = quality === 'perfect' ? 0 : quality === 'good' ? 0.05 : 0.22;
  const assist = qteOverrideDir ? 0 : quality === 'wide' ? 0.2 : 0.92;
  const strikeDir = timedOut ? getLateStrikeAim(state, user, chosenDir)
    : computeMislShotDir(user, chosenDir, spread, state.half, assist);
  const powerMult = user.userAttrs ? 0.88 + (user.userAttrs.shotPower / 20) * 0.28 : 1.0;
  const speedBase = (kind === 'bicycle' ? 36.5 : 29.5) * powerMult;
  const speed = timedOut ? speedBase * 0.38 : quality === 'perfect' ? speedBase * 1.12 : quality === 'good' ? speedBase * 0.96 : speedBase * 0.7;

  user.aerialMove = kind;
  user.aerialDuration = kind === 'bicycle' ? 0.58 : 0.46;
  user.aerialTimer = user.aerialDuration;
  user.facing = strikeDir;
  user.kickAnimTimer = 0.36;
  finishUserShot(state, user, user.aerialDuration);

  if (state.ball.passTargetId) {
    const crosser = state.players.find(p => p.id === state.ball.lastTouchId && p.team === user.team && p.id !== user.id);
    if (crosser) state.lastCompletedPass = { passerId: crosser.id, receiverId: user.id };
  }
  state.ball.ownerId = null;
  state.ball.lastTouchId = user.id;
  state.ball.lastTouchTeam = user.team;
  state.ball.pickupCooldown = 0.28;
  state.ball.passTargetId = null;
  state.ball.wallBouncedSinceTouch = false;
  state.ball.isPowerShot = quality !== 'wide';
  state.ball.guaranteedGoalShot = false;
  state.ball.lastShotKind = kind === 'bicycle' ? 'bicycle' : 'header';
  state.ball.vel = scale(strikeDir, speed);
  state.ball.vz = timedOut ? 1.4 : quality === 'wide' ? 5.5 : kind === 'header' ? -1.5 : 1.7;

  if (!timedOut && maybeApplyGuaranteedFirstShotGoal(state, user, oppGk)) {
    quality = 'perfect';
  } else if (!timedOut && oppGk) {
    // Green-zone overhead bicycle kicks (especially off rebounds!) stun the keeper so they almost always score!
    const aerialStun =
      kind === 'bicycle'
        ? quality === 'perfect'
          ? 0.36
          : 0.22
        : quality === 'perfect'
          ? 0.24
          : 0.14;
    oppGk.gkReactionTimer = Math.max(oppGk.gkReactionTimer, aerialStun);
  }

  state.stats.userShots += 1;
  state.stats.userShotMap.push({ x: user.pos.x, y: user.pos.y, scored: false });
  state.stats.userRating = clamp(state.stats.userRating + 0.16, 4.0, 10.0);
  state.cameraShake = Math.max(state.cameraShake, kind === 'bicycle' ? 0.8 : 0.55);
  state.speedLinesTimer = Math.max(state.speedLinesTimer, kind === 'bicycle' ? 0.62 : 0.4);

  state.popups.push({
    text: timedOut ? 'TOO LATE!' : kind === 'bicycle' ? 'OVERHEAD!!' : 'HEADER!!',
    x: user.pos.x,
    y: user.pos.y,
    z: 2.8,
    color: kind === 'bicycle' ? '#facc15' : '#38bdf8',
    life: 0.85,
    maxLife: 0.85,
    scale: kind === 'bicycle' ? 1.35 : 1.15,
  });

  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const spd = 3.5 + Math.random() * 5.0;
    state.particles.push({
      x: state.ball.pos.x,
      y: state.ball.pos.y,
      z: Math.max(0.6, state.ball.z),
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      vz: 1.5 + Math.random() * 3.0,
      life: 0.45,
      maxLife: 0.45,
      size: 3.4 + Math.random() * 2.0,
      color: kind === 'bicycle' ? '#facc15' : '#38bdf8',
    });
  }

  state.events.push({
    type: kind === 'bicycle' ? 'aerial_bicycle' : 'aerial_header',
    actorId: user.id,
    team: user.team,
    quality,
    time: state.simTimeMs,
  });
}

function triggerTackle(state: MatchState, player: Player, input: InputState): void {
  if (player.tackleCooldown > 0 || player.recoveryTimer > 0 || player.tackleTimer > 0) {
    return;
  }

  let dir = getReleaseDirection(player, input, state.half);
  // Subtle assist toward the ball if opponent with ball is nearby and player didn't steer sharply away
  const distToBall = dist(player.pos, state.ball.pos);
  if (distToBall < 4.5 && length(input.move) < INPUT_DEADZONE) {
    dir = normalize(sub(state.ball.pos, player.pos));
  }

  player.tackleTimer = TACKLE_DURATION;
  player.tackleCooldown = TACKLE_COOLDOWN;
  player.tackleDir = dir;
  player.facing = dir;

  state.events.push({
    type: 'tackle',
    actorId: player.id,
    team: player.team,
    time: state.simTimeMs,
  });
}

/**
 * Updates the user's single-button 180ms control state machine.
 * Deterministic with respect to `dtMs` so 179ms vs 180ms behaves identically in runtime and tests.
 */
export function updateControls(
  state: MatchState,
  input: InputState,
  dtMs: number,
): void {
  const user = getUserPlayer(state);
  const ctrl = state.controls;
  const ballOwner = state.ball.ownerId
    ? state.players.find((p) => p.id === state.ball.ownerId) ?? null
    : null;

  const userHasBall = ballOwner?.id === user.id;
  const teammateHasBall = ballOwner !== null && ballOwner.team === user.team && !userHasBall;
  const opponentHasBall = ballOwner !== null && ballOwner.team !== user.team;

  const pressedThisTick = input.actionDown && !ctrl.prevActionDown;
  const releasedThisTick = !input.actionDown && ctrl.prevActionDown;
  const timingProfile = MATCH_DIFFICULTIES[state.config.difficulty ?? 'standard'];

  // 0. Active Slow-Motion Aerial QTE (Diving Header / Overhead Bicycle Kick aiming & timing bar!)
  if (ctrl.aerialQte.active) {
    const qte = ctrl.aerialQte;
    const realDt = dtMs / 1000;
    if (!isGuidedShot(state.coach)) qte.timer -= realDt;
    if (!releasedThisTick) steerShot(state, user, input, dtMs);

    // Advance timing bar cursor
    qte.cursor += qte.cursorDir * 1.45 * timingProfile.meterSpeed * realDt;
    if (qte.cursor >= 1) {
      qte.cursor = 1;
      qte.cursorDir = -1;
    } else if (qte.cursor <= 0) {
      qte.cursor = 0;
      qte.cursorDir = 1;
    }

    const timedOut = qte.timer <= 0;
    if (releasedThisTick || timedOut) {
      const aimedDir = getShotFocusAim(state, user);
      const err = Math.abs(qte.cursor - 0.5);
      const timing = aerialTiming(user, state.config.difficulty);
      const quality = err <= timing.perfect ? 'perfect' : err <= timing.good ? 'good' : 'wide';
      qte.active = false;
      executeAerialFinish(state, user, input, qte.kind, aimedDir, quality, timedOut);
    }

    ctrl.actionLabel = qte.kind === 'bicycle' ? 'Bicycle' : 'Header';
    ctrl.prevActionDown = input.actionDown;
    return;
  }

  // 1. Cancel active hold immediately if ball was lost while holding
  if (ctrl.isHoldingBallAction && !userHasBall) {
    resetShotHold(ctrl);
    ctrl.cancelledByLoss = true;
    state.events.push({
      type: 'action_cancelled',
      actorId: user.id,
      team: user.team,
      time: state.simTimeMs,
    });
  }

  // 2. Always compute live pass preview when user has ball (for target ring / Quick Shot label)
  if (userHasBall) {
    ctrl.passPreview = findPassTarget(user, state.players, input.move);
  } else {
    ctrl.passPreview = { targetId: null, score: Infinity, isNeutralInput: true };
  }

  const aerialOption = detectAerialMove(state, user);

  // Decay one-touch pass/shot buffer and fire immediately on arrival!
  if (ctrl.oneTouchBufferTimer > 0) {
    ctrl.oneTouchBufferTimer = Math.max(0, ctrl.oneTouchBufferTimer - dtMs / 1000);
    if (userHasBall) {
      const bufDir = ctrl.oneTouchBufferDir;
      ctrl.oneTouchBufferTimer = 0;
      const preview = findPassTarget(user, state.players, bufDir);
      if (!preview.isNeutralInput && preview.targetId) {
        const target = state.players.find((p) => p.id === preview.targetId);
        if (target) {
          executePass(state, user, target);
          state.popups.push({
            text: '1-TOUCH!',
            x: user.pos.x,
            y: user.pos.y,
            z: 2.3,
            color: '#4ade80',
            life: 0.55,
            maxLife: 0.55,
            scale: 0.95,
          });
          ctrl.prevActionDown = input.actionDown;
          return;
        }
      }
      executeQuickShot(state, user, bufDir);
      ctrl.prevActionDown = input.actionDown;
      return;
    }
  }

  // 3. Handle new button press
  if (pressedThisTick) {
    ctrl.cancelledByLoss = false;
    const canFakeShot =
      !userHasBall &&
      state.ball.ownerId === null &&
      state.ball.lastTouchId === user.id &&
      state.simTimeMs - ctrl.lastUserKickTimeMs <= 280 &&
      dist(user.pos, state.ball.pos) < 8.0;

    if (canFakeShot && executeFakeShot(state, user, input)) {
      ctrl.shotRecoverySec = 0;
      ctrl.prevActionDown = input.actionDown;
      return;
    }

    if (userHasBall) {
      ctrl.isHoldingBallAction = true;
      ctrl.holdElapsedMs = 0;
      ctrl.shotMeter.active = false;
      ctrl.shotMeter.cursor = 0.15;
      ctrl.shotMeter.cursorDir = 1;
      ctrl.shotMeter.power = 0;
    } else if (aerialOption === 'header' || aerialOption === 'bicycle') {
      // Enter dramatic Slow-Motion QTE so player can aim toward opponent's goal & stop the timing bar!
      ctrl.aerialQte = {
        active: true,
        kind: aerialOption,
        timer: 1.45 / timingProfile.meterSpeed,
        maxDuration: 1.45 / timingProfile.meterSpeed,
        cursor: 0.08,
        cursorDir: 1,
      };
      // Plant within striking distance while keeping the ball at its interception point.
      const delta = sub(state.ball.pos, user.pos);
      const gap = length(delta);
      if (gap > 1.1) {
        const step = scale(delta, (gap - 1.1) / gap);
        user.pos = { x: user.pos.x + step.x, y: user.pos.y + step.y };
      }
      plantForShot(user);
      user.aerialMove = aerialOption;
      user.aerialDuration = 0.55;
      user.aerialTimer = 0.46;
    } else if (aerialOption === 'jump_header') {
      executeAerialFinish(state, user, input, 'jump_header');
    } else if (
      state.ball.ownerId === null &&
      state.ball.passTargetId === user.id &&
      dist(user.pos, state.ball.pos) < 5.5
    ) {
      // Buffer crisp first-time one-touch pass/shot right before incoming pass reaches your foot!
      ctrl.oneTouchBufferTimer = 0.24;
      ctrl.oneTouchBufferDir = getReleaseDirection(user, input, state.half);
    } else if (teammateHasBall) {
      user.callForPassTimer = 1.15;
      state.stats.userPassCalls += 1;
      if (state.trialPrompt.step === 'move_and_call') {
        state.trialPrompt.step = 'pass_or_shoot';
        state.trialPrompt.text = 'Tap Space to Pass, or Hold for Shot Meter';
      }
      state.events.push({
        type: 'pass_call',
        actorId: user.id,
        team: user.team,
        time: state.simTimeMs,
      });
    } else if (
      (opponentHasBall || ballOwner === null) &&
      dist(user.pos, state.ball.pos) < 5.2
    ) {
      triggerTackle(state, user, input);
    }
  }

  // 4. Advance hold timer & shot meter while holding with the ball
  if (ctrl.isHoldingBallAction && input.actionDown && userHasBall) {
    ctrl.holdElapsedMs += dtMs;

    const chargeMs = ctrl.holdElapsedMs - state.config.passHoldThresholdMs;
    if (chargeMs >= 0) {
      if (!ctrl.shotMeter.active) plantForShot(user);
      ctrl.shotMeter.active = true;
      steerShot(state, user, input, Math.min(dtMs, chargeMs));
    }
    const aimDir = ctrl.shotMeter.active ? getShotFocusAim(state, user) : getReleaseDirection(user, input, state.half);
    const { difficulty, sweetSpotWidth } = computeShotWindow(
      user,
      state.players,
      aimDir,
      state.half,
      state.config.userTier,
      state.config.userUpgrades?.finishing ?? 0,
    );
    ctrl.shotMeter.difficulty = difficulty;
    ctrl.shotMeter.sweetSpotWidth = sweetSpotWidth * timingProfile.shotWindow;

    if (ctrl.shotMeter.active) {
      ctrl.shotMeter.power = clamp(chargeMs / 520, 0.12, 1);

      // Oscillate cursor smoothly across [0..1]
      const meterSpeed = (1.45 + difficulty * 0.35) * timingProfile.meterSpeed;
      ctrl.shotMeter.cursor += ctrl.shotMeter.cursorDir * meterSpeed * (dtMs / 1000);
      if (ctrl.shotMeter.cursor >= 1) {
        ctrl.shotMeter.cursor = 1;
        ctrl.shotMeter.cursorDir = -1;
      } else if (ctrl.shotMeter.cursor <= 0) {
        ctrl.shotMeter.cursor = 0;
        ctrl.shotMeter.cursorDir = 1;
      }
    }
  }

  // 5. Handle button release
  const timedOut = ctrl.shotMeter.active && shotFocusRemaining(state) <= 0;
  if (releasedThisTick || timedOut) {
    if (ctrl.isHoldingBallAction && userHasBall) {
      const releaseDir = getReleaseDirection(user, input, state.half);
      const threshold = state.config.passHoldThresholdMs;

      if (ctrl.holdElapsedMs < threshold) {
        // Re-evaluate pass target at the exact moment of release!
        const releasePreview = findPassTarget(user, state.players, input.move);
        if (!releasePreview.isNeutralInput && releasePreview.targetId) {
          const target = state.players.find((p) => p.id === releasePreview.targetId);
          if (target) {
            executePass(state, user, target);
          } else {
            executeQuickShot(state, user, releaseDir);
          }
        } else {
          executeQuickShot(state, user, releaseDir);
        }
      } else {
        executeChargedShot(
          state,
          user,
          getShotFocusAim(state, user),
          ctrl.shotMeter.cursor,
          ctrl.shotMeter.sweetSpotCenter,
          ctrl.shotMeter.sweetSpotWidth,
          ctrl.shotMeter.power,
          true,
          timedOut,
        );
      }
    }

    resetShotHold(ctrl);
    ctrl.cancelledByLoss = false;
  }

  // 6. Contextual action button label for HUD / mobile button
  if (userHasBall) {
    if (ctrl.isHoldingBallAction && ctrl.holdElapsedMs >= state.config.passHoldThresholdMs) {
      ctrl.actionLabel = 'Shoot';
    } else if (!ctrl.passPreview.isNeutralInput && ctrl.passPreview.targetId) {
      ctrl.actionLabel = 'Pass';
    } else {
      ctrl.actionLabel = 'Quick Shot';
    }
  } else if (aerialOption === 'bicycle') {
    ctrl.actionLabel = 'Bicycle';
  } else if (aerialOption === 'header' || aerialOption === 'jump_header') {
    ctrl.actionLabel = 'Header';
  } else if (teammateHasBall) {
    ctrl.actionLabel = 'Call';
  } else {
    ctrl.actionLabel = 'Tackle';
  }

  ctrl.prevActionDown = input.actionDown;
}
