import { getOpponentTierProfile, HOME_CLUB } from '../engine/constants';
import { clamp, length } from '../engine/math';
import { MatchClubVisual, OpponentTier, Player } from '../engine/types';

import { drawArm, drawLeg, drawShirt, type KitMaterials } from './playerKit';
import { ink } from './ink';
import { drawPlayerHead } from './playerHead';
import { playerMaterial } from './playerMaterials';

interface RigPose {
  /** Pelvis offset in units of `u` relative to ground contact (0, 0) */
  pelvisX: number;
  pelvisY: number;
  /** Torso angle in radians (0 = upright, + = leaning forward/right, - = leaning back/left) */
  torsoAngle: number;
  /** Head extra pitch relative to torso */
  headNod: number;
  /** Hip angles relative to world vertical down (+ = leg swings forward/right, - = swings back/left) */
  hipBack: number;
  kneeBack: number; // >= 0 bends knee backward naturally!
  footBack: number;
  hipFront: number;
  kneeFront: number;
  footFront: number;
  /** Shoulder angles relative to world vertical down (+ = arm swings forward/right, - = back/left) */
  shoulderBack: number;
  elbowBack: number; // <= 0 bends elbow forward naturally!
  shoulderFront: number;
  elbowFront: number;
  /** Expression intensity (0 = calm, 1 = fierce strike/effort) */
  effort: number;
}

function lerpAngle(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

/**
 * Computes an anatomically articulated 60fps keyframed/procedural pose in local facing-right space.
 */
function computeAnimePose(
  player: Player,
  speedRatio: number,
  isChargingShot: boolean,
  chargePower: number,
  simTimeMs: number,
): RigPose {
  const isGk = player.role === 'GK';

  // 1. OVERHEAD BICYCLE SCISSOR KICK (Mid-air scissor)
  if (player.aerialMove === 'bicycle' && player.aerialTimer > 0) {
    const p = 1 - player.aerialTimer / Math.max(0.01, player.aerialDuration);
    const arc = Math.sin(p * Math.PI);
    // Smoothly invert torso backward (-2.05 rad ~ -118 deg) at peak and scissor kicking leg skyward!
    const scissorSnap = clamp((p - 0.18) / 0.32, 0, 1);
    const tuckOut = clamp((p - 0.72) / 0.28, 0, 1);
    const torsoAngle = lerpAngle(
      -2.05 * Math.sin(Math.min(1, p * 1.45) * Math.PI * 0.5),
      -0.4,
      tuckOut,
    );

    return {
      pelvisX: 0,
      pelvisY: -1.45 - arc * 1.95,
      torsoAngle,
      headNod: 0.35,
      // Supporting leg chambered first, then scissors down
      hipBack: lerpAngle(1.65, 1.06, scissorSnap) * (1 - tuckOut),
      kneeBack: lerpAngle(1.25, 0.66, scissorSnap),
      footBack: 0.2,
      // Striking leg whips straight UP toward the sky!
      hipFront: lerpAngle(-0.2, 2.35, scissorSnap) * (1 - tuckOut * 0.5),
      kneeFront: lerpAngle(1.3, 0.08, scissorSnap),
      footFront: -0.35,
      shoulderBack: -1.1,
      elbowBack: -0.7,
      shoulderFront: 0.85,
      elbowFront: -0.8,
      effort: 1,
    };
  }

  // 2. DIVING TORPEDO HEADER (Horizontal airborne missile!)
  if (player.aerialMove === 'header' && player.aerialTimer > 0) {
    const p = 1 - player.aerialTimer / Math.max(0.01, player.aerialDuration);
    const arc = Math.sin(p * Math.PI);
    const snap = clamp(p / 0.35, 0, 1);
    return {
      pelvisX: 0.15,
      pelvisY: -1.05 - arc * 1.15,
      torsoAngle: 1.28, // ~73 deg horizontal forward dive!
      headNod: lerpAngle(-0.35, 0.32, snap),
      hipBack: -1.15,
      kneeBack: 0.35,
      footBack: 0.3,
      hipFront: -0.95,
      kneeFront: 0.52,
      footFront: 0.25,
      // Arms swept dynamically back like wings
      shoulderBack: -1.25,
      elbowBack: -0.35,
      shoulderFront: -0.95,
      elbowFront: -0.45,
      effort: 1,
    };
  }

  // 3. VERTICAL JUMPING HEADER (High leap, arched back, tucked knees!)
  if (player.aerialMove === 'jump_header' && player.aerialTimer > 0) {
    const p = 1 - player.aerialTimer / Math.max(0.01, player.aerialDuration);
    const arc = Math.sin(p * Math.PI);
    const snap = clamp((p - 0.2) / 0.3, 0, 1);
    return {
      pelvisX: 0,
      pelvisY: -1.55 - arc * 1.65,
      torsoAngle: lerpAngle(-0.28, 0.32, snap),
      headNod: lerpAngle(-0.3, 0.38, snap),
      hipBack: -0.25,
      kneeBack: 1.35,
      footBack: 0.35,
      hipFront: 0.15,
      kneeFront: 1.2,
      footFront: 0.25,
      shoulderBack: -0.85,
      elbowBack: -0.9,
      shoulderFront: 0.75,
      elbowFront: -0.95,
      effort: 1,
    };
  }

  // 4. GOALKEEPER HORIZONTAL DIVING SAVE
  if (isGk && player.gkDiveTimer > 0) {
    const p = 1 - player.gkDiveTimer / 0.34;
    const arc = Math.sin(clamp(p, 0, 1) * Math.PI);
    const direction = player.gkDiveDir * arc;
    return {
      pelvisX: 0.1,
      pelvisY: -0.95 - arc * 0.75,
      torsoAngle: 1.22 + direction * 0.42,
      headNod: -0.25,
      hipBack: -1.18,
      kneeBack: 0.3,
      footBack: 0.25,
      hipFront: -0.88,
      kneeFront: 0.65,
      footFront: 0.2,
      // Both gloved arms stretched full-length forward!
      shoulderBack: 2.35 - direction * 0.45,
      elbowBack: -0.15,
      shoulderFront: 2.5 - direction * 0.45,
      elbowFront: -0.12,
      effort: 1,
    };
  }

  // 5. LOW SLIDING TACKLE
  if (player.tackleTimer > 0) {
    return {
      pelvisX: -0.25,
      pelvisY: -0.56,
      torsoAngle: -0.78, // Reclined backward into the slide!
      headNod: 0.55,
      // Trailing leg tucked sharply underneath
      hipBack: 0.35,
      kneeBack: 1.85,
      footBack: 0.3,
      // Lead tackling leg extended straight along the turf, cleats up!
      hipFront: 1.42,
      kneeFront: 0.08,
      footFront: -0.35,
      shoulderBack: -0.75,
      elbowBack: -0.35,
      shoulderFront: 0.65,
      elbowFront: -0.75,
      effort: 1,
    };
  }

  // 6. PASS / POWER SHOT FOLLOW-THROUGH
  if (player.kickAnimTimer > 0.02) {
    const t = clamp(player.kickAnimTimer / 0.32, 0, 1); // 1 right at strike -> 0 as recovering
    const whip = Math.sin(Math.min(1, (1 - t) * 2.6 + 0.35) * Math.PI * 0.5) * clamp(t * 1.4, 0, 1);
    return {
      pelvisX: 0.05,
      pelvisY: -1.42,
      torsoAngle: -0.24 * whip,
      headNod: 0.18,
      // Plant leg firmly anchored slightly behind/under
      hipBack: -0.22 * whip,
      kneeBack: 0.24,
      footBack: 0.05,
      // Kicking leg whips high across body!
      hipFront: 1.38 * whip,
      kneeFront: 0.14 * (1 - whip),
      footFront: 0.28 * whip,
      // Counter-balance arms spread wide
      shoulderBack: 0.95 * whip,
      elbowBack: -0.55,
      shoulderFront: -0.95 * whip,
      elbowFront: -0.45,
      effort: 1,
    };
  }

  // 7. SHOT METER CHARGE / WIND-UP (Player cocks kicking leg back dynamically as bar charges!)
  if (isChargingShot) {
    const wind = 0.45 + chargePower * 0.55;
    return {
      pelvisX: -0.06,
      pelvisY: -1.36,
      torsoAngle: 0.22 * wind,
      headNod: -0.1,
      // Plant leg steps forward
      hipBack: 0.48 * wind,
      kneeBack: 0.38,
      footBack: -0.1,
      // Kicking leg drawn way back, knee chambered!
      hipFront: -0.95 * wind,
      kneeFront: 1.45 * wind,
      footFront: 0.35,
      shoulderBack: -0.75 * wind,
      elbowBack: -0.7,
      shoulderFront: 0.95 * wind,
      elbowFront: -0.85,
      effort: 0.85,
    };
  }

  // The leading knee lifts before the shin comes through. On the opposite
  // beat the planted leg passes under the hip and drives off the toe.
  if (speedRatio > 0.12) {
    const swing = Math.sin(player.stridePhase);
    const lift = Math.cos(player.stridePhase);
    const drive = 0.22 + speedRatio * 0.57;
    const hip = 0.13 + speedRatio * 0.22;
    const pump = swing * (0.23 + 0.9 * speedRatio);
    const elbow = 0.54 + speedRatio * 0.7;
    return {
      pelvisX: -0.06 * speedRatio,
      pelvisY: -1.42 + speedRatio * (0.1 - 0.115 * swing * swing),
      torsoAngle: 0.09 + 0.33 * speedRatio,
      headNod: -0.26 * speedRatio + lift * 0.028,
      hipBack: hip - swing * drive,
      kneeBack: 0.24 + speedRatio * (Math.max(0, -lift) * 1.48 + Math.max(0, -swing) * 0.72),
      footBack: 0.07 + 0.15 * swing,
      hipFront: hip + swing * drive,
      kneeFront: 0.24 + speedRatio * (Math.max(0, lift) * 1.48 + Math.max(0, swing) * 0.72),
      footFront: 0.07 - 0.15 * swing,
      shoulderBack: -0.4 + pump,
      elbowBack: -elbow - 0.32 * pump,
      shoulderFront: -0.4 - pump,
      elbowFront: -elbow + 0.32 * pump,
      effort: speedRatio > 0.85 ? 0.65 : 0.3,
    };
  }

  // 9. ATHLETIC IDLE / READY STANCE (GK low crouch vs Outfield ready bounce)
  const breath = Math.sin(simTimeMs * 0.0055 + player.number * 1.3);
  if (isGk) {
    return {
      pelvisX: 0,
      pelvisY: -1.26 + breath * 0.04,
      torsoAngle: 0.22,
      headNod: -0.15,
      hipBack: 0.63,
      kneeBack: 0.53,
      footBack: 0,
      hipFront: -0.06,
      kneeFront: 0.58,
      footFront: 0,
      shoulderBack: 0.45,
      elbowBack: -1.05,
      shoulderFront: 0.55,
      elbowFront: -1.15,
      effort: 0.3,
    };
  }

  return {
    pelvisX: 0,
    pelvisY: -1.42 + breath * 0.035,
    torsoAngle: 0.08,
    headNod: 0,
    hipBack: 0.35,
    kneeBack: 0.26,
    footBack: 0,
    hipFront: -0.075,
    kneeFront: 0.28,
    footFront: 0,
    shoulderBack: 0.24,
    elbowBack: -0.55 - breath * 0.04,
    shoulderFront: -0.38,
    elbowFront: -0.62 - breath * 0.04,
    effort: 0,
  };
}

export function drawArticulatedAnimePlayer(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  u: number,
  player: Player,
  opponentTier: OpponentTier,
  isChargingShot: boolean,
  chargePower: number,
  simTimeMs: number,
  homeClubOverride?: MatchClubVisual,
  awayClubOverride?: MatchClubVisual,
  lite = false,
): void {
  const speedRatio = clamp(length(player.vel) / Math.max(player.maxSpeed, 0.1), 0, 1);
  const pose = computeAnimePose(player, speedRatio, isChargingShot, chargePower, simTimeMs);
  const facingLeft = player.facing.x < -0.06;

  const awayProfile = getOpponentTierProfile(opponentTier);
  const club = player.team === 'home'
    ? (homeClubOverride ?? HOME_CLUB) : (awayClubOverride ?? awayProfile);
  const keeper = player.role === 'GK';
  const shirtColor = player.recoveryTimer > 0.06 ? '#64748b' : keeper ? club.gkColor : club.primary;
  const material: KitMaterials = {
    shirt: playerMaterial(shirtColor),
    shorts: playerMaterial(keeper ? '#101830' : club.shorts),
    socks: playerMaterial(keeper ? club.gkColor : club.socks),
    trim: playerMaterial(keeper ? '#e4f5ff' : club.stripe),
    boots: playerMaterial(player.bootColor),
    skin: playerMaterial(player.skinTone, true),
  };
  // Project the running cycle along the pitch. A step toward the sideline
  // foreshortens the limbs, broadens the shoulders and shows the shirt back.
  const inAction = player.aerialTimer > 0 || player.tackleTimer > 0 || player.gkDiveTimer > 0;
  const depth = inAction ? 0 : clamp(player.facing.y, -1, 1);
  const rear = depth < -0.6;
  const front = depth > 0.8;
  const forward = Math.abs(depth);
  const stride = inAction || isChargingShot || player.kickAnimTimer > 0 ? 0 : speedRatio;
  const swing = Math.sin(player.stridePhase) * stride;
  const lean = pose.torsoAngle * (1 - forward * 0.89);
  const roll = swing * depth * 0.08;
  const shoulder = 39 + forward * 11;
  const twist = 6 * swing;
  const detailed = player.isUser || (!lite && u >= 15);
  const scale = u * 0.0109;
  ctx.save();
  ctx.translate(screenX, screenY);
  ctx.scale(facingLeft ? -scale : scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.translate(pose.pelvisX * 100 + roll * 54, pose.pelvisY * 122 - 8);

  function shoulderArm(far: boolean) {
    const side = far ? 1 : -1;
    ctx.save();
    ctx.rotate(lean + roll);
    ctx.translate(side * shoulder + twist, -101 + side * (roll * 72 - 2));
    ctx.rotate(-lean - roll);
    drawArm(ctx, far ? pose.shoulderBack : pose.shoulderFront,
      far ? pose.elbowBack : pose.elbowFront, material, keeper, far, depth, detailed);
    ctx.restore();
  }

  if (!front) shoulderArm(true);
  if (rear) shoulderArm(false);
  drawLeg(ctx, pose.hipBack, pose.kneeBack, pose.footBack, material, true, depth, detailed);
  ink(ctx, 'M-39 -16 Q-7 -7 38 -18 L40 15 L13 34 L-4 27 L-35 24Z', material.shorts.shade, 3);
  drawLeg(ctx, pose.hipFront, pose.kneeFront, pose.footFront, material, false, depth, detailed);
  ctx.save();
  ctx.rotate(lean + roll);
  ctx.scale(1 + 0.085 * forward, 1 - 0.065 * forward * stride);
  drawShirt(ctx, player.number, material, facingLeft, rear, front, twist, detailed);
  ctx.restore();

  if (front) shoulderArm(true);
  if (!rear) shoulderArm(false);

  ctx.rotate(lean + roll);
  ctx.translate((1 - forward) * (9 + stride * 5) + twist, -126 + forward * stride * 9);
  ctx.rotate(pose.headNod * (1 - forward) - roll * 0.55);
  const view = rear ? 'back' : front ? 'front' : pose.effort > 0.7 ? 'effort' : 'side';
  // Hold on to a legible silhouette when the camera pulls out.
  const headSize = 118 + 14 * clamp((20 - u) / 10, 0, 1);
  drawPlayerHead(ctx, player, material.trim.base, view, headSize, lite);
  ctx.restore();
}
