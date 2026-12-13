import { attrDecisionCooldown, attrTrickChance } from './attributes';
import {
  getOpponentTierProfile,
  getTeamAttackDir,
  HALF_GOAL_WIDTH,
  HALF_LENGTH,
  HALF_WIDTH,
  TACKLE_COOLDOWN,
  TACKLE_DURATION,
  WALL_RESTITUTION,
} from './constants';
import { executeChargedShot, executePass, executeThroughBall } from './controls';
import { awayDifficultyProfile } from './difficulty';
import { clamp, dist, dot, length, normalize, pointToSegmentDist, rotate, scale, sub } from './math';
import { applyActiveTrickMovement, movePlayerTowardVelocity } from './physics';
import { executeBotTrick } from './tricks';
import { MatchState, OpponentTierProfile, Player, TeamSide, Vec2 } from './types';

function attackDir(team: TeamSide, half: 1 | 2): 1 | -1 {
  return getTeamAttackDir(team, half);
}

export function isPassingLaneClear(
  passer: Player,
  receiver: Player,
  players: Player[],
  clearanceRadius = 1.5,
): boolean {
  const segLen = dist(passer.pos, receiver.pos);
  if (segLen < 1.2) return false;
  for (const opp of players) {
    if (opp.team === passer.team) continue;
    const d = pointToSegmentDist(opp.pos, passer.pos, receiver.pos);
    if (d < clearanceRadius) {
      const toOpp = sub(opp.pos, passer.pos);
      const toRec = sub(receiver.pos, passer.pos);
      const proj = (toOpp.x * toRec.x + toOpp.y * toRec.y) / (segLen * segLen);
      if (proj > 0.08 && proj < 0.96) {
        return false;
      }
    }
  }
  return true;
}

function getNearestOpponentDist(player: Player, players: Player[]): number {
  let minD = Infinity;
  for (const p of players) {
    if (p.team === player.team) continue;
    const d = dist(player.pos, p.pos);
    if (d < minD) minD = d;
  }
  return minD;
}

function getNearestTeamDistToPoint(
  players: Player[],
  team: TeamSide,
  point: Vec2,
): number {
  let minD = Infinity;
  for (const p of players) {
    if (p.team !== team) continue;
    const d = dist(p.pos, point);
    if (d < minD) minD = d;
  }
  return minD;
}

function updateGoalkeeperAI(
  state: MatchState,
  gk: Player,
  dt: number,
  tierProfile: OpponentTierProfile,
): void {
  const dir = attackDir(gk.team, state.half);
  const goalLineX = -dir * HALF_LENGTH + dir * 1.25;
  const goalCenter = { x: goalLineX, y: 0 };
  const ball = state.ball;
  const gkSkill = tierProfile.gkSkill;

  // 1. Distribute cleanly once GK has possession
  if (ball.ownerId === gk.id) {
    if (gk.aiDecisionTimer <= 0) {
      let bestTarget: Player | null = null;
      let bestScore = -Infinity;
      for (const mate of state.players) {
        if (mate.team !== gk.team || mate.id === gk.id) continue;
        const d = dist(gk.pos, mate.pos);
        const clear = isPassingLaneClear(gk, mate, state.players, 1.7);
        const space = getNearestOpponentDist(mate, state.players);
        const callBonus = mate.callForPassTimer > 0 ? 7.0 : 0;
        const distPenalty = d > 20 ? (d - 20) * 0.45 : 0;
        const score =
          (clear ? 11 : -6) +
          Math.min(space, 8) +
          callBonus -
          distPenalty +
          (mate.pos.x - gk.pos.x) * dir * 0.08;
        if (score > bestScore) {
          bestScore = score;
          bestTarget = mate;
        }
      }
      if (bestTarget) {
        executePass(state, gk, bestTarget);
        gk.aiDecisionTimer = 0.45;
      }
    } else {
      gk.facing = { x: dir, y: 0 };
      movePlayerTowardVelocity(gk, { x: 0, y: 0 }, dt, true);
    }
    return;
  }

  // 2. Active diving save
  if (gk.gkDiveTimer > 0) {
    gk.vel.x = 0;
    gk.vel.y = gk.gkDiveDir * (10.2 * gkSkill);
    gk.pos.y = clamp(gk.pos.y + gk.vel.y * dt, -HALF_GOAL_WIDTH + 0.4, HALF_GOAL_WIDTH - 0.4);
    return;
  }

  // 2b. Close-Range 1v1 Defender Mode: Smother, Lunge-Tackle & Boom Clearance!
  //     When an opposing attacker dribbles toward or around the goalkeeper, the GK behaves like a
  //     decisive defender — closing down their predicted path, lunging into tackles, and instantly
  //     snatching + booming the ball clear upfield so nobody can simply walk around/behind the GK!
  //     (Respects gkReactionTimer so successful Fake-Shot / skill moves still beat the keeper cleanly.)
  const carrier = ball.ownerId ? state.players.find((p) => p.id === ball.ownerId) ?? null : null;
  if (carrier && carrier.team !== gk.team && gk.gkReactionTimer <= 0) {
    const gkDistToBall = dist(gk.pos, ball.pos);
    const gkDistToCarrier = dist(gk.pos, carrier.pos);
    const carrierDistFromGoal = Math.abs(ball.pos.x - goalLineX);
    const inDangerBox = carrierDistFromGoal < 12.5 && Math.abs(ball.pos.y) < HALF_GOAL_WIDTH + 6.5;

    // 1) Contact smother range -> instantly snatch & boom clear upfield!
    const smotherReach = 2.02 + clamp((gkSkill - 0.85) * 0.45, 0, 0.36);
    if ((gkDistToBall <= smotherReach || gkDistToCarrier <= 1.85) && carrierDistFromGoal < 14.0) {
      carrier.recoveryTimer = Math.max(carrier.recoveryTimer, 0.48);
      ball.ownerId = null;
      ball.lastTouchId = gk.id;
      ball.lastTouchTeam = gk.team;
      ball.passTargetId = null;
      state.lastCompletedPass = undefined;
      ball.isPowerShot = false;
      ball.wallBouncedSinceTouch = false;
      ball.pickupCooldown = 0.28;
      ball.z = 0.25;
      ball.vz = 5.8 + gkSkill * 1.3;
      const sideSign = ball.pos.y >= 0 ? 1 : -1;
      const clearSpeed = 23.5 + gkSkill * 4.5;
      ball.vel = {
        x: dir * clearSpeed,
        y: sideSign * (4.4 + Math.min(5.5, Math.abs(ball.pos.y) * 0.55)),
      };
      gk.kickAnimTimer = 0.28;
      gk.facing = { x: dir, y: sideSign * 0.2 };
      gk.matchSaves += 1;
      gk.matchRating = clamp(gk.matchRating + 0.18, 4.0, 9.6);
      state.events.push({
        type: 'save',
        actorId: gk.id,
        team: gk.team,
        time: state.simTimeMs,
      });
      state.popups.push({
        text: 'GK CLEAR!!',
        x: gk.pos.x,
        y: gk.pos.y,
        z: 2.3,
        color: '#38bdf8',
        life: 0.9,
        maxLife: 0.9,
        scale: 1.05,
      });
      return;
    }

    // 2) Defender Lunge Tackle -> dive/lunge straight into the ball carrier's path at 13+ m/s!
    if (
      inDangerBox &&
      gkDistToBall <= 3.35 &&
      gk.tackleCooldown <= 0 &&
      gk.tackleTimer <= 0 &&
      gk.recoveryTimer <= 0
    ) {
      const leadTarget = {
        x: clamp(ball.pos.x + carrier.vel.x * 0.12, -HALF_LENGTH + 0.8, HALF_LENGTH - 0.8),
        y: clamp(ball.pos.y + carrier.vel.y * 0.12, -HALF_WIDTH + 1.0, HALF_WIDTH - 1.0),
      };
      const lungeDir = normalize(sub(leadTarget, gk.pos));
      gk.tackleTimer = TACKLE_DURATION;
      gk.tackleCooldown = 0.55;
      gk.tackleDir = length(lungeDir) > 0.05 ? lungeDir : { x: dir, y: 0 };
      gk.facing = gk.tackleDir;
      return;
    }

    // 3) Aggressive 1v1 Closing Down -> intercept carrier's predicted run so they can't walk behind GK!
    if (inDangerBox && gkDistToCarrier <= 8.2) {
      const predictedPos = {
        x: clamp(ball.pos.x + carrier.vel.x * 0.18, -HALF_LENGTH + 0.85, HALF_LENGTH - 0.85),
        y: clamp(ball.pos.y + carrier.vel.y * 0.18, -HALF_WIDTH + 1.0, HALF_WIDTH - 1.0),
      };
      const toCarrier = sub(predictedPos, gk.pos);
      const rushSpeed = gk.maxSpeed * (1.16 + Math.max(0, gkSkill - 0.9) * 0.18);
      movePlayerTowardVelocity(gk, scale(normalize(toCarrier), rushSpeed), dt, false);
      gk.facing = normalize(toCarrier);
      return;
    }
  }

  // 3. Sweeper-Keeper Rush-Out: come decisively off the line to claim loose balls in/near the box!
  const ballDistFromGoalLine = Math.abs(ball.pos.x - goalLineX);
  const ballInSweepZone =
    ball.ownerId === null &&
    ballDistFromGoalLine < 12.5 &&
    Math.abs(ball.pos.y) < 11.5 &&
    ball.z < 1.9;

  if (ballInSweepZone) {
    const gkDistToBall = dist(gk.pos, ball.pos);
    const oppTeam: TeamSide = gk.team === 'home' ? 'away' : 'home';
    const oppDistToBall = getNearestTeamDistToPoint(state.players, oppTeam, ball.pos);
    // Rush out when GK can beat or match the attacker to the loose ball!
    const rushAdvantage = gkSkill >= 1.0 ? 1.5 : 0.4;
    if (gkDistToBall <= oppDistToBall + rushAdvantage && length(ball.vel) < 18) {
      const intercept = {
        x: clamp(ball.pos.x + ball.vel.x * 0.14, -HALF_LENGTH + 0.9, HALF_LENGTH - 0.9),
        y: clamp(ball.pos.y + ball.vel.y * 0.14, -HALF_WIDTH + 1.2, HALF_WIDTH - 1.2),
      };
      const toIntercept = sub(intercept, gk.pos);
      movePlayerTowardVelocity(gk, scale(normalize(toIntercept), gk.maxSpeed * 1.05), dt, false);
      return;
    }
  }

  // 4. React & Dive to incoming fast shots
  const movingTowardGoal = ball.vel.x * (-dir) > 5.5;
  if (movingTowardGoal && ball.ownerId === null && gk.gkReactionTimer <= 0) {
    const tToLine = clamp((goalLineX - ball.pos.x) / ball.vel.x, 0, 0.95);
    const predictedY = ball.pos.y + ball.vel.y * tToLine;
    const dyShot = predictedY - gk.pos.y;
    const ballSpeed = length(ball.vel);

    if (
      ballSpeed > 17.0 &&
      Math.abs(predictedY) <= HALF_GOAL_WIDTH + 0.35 &&
      Math.abs(dyShot) > 1.05 &&
      Math.abs(dyShot) < 3.6 &&
      tToLine < 0.4
    ) {
      gk.gkDiveTimer = 0.32;
      gk.gkDiveDir = dyShot > 0 ? 1 : -1;
      return;
    }

    // Track shot intercept directly along the goal line
    const clampedShotY = clamp(predictedY, -HALF_GOAL_WIDTH + 0.5, HALF_GOAL_WIDTH - 0.5);
    const toShotLine = sub({ x: goalLineX + dir * 1.2, y: clampedShotY }, gk.pos);
    const dShot = length(toShotLine);
    movePlayerTowardVelocity(
      gk,
      dShot > 0.1 ? scale(normalize(toShotLine), Math.min(gk.maxSpeed, dShot * 8.5)) : { x: 0, y: 0 },
      dt,
      false,
    );
    return;
  }

  // 5. Smart Angle-Bisection Positioning: stand directly on the line between Ball and Goal Center!
  const goalToBall = sub(ball.pos, goalCenter);
  const distGoalToBall = Math.max(0.5, length(goalToBall));
  const ballRay = normalize(goalToBall);

  // Check if an opposing ball carrier is threatening 1v1 inside the box -> rush out to narrow angle!
  const ballOwner = ball.ownerId ? state.players.find((p) => p.id === ball.ownerId) ?? null : null;
  const oppOneOnOne =
    ballOwner !== null &&
    ballOwner.team !== gk.team &&
    distGoalToBall < 13.5;

  let standOffDist = clamp((28 - distGoalToBall) / 22, 0.18, 1) * 3.4;
  if (oppOneOnOne) {
    // Step out to narrow 1v1 angles while still leaving fair corners to slot past the keeper
    standOffDist = clamp(distGoalToBall * 0.36, 1.6, 4.6) * Math.min(1.06, gkSkill);
  }

  const rawTargetX = goalCenter.x + ballRay.x * standOffDist;
  const rawTargetY = goalCenter.y + ballRay.y * standOffDist;

  // Keep GK inside box bounds and covering near post
  const targetX =
    dir === 1
      ? clamp(rawTargetX, -HALF_LENGTH + 1.15, -HALF_LENGTH + 7.2)
      : clamp(rawTargetX, HALF_LENGTH - 7.2, HALF_LENGTH - 1.15);
  const targetY = clamp(rawTargetY, -HALF_GOAL_WIDTH + 0.45, HALF_GOAL_WIDTH - 0.45);

  const reactionFactor = gk.gkReactionTimer > 0 ? 0.4 : 1.0;
  const toTarget = sub({ x: targetX, y: targetY }, gk.pos);
  const d = length(toTarget);
  const desiredVel =
    d > 0.1
      ? scale(normalize(toTarget), Math.min(gk.maxSpeed * reactionFactor, d * 7.8))
      : { x: 0, y: 0 };

  movePlayerTowardVelocity(gk, desiredVel, dt, false);

  const toBall = sub(ball.pos, gk.pos);
  if (length(toBall) > 0.2) {
    gk.facing = normalize(toBall);
  }
}

function getTeamStyle(state: MatchState, team: TeamSide): 'short_pass' | 'direct_wall' | 'balanced' {
  const club = team === 'home' ? state.config.homeClub : state.config.awayClub;
  return club?.style ?? 'balanced';
}

function getPlan(state: MatchState, team: TeamSide) {
  return team === 'away' ? state.config.opponentPlan : undefined;
}

function chooseBestPassTarget(
  state: MatchState,
  carrier: Player,
  tierProfile: OpponentTierProfile,
): Player | null {
  const dir = attackDir(carrier.team, state.half);
  const style = getTeamStyle(state, carrier.team);
  let best: Player | null = null;
  let bestScore = -Infinity;

  // Vision (1..20) + tier determine how tightly a player spots open passes
  const visionScore = Math.max(carrier.attrs.vision, tierProfile.tier * 3.5);
  const spaceWeight = visionScore >= 14 ? 1.55 : visionScore <= 7 ? 0.85 : 1.1;

  for (const mate of state.players) {
    if (mate.team !== carrier.team || mate.id === carrier.id || mate.role === 'GK') continue;
    const d = dist(carrier.pos, mate.pos);
    if (d < 3.0 || d > 28) continue;

    const laneClear = isPassingLaneClear(carrier, mate, state.players);
    const spaceAroundMate = getNearestOpponentDist(mate, state.players);
    const forwardGain = (mate.pos.x - carrier.pos.x) * dir;
    const longPenalty = d > 19 ? (d - 19) * 0.5 : 0;

    let score = forwardGain * 0.42 + Math.min(spaceAroundMate, 8) * spaceWeight - longPenalty;
    // Short-Pass clubs strongly favor crisp nearby triangles (<=14m); Direct-Wall favors vertical forward gain!
    if (style === 'short_pass' && d <= 14.5) {
      score += 3.8;
    } else if (style === 'direct_wall' && forwardGain > 6.5) {
      score += 3.4;
    }
    // High-vision passers also spot teammates actively sprinting forward into open space!
    if (visionScore >= 14 && mate.vel.x * dir > 2.5 && spaceAroundMate > 3.2) {
      score += 3.2;
    }
    if (laneClear) {
      score += 9.5;
    } else {
      score -= 11.0;
    }

    if (mate.callForPassTimer > 0) {
      score += laneClear ? 12.5 : 2.0;
    }

    // If the user is a ball-hog who never passes, teammates get frustrated and penalize passing to them!
    if (mate.isUser && state.userSelfishness >= 45) {
      score -= (state.userSelfishness - 35) * 0.28;
    }

    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }

  // Lower vision/tier needs clearer passes; higher vision spots tight & open passes!
  const effVision =
    carrier.team === 'home' && state.config.homeRosterAttrs
      ? carrier.attrs.vision
      : carrier.team === 'away' && state.config.awayRosterAttrs
        ? carrier.attrs.vision
        : tierProfile.tier * 3.8;
  const minScore =
    effVision <= 5
      ? 16.0
      : effVision <= 8
        ? 12.0
        : effVision <= 12
          ? 4.0
          : effVision <= 15
            ? 2.6
            : 1.8;

  return bestScore > minScore ? best : null;
}

/**
 * Higher-tier carriers scan 5 forward angles to dribble into the biggest pocket of open space.
 */
function chooseOpenDribbleDir(
  state: MatchState,
  bot: Player,
  baseDir: Vec2,
): Vec2 {
  const angles = [0, -0.46, 0.46, -0.92, 0.92];
  let bestDir = baseDir;
  let bestScore = -Infinity;

  for (const ang of angles) {
    const candidate = normalize(rotate(baseDir, ang));
    const probe: Vec2 = {
      x: clamp(bot.pos.x + candidate.x * 5.2, -HALF_LENGTH + 2.5, HALF_LENGTH - 2.5),
      y: clamp(bot.pos.y + candidate.y * 5.2, -HALF_WIDTH + 2.5, HALF_WIDTH - 2.5),
    };
    let minOppDist = 14;
    for (const opp of state.players) {
      if (opp.team === bot.team || opp.role === 'GK') continue;
      const d = dist(probe, opp.pos);
      if (d < minOppDist) minOppDist = d;
    }
    const wallMargin = Math.min(HALF_WIDTH - Math.abs(probe.y), HALF_LENGTH - Math.abs(probe.x));
    const score = minOppDist * 1.4 - Math.abs(ang) * 1.8 + Math.min(wallMargin, 5) * 0.35;
    if (score > bestScore) {
      bestScore = score;
      bestDir = candidate;
    }
  }
  return bestDir;
}

function hasClearLaneToGoal(
  bot: Player,
  oppGoal: Vec2,
  players: Player[],
): boolean {
  const segLen = dist(bot.pos, oppGoal);
  if (segLen < 1.5) return true;
  for (const opp of players) {
    if (opp.team === bot.team || opp.role === 'GK') continue;
    const d = pointToSegmentDist(opp.pos, bot.pos, oppGoal);
    if (d < 2.65) {
      const toOpp = sub(opp.pos, bot.pos);
      const toGoal = sub(oppGoal, bot.pos);
      const proj = (toOpp.x * toGoal.x + toOpp.y * toGoal.y) / (segLen * segLen);
      if (proj > 0.04 && proj < 0.96) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Checks if opposing defenders have pushed up high AND a faster teammate can out-sprint them
 * onto a through-ball into the open green space behind the defensive line!
 */
function findHighLineThroughBall(
  state: MatchState,
  passer: Player,
  dir: 1 | -1,
): { runner: Player; spacePoint: Vec2 } | null {
  const oppGoalX = dir * HALF_LENGTH;
  const oppDefs = state.players.filter((p) => p.team !== passer.team && p.role !== 'GK');
  if (oppDefs.length === 0) return null;

  // Deepest opposing outfield defender (closest to opponent's goal)
  let deepestDefX = -dir * HALF_LENGTH;
  let sumDefSpeed = 0;
  for (const d of oppDefs) {
    sumDefSpeed += d.maxSpeed;
    if (d.pos.x * dir > deepestDefX * dir) {
      deepestDefX = d.pos.x;
    }
  }
  const avgDefSpeed = sumDefSpeed / oppDefs.length;
  const spaceBehind = (oppGoalX - deepestDefX) * dir;
  const style = getTeamStyle(state, passer.team);
  const counter = getPlan(state, passer.team) === 'counter_attack';

  // Direct-Wall clubs aggressively launch balls into space behind the defense (even with 9.5m gap!)
  const minSpaceBehind = counter ? 8 : style === 'direct_wall' ? 9.5 : 12.5;
  if (spaceBehind < minSpaceBehind) return null;

  let bestRunner: Player | null = null;
  let bestScore = -Infinity;
  for (const mate of state.players) {
    if (mate.team !== passer.team || mate.id === passer.id || mate.role === 'GK') continue;
    // Direct-Wall clubs send runners even with neutral pace; Short-Pass requires a clear pace edge
    const minPaceEdge = counter ? -0.65 : style === 'direct_wall' ? -0.15 : 0.35;
    if (mate.maxSpeed < avgDefSpeed + minPaceEdge) continue;
    // Runner should be near/ahead of midfield and ahead of passer, ready to burst in behind
    const forwardGain = (mate.pos.x - passer.pos.x) * dir;
    if (forwardGain < 3.5) continue;
    const distFromLine = Math.abs(mate.pos.x - deepestDefX);
    if (distFromLine > 11.0) continue;

    const score = (mate.maxSpeed - avgDefSpeed) * 8 + forwardGain * 0.4 + (mate.callForPassTimer > 0 ? 5 : 0);
    if (score > bestScore) {
      bestScore = score;
      bestRunner = mate;
    }
  }

  if (!bestRunner) return null;

  // Aim into the open pocket 8–11m behind the high line!
  const targetX = clamp(
    deepestDefX + dir * clamp(spaceBehind * 0.55, 7.5, 11.5),
    -HALF_LENGTH + 5.5,
    HALF_LENGTH - 5.5,
  );
  const targetY = clamp(bestRunner.pos.y * 0.72, -HALF_WIDTH + 4.5, HALF_WIDTH - 4.5);
  return { runner: bestRunner, spacePoint: { x: targetX, y: targetY } };
}

/**
 * Higher-tier bots use skill moves (Burst, Feint, Croqueta, Roulette, Fake Shot)
 * in realistic situations — scaling up smoothly from Lv 1 (none) to Lv 5 (elite flair).
 */
function tryBotCarrierTrick(
  state: MatchState,
  bot: Player,
  oppGoal: Vec2,
  dir: 1 | -1,
  distToGoal: number,
  nearestOpp: number,
  clearLane: boolean,
  tierProfile: OpponentTierProfile,
): boolean {
  const useDirectAttrs = bot.team === 'home' ? Boolean(state.config.homeRosterAttrs) : Boolean(state.config.awayRosterAttrs);
  const effectiveTrickChance = useDirectAttrs
    ? attrTrickChance(bot.attrs.dribbling)
    : tierProfile.trickChance;

  if (
    effectiveTrickChance <= 0 ||
    bot.trick.cooldown > 0 ||
    bot.trick.active !== 'none' ||
    bot.tackleTimer > 0 ||
    bot.recoveryTimer > 0
  ) {
    return false;
  }

  const roll = Math.abs(Math.sin(state.simTimeMs * 0.017 + bot.number * 3.13 + bot.pos.x * 0.7));
  if (roll > effectiveTrickChance) {
    return false;
  }

  const toGoal = normalize(sub(oppGoal, bot.pos));

  // 1. FAKE SHOT vs Goalkeeper (Tier 4–5): deep 1v1 inside the box when GK hasn't dived yet!
  if (tierProfile.tier >= 4 && distToGoal < 12.5 && nearestOpp > 2.2) {
    const oppGk = state.players.find((p) => p.team !== bot.team && p.role === 'GK');
    if (oppGk && oppGk.gkDiveTimer <= 0 && dist(bot.pos, oppGk.pos) < 10.5) {
      const cutY = bot.pos.y >= 0 ? -0.82 : 0.82;
      const cutDir = normalize({ x: dir * 0.55, y: cutY });
      if (executeBotTrick(state, bot, 'fake_shot', cutDir)) {
        bot.aiDecisionTimer = 0.36;
        return true;
      }
    }
  }

  // 2. KNOCK-ON BURST (Tier 2+): open lane ahead outside shooting range -> sprint away from chasers!
  if (clearLane && distToGoal > 18 && distToGoal < 29 && nearestOpp < 9.5) {
    if (executeBotTrick(state, bot, 'burst', toGoal)) {
      bot.aiDecisionTimer = 0.42;
      return true;
    }
  }

  // 3. BEAT A PRESSING DEFENDER (Tier 3+): Roulette (2+ defenders), Feint, or Croqueta!
  if (tierProfile.tier >= 3 && nearestOpp < 3.4) {
    let nearbyCount = 0;
    let closestOpp: Player | null = null;
    let closestD = Infinity;
    for (const opp of state.players) {
      if (opp.team === bot.team || opp.role === 'GK') continue;
      const d = dist(bot.pos, opp.pos);
      if (d < 4.2) nearbyCount += 1;
      if (d < closestD) {
        closestD = d;
        closestOpp = opp;
      }
    }

    if (nearbyCount >= 2 && tierProfile.tier >= 4) {
      if (executeBotTrick(state, bot, 'roulette', toGoal)) {
        bot.aiDecisionTimer = 0.45;
        return true;
      }
    }

    if (closestOpp) {
      // Sidestep away from the pressing defender (La Croqueta) or pull-back Feint forward
      const oppOffsetY = closestOpp.pos.y - bot.pos.y;
      const sidestepY = oppOffsetY >= 0 ? -1 : 1;
      const useCroqueta =
        tierProfile.tier >= 4 && Math.abs(Math.sin(state.simTimeMs * 0.029 + bot.number)) > 0.45;

      if (useCroqueta) {
        const croquetaDir = normalize({ x: dir * 0.38, y: sidestepY * 0.92 });
        if (executeBotTrick(state, bot, 'croqueta', croquetaDir)) {
          bot.aiDecisionTimer = 0.34;
          return true;
        }
      } else {
        const feintDir = normalize({ x: dir * 0.9, y: sidestepY * 0.32 });
        if (executeBotTrick(state, bot, 'feint', feintDir)) {
          bot.aiDecisionTimer = 0.44;
          return true;
        }
      }
    }
  }

  return false;
}

/**
 * Picks a smart corner target Y for a bot shot:
 * Higher-tier finishers read the goalkeeper's position/dive and bury the ball into the open corner!
 */
function chooseBotShotAimY(
  state: MatchState,
  bot: Player,
  tierProfile: OpponentTierProfile,
): number {
  const oppGk = state.players.find((p) => p.team !== bot.team && p.role === 'GK');
  const fin = bot.attrs.finishing;
  if (oppGk && (tierProfile.tier >= 3 || fin >= 10)) {
    // If GK already dived one way (e.g. after a Fake Shot), slot it into the wide-open opposite corner!
    if (oppGk.gkDiveTimer > 0 && oppGk.gkDiveDir !== 0) {
      return oppGk.gkDiveDir > 0 ? -2.75 : 2.75;
    }
    const cornerY =
      tierProfile.tier >= 5 || fin >= 17
        ? 2.85
        : tierProfile.tier === 4 || fin >= 13
          ? 2.65
          : 2.25;
    if (Math.abs(oppGk.pos.y) > 0.3) {
      return oppGk.pos.y > 0 ? -cornerY : cornerY;
    }
    // GK centered -> place it across the keeper into the far corner!
    return bot.pos.y >= 0 ? -cornerY : cornerY;
  }
  return clamp(-bot.pos.y * 0.25 + Math.sin(state.simTimeMs * 0.013) * 2.1, -2.5, 2.5);
}

function updateOutfieldCarrierAI(
  state: MatchState,
  bot: Player,
  dt: number,
  tierProfile: OpponentTierProfile,
): void {
  const dir = attackDir(bot.team, state.half);
  const oppGoal = { x: dir * HALF_LENGTH, y: 0 };
  const distToGoal = dist(bot.pos, oppGoal);
  const nearestOpp = getNearestOpponentDist(bot, state.players);
  const clearLane = hasClearLaneToGoal(bot, oppGoal, state.players);

  const userCaller = state.players.find(
    (p) => p.team === bot.team && p.isUser && p.callForPassTimer > 0,
  );
  // Leadership (1..20) determines how fast teammates react to your Call for Pass,
  // while high userSelfishness makes teammates angry & reluctant to pass to you!
  const callerLeadership = userCaller?.userAttrs ? userCaller.userAttrs.leadership : 14;
  const angryTeammates = state.userSelfishness >= 50;
  const callReactionDelay = clamp(
    0.32 - (callerLeadership / 20) * 0.3 + (angryTeammates ? 0.25 : 0),
    0.02,
    0.55,
  );
  if (userCaller && bot.aiDecisionTimer > callReactionDelay) {
    bot.aiDecisionTimer = callReactionDelay;
  }

  if (bot.aiDecisionTimer <= 0) {
    // 1. Honor explicit user pass call if lane meets Leadership trust threshold (and teammates aren't fed up!)
    const requiredClearance = clamp(
      1.75 - (callerLeadership / 20) * 0.9 + (angryTeammates ? 1.15 : 0),
      0.85,
      2.6,
    );
    const ignoresBallHog =
      angryTeammates &&
      (state.userSelfishness >= 75 ||
        Math.abs(Math.sin(state.simTimeMs * 0.017 + bot.number * 2.7)) < (state.userSelfishness - 40) / 70);

    if (userCaller && ignoresBallHog) {
      userCaller.callForPassTimer = 0;
      state.popups.push({
        text: 'PASS IT!!',
        x: bot.pos.x,
        y: bot.pos.y,
        z: 2.3,
        color: '#f97316',
        life: 0.75,
        maxLife: 0.75,
        scale: 0.9,
      });
    } else if (userCaller && isPassingLaneClear(bot, userCaller, state.players, requiredClearance)) {
      executePass(state, bot, userCaller);
      userCaller.callForPassTimer = 0;
      bot.aiDecisionTimer = 0.35;
      return;
    }

    // 1b. Skill-move tricks for higher-tier bots (Fake Shot, Burst, Roulette, Feint, Croqueta)
    if (tryBotCarrierTrick(state, bot, oppGoal, dir, distToGoal, nearestOpp, clearLane, tierProfile)) {
      return;
    }

    // 2. CLEAR LANE STRAIGHT TO GOAL (Breakaway / 2v1 with Personality!)
    if (clearLane && distToGoal < 30) {
      // Check if an attacking teammate is running alongside in a 2-on-1!
      const supportMate = state.players.find(
        (m) =>
          m.team === bot.team &&
          m.id !== bot.id &&
          m.role !== 'GK' &&
          dist(m.pos, oppGoal) < 20 &&
          (m.pos.x - bot.pos.x) * dir > -3.0 &&
          isPassingLaneClear(bot, m, state.players, 1.4),
      );

      if (supportMate && distToGoal < 20) {
        const mateBetterAngle =
          dist(supportMate.pos, oppGoal) + 1.5 < distToGoal ||
          Math.abs(supportMate.pos.y) + 2.8 < Math.abs(bot.pos.y);

        // Personality decides whether to square the 2v1 or shoot!
        const wantsToPass =
          bot.personality === 'playmaker' ||
          (bot.personality === 'balanced' && mateBetterAngle);
        if (wantsToPass) {
          executePass(state, bot, supportMate);
          bot.aiDecisionTimer = tierProfile.decisionCooldown;
          return;
        }
      }

      // If in shooting range on the clean breakaway -> SHOOT!
      // Elite finishers with nobody close drive closer (to ~13m) before slotting it into the open corner!
      const breakawayShootDist =
        tierProfile.tier >= 4 && nearestOpp > 3.8
          ? 13.5
          : tierProfile.tier >= 4
            ? 17.5
            : 15.5;
      if (distToGoal < breakawayShootDist) {
        const aimY = chooseBotShotAimY(state, bot, tierProfile);
        const shotDir = normalize(sub({ x: oppGoal.x, y: aimY }, bot.pos));
        const shotPower = clamp(0.62 + tierProfile.tier * 0.075, 0.62, 0.96);
        executeChargedShot(state, bot, shotDir, 0.5, 0.5, 0.28, shotPower);
        bot.aiDecisionTimer = tierProfile.decisionCooldown + 0.15;
        return;
      }

      // Clean lane ahead -> sprint directly at goal, do NOT pass sideways/backwards!
      const sprintToGoal = normalize(sub(oppGoal, bot.pos));
      movePlayerTowardVelocity(bot, scale(sprintToGoal, bot.maxSpeed), dt, true);
      return;
    }

    // 3. FAST TEAM EXPLOITING HIGH DEFENSIVE LINE -> Through-ball into open space behind defenders!
    const throughBall = findHighLineThroughBall(state, bot, dir);
    if (throughBall && distToGoal > 18) {
      executeThroughBall(state, bot, throughBall.runner, throughBall.spacePoint);
      bot.aiDecisionTimer = tierProfile.decisionCooldown + 0.12;
      return;
    }

    // 4. Standard shooting inside scoring range
    const shootRange = tierProfile.tier >= 4 ? 18.5 : 16.5;
    if (distToGoal < shootRange && (bot.pos.x * dir > 16 || nearestOpp < 3.2)) {
      const aimY = chooseBotShotAimY(state, bot, tierProfile);
      const shotDir = normalize(sub({ x: oppGoal.x, y: aimY }, bot.pos));
      const shotPower = clamp(0.58 + tierProfile.tier * 0.075, 0.58, 0.94);
      executeChargedShot(state, bot, shotDir, 0.5, 0.5, 0.28, shotPower);
      bot.aiDecisionTimer = tierProfile.decisionCooldown + 0.15;
      return;
    }

    // 5. Standard pass under pressure or forward progression — shaped by club style (Short Pass vs Direct Wall)!
    const style = getTeamStyle(state, bot.team);
    const plan = getPlan(state, bot.team);
    const rawDecisionCd =
      bot.team === 'home' && state.config.homeRosterAttrs
        ? attrDecisionCooldown(bot.attrs.vision, bot.attrs.composure)
        : bot.team === 'away' && state.config.awayRosterAttrs
          ? attrDecisionCooldown(bot.attrs.vision, bot.attrs.composure)
          : tierProfile.decisionCooldown;
    const decisionCd = style === 'short_pass' ? rawDecisionCd * 0.84 : rawDecisionCd;

    // Direct-Wall clubs use angled board bank-passes along the side walls to bypass blockers!
    if (
      (plan === 'wall_play' || (!plan && style === 'direct_wall')) &&
      nearestOpp < (plan === 'wall_play' ? 7 : 4.5) &&
      Math.abs(bot.pos.y) > (plan === 'wall_play' ? 7.5 : 9.5) &&
      bot.pos.x * dir > -14 &&
      bot.pos.x * dir < 18
    ) {
      const runnerAhead = state.players.find(
        (m) =>
          m.team === bot.team &&
          m.id !== bot.id &&
          m.role !== 'GK' &&
          (m.pos.x - bot.pos.x) * dir > 5.0 &&
          Math.sign(m.pos.y) === Math.sign(bot.pos.y),
      );
      if (runnerAhead) {
        const side = Math.sign(bot.pos.y);
        const wallY = side * (HALF_WIDTH - state.ball.radius);
        const distanceOut = Math.abs(wallY - bot.pos.y);
        const distanceBack = Math.abs(wallY - runnerAhead.pos.y);
        const fraction = distanceOut / Math.max(0.1, distanceOut + distanceBack / WALL_RESTITUTION);
        const bankPoint = { x: bot.pos.x + (runnerAhead.pos.x + dir - bot.pos.x) * fraction, y: wallY + side * 0.12 };
        executeThroughBall(state, bot, runnerAhead, bankPoint, 'wall_pass');
        bot.aiDecisionTimer = decisionCd + 0.12;
        return;
      }
    }

    const passOption = chooseBestPassTarget(state, bot, tierProfile);
    if (passOption) {
      const mateSpace = getNearestOpponentDist(passOption, state.players);
      const forwardGain = (passOption.pos.x - bot.pos.x) * dir;
      const pressThreshold =
        style === 'short_pass' ? 5.8 : tierProfile.tier >= 4 || bot.attrs.vision >= 13 ? 5.2 : 4.2;
      const progressThreshold =
        plan === 'counter_attack' ? 1.8 : style === 'short_pass' ? 2.6 : tierProfile.tier >= 4 || bot.attrs.vision >= 13 ? 4.2 : 6.0;
      const wideOpenTrigger =
        (style === 'short_pass' || tierProfile.tier >= 4 || bot.attrs.vision >= 13) &&
        mateSpace > 4.6 &&
        forwardGain > 1.2;

      if (nearestOpp < pressThreshold || forwardGain > progressThreshold || wideOpenTrigger) {
        executePass(state, bot, passOption);
        bot.aiDecisionTimer = decisionCd;
        return;
      }
    } else if (nearestOpp < 4.6 && (bot.attrs.composure <= 8 || tierProfile.tier <= 2)) {
      // ONLY when an opponent actually closes in & pressures them:
      // Low-composure players sometimes panic-clear / hoof forward (not every time — when open, they dribble/pass!).
      const pressureFactor = clamp((4.6 - nearestOpp) / 3.4, 0.25, 1.0);
      const lowCompFactor = clamp((10 - bot.attrs.composure) / 9, 0.25, 1.0);
      const panicChance = clamp(0.25 + pressureFactor * lowCompFactor * 0.65, 0.2, 0.85);
      const panicRoll = Math.abs(Math.sin(state.simTimeMs * 0.031 + bot.number * 5.7 + bot.pos.x * 0.4));

      if (panicRoll < panicChance) {
        const wildSpread = Math.sin(state.simTimeMs * 0.023 + bot.number * 2.1) * 5.5;
        const kickDir = normalize(sub({ x: oppGoal.x, y: clamp(wildSpread, -8, 8) }, bot.pos));
        const power = clamp(0.68 + (1 - lowCompFactor) * 0.12, 0.65, 0.8);
        executeChargedShot(state, bot, kickDir, 0.25, 0.5, 0.24, power);
        bot.aiDecisionTimer = decisionCd + 0.18;
        return;
      } else {
        // Occasionally fumbles a heavy touch under pressure instead of always booting it away
        bot.touchSettleTimer = Math.max(bot.touchSettleTimer, 0.18);
      }
    }

    bot.aiDecisionTimer = decisionCd * 0.55;
  }

  // If on a clear breakaway while waiting a beat, sprint directly toward goal!
  if (clearLane && distToGoal < 28) {
    const sprintToGoal = normalize(sub(oppGoal, bot.pos));
    movePlayerTowardVelocity(bot, scale(sprintToGoal, bot.maxSpeed), dt, true);
    return;
  }

  let driveDir = normalize(sub({ x: oppGoal.x * 0.88, y: clamp(bot.pos.y * 0.7, -11, 11) }, bot.pos));
  if (tierProfile.tier >= 4) {
    // Higher tiers actively drive into open space instead of running into traffic!
    driveDir = chooseOpenDribbleDir(state, bot, driveDir);
  } else {
    for (const opp of state.players) {
      if (opp.team === bot.team) continue;
      const away = sub(bot.pos, opp.pos);
      const d = length(away);
      if (d < 4.2 && d > 0.1) {
        const repel = scale(normalize(away), (4.2 - d) / 4.2);
        driveDir = normalize({ x: driveDir.x + repel.x * 0.72, y: driveDir.y + repel.y * 0.72 });
      }
    }
  }

  const dribblePace = clamp(0.82 + tierProfile.tier * 0.03, 0.82, 0.97);
  movePlayerTowardVelocity(bot, scale(driveDir, bot.maxSpeed * dribblePace), dt, true);
}

function tryBotBoxAerialContest(state: MatchState, bot: Player): boolean {
  if (state.ball.guaranteedGoalShot) return false;
  const ball = state.ball;
  if (ball.ownerId !== null) return false;
  if (Math.abs(bot.pos.x) < 23) return false;
  if (bot.aerialTimer > 0 || bot.recoveryTimer > 0 || bot.aiDecisionTimer > 0) return false;
  if (ball.pickupCooldown > 0 && ball.lastTouchId === bot.id) return false;
  if (ball.z < 0.85 || ball.z > 2.35) return false;
  if (dist(bot.pos, ball.pos) > 2.1) return false;

  const dir = attackDir(bot.team, state.half);
  const inAttackBox = bot.pos.x * dir > 23;

  bot.aerialMove = 'jump_header';
  bot.aerialDuration = 0.42;
  bot.aerialTimer = bot.aerialDuration;
  bot.kickAnimTimer = 0.28;
  bot.aiDecisionTimer = 0.5;

  const targetPoint = inAttackBox
    ? { x: dir * HALF_LENGTH, y: clamp(-bot.pos.y * 0.3, -2.4, 2.4) }
    : { x: bot.pos.x + dir * 16, y: bot.pos.y >= 0 ? 12 : -12 };
  const strikeDir = normalize(sub(targetPoint, bot.pos));
  bot.facing = strikeDir;

  ball.lastTouchId = bot.id;
  ball.lastTouchTeam = bot.team;
  ball.pickupCooldown = 0.28;
  ball.passTargetId = null;
  ball.isPowerShot = inAttackBox;
  ball.vel = scale(strikeDir, inAttackBox ? 26.5 : 19.5);
  ball.vz = inAttackBox ? -0.9 : 2.2;

  state.events.push({
    type: 'aerial_header',
    actorId: bot.id,
    team: bot.team,
    quality: 'good',
    time: state.simTimeMs,
  });
  return true;
}

function engageBallCarrier(
  state: MatchState,
  bot: Player,
  carrier: Player,
  dt: number,
  tierProfile: OpponentTierProfile,
  flankY = 0,
): void {
  const ball = state.ball;
  const isHomeDefending = bot.team === 'home';

  const targetPoint = {
    x: ball.pos.x + carrier.vel.x * 0.14,
    y: ball.pos.y + carrier.vel.y * 0.14 + flankY,
  };
  const toTarget = sub(targetPoint, bot.pos);
  const dBall = dist(bot.pos, ball.pos);

  const tackleRange = isHomeDefending ? 2.55 : tierProfile.tier >= 4 ? 2.45 : 2.15;
  if (
    dBall < tackleRange &&
    bot.tackleCooldown <= 0 &&
    bot.recoveryTimer <= 0 &&
    bot.tackleTimer <= 0 &&
    bot.aiDecisionTimer <= 0
  ) {
    const toBallDir = normalize(sub(ball.pos, bot.pos));
    const carrierToBot = normalize(sub(bot.pos, carrier.pos));
    const isFromBehind = dot(carrier.facing, carrierToBot) < -0.5;
    if (!isFromBehind || dBall < 1.65) {
      bot.tackleTimer = TACKLE_DURATION;
      bot.tackleCooldown =
        TACKLE_COOLDOWN + (isHomeDefending ? 0.2 : tierProfile.tackleExtraCooldown);
      bot.tackleDir = toBallDir;
      bot.facing = toBallDir;
      bot.aiDecisionTimer = isHomeDefending ? 0.32 : tierProfile.decisionCooldown;
      return;
    }
  }

  const pressSpeedFactor = isHomeDefending ? 1.0 : tierProfile.pressSpeedFactor;
  const desired =
    length(toTarget) > 0.1
      ? scale(normalize(toTarget), bot.maxSpeed * pressSpeedFactor)
      : { x: 0, y: 0 };
  movePlayerTowardVelocity(bot, desired, dt, false);
}

function updateOutfieldOffBallAI(
  state: MatchState,
  bot: Player,
  dt: number,
  activePossessionTeam: TeamSide | null,
  tierProfile: OpponentTierProfile,
  role: {
    isPrimaryPresser: boolean;
    isSecondaryPresser: boolean;
    isLooseChaser: boolean;
    assignedMark: Player | null;
  },
): void {
  const ball = state.ball;
  const dir = attackDir(bot.team, state.half);
  const ownGoalX = -dir * HALF_LENGTH;
  const ballOwner = ball.ownerId
    ? state.players.find((p) => p.id === ball.ownerId) ?? null
    : null;

  if (tryBotBoxAerialContest(state, bot)) {
    return;
  }

  // 1. Loose ball: targeted pass receiver OR closest chaser runs to claim the ball
  if (ballOwner === null && (ball.passTargetId === bot.id || role.isLooseChaser)) {
    const lookahead = ball.z > 0.5 ? 0.26 : 0.15;
    const interceptPoint = {
      x: clamp(ball.pos.x + ball.vel.x * lookahead, -HALF_LENGTH + 1.2, HALF_LENGTH - 1.2),
      y: clamp(ball.pos.y + ball.vel.y * lookahead, -HALF_WIDTH + 1.2, HALF_WIDTH - 1.2),
    };
    const toBall = sub(interceptPoint, bot.pos);
    movePlayerTowardVelocity(bot, scale(normalize(toBall), bot.maxSpeed), dt, false);
    return;
  }

  const isDefending = activePossessionTeam !== null && activePossessionTeam !== bot.team;
  const plan = getPlan(state, bot.team);
  const deepBlock = plan === 'counter_attack';
  const highPress = plan === 'high_press';

  // 2. DEFENDING
  if (isDefending) {
    if (ballOwner && ballOwner.team !== bot.team) {
      const distToCarrier = dist(bot.pos, ballOwner.pos);
      const botIsGoalSide = (ownGoalX - bot.pos.x) * (-dir) < (ownGoalX - ballOwner.pos.x) * (-dir) + 1.2;

      if (role.isPrimaryPresser && (!deepBlock || ballOwner.pos.x * (-dir) > 5 || distToCarrier < 4)) {
        engageBallCarrier(state, bot, ballOwner, dt, tierProfile);
        return;
      }

      const personalZone = bot.team === 'home' ? 5.2
        : tierProfile.personalZoneDist * (highPress ? 1.2 : deepBlock ? 0.76 : 1);
      if (botIsGoalSide && distToCarrier < personalZone) {
        engageBallCarrier(state, bot, ballOwner, dt, tierProfile);
        return;
      }

      // Higher tiers (Lv 4 & Lv 5) apply smart secondary double-team press in their defensive half!
      if (
        bot.team === 'away' &&
        (highPress || (tierProfile.enableDoubleTeam && !deepBlock)) &&
        role.isSecondaryPresser &&
        (ballOwner.pos.x * (-dir) > 0 || distToCarrier < (highPress ? 14 : 10.5))
      ) {
        const flankY = bot.pos.y >= ballOwner.pos.y ? 1.15 : -1.15;
        engageBallCarrier(state, bot, ballOwner, dt, tierProfile, flankY);
        return;
      }
    }

    if (role.assignedMark) {
      const mark = role.assignedMark;
      const markToBall = normalize(sub(ball.pos, mark.pos));
      const markToGoal = normalize(sub({ x: ownGoalX, y: 0 }, mark.pos));
      const offsetDir = normalize({
        x: markToBall.x * 0.55 + markToGoal.x * 0.45,
        y: markToBall.y * 0.55 + markToGoal.y * 0.45,
      });
      const markInBox =
        (ownGoalX - mark.pos.x) * (-dir) < 15.5 && Math.abs(mark.pos.y) < 10.5;
      // Good defenders lock tightly onto box threats; weak defenders still close in (just a bit looser/later!)
      const cushion =
        bot.team === 'home'
          ? markInBox
            ? 1.15
            : 1.35
          : markInBox
            ? tierProfile.tier >= 4
              ? 1.0
              : tierProfile.tier === 3
                ? 1.25
                : tierProfile.tier === 2
                  ? 1.75
                  : 2.2
            : tierProfile.markCushion;
      const markSpot = {
        x: clamp(mark.pos.x + offsetDir.x * cushion, -HALF_LENGTH + 2.4, HALF_LENGTH - 2.4),
        y: clamp(mark.pos.y + offsetDir.y * cushion, -HALF_WIDTH + 1.8, HALF_WIDTH - 1.8),
      };
      const toMark = sub(markSpot, bot.pos);
      const dMark = length(toMark);
      // Urgent sprint if mark is inside the penalty box (good defenders sprint hard, weak ones jog/react a bit slower!)
      const urgentMark = (markInBox || dist(mark.pos, { x: ownGoalX, y: 0 }) < 18) && bot.stamina > 12;
      const cruiseMult = urgentMark
        ? bot.team === 'home'
          ? 0.92
          : markInBox && tierProfile.tier >= 3
            ? Math.min(1.0, tierProfile.pressSpeedFactor + 0.08)
            : markInBox && tierProfile.tier <= 2
              ? 0.72
              : Math.min(0.88, tierProfile.pressSpeedFactor)
        : 0.63;
      const spd = dMark > 1.2 ? bot.maxSpeed * cruiseMult : dMark * 3.4;
      movePlayerTowardVelocity(
        bot,
        dMark > 0.2 ? scale(normalize(toMark), Math.min(bot.maxSpeed, spd)) : { x: 0, y: 0 },
        dt,
        false,
      );
      if (dMark <= 0.7) {
        const toBall = sub(ball.pos, bot.pos);
        if (length(toBall) > 0.2) bot.facing = normalize(toBall);
      }
      return;
    }

    // Zonal shape: Tier 1 & 2 opponents drift loosely back leaving big gaps (like beginner AI!),
    // while Tier 3–5 hold a structured defensive line outside the box!
    const isLooseBeginner = bot.team === 'away' && tierProfile.looseBackpedal;
    const baseLineX =
      bot.role === 'LD' || bot.role === 'RD'
        ? -dir * (isLooseBeginner ? 24.5 : 19.0)
        : bot.role === 'CM'
          ? -dir * (isLooseBeginner ? 14.0 : 9.5)
          : dir * 2.0;
    const shiftedX = baseLineX + ball.pos.x * (isLooseBeginner ? 0.36 : 0.26)
      + dir * (highPress ? 5.2 : deepBlock ? -6.5 : 0);
    const maxLine = isLooseBeginner || deepBlock ? 30.0 : 25.0;
    const targetX =
      dir === 1
        ? clamp(shiftedX, -maxLine, 14)
        : clamp(shiftedX, -14, maxLine);
    const widthFactor = deepBlock ? 0.46 : isLooseBeginner ? 0.95 : 0.58;
    const targetY = clamp(
      bot.homeAnchor.y * dir * widthFactor + ball.pos.y * (isLooseBeginner ? 0.16 : 0.3),
      -HALF_WIDTH + 3,
      HALF_WIDTH - 3,
    );

    const toSpot = sub({ x: targetX, y: targetY }, bot.pos);
    const dSpot = length(toSpot);
    // Zonal shape positioning cruises at 0.62x maxSpeed so bots conserve stamina instead of draining dry!
    const spd = dSpot > 2.5 ? bot.maxSpeed * 0.62 : dSpot * 2.4;
    movePlayerTowardVelocity(
      bot,
      dSpot > 0.3 ? scale(normalize(toSpot), Math.min(bot.maxSpeed, spd)) : { x: 0, y: 0 },
      dt,
      false,
    );
    if (dSpot <= 0.7) {
      const toBall = sub(ball.pos, bot.pos);
      if (length(toBall) > 0.2) bot.facing = normalize(toBall);
    }
    return;
  }

  // 3. ATTACKING SUPPORT + REST-DEFENSE DISCIPLINE FOR DEFENDERS (never leave a box camper alone!)
  if ((bot.role === 'LD' || bot.role === 'RD') && role.assignedMark) {
    const mark = role.assignedMark;
    const rawGuardX = mark.pos.x - dir * 1.8;
    const guardX =
      dir === 1 ? clamp(Math.min(rawGuardX, 2.0), -26, 2.0) : clamp(Math.max(rawGuardX, -2.0), -2.0, 26);
    const guardSpot = {
      x: guardX,
      y: clamp(mark.pos.y * 0.85, -HALF_WIDTH + 3, HALF_WIDTH - 3),
    };
    const toGuard = sub(guardSpot, bot.pos);
    const dGuard = length(toGuard);
    movePlayerTowardVelocity(
      bot,
      dGuard > 0.35 ? scale(normalize(toGuard), Math.min(bot.maxSpeed * 0.63, dGuard * 2.8)) : { x: 0, y: 0 },
      dt,
      false,
    );
    return;
  }

  const teamStyle = getTeamStyle(state, bot.team);
  const styleDepthShift = deepBlock ? 9.8 : teamStyle === 'direct_wall' ? 8.2 : 4.2;
  let targetX = clamp(
    bot.homeAnchor.x * dir + ball.pos.x * 0.44 + dir * styleDepthShift,
    -HALF_LENGTH + 9.0,
    HALF_LENGTH - 8.5,
  );
  if (bot.role === 'LD' || bot.role === 'RD') {
    targetX = dir === 1 ? Math.min(targetX, 3.5) : Math.max(targetX, -3.5);
  }
  const widthStretch = teamStyle === 'direct_wall' ? 1.14 : 0.92;
  let targetY = clamp(
    bot.homeAnchor.y * dir * widthStretch + ball.pos.y * (teamStyle === 'short_pass' ? 0.34 : 0.2),
    -HALF_WIDTH + 2.6,
    HALF_WIDTH - 2.6,
  );

  if (tierProfile.tier <= 2) {
    // Lower tiers (Lv 1–2) have weaker off-ball instincts: ball-watch & drift slightly toward the ball
    // instead of darting into open pockets!
    const pullFactor = tierProfile.tier === 1 ? 0.34 : 0.2;
    targetX = clamp(targetX + (ball.pos.x - targetX) * pullFactor, -HALF_LENGTH + 7, HALF_LENGTH - 7);
    targetY = clamp(targetY + (ball.pos.y - targetY) * pullFactor, -HALF_WIDTH + 3, HALF_WIDTH - 3);
  } else if (tierProfile.tier >= 4 && ballOwner && ballOwner.team === bot.team) {
    // Higher tiers (Lv 4–5) actively scan nearby pockets to find open space + a clear passing lane!
    const offsets: Vec2[] = [
      { x: 0, y: 0 },
      { x: dir * 5.5, y: 0 },
      { x: dir * 3.5, y: -6.0 },
      { x: dir * 3.5, y: 6.0 },
      { x: -dir * 2.0, y: bot.pos.y >= ballOwner.pos.y ? 5.5 : -5.5 },
    ];
    let bestPocket: Vec2 = { x: targetX, y: targetY };
    let bestScore = -Infinity;
    for (const off of offsets) {
      const cx = clamp(targetX + off.x, -HALF_LENGTH + 5.5, HALF_LENGTH - 5.5);
      const cy = clamp(targetY + off.y, -HALF_WIDTH + 2.6, HALF_WIDTH - 2.6);
      if ((bot.role === 'LD' || bot.role === 'RD') && cx * dir > 4.5) continue;

      let minOpp = 14;
      for (const opp of state.players) {
        if (opp.team === bot.team || opp.role === 'GK') continue;
        const d = dist({ x: cx, y: cy }, opp.pos);
        if (d < minOpp) minOpp = d;
      }
      const dCarrier = dist({ x: cx, y: cy }, ballOwner.pos);
      const spacingBonus = dCarrier >= 7.5 && dCarrier <= 21 ? 2.5 : -2.5;
      // Check if passing lane from ballOwner to this pocket is open
      let laneClear = true;
      for (const opp of state.players) {
        if (opp.team === bot.team || opp.role === 'GK') continue;
        if (pointToSegmentDist(opp.pos, ballOwner.pos, { x: cx, y: cy }) < 1.8) {
          laneClear = false;
          break;
        }
      }
      const forwardBonus = (cx - ballOwner.pos.x) * dir * 0.22;
      const score = minOpp * 1.45 + spacingBonus + (laneClear ? 4.5 : -3.5) + forwardBonus;
      if (score > bestScore) {
        bestScore = score;
        bestPocket = { x: cx, y: cy };
      }
    }
    targetX = bestPocket.x;
    targetY = bestPocket.y;
  } else if (ballOwner && ballOwner.team === bot.team) {
    const dCarrier = dist(bot.pos, ballOwner.pos);
    if (dCarrier < 7.5) {
      const away = normalize(sub(bot.pos, ballOwner.pos));
      targetX = clamp(targetX + away.x * 4.5, -HALF_LENGTH + 4, HALF_LENGTH - 4);
      targetY = clamp(targetY + away.y * 4.5, -HALF_WIDTH + 2.8, HALF_WIDTH - 2.8);
    }
  }

  const toSpot = sub({ x: targetX, y: targetY }, bot.pos);
  const dSpot = length(toSpot);
  // Off-ball attacking support conserves stamina (~0.62-0.65x) unless sprinting into a prime box run with fresh legs!
  const primeAttackRun =
    bot.stamina > 35 &&
    (bot.role === 'ST' || bot.role === 'W') &&
    ball.pos.x * dir > 6 &&
    dSpot > 5.0;
  const offBallRate = primeAttackRun
    ? tierProfile.tier >= 4
      ? 0.9
      : 0.82
    : 0.63;
  const speed = dSpot > 3.2 ? bot.maxSpeed * offBallRate : dSpot * 2.4;
  const desired = dSpot > 0.35 ? scale(normalize(toSpot), Math.min(bot.maxSpeed, speed)) : { x: 0, y: 0 };

  movePlayerTowardVelocity(bot, desired, dt, false);

  if (dSpot <= 0.6) {
    const toBall = sub(ball.pos, bot.pos);
    if (length(toBall) > 0.2) {
      bot.facing = normalize(toBall);
    }
  }
}

function pickDefensivePressers(
  players: Player[],
  team: TeamSide,
  half: 1 | 2,
  ballPos: Vec2,
  preferGoalSide: boolean,
): { primaryId: string | null; secondaryId: string | null } {
  const dir = attackDir(team, half);
  let primaryId: string | null = null;
  let primaryScore = Infinity;

  for (const p of players) {
    if (p.team !== team || p.role === 'GK' || p.isUser) continue;
    const d = dist(p.pos, ballPos);
    const isGoalSide = (p.pos.x - ballPos.x) * (-dir) > -1.2;
    const isDefOrMid = p.role === 'LD' || p.role === 'RD' || p.role === 'CM';
    const score =
      d -
      (preferGoalSide && isGoalSide ? 7.5 : 0) -
      (preferGoalSide && isDefOrMid ? 2.2 : 0) +
      (p.recoveryTimer > 0 ? 5.0 : 0);
    if (score < primaryScore) {
      primaryScore = score;
      primaryId = p.id;
    }
  }

  let secondaryId: string | null = null;
  let secondaryScore = Infinity;
  for (const p of players) {
    if (p.team !== team || p.role === 'GK' || p.isUser || p.id === primaryId) continue;
    const d = dist(p.pos, ballPos);
    const isGoalSide = (p.pos.x - ballPos.x) * (-dir) > -2.0;
    const score = d - (isGoalSide ? 3.5 : 0) + (p.recoveryTimer > 0 ? 5.0 : 0);
    if (score < secondaryScore) {
      secondaryScore = score;
      secondaryId = p.id;
    }
  }

  return { primaryId, secondaryId };
}

function findClosestOutfieldBot(
  players: Player[],
  team: TeamSide,
  point: Vec2,
  excludeIds: Array<string | null> = [],
  preferDefenders = false,
): string | null {
  let bestId: string | null = null;
  let bestScore = Infinity;
  for (const p of players) {
    if (p.team !== team || p.role === 'GK' || p.isUser || excludeIds.includes(p.id)) continue;
    const d = dist(p.pos, point);
    const roleBonus = preferDefenders && (p.role === 'LD' || p.role === 'RD') ? -6.0 : 0;
    const score = d + roleBonus;
    if (score < bestScore) {
      bestScore = score;
      bestId = p.id;
    }
  }
  return bestId;
}

export function updateAllBotAI(state: MatchState, dt: number): void {
  const ball = state.ball;
  const homeTierProfile = getOpponentTierProfile(state.config.homeTier);
  const awayTierProfile = awayDifficultyProfile(state.config.opponentTier, state.config.difficulty);
  const plan = getPlan(state, 'away');
  const ballOwner = ball.ownerId
    ? state.players.find((p) => p.id === ball.ownerId) ?? null
    : null;
  const activePossessionTeam: TeamSide | null = ballOwner ? ballOwner.team : ball.lastTouchTeam;

  const homeDir = attackDir('home', state.half);
  const homePress = pickDefensivePressers(
    state.players,
    'home',
    state.half,
    ball.pos,
    homeTierProfile.tier >= 2,
  );
  const awayPress = pickDefensivePressers(
    state.players,
    'away',
    state.half,
    ball.pos,
    plan === 'high_press' || awayTierProfile.tier >= 2,
  );

  const homeChaser = findClosestOutfieldBot(state.players, 'home', ball.pos);
  const awayChaser = findClosestOutfieldBot(state.players, 'away', ball.pos);

  // 1. HOME defenders track dangerous AWAY forwards in or near our half
  const homeMarks = new Map<string, Player>();
  const dangerousAwayForwards = state.players
    .filter((p) => p.team === 'away' && p.role !== 'GK' && p.id !== ballOwner?.id && p.pos.x * homeDir < 8)
    .sort((a, b) => a.pos.x * homeDir - b.pos.x * homeDir);

  const usedHomeDefs: Array<string | null> =
    activePossessionTeam === 'away' ? [homePress.primaryId] : [];
  for (const att of dangerousAwayForwards) {
    const markerId = findClosestOutfieldBot(state.players, 'home', att.pos, usedHomeDefs, true);
    if (markerId) {
      homeMarks.set(markerId, att);
      usedHomeDefs.push(markerId);
    }
  }

  // 2. AWAY defenders mark HOME attackers:
  //    - Tier 2–5 mark all dangerous attackers in their half.
  //    - Even Tier 1 (weak) defenders MUST track any attacker camping in or around their penalty box
  //      (arriving slightly later/looser, and immediately closing down if they receive the ball!).
  const awayMarks = new Map<string, Player>();
  const dangerousHomeAttackers = state.players
    .filter((p) => {
      if (p.team !== 'home' || p.role === 'GK' || p.id === ballOwner?.id) return false;
      const inAwayBox = p.pos.x * homeDir > 13.5 && Math.abs(p.pos.y) < 10.5;
      if (inAwayBox) return true; // NEVER leave a striker completely unmarked in the middle of the box!
      return activePossessionTeam === 'home' && (awayTierProfile.tier >= 2 || plan === 'high_press') &&
        p.pos.x * homeDir > (plan === 'counter_attack' ? 8 : plan === 'high_press' ? -9 : -4);
    })
    .sort((a, b) => {
      const aInBox = a.pos.x * homeDir > 13.5 && Math.abs(a.pos.y) < 10.5 ? 200 : 0;
      const bInBox = b.pos.x * homeDir > 13.5 && Math.abs(b.pos.y) < 10.5 ? 200 : 0;
      return (bInBox + (b.isUser ? 100 : b.pos.x * homeDir)) - (aInBox + (a.isUser ? 100 : a.pos.x * homeDir));
    });

  if (dangerousHomeAttackers.length > 0) {
    const usedAwayDefs: Array<string | null> = plan === 'high_press' || (awayTierProfile.enableDoubleTeam && plan !== 'counter_attack')
      ? [awayPress.primaryId, awayPress.secondaryId]
      : [awayPress.primaryId];
    for (const att of dangerousHomeAttackers) {
      const markerId = findClosestOutfieldBot(state.players, 'away', att.pos, usedAwayDefs, true);
      if (markerId) {
        awayMarks.set(markerId, att);
        usedAwayDefs.push(markerId);
      }
    }
  }

  for (const p of state.players) {
    if (p.isUser) continue;

    if (p.trick.cooldown > 0) {
      p.trick.cooldown = Math.max(0, p.trick.cooldown - dt);
    }
    if (p.trick.timer > 0) {
      p.trick.timer = Math.max(0, p.trick.timer - dt);
      if (p.trick.timer <= 0) {
        p.trick.active = 'none';
      }
    }

    if (p.tackleTimer > 0) {
      const lungeSpd = p.role === 'GK' ? 13.8 : 12.6;
      p.pos.x += p.tackleDir.x * lungeSpd * dt;
      p.pos.y += p.tackleDir.y * lungeSpd * dt;
      continue;
    }

    if (applyActiveTrickMovement(p, dt)) {
      continue;
    }

    const teamProfile = p.team === 'home' ? homeTierProfile : awayTierProfile;

    if (p.role === 'GK') {
      updateGoalkeeperAI(state, p, dt, teamProfile);
      continue;
    }

    if (ball.ownerId === p.id) {
      updateOutfieldCarrierAI(state, p, dt, teamProfile);
    } else {
      const press = p.team === 'home' ? homePress : awayPress;
      const chaser = p.team === 'home' ? homeChaser : awayChaser;
      const markMap = p.team === 'home' ? homeMarks : awayMarks;
      updateOutfieldOffBallAI(state, p, dt, activePossessionTeam, teamProfile, {
        isPrimaryPresser: p.id === press.primaryId,
        isSecondaryPresser: p.id === press.secondaryId,
        isLooseChaser: p.id === chaser,
        assignedMark: markMap.get(p.id) ?? null,
      });
    }
  }
}
