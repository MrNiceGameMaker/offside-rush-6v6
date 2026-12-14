import { getOpponentTierProfile, getTeamAttackDir, HALF_LENGTH, INPUT_DEADZONE } from './constants';
import { clamp, dist, dot, length, normalize } from './math';
import { InputState, MatchState, Player, TrickType, Vec2 } from './types';

function startTrick(
  state: MatchState,
  actor: Player,
  type: TrickType,
  dir: Vec2,
  duration: number,
  cooldown: number,
  label: string,
  color: string,
): void {
  const staStat = actor.userAttrs ? actor.userAttrs.stamina : 10;
  const staminaCost =
    type === 'burst'
      ? Math.round(22 - (staStat / 20) * 13) // Lv 1: 21 -> Lv 20: 9
      : Math.round(15 - (staStat / 20) * 8); // Lv 1: 15 -> Lv 20: 7
  if (actor.stamina < staminaCost) {
    if (actor.isUser) {
      state.popups.push({
        text: 'TIRED!',
        x: actor.pos.x,
        y: actor.pos.y,
        z: 2.2,
        color: '#ef4444',
        life: 0.55,
        maxLife: 0.55,
        scale: 0.9,
      });
    }
    return;
  }
  actor.stamina = Math.max(0, actor.stamina - staminaCost);

  // Burst Power scales Burst duration (0.42s..0.64s) and cooldown (2.8s..1.6s)
  let effDuration = duration;
  let effCooldown = cooldown;
  if (type === 'burst' && actor.userAttrs) {
    const bp = actor.userAttrs.burstPower / 20;
    effDuration = 0.42 + bp * 0.22;
    effCooldown = 2.8 - bp * 1.2;
  }

  actor.trick.active = type;
  actor.trick.timer = effDuration;
  actor.trick.duration = effDuration;
  actor.trick.cooldown = effCooldown;
  actor.trick.dir = normalize(dir);
  actor.facing = actor.trick.dir;

  if (actor.isUser) {
    state.controls.dirHistory.length = 0;
  }

  // Stronger defenses resist Feints & Fake Shots, while user's Tricks stat boosts feint effectiveness!
  if (type === 'feint' || type === 'fake_shot') {
    const defTier = actor.team === 'home' ? state.config.opponentTier : state.config.homeTier;
    const tierProfile = getOpponentTierProfile(defTier);
    const trickMult = actor.userAttrs ? 0.72 + (actor.userAttrs.tricks / 20) * 0.68 : 1.0;
    const sus = clamp(tierProfile.feintSusceptibility * trickMult, 0.12, 1.25);
    const effectiveRange = 2.6 + sus * 2.8;
    const baseFreeze = type === 'fake_shot' ? 0.62 : 0.5;
    const freezeTime = baseFreeze * sus;

    for (const opp of state.players) {
      if (opp.team === actor.team || opp.role === 'GK') continue;
      if (dist(actor.pos, opp.pos) < effectiveRange) {
        // Tiers 1–3 bite with tier-scaled freeze duration; Elite defenders (Lv 4–5) often read it!
        const roll = Math.abs(Math.sin(state.simTimeMs * 0.019 + opp.number * 4.7));
        if (tierProfile.tier <= 3 || roll <= sus + 0.15) {
          opp.recoveryTimer = Math.max(opp.recoveryTimer, freezeTime);
        }
      }
    }
  }

  state.popups.push({
    text: label,
    x: actor.pos.x,
    y: actor.pos.y,
    z: 2.35,
    color,
    life: 0.7,
    maxLife: 0.7,
    scale: type === 'fake_shot' ? 1.15 : 1.0,
  });

  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    state.particles.push({
      x: actor.pos.x,
      y: actor.pos.y,
      z: 0.25,
      vx: Math.cos(a) * 3.4,
      vy: Math.sin(a) * 3.4,
      vz: 1.7,
      life: 0.32,
      maxLife: 0.32,
      size: 2.7,
      color,
    });
  }

  if (actor.isUser) {
    state.stats.userRating = clamp(state.stats.userRating + 0.06, 4.0, 10.0);
  }
  state.events.push({
    type: 'trick',
    actorId: actor.id,
    team: actor.team,
    text: type,
    time: state.simTimeMs,
  });
}

/**
 * Executes a skill-move trick for an AI bot (scaled by tier in ai.ts).
 */
export function executeBotTrick(
  state: MatchState,
  bot: Player,
  type: Exclude<TrickType, 'none'>,
  dir: Vec2,
): boolean {
  if (
    bot.trick.cooldown > 0 ||
    bot.trick.active !== 'none' ||
    bot.tackleTimer > 0 ||
    bot.aerialTimer > 0 ||
    bot.recoveryTimer > 0
  ) {
    return false;
  }

  const moveDir = length(dir) > 0.1 ? normalize(dir) : normalize(bot.facing);

  if (type === 'fake_shot') {
    const defTier = bot.team === 'home' ? state.config.opponentTier : state.config.homeTier;
    const defProfile = getOpponentTierProfile(defTier);
    const attackSign = getTeamAttackDir(bot.team, state.half);
    const oppGoalX = attackSign * HALF_LENGTH;
    const distToGoal = Math.hypot(oppGoalX - bot.pos.x, -bot.pos.y);
    const oppGk = state.players.find((p) => p.team !== bot.team && p.role === 'GK');
    if (oppGk && oppGk.gkDiveTimer <= 0) {
      if (distToGoal < defProfile.gkFakeBiteRange) {
        const diveDir = moveDir.y !== 0 ? (moveDir.y > 0 ? -1 : 1) : bot.pos.y >= 0 ? -1 : 1;
        oppGk.gkDiveTimer = defProfile.gkFakeBiteDuration;
        oppGk.gkDiveDir = diveDir;
        oppGk.recoveryTimer = Math.max(oppGk.recoveryTimer, defProfile.gkFakeBiteDuration * 1.15);
      } else if (distToGoal < 24 && defProfile.tier >= 4) {
        state.popups.push({
          text: 'READ IT!',
          x: oppGk.pos.x,
          y: oppGk.pos.y,
          z: 2.3,
          color: '#94a3b8',
          life: 0.55,
          maxLife: 0.55,
          scale: 0.85,
        });
      }
    }
    startTrick(state, bot, 'fake_shot', moveDir, 0.34, 3.4, 'FAKE SHOT!!', '#f472b6');
    return true;
  }

  if (type === 'roulette') {
    startTrick(state, bot, 'roulette', moveDir, 0.44, 3.6, 'ROULETTE!!', '#facc15');
    return true;
  }
  if (type === 'feint') {
    startTrick(state, bot, 'feint', moveDir, 0.42, 3.0, 'FEINT!', '#38bdf8');
    return true;
  }
  if (type === 'croqueta') {
    startTrick(state, bot, 'croqueta', moveDir, 0.3, 2.8, 'CROQUETA!', '#a78bfa');
    return true;
  }

  startTrick(state, bot, 'burst', moveDir, 0.5, 2.8, 'BURST!', '#4ade80');
  return true;
}

/**
 * Triggers a clean Sprint Burst directly in `dir` (used by mobile lift-and-tap gesture).
 */
export function triggerUserBurst(state: MatchState, user: Player, dir: Vec2): boolean {
  if (
    user.trick.cooldown > 0 ||
    user.trick.active !== 'none' ||
    user.tackleTimer > 0 ||
    user.aerialTimer > 0 ||
    user.recoveryTimer > 0 ||
    length(dir) < 0.1
  ) {
    return false;
  }
  startTrick(state, user, 'burst', normalize(dir), 0.52, 2.2, 'BURST!', '#4ade80');
  return true;
}

/**
 * Executes a Double-Tap Space Fake Shot:
 * Pulls the ball right back to the user's feet with a sharp cut AND throws the
 * opposing goalkeeper diving the wrong way (plus freezes close defenders)!
 */
export function executeFakeShot(
  state: MatchState,
  user: Player,
  input: InputState,
): boolean {
  if (user.trick.cooldown > 0 || user.trick.active !== 'none') return false;

  const fakeDir = normalize(state.controls.lastUserKickDir);
  let cutDir =
    length(input.move) >= INPUT_DEADZONE
      ? normalize(input.move)
      : normalize({ x: fakeDir.x * 0.4 - fakeDir.y * 0.9, y: fakeDir.y * 0.4 + fakeDir.x * 0.9 });

  if (length(cutDir) < 0.1) {
    cutDir = { x: getTeamAttackDir(user.team, state.half), y: 0 };
  }

  // Snap the ball cleanly back to the user's feet!
  state.ball.ownerId = user.id;
  state.ball.lastTouchId = user.id;
  state.ball.lastTouchTeam = user.team;
  state.ball.pickupCooldown = 0;
  state.ball.passTargetId = null;
  state.ball.isPowerShot = false;
  state.ball.guaranteedGoalShot = false;
  state.ball.z = 0;
  state.ball.vz = 0;
  state.ball.pos = {
    x: user.pos.x + cutDir.x * (user.radius + state.ball.radius + 0.14),
    y: user.pos.y + cutDir.y * (user.radius + state.ball.radius + 0.14),
  };
  state.ball.vel = { x: 0, y: 0 };

  // Throw the opposing goalkeeper diving early the wrong way — governed by User Tricks vs GK reading!
  // Low-Tricks rookies rarely fool even weak GKs, and almost never fool strong GKs (prevents Fake Shot cheese!).
  const tierProfile = getOpponentTierProfile(state.config.opponentTier);
  const attackSign = getTeamAttackDir(user.team, state.half);
  const oppGoalX = attackSign * HALF_LENGTH;
  const distToGoal = Math.hypot(oppGoalX - user.pos.x, -user.pos.y);
  const oppGk = state.players.find((p) => p.team !== user.team && p.role === 'GK');
  if (oppGk && oppGk.gkDiveTimer <= 0) {
    if (state.coach?.mode === 'dream' && distToGoal <= 20) {
      // Give the dream's world-class striker a clear opening after a convincing fake.
      oppGk.gkDiveDir = cutDir.y !== 0 ? -Math.sign(cutDir.y) : user.pos.y >= 0 ? -1 : 1;
      oppGk.gkDiveTimer = 0.55;
      oppGk.gkReactionTimer = Math.max(oppGk.gkReactionTimer, 0.68);
    } else if (user.userAttrs) {
      const tricks = user.userAttrs.tricks; // 1..20
      const gkRead = oppGk.attrs.marking * 0.6 + oppGk.attrs.composure * 0.4; // 1..20
      const maxEffectiveRange = clamp(9.5 + (tricks / 20) * 7.5 - (gkRead / 20) * 3.5, 6.5, 16.5);
      const biteChance = clamp(0.18 + (tricks / 20) * 0.68 - (gkRead / 20) * 0.48, 0.06, 0.82);
      const roll = Math.abs(Math.sin(state.simTimeMs * 0.023 + oppGk.pos.x * 1.7 + user.pos.y * 3.1));

      if (distToGoal < maxEffectiveRange && roll < biteChance) {
        const diveDir = cutDir.y !== 0 ? (cutDir.y > 0 ? -1 : 1) : user.pos.y >= 0 ? -1 : 1;
        const diveDur = clamp(0.18 + (tricks / 20) * 0.24 - (gkRead / 20) * 0.1, 0.16, 0.4);
        oppGk.gkDiveTimer = diveDur;
        oppGk.gkDiveDir = diveDir;
        oppGk.recoveryTimer = Math.max(oppGk.recoveryTimer, diveDur * 1.05);
      } else if (distToGoal < 22) {
        // Goalkeeper stays planted and reads the fake!
        state.popups.push({
          text: 'READ IT!',
          x: oppGk.pos.x,
          y: oppGk.pos.y,
          z: 2.3,
          color: '#94a3b8',
          life: 0.6,
          maxLife: 0.6,
          scale: 0.9,
        });
      }
    } else {
      // Legacy non-career tier mode
      if (distToGoal < tierProfile.gkFakeBiteRange) {
        const diveDir = cutDir.y !== 0 ? (cutDir.y > 0 ? -1 : 1) : user.pos.y >= 0 ? -1 : 1;
        oppGk.gkDiveTimer = tierProfile.gkFakeBiteDuration;
        oppGk.gkDiveDir = diveDir;
        oppGk.recoveryTimer = Math.max(oppGk.recoveryTimer, tierProfile.gkFakeBiteDuration * 1.15);
      } else if (distToGoal < 24 && tierProfile.tier >= 4) {
        state.popups.push({
          text: 'READ IT!',
          x: oppGk.pos.x,
          y: oppGk.pos.y,
          z: 2.3,
          color: '#94a3b8',
          life: 0.55,
          maxLife: 0.55,
          scale: 0.85,
        });
      }
    }
  }

  state.controls.lastUserKickTimeMs = -9999;
  state.cameraShake = Math.max(state.cameraShake, 0.25);

  startTrick(state, user, 'fake_shot', cutDir, 0.34, 2.8, 'FAKE SHOT!!', '#f472b6');
  return true;
}

/**
 * Detects balanced arcade football tricks from keyboard taps (including 8-way diagonal chords!)
 * or mobile stick flicks/spins:
 * - Double-tap same direction (including diagonals W+D, S+D, W+A, S+A!): Knock-On Sprint Burst
 * - Back -> Forward quick flick (with ball): Pull-Back Feint & Push
 * - 3+ directions / circle spin (with ball): Zidane Roulette 360°
 * - Double-tap sideways 90° (with ball): La Croqueta lateral ball-roll
 */
export function updateUserTricks(
  state: MatchState,
  user: Player,
  input: InputState,
  dt: number,
): void {
  if (user.trick.cooldown > 0) {
    user.trick.cooldown = Math.max(0, user.trick.cooldown - dt);
  }
  if (user.trick.timer > 0) {
    user.trick.timer = Math.max(0, user.trick.timer - dt);
    if (user.trick.timer <= 0) {
      user.trick.active = 'none';
    }
  }

  const ctrl = state.controls;
  const now = state.simTimeMs;
  const moveMag = length(input.move);
  const moveActive = moveMag >= Math.max(INPUT_DEADZONE, 0.28);
  const currDir = moveActive ? normalize(input.move) : { x: 0, y: 0 };

  // Track per-axis rising edges so double-tapping ONE key while holding the other
  // (e.g. holding Up + double-tapping Right, or holding Right + double-tapping Up)
  // triggers a clean diagonal BURST!
  const ax: -1 | 0 | 1 = Math.abs(input.move.x) >= 0.25 ? (input.move.x > 0 ? 1 : -1) : 0;
  const ay: -1 | 0 | 1 = Math.abs(input.move.y) >= 0.25 ? (input.move.y > 0 ? 1 : -1) : 0;
  let diagonalAxisDoubleTap = false;

  if (ax !== 0 && ax !== ctrl.prevAxisX) {
    if (
      ctrl.lastAxisXTap &&
      ctrl.lastAxisXTap.sign === ax &&
      now - ctrl.lastAxisXTap.timeMs <= 340
    ) {
      if (ay !== 0) {
        diagonalAxisDoubleTap = true;
      }
      ctrl.lastAxisXTap = null;
    } else {
      ctrl.lastAxisXTap = { sign: ax, timeMs: now };
    }
  }
  if (ay !== 0 && ay !== ctrl.prevAxisY) {
    if (
      ctrl.lastAxisYTap &&
      ctrl.lastAxisYTap.sign === ay &&
      now - ctrl.lastAxisYTap.timeMs <= 340
    ) {
      if (ax !== 0) {
        diagonalAxisDoubleTap = true;
      }
      ctrl.lastAxisYTap = null;
    } else {
      ctrl.lastAxisYTap = { sign: ay, timeMs: now };
    }
  }
  ctrl.prevAxisX = ax;
  ctrl.prevAxisY = ay;

  while (ctrl.dirHistory.length > 0 && now - ctrl.dirHistory[0].timeMs > 520) {
    ctrl.dirHistory.shift();
  }

  let newGestureEvent = false;
  if (moveActive) {
    if (!ctrl.lastMoveActive) {
      ctrl.dirHistory.push({ dir: currDir, timeMs: now, facing: user.facing });
      newGestureEvent = true;
    } else {
      const lastEntry = ctrl.dirHistory[ctrl.dirHistory.length - 1];
      // A smooth stick circle turns a little per frame. Compare to the last recorded
      // direction to catch the same quarter turns as keyboard presses.
      const dAngle = dot(currDir, lastEntry?.dir ?? ctrl.lastMoveDir);
      // Keyboard diagonal chord stabilization: if a 2nd key joins within 75ms of a fresh tap
      // (e.g. D then W+D), refine that tap's direction to the true diagonal!
      if (lastEntry && now - lastEntry.timeMs <= 75 && dAngle < 0.96 && dAngle > 0.45 &&
          Math.abs(currDir.x) === Math.abs(currDir.y)) {
        lastEntry.dir = currDir;
        newGestureEvent = true;
      } else if (dAngle < 0.45) {
        ctrl.dirHistory.push({ dir: currDir, timeMs: now, facing: user.facing });
        newGestureEvent = true;
      }
    }
    if (ctrl.dirHistory.length > 6) ctrl.dirHistory.shift();
  }

  ctrl.lastMoveActive = moveActive;
  if (moveActive) {
    ctrl.lastMoveDir = currDir;
  }

  if (
    (!newGestureEvent && !diagonalAxisDoubleTap) ||
    user.trick.cooldown > 0 ||
    user.trick.active !== 'none' ||
    user.tackleTimer > 0 ||
    user.aerialTimer > 0 ||
    user.recoveryTimer > 0
  ) {
    return;
  }

  if (diagonalAxisDoubleTap && moveActive) {
    startTrick(state, user, 'burst', currDir, 0.52, 2.2, 'BURST!', '#4ade80');
    return;
  }

  const hasBall = state.ball.ownerId === user.id;
  const hist = ctrl.dirHistory;
  const n = hist.length;

  // 1. ZIDANE ROULETTE (3+ distinct directions in <480ms while holding ball!)
  if (hasBall && n >= 3) {
    const a = hist[n - 3];
    const b = hist[n - 2];
    const c = hist[n - 1];
    if (c.timeMs - a.timeMs <= 480) {
      const ab = dot(a.dir, b.dir);
      const bc = dot(b.dir, c.dir);
      const ac = dot(a.dir, c.dir);
      if (ab < 0.55 && bc < 0.55 && ac < 0.45) {
        startTrick(state, user, 'roulette', c.dir, 0.44, 3.0, 'ROULETTE!!', '#facc15');
        return;
      }
    }
  }

  // 2. PULL-BACK FEINT & PUSH (Back -> Forward quick flick in <340ms while holding ball!)
  if (hasBall && n >= 2) {
    const prev = hist[n - 2];
    const curr = hist[n - 1];
    // The first input must pull back relative to the player's heading at that
    // moment. A quick forward run followed by a U-turn is ordinary movement.
    if (curr.timeMs - prev.timeMs <= 340 &&
        dot(prev.dir, prev.facing ?? user.facing) < -0.62 &&
        dot(prev.dir, curr.dir) < -0.62) {
      startTrick(state, user, 'feint', curr.dir, 0.42, 2.5, 'FEINT!', '#38bdf8');
      return;
    }
  }

  // 3. DOUBLE-TAP in ANY direction including all 4 diagonals (W+D, S+D, W+A, S+A)!
  if (n >= 2) {
    const prev = hist[n - 2];
    const curr = hist[n - 1];
    if (curr.timeMs - prev.timeMs <= 320 && dot(prev.dir, curr.dir) > 0.78) {
      const perpToFacing = Math.abs(dot(curr.dir, normalize(prev.facing ?? user.facing))) < 0.42;
      if (hasBall && perpToFacing) {
        startTrick(state, user, 'croqueta', curr.dir, 0.3, 2.2, 'CROQUETA!', '#a78bfa');
      } else {
        startTrick(state, user, 'burst', curr.dir, 0.52, 2.2, 'BURST!', '#4ade80');
      }
    }
  }
}
