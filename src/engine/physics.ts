import { attrAccelMult, attrGkSkill } from './attributes';
import {
  BALL_AIR_DRAG,
  BALL_GROUND_DRAG,
  CORNER_RADIUS,
  DRIBBLE_SPEED_FACTOR,
  getOpponentTierProfile,
  getTeamAttackDir,
  GOAL_HEIGHT,
  GRAVITY,
  GROUND_BOUNCE_RESTITUTION,
  HALF_GOAL_WIDTH,
  HALF_LENGTH,
  HALF_WIDTH,
  INPUT_DEADZONE,
  PLAYER_ACCEL,
  PLAYER_FRICTION,
  TACKLE_MISS_RECOVERY,
  TACKLE_REACH,
  TACKLE_SPEED,
  WALL_RESTITUTION,
} from './constants';
import { add, clamp, dist, dot, length, normalize, rotate, scale, sub } from './math';
import { Ball, MatchState, Player, TeamSide, Vec2 } from './types';

export function movePlayerTowardVelocity(
  player: Player,
  desiredVel: Vec2,
  dt: number,
  hasBall: boolean,
  inputFacing?: Vec2,
): void {
  // Full speed even in the red zone (>0%); ONLY when stamina hits 0% does speed drop by HALF (0.50x)!
  const fatigueScale = player.stamina <= 0.01 ? 0.5 : 1.0;
  const dribbleFactor = player.userAttrs
    ? 0.83 + (player.userAttrs.dribbling / 20) * 0.15
    : DRIBBLE_SPEED_FACTOR;
  const speedScale =
    (player.recoveryTimer > 0
      ? 0.35
      : player.touchSettleTimer > 0
        ? 0.75
        : hasBall
          ? dribbleFactor
          : 1.0) * fatigueScale;

  const cap = player.maxSpeed * speedScale;
  const desiredLen = length(desiredVel);
  const targetVel = desiredLen > cap ? scale(normalize(desiredVel), cap) : desiredVel;

  const dv = sub(targetVel, player.vel);
  const dvLen = length(dv);
  const accelMult = player.attrs ? attrAccelMult(player.attrs.acceleration) : 1.0;
  const maxDelta = (desiredLen > 0.1 ? PLAYER_ACCEL * accelMult : PLAYER_FRICTION) * dt;

  if (dvLen <= maxDelta) {
    player.vel = targetVel;
  } else {
    player.vel = add(player.vel, scale(dv, maxDelta / dvLen));
  }

  player.pos.x += player.vel.x * dt;
  player.pos.y += player.vel.y * dt;

  const actualSpeed = length(player.vel);
  player.distanceRunM += actualSpeed * dt;

  // Stamina drain (governed by Stamina stat) vs Recharge (governed by Recovery stat!)
  // Cumulative match distance makes stamina drain faster and recover slower as legs get heavy!
  if (player.role !== 'GK') {
    const speedFrac = actualSpeed / Math.max(0.1, player.maxSpeed);
    const desiredFrac = desiredLen / Math.max(0.1, player.maxSpeed);
    const staStat = player.userAttrs ? player.userAttrs.stamina : player.attrs.offTheBall;
    const recStat = player.userAttrs ? player.userAttrs.recovery : player.attrs.composure;
    const matchFatigue = clamp(player.distanceRunM / 420, 0, 1);
    const drainFatigueMult = 1 + matchFatigue * 0.55; // up to +55% faster drain late in match
    const recFatigueMult = 1 - matchFatigue * 0.42; // up to -42% slower recharge late in match

    if (speedFrac > 0.72 || (player.stamina <= 0.01 && desiredFrac > 0.72)) {
      const drain = (9.4 - (staStat / 20) * 6.0) * drainFatigueMult * dt;
      player.stamina = Math.max(0, player.stamina - drain);
    } else if (speedFrac < 0.45 && desiredFrac < 0.45) {
      const rec = (6.5 + (recStat / 20) * 16.5) * recFatigueMult * dt;
      player.stamina = Math.min(100, player.stamina + rec);
    } else if (speedFrac <= 0.66 && desiredFrac <= 0.66) {
      // Light jog / energy-saving cruise slowly recovers stamina!
      const lightRec = (3.2 + (recStat / 20) * 7.0) * recFatigueMult * dt;
      player.stamina = Math.min(100, player.stamina + lightRec);
    }
  }
  if (actualSpeed > 0.45) player.stridePhase += actualSpeed * dt * 2.15;
  if (inputFacing) {
    player.facing = turnTowardInput(player.facing, inputFacing, dt);
  } else if (actualSpeed > 0.45) {
    const dir = normalize(player.vel);
    const turnRate = player.isUser ? 19 : 15;
    player.facing = normalize({
      x: player.facing.x + (dir.x - player.facing.x) * Math.min(1, dt * turnRate),
      y: player.facing.y + (dir.y - player.facing.y) * Math.min(1, dt * turnRate),
    });
  }
}

function turnTowardInput(facing: Vec2, inputFacing: Vec2, dt: number): Vec2 {
  const alignment = dot(facing, inputFacing);
  const cross = facing.x * inputFacing.y - facing.y * inputFacing.x;
  // A half-turn has two equal paths. For a horizontal reversal, turn through
  // the front view in both directions.
  const angle = alignment < 0 && Math.abs(cross) < 1e-6
    ? (facing.x < 0 ? -Math.PI : Math.PI)
    : Math.atan2(cross, alignment);
  const maxTurn = 8 * Math.PI * dt;
  return Math.abs(angle) <= maxTurn ? inputFacing : rotate(facing, Math.sign(angle) * maxTurn);
}

/**
 * Applies active skill-move movement physics for any player (user or AI bot).
 * Returns true if the player is mid-trick and movement was handled.
 */
export function applyActiveTrickMovement(player: Player, dt: number): boolean {
  if (player.trick.active === 'none' || player.trick.timer <= 0) {
    return false;
  }

  const tProgress = 1 - player.trick.timer / Math.max(0.01, player.trick.duration);
  if (player.trick.active === 'burst') {
    // Explosive knock-on sprint burst scaled by Burst Power (1.17x at Lv 1 -> 1.44x at Lv 20!)
    const burstMult = player.userAttrs
      ? 1.16 + (player.userAttrs.burstPower / 20) * 0.28
      : 1.28;
    const desired = scale(player.trick.dir, player.maxSpeed * burstMult);
    movePlayerTowardVelocity(player, desired, dt, false);
    return true;
  }
  if (player.trick.active === 'feint') {
    // First 35% pulls slightly back, then explodes forward!
    const speedMult = tProgress < 0.35 ? -0.45 : 1.24;
    const desired = scale(player.trick.dir, player.maxSpeed * speedMult);
    movePlayerTowardVelocity(player, desired, dt, false);
    player.facing = player.trick.dir;
    return true;
  }
  if (player.trick.active === 'roulette') {
    // Smooth 360° spin around the ball at controlled pace
    const spinAngle = tProgress * Math.PI * 2;
    const desired = scale(player.trick.dir, player.maxSpeed * 0.9);
    movePlayerTowardVelocity(player, desired, dt, false);
    player.facing = {
      x: player.trick.dir.x * Math.cos(spinAngle) - player.trick.dir.y * Math.sin(spinAngle),
      y: player.trick.dir.x * Math.sin(spinAngle) + player.trick.dir.y * Math.cos(spinAngle),
    };
    return true;
  }
  if (player.trick.active === 'croqueta' || player.trick.active === 'fake_shot') {
    // Crisp lateral sidestep / fake-shot chop past defender or diving keeper!
    const desired = scale(player.trick.dir, player.maxSpeed * 1.24);
    movePlayerTowardVelocity(player, desired, dt, false);
    return true;
  }

  return false;
}

export function updateUserMovement(
  state: MatchState,
  user: Player,
  moveInput: Vec2,
  dt: number,
  holdWalk = false,
): void {
  const hasBall = state.ball.ownerId === user.id;

  if (user.tackleTimer > 0) {
    user.vel = scale(user.tackleDir, TACKLE_SPEED);
    user.pos.x += user.vel.x * dt;
    user.pos.y += user.vel.y * dt;
    return;
  }

  // Active skill-move movement physics!
  if (applyActiveTrickMovement(user, dt)) {
    return;
  }

  const mag = length(moveInput);
  if (mag >= INPUT_DEADZONE) {
    const clampedMag = Math.min(1, mag);
    const dir = normalize(moveInput);
    const walkCap = holdWalk && !hasBall ? 0.56 : 1.0;
    const desired = scale(dir, user.maxSpeed * clampedMag * walkCap);
    // Plant the foot on a cut and carry through any sideways momentum.
    // Facing follows the input from this tick, even while speed builds again.
    const opposingSpeed = dot(user.vel, dir);
    if (opposingSpeed < 0) user.vel = sub(user.vel, scale(dir, opposingSpeed));
    movePlayerTowardVelocity(user, desired, dt, hasBall, dir);
  } else {
    movePlayerTowardVelocity(user, { x: 0, y: 0 }, dt, hasBall);
  }
}

export function updatePlayerTimersAndTackles(state: MatchState, dt: number): void {
  const ball = state.ball;
  const ballOwner = ball.ownerId
    ? state.players.find((p) => p.id === ball.ownerId) ?? null
    : null;

  for (const p of state.players) {
    if (p.touchSettleTimer > 0) p.touchSettleTimer = Math.max(0, p.touchSettleTimer - dt);
    if (p.tackleCooldown > 0) p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
    if (p.recoveryTimer > 0) p.recoveryTimer = Math.max(0, p.recoveryTimer - dt);
    if (p.callForPassTimer > 0) p.callForPassTimer = Math.max(0, p.callForPassTimer - dt);
    if (p.kickAnimTimer > 0) p.kickAnimTimer = Math.max(0, p.kickAnimTimer - dt);
    if (p.aiDecisionTimer > 0) p.aiDecisionTimer = Math.max(0, p.aiDecisionTimer - dt);
    if (p.gkReactionTimer > 0) p.gkReactionTimer = Math.max(0, p.gkReactionTimer - dt);
    if (p.gkDiveTimer > 0) p.gkDiveTimer = Math.max(0, p.gkDiveTimer - dt);
    if (p.aerialTimer > 0) {
      p.aerialTimer = Math.max(0, p.aerialTimer - dt);
      if (p.aerialTimer <= 0) {
        p.aerialMove = 'none';
      }
    }

    if (p.tackleTimer > 0) {
      const dBall = dist(p.pos, ball.pos);
      // Higher-tier defenders read Zidane Roulette faster (narrower evasion window on Lv 4–5!)
      const tierProfile = getOpponentTierProfile(state.config.opponentTier);
      const minRouletteTimer =
        p.team === 'away' ? (tierProfile.tier >= 5 ? 0.24 : tierProfile.tier === 4 ? 0.16 : 0.06) : 0.06;
      const ownerEvading =
        ballOwner !== null &&
        ballOwner.trick.active === 'roulette' &&
        ballOwner.trick.timer > minRouletteTimer;
      const canStealFromOpp = ballOwner !== null && ballOwner.team !== p.team && !ownerEvading;
      const canClaimLoose = ballOwner === null && ball.z < 1.15 && !ball.guaranteedGoalShot;

      const tackleReach = p.role === 'GK' ? TACKLE_REACH + 0.45 : TACKLE_REACH;
      if (dBall <= tackleReach && (canStealFromOpp || canClaimLoose)) {
        state.lastCompletedPass = undefined;
        if (ballOwner) {
          ballOwner.recoveryTimer = Math.max(ballOwner.recoveryTimer, p.role === 'GK' ? 0.5 : 0.36);
        }
        if (p.role === 'GK') {
          // GK tackle instantly booms the ball clear upfield so attackers can never walk past the keeper!
          const clearDir = getTeamAttackDir(p.team, state.half);
          const sideSign = ball.pos.y >= 0 ? 1 : -1;
          ball.ownerId = null;
          ball.lastTouchId = p.id;
          ball.lastTouchTeam = p.team;
          ball.passTargetId = null;
          ball.isPowerShot = false;
          ball.wallBouncedSinceTouch = false;
          ball.pickupCooldown = 0.28;
          ball.z = 0.25;
          ball.vz = 6.2;
          ball.vel = {
            x: clearDir * 25.0,
            y: sideSign * (4.8 + Math.min(5.0, Math.abs(ball.pos.y) * 0.5)),
          };
          p.tackleTimer = 0;
          p.kickAnimTimer = 0.28;
          p.matchSaves += 1;
          p.matchRating = clamp(p.matchRating + 0.18, 4.0, 9.6);
          state.events.push({
            type: 'save',
            actorId: p.id,
            team: p.team,
            time: state.simTimeMs,
          });
          state.popups.push({
            text: 'GK CLEAR!!',
            x: p.pos.x,
            y: p.pos.y,
            z: 2.3,
            color: '#38bdf8',
            life: 0.9,
            maxLife: 0.9,
            scale: 1.05,
          });
          continue;
        }
        // In MISL, crunching tackles often pop the ball loose or win it cleanly!
        ball.ownerId = p.id;
        ball.lastTouchId = p.id;
        ball.lastTouchTeam = p.team;
        ball.passTargetId = null;
        ball.wallBouncedSinceTouch = false;
        ball.z = 0;
        ball.vz = 0;
        p.tackleTimer = 0;
        p.touchSettleTimer = 0.08;

        if (p.isUser) {
          state.stats.userTacklesWon += 1;
          state.stats.userRating = clamp(state.stats.userRating + 0.18, 4.0, 10.0);
        }
        state.events.push({
          type: 'tackle_win',
          actorId: p.id,
          team: p.team,
          time: state.simTimeMs,
        });
      } else {
        p.tackleTimer -= dt;
        if (p.tackleTimer <= 0) {
          p.tackleTimer = 0;
          p.recoveryTimer = TACKLE_MISS_RECOVERY;
        }
      }
    }
  }
}

export function resolvePlayerCollisionsAndBounds(players: Player[]): void {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const delta = sub(b.pos, a.pos);
      const d = length(delta);
      const minDist = a.radius + b.radius;
      if (d > 1e-4 && d < minDist) {
        const totalOverlap = minDist - d;
        const n = scale(delta, 1 / d);
        // Goalkeepers hold their ground firmly so attackers cannot shove them into the net!
        const aPush = a.role === 'GK' && b.role !== 'GK' ? 0.2 : b.role === 'GK' && a.role !== 'GK' ? 0.8 : 0.5;
        const bPush = 1 - aPush;
        a.pos.x -= n.x * totalOverlap * aPush;
        a.pos.y -= n.y * totalOverlap * aPush;
        b.pos.x += n.x * totalOverlap * bPush;
        b.pos.y += n.y * totalOverlap * bPush;
      }
    }
  }

  const innerX = HALF_LENGTH - CORNER_RADIUS;
  const innerY = HALF_WIDTH - CORNER_RADIUS;

  for (const p of players) {
    const pad = p.radius + 0.16;
    p.pos.x = clamp(p.pos.x, -HALF_LENGTH + pad, HALF_LENGTH - pad);
    p.pos.y = clamp(p.pos.y, -HALF_WIDTH + pad, HALF_WIDTH - pad);

    // Clamp inside MISL curved hockey-rink corners
    if (Math.abs(p.pos.x) > innerX && Math.abs(p.pos.y) > innerY) {
      const cx = Math.sign(p.pos.x) * innerX;
      const cy = Math.sign(p.pos.y) * innerY;
      const dx = p.pos.x - cx;
      const dy = p.pos.y - cy;
      const d = Math.hypot(dx, dy);
      const maxR = CORNER_RADIUS - pad;
      if (d > maxR && d > 1e-4) {
        p.pos.x = cx + (dx / d) * maxR;
        p.pos.y = cy + (dy / d) * maxR;
      }
    }
  }
}

function bounceOffPost(ball: Ball, postX: number, postY: number): boolean {
  const postRadius = 0.22;
  const dx = ball.pos.x - postX;
  const dy = ball.pos.y - postY;
  const d = Math.hypot(dx, dy);
  const minDist = ball.radius + postRadius;
  if (d > 1e-5 && d < minDist) {
    const nx = dx / d;
    const ny = dy / d;
    ball.pos.x = postX + nx * minDist;
    ball.pos.y = postY + ny * minDist;
    const vn = ball.vel.x * nx + ball.vel.y * ny;
    if (vn < 0) {
      ball.vel.x -= (1 + WALL_RESTITUTION) * vn * nx;
      ball.vel.y -= (1 + WALL_RESTITUTION) * vn * ny;
    }
    return true;
  }
  return false;
}

function spawnWallSparks(state: MatchState, x: number, y: number, z: number): void {
  for (let i = 0; i < 6; i++) {
    const a = Math.random() * Math.PI * 2;
    const spd = 2.2 + Math.random() * 3.8;
    state.particles.push({
      x,
      y,
      z: Math.max(0.25, z),
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      vz: 1.8 + Math.random() * 2.8,
      life: 0.3,
      maxLife: 0.3,
      size: 2.3 + Math.random() * 1.5,
      color: '#38bdf8',
    });
  }
}

export function updateParticles(state: MatchState, dt: number): void {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.life -= dt;
    if (pt.life <= 0) {
      state.particles.splice(i, 1);
      continue;
    }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vz -= GRAVITY * 0.7 * dt;
    pt.z = Math.max(0, pt.z + pt.vz * dt);
  }

  for (let i = state.popups.length - 1; i >= 0; i--) {
    const pop = state.popups[i];
    pop.life -= dt;
    pop.z += dt * 1.4;
    if (pop.life <= 0) {
      state.popups.splice(i, 1);
    }
  }

  if (state.cameraShake > 0) {
    state.cameraShake = Math.max(0, state.cameraShake - dt * 2.4);
  }
  if (state.speedLinesTimer > 0) {
    state.speedLinesTimer = Math.max(0, state.speedLinesTimer - dt);
  }
  if (state.goalFlashTimer > 0) {
    state.goalFlashTimer = Math.max(0, state.goalFlashTimer - dt);
  }
}

export function updateBallPhysics(state: MatchState, dt: number): TeamSide | null {
  const ball = state.ball;
  if (ball.pickupCooldown > 0) {
    ball.pickupCooldown = Math.max(0, ball.pickupCooldown - dt);
  }

  // Owned ball tracks dribble position ahead of owner
  if (ball.ownerId) {
    const owner = state.players.find((p) => p.id === ball.ownerId);
    if (!owner) {
      ball.ownerId = null;
    } else {
      const knockOnExtra =
        owner.trick.active === 'burst' && owner.trick.timer > 0
          ? 0.45
          : owner.trick.active === 'feint' && owner.trick.timer > owner.trick.duration * 0.65
            ? -0.25
            : 0;
      const dribbleDist = owner.radius + ball.radius + 0.16 + knockOnExtra;
      const targetPos = {
        x: owner.pos.x + owner.facing.x * dribbleDist,
        y: owner.pos.y + owner.facing.y * dribbleDist,
      };
      const followRate = Math.min(1, dt * 24);
      ball.pos.x += (targetPos.x - ball.pos.x) * followRate;
      ball.pos.y += (targetPos.y - ball.pos.y) * followRate;
      ball.pos.x = clamp(ball.pos.x, -HALF_LENGTH + ball.radius, HALF_LENGTH - ball.radius);
      ball.pos.y = clamp(ball.pos.y, -HALF_WIDTH + ball.radius, HALF_WIDTH - ball.radius);
      ball.vel.x = owner.vel.x;
      ball.vel.y = owner.vel.y;
      ball.z = 0;
      ball.vz = 0;
      if (ball.trail.length > 0) ball.trail.length = 0;
      return null;
    }
  }

  // Subtle pass-receiver guidance when a targeted pass approaches the intended teammate
  if (ball.passTargetId && !ball.wallBouncedSinceTouch) {
    const receiver = state.players.find((p) => p.id === ball.passTargetId);
    if (receiver) {
      const toRec = sub(receiver.pos, ball.pos);
      const dRec = length(toRec);
      const spd = length(ball.vel);
      if (dRec > 0.3 && dRec < 3.8 && spd > 4.0) {
        const align = dot(normalize(ball.vel), normalize(toRec));
        if (align > 0.35) {
          const desiredDir = normalize(toRec);
          const curDir = normalize(ball.vel);
          const blend = Math.min(1, dt * 6.5);
          const nextDir = normalize({
            x: curDir.x + (desiredDir.x - curDir.x) * blend,
            y: curDir.y + (desiredDir.y - curDir.y) * blend,
          });
          ball.vel = scale(nextDir, spd);
        }
      }
    }
  }

  // Free ball integration
  const previousX = ball.pos.x;
  const previousY = ball.pos.y;
  ball.pos.x += ball.vel.x * dt;
  ball.pos.y += ball.vel.y * dt;
  ball.spinAngle += length(ball.vel) * dt * 1.4;

  // Lively vertical bounce motion (MISL indoor astro-turf bounce!)
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= GRAVITY * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (Math.abs(ball.vz) > 0.65) {
        ball.vz = -ball.vz * GROUND_BOUNCE_RESTITUTION;
      } else {
        ball.vz = 0;
      }
    }
  }

  // Record motion trail when ball is moving fast or airborne
  if (length(ball.vel) > 12 || ball.z > 0.25) {
    ball.trail.push({ x: ball.pos.x, y: ball.pos.y, z: ball.z });
    if (ball.trail.length > 12) {
      ball.trail.shift();
    }
  } else if (ball.trail.length > 0) {
    ball.trail.shift();
  }

  // Drag (less drag in the air so lofted balls carry cleanly!)
  const drag = ball.z > 0.12 ? BALL_AIR_DRAG : BALL_GROUND_DRAG;
  const damping = Math.exp(-drag * dt);
  ball.vel.x *= damping;
  ball.vel.y *= damping;
  if (length(ball.vel) < 0.08) {
    ball.vel.x = 0;
    ball.vel.y = 0;
  }

  if (ball.guaranteedGoalShot) {
    if (ball.z > GOAL_HEIGHT - 0.35) {
      ball.z = GOAL_HEIGHT - 0.35;
      ball.vz = Math.min(ball.vz, 0);
    }
    const speed = length(ball.vel);
    if (speed > 0.1 && speed < 28) {
      ball.vel = scale(normalize(ball.vel), 28);
    }

    // Resolve the crossing before wall and post collisions can cut off a shot from a tight angle.
    const shootingTeam = ball.lastTouchTeam ?? 'home';
    const attackDir = getTeamAttackDir(shootingTeam, state.half);
    const goalLine = HALF_LENGTH + ball.radius * 0.35;
    if (ball.pos.x * attackDir >= goalLine) {
      const travelled = (ball.pos.x - previousX) * attackDir;
      const crossing = travelled > 0 ? clamp((goalLine - previousX * attackDir) / travelled, 0, 1) : 1;
      ball.pos.x = goalLine * attackDir;
      ball.pos.y = clamp(
        previousY + (ball.pos.y - previousY) * crossing,
        -HALF_GOAL_WIDTH + ball.radius,
        HALF_GOAL_WIDTH - ball.radius,
      );
      return shootingTeam;
    }
    return null;
  }

  // Goalposts
  const posts: Vec2[] = [
    { x: -HALF_LENGTH, y: -HALF_GOAL_WIDTH },
    { x: -HALF_LENGTH, y: HALF_GOAL_WIDTH },
    { x: HALF_LENGTH, y: -HALF_GOAL_WIDTH },
    { x: HALF_LENGTH, y: HALF_GOAL_WIDTH },
  ];
  for (const post of posts) {
    if (bounceOffPost(ball, post.x, post.y)) {
      ball.wallBouncedSinceTouch = true;
      ball.vz = Math.max(ball.vz, 3.6);
      spawnWallSparks(state, ball.pos.x, ball.pos.y, ball.z);
      state.events.push({ type: 'wall_bounce', surface: 'woodwork', time: state.simTimeMs });
    }
  }

  // MISL Curved Hockey-Rink Corner Boards (whips corner shots across goal in the air!)
  const innerX = HALF_LENGTH - CORNER_RADIUS;
  const innerY = HALF_WIDTH - CORNER_RADIUS;
  let hitCorner = false;

  if (Math.abs(ball.pos.x) > innerX && Math.abs(ball.pos.y) > innerY) {
    const cx = Math.sign(ball.pos.x) * innerX;
    const cy = Math.sign(ball.pos.y) * innerY;
    const dx = ball.pos.x - cx;
    const dy = ball.pos.y - cy;
    const d = Math.hypot(dx, dy);
    const maxR = CORNER_RADIUS - ball.radius;
    if (d > maxR && d > 1e-5) {
      hitCorner = true;
      const nx = dx / d;
      const ny = dy / d;
      ball.pos.x = cx + nx * maxR;
      ball.pos.y = cy + ny * maxR;
      const vn = ball.vel.x * nx + ball.vel.y * ny;
      if (vn > 0) {
        ball.vel.x -= (1 + WALL_RESTITUTION) * vn * nx;
        ball.vel.y -= (1 + WALL_RESTITUTION) * vn * ny;
        // Corner boards pop the ball upward into a playable aerial cross!
        ball.vz = Math.max(ball.vz, clamp(vn * 0.28, 2.4, 5.8));
      }
      ball.wallBouncedSinceTouch = true;
      spawnWallSparks(state, ball.pos.x, ball.pos.y, ball.z);
      state.events.push({ type: 'wall_bounce', time: state.simTimeMs });
    }
  }

  if (!hitCorner) {
    // Straight Side Boards (y = ±HALF_WIDTH) — ground wall-passes stay grounded; hard blasts hop slightly!
    if (ball.pos.y - ball.radius < -HALF_WIDTH) {
      const impact = Math.abs(ball.vel.y);
      ball.pos.y = -HALF_WIDTH + ball.radius;
      ball.vel.y = impact * WALL_RESTITUTION;
      if (impact > 17) {
        ball.vz = Math.max(ball.vz, clamp(impact * 0.16, 1.5, 3.6));
      }
      ball.wallBouncedSinceTouch = true;
      spawnWallSparks(state, ball.pos.x, ball.pos.y, ball.z);
      state.events.push({ type: 'wall_bounce', time: state.simTimeMs });
    } else if (ball.pos.y + ball.radius > HALF_WIDTH) {
      const impact = Math.abs(ball.vel.y);
      ball.pos.y = HALF_WIDTH - ball.radius;
      ball.vel.y = -impact * WALL_RESTITUTION;
      if (impact > 17) {
        ball.vz = Math.max(ball.vz, clamp(impact * 0.16, 1.5, 3.6));
      }
      ball.wallBouncedSinceTouch = true;
      spawnWallSparks(state, ball.pos.x, ball.pos.y, ball.z);
      state.events.push({ type: 'wall_bounce', time: state.simTimeMs });
    }

    // End Boards & Goals (x = ±HALF_LENGTH)
    const inGoalMouthY = Math.abs(ball.pos.y) < HALF_GOAL_WIDTH - ball.radius * 0.25;
    const underCrossbar = ball.z < GOAL_HEIGHT;

    if (ball.pos.x + ball.radius > HALF_LENGTH) {
      if (inGoalMouthY && underCrossbar) {
        if (ball.pos.x > HALF_LENGTH + ball.radius * 0.35) {
          // Whichever team attacks +x scores into the right goal!
          return state.half === 1 ? 'home' : 'away';
        }
      } else {
        const impact = Math.abs(ball.vel.x);
        ball.pos.x = HALF_LENGTH - ball.radius;
        ball.vel.x = -impact * WALL_RESTITUTION;
        if (impact > 15) {
          ball.vz = Math.max(ball.vz, clamp(impact * 0.22, 2.2, 4.8));
        }
        ball.wallBouncedSinceTouch = true;
        spawnWallSparks(state, ball.pos.x, ball.pos.y, ball.z);
        state.events.push({ type: 'wall_bounce', time: state.simTimeMs });
      }
    } else if (ball.pos.x - ball.radius < -HALF_LENGTH) {
      if (inGoalMouthY && underCrossbar) {
        if (ball.pos.x < -HALF_LENGTH - ball.radius * 0.35) {
          // Whichever team attacks -x scores into the left goal!
          return state.half === 1 ? 'away' : 'home';
        }
      } else {
        const impact = Math.abs(ball.vel.x);
        ball.pos.x = -HALF_LENGTH + ball.radius;
        ball.vel.x = impact * WALL_RESTITUTION;
        if (impact > 15) {
          ball.vz = Math.max(ball.vz, clamp(impact * 0.22, 2.2, 4.8));
        }
        ball.wallBouncedSinceTouch = true;
        spawnWallSparks(state, ball.pos.x, ball.pos.y, ball.z);
        state.events.push({ type: 'wall_bounce', time: state.simTimeMs });
      }
    }
  }

  // Defender shot blocks (only on hard shots >24 m/s so normal midfield passes stay crisp!)
  const incomingSpeed = length(ball.vel);
  if (incomingSpeed > 24.0 && ball.z < 1.75) {
    for (const p of state.players) {
      if (p.role === 'GK') continue;
      if (ball.lastTouchTeam === null || p.team === ball.lastTouchTeam) continue;
      if (ball.pickupCooldown > 0 && ball.lastTouchId === p.id) continue;

      const d = dist(p.pos, ball.pos);
      if (d <= p.radius + ball.radius + 0.18) {
        const awayFromDef = normalize(sub(ball.pos, p.pos));
        const bounceDir = length(awayFromDef) > 0.1 ? awayFromDef : { x: p.team === 'home' ? 1 : -1, y: 0 };
        ball.vel = scale(bounceDir, incomingSpeed * 0.34);
        ball.vz = 5.2 + Math.min(2.4, incomingSpeed * 0.08);
        ball.lastTouchId = p.id;
        ball.lastTouchTeam = p.team;
        ball.pickupCooldown = 0.24;
        ball.passTargetId = null;
        ball.isPowerShot = false;
        state.lastCompletedPass = undefined;
        p.kickAnimTimer = 0.2;
        state.popups.push({
          text: 'BLOCK!',
          x: p.pos.x,
          y: p.pos.y,
          z: 2.1,
          color: '#fb923c',
          life: 0.55,
          maxLife: 0.55,
          scale: 0.92,
        });
        state.events.push({ type: 'wall_bounce', time: state.simTimeMs });
        return null;
      }
    }
  }

  // Loose ball collection / chest-trap / GK saves & high parries
  if (ball.z < 2.05) {
    let collector: Player | null = null;
    let bestDist = Infinity;

    for (const p of state.players) {
      if (p.recoveryTimer > 0.2) continue;
      if (ball.pickupCooldown > 0 && ball.lastTouchId === p.id) continue;

      // Outfield players let high/rising balls stay airborne for headers & bicycle kicks,
      // and chest-trap descending balls once they drop below 1.05m!
      if (p.role !== 'GK') {
        const canChestTrap = ball.z <= 1.05 && ball.vz <= 2.2;
        const canGroundTrap = ball.z <= 0.62;
        if (!canGroundTrap && !canChestTrap) continue;
      }

      const passBonus = ball.passTargetId === p.id ? 0.28 : 0;
      let reach = p.radius + ball.radius + 0.28 + passBonus;
      if (p.role === 'GK') {
        const useAttrs = p.team === 'home' ? Boolean(state.config.homeRosterAttrs) : Boolean(state.config.awayRosterAttrs);
        const gkTier = p.team === 'home' ? state.config.homeTier : state.config.opponentTier;
        const gkSkill = useAttrs ? attrGkSkill(p.attrs) : getOpponentTierProfile(gkTier).gkSkill;
        // Balanced GK reach so well-placed corner shots and power strikes beat the keeper fairly!
        const baseGkReach = clamp(0.24 + (gkSkill - 1.0) * 0.65, 0.08, 0.35);
        const gkDiveBonus = p.gkDiveTimer > 0 ? clamp(0.18 + (gkSkill - 1.0) * 0.45, 0.08, 0.26) : 0;
        const powerShotSlip = ball.isPowerShot && incomingSpeed > 26 ? 0.12 : 0;
        reach = Math.max(p.radius + ball.radius * 0.85, p.radius + ball.radius + baseGkReach + gkDiveBonus - powerShotSlip);
      }
      const d = dist(p.pos, ball.pos);
      if (d <= reach && d < bestDist) {
        bestDist = d;
        collector = p;
      }
    }

    if (collector) {
      const isGkSave =
        collector.role === 'GK' &&
        ball.lastTouchTeam !== null &&
        ball.lastTouchTeam !== collector.team &&
        incomingSpeed > 12;

      if (isGkSave) {
        collector.matchSaves += 1;
        // Modest per-save rating bump (power shots worth slightly more) so GKs don't auto-farm 9.5 MVP every match
        const saveBump = incomingSpeed > 25 ? 0.24 : 0.16;
        collector.matchRating = clamp(collector.matchRating + saveBump, 4.0, 9.6);
        state.events.push({
          type: 'save',
          actorId: collector.id,
          team: collector.team,
          time: state.simTimeMs,
        });
        state.popups.push({
          text: 'SAVE!!',
          x: collector.pos.x,
          y: collector.pos.y,
          z: 2.3,
          color: '#38bdf8',
          life: 0.65,
          maxLife: 0.65,
          scale: 1.05,
        });
        if (ball.lastTouchId && state.players.find((p) => p.id === ball.lastTouchId)?.isUser) {
          state.stats.userShotsOnTarget += 1;
        }

        // Hard shots get punched/parried high into the air for MISL rebound headers & bicycle kicks!
        if (incomingSpeed > 23.5 && bestDist > collector.radius + 0.22) {
          const deflectDir = normalize({
            x: getTeamAttackDir(collector.team, state.half),
            y: (ball.pos.y - collector.pos.y) * 1.4 + (Math.random() - 0.5) * 0.6,
          });
          ball.vel = scale(deflectDir, incomingSpeed * 0.4);
          ball.vz = 5.4;
          ball.lastTouchId = collector.id;
          ball.lastTouchTeam = collector.team;
          ball.pickupCooldown = 0.3;
          ball.passTargetId = null;
          ball.isPowerShot = false;
          state.lastCompletedPass = undefined;
          collector.recoveryTimer = 0.24;
          return null;
        }
      }

      const prevTouch = state.players.find(p => p.id === ball.lastTouchId);
      const passer = ball.passTargetId && prevTouch?.team === collector.team && prevTouch.id !== collector.id
        ? prevTouch : undefined;
      state.lastCompletedPass = passer
        ? { passerId: passer.id, receiverId: collector.id, viaWall: ball.wallBouncedSinceTouch || undefined }
        : undefined;
      if (passer?.isUser) {
        state.stats.userPassesCompleted += 1;
        state.stats.userRating = clamp(state.stats.userRating + 0.06, 4.0, 10.0);
      }
      if (prevTouch?.isUser && collector.team === prevTouch.team && ball.wallBouncedSinceTouch) {
        state.stats.userWallPasses += 1;
        state.stats.userRating = clamp(state.stats.userRating + (collector.isUser ? 0.15 : 0.14), 4.0, 10.0);
      }

      const isExpectedPass = ball.passTargetId === collector.id;
      const moveAlignment =
        incomingSpeed > 1 && length(collector.vel) > 0.5
          ? dot(normalize(ball.vel), normalize(collector.vel))
          : 0;
      const heavyTouch = !isExpectedPass && incomingSpeed > 16 && moveAlignment < 0.2;

      ball.ownerId = collector.id;
      ball.lastTouchId = collector.id;
      ball.lastTouchTeam = collector.team;
      ball.passTargetId = null;
      ball.wallBouncedSinceTouch = false;
      ball.isPowerShot = false;
      ball.z = 0;
      ball.vz = 0;
      const touchMult = collector.isUser && state.config.userAttrs
        ? clamp(1.12 - (collector.attrs.dribbling / 20) * 0.72, 0.32, 1.08)
        : 1 - (collector.isUser ? state.config.userUpgrades?.firstTouch ?? 0 : 0) * 0.15;
      collector.touchSettleTimer = (heavyTouch ? 0.16 : 0.05) * touchMult;
    }
  }

  return null;
}
