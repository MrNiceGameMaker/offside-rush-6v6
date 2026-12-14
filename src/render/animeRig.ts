import { getOpponentTierProfile, HOME_CLUB } from '../engine/constants';
import { clamp, length } from '../engine/math';
import { MatchClubVisual, OpponentTier, Player } from '../engine/types';

import { INK } from './projection';
import { ink } from './ink';
import { drawPlayerHead } from './playerHead';
import { playerMaterial, type PlayerMaterial } from './playerMaterials';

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

  // 8. BIOMECHANICAL 60FPS RUN / SPRINT CYCLE
  if (speedRatio > 0.12) {
    const ph = player.stridePhase;
    const s = Math.sin(ph);
    const c = Math.cos(ph);
    const bounce = s * s * 0.048 * speedRatio;

    // Front leg (phase = ph), Back leg (phase = ph + PI)
    const swingAmp = 0.28 + 0.5 * speedRatio;
    const hipF = s * swingAmp;
    const hipB = -s * swingAmp;

    // Realistic knee flexion: knee bends sharply when leg swings forward (c > 0) & cushions at stance
    const kneeF = (Math.max(0, c) * 1.25 + 0.18) * speedRatio + 0.12 * (1 - speedRatio);
    const kneeB = (Math.max(0, -c) * 1.25 + 0.18) * speedRatio + 0.12 * (1 - speedRatio);

    return {
      pelvisX: 0,
      pelvisY: -1.4 + 0.09 * speedRatio - bounce,
      torsoAngle: 0.26 * speedRatio,
      headNod: -0.1 * speedRatio,
      hipBack: hipB,
      kneeBack: kneeB,
      footBack: -hipB * 0.25,
      hipFront: hipF,
      kneeFront: kneeF,
      footFront: -hipF * 0.25,
      // Contralateral arm pump!
      shoulderBack: hipF * 0.95,
      elbowBack: -0.85 - 0.35 * speedRatio,
      shoulderFront: hipB * 0.95,
      elbowFront: -0.85 - 0.35 * speedRatio,
      effort: speedRatio > 0.75 ? 0.6 : 0.2,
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
      hipBack: -0.22,
      kneeBack: 0.52,
      footBack: 0,
      hipFront: 0.32,
      kneeFront: 0.56,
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
    hipBack: -0.16,
    kneeBack: 0.22,
    footBack: 0,
    hipFront: 0.2,
    kneeFront: 0.24,
    footFront: 0,
    shoulderBack: 0.12,
    elbowBack: -0.55 - breath * 0.04,
    shoulderFront: -0.26,
    elbowFront: -0.62 - breath * 0.04,
    effort: 0,
  };
}

interface KitMaterials {
  shirt: PlayerMaterial;
  shorts: PlayerMaterial;
  socks: PlayerMaterial;
  trim: PlayerMaterial;
  boots: PlayerMaterial;
  skin: PlayerMaterial;
}

// These contour and light planes share the same local joint space. The player
// keeps their kit and silhouette through the full range of animation poses.
function leg(
  ctx: CanvasRenderingContext2D,
  angle: number,
  bend: number,
  pitch: number,
  m: KitMaterials,
  far: boolean,
  detailed: boolean,
) {
  const { shorts, socks, skin, trim, boots } = m;
  ctx.save();
  ctx.translate(far ? -16 : 17, 0);
  ctx.scale(far ? 0.89 : 1, 1);
  ctx.rotate(-angle);
  ink(ctx, 'M-20 33 Q5 26 23 36 L18 68 Q17 83 11 90 L-9 91 Q-19 87 -19 75Z', far ? skin.shade : skin.base, 4.5);
  ink(ctx, 'M-19 41 L-2 45 L-7 63 L-2 79 L-9 91 Q-18 86 -18 70Z', skin.shade);
  if (!far) ink(ctx, 'M5 48 L18 46 L14 64 L6 74 L0 72 L4 65Z', skin.light);
  ink(ctx, 'M-29 -10 Q-8 -17 22 -11 Q29 5 29 44 Q9 58 -25 49 Q-33 23 -29 -10Z', far ? shorts.middle : shorts.base, 5);
  ink(ctx, 'M-26 -4 L-7 -5 L-15 24 L-13 45 L-25 48 Q-29 28 -26 -4Z M-5 48 L12 43 L27 40 L26 46 Q11 53 -12 50Z', shorts.deep);
  ink(ctx, 'M-24 0 L-19 0 L-21 21 L-17 45 L-21 45 L-25 23Z', trim.middle);
  if (detailed && !far) ink(ctx, 'M-7 5 L13 -6 L23 1 L22 16 L5 16 L12 11Z M4 39 L22 23 L17 36 L27 33 L25 38Z', shorts.light);

  ctx.translate(0, 84);
  ctx.rotate(bend);
  ink(ctx, 'M-15 3 Q2 -2 16 5 Q18 22 13 43 L8 76 L-11 77 L-16 49 Q-23 27 -15 3Z', far ? socks.middle : socks.base, 4.5);
  ink(ctx, 'M-14 5 L-3 5 L-6 34 L-2 68 L-9 76 L-16 47 Q-20 23 -14 5Z', socks.deep);
  ink(ctx, 'M-14 10 Q1 14 15 10 L15 16 Q3 20 -15 16Z M-16 21 Q-2 25 15 21 L14 24 Q0 29 -17 25Z', far ? trim.middle : trim.rim);
  if (detailed && !far) ink(ctx, 'M5 33 L12 31 L8 53 L3 61Z', socks.light);

  ctx.translate(0, 74);
  ctx.rotate((angle - bend) * 0.38 + pitch);
  ink(ctx, 'M-14 -8 L7 -9 Q12 -2 23 1 L36 4 Q45 7 44 15 L36 19 L-16 19 L-19 14Z', far ? boots.middle : boots.base, 4.5);
  ink(ctx, 'M-16 12 L-2 13 L24 10 L43 12 L43 16 L34 18 L-16 17Z', boots.deep);
  ink(ctx, 'M2 3 L15 1 L20 3 L8 8Z', far ? boots.light : boots.rim);
  if (detailed) ink(ctx, 'M-9 17 L-3 17 L-4 22 L-10 22Z M25 16 L31 16 L31 20 L24 20Z', INK);
  ctx.restore();
}

function arm(
  ctx: CanvasRenderingContext2D,
  angle: number,
  bend: number,
  m: KitMaterials,
  keeper: boolean,
  far: boolean,
  detailed: boolean,
) {
  const { shirt, skin, trim } = m;
  ctx.save();
  ctx.scale(far ? 0.87 : 1, 1);
  ctx.rotate(-angle);
  ink(ctx, 'M-17 20 L19 21 Q21 40 12 60 Q3 68 -10 61 L-16 49Z', far ? skin.shade : skin.base, 4.5);
  ink(ctx, 'M-16 31 L1 29 L-4 47 L2 56 L-7 63 L-12 57Z', skin.shade);
  if (detailed && !far) ink(ctx, 'M8 32 L16 30 L13 47 L6 51Z', skin.light);

  ctx.save();
  ctx.translate(0, 56);
  ctx.rotate(bend);
  ink(ctx, 'M-12 -11 Q4 -16 13 -5 Q17 9 9 25 L7 45 L-10 46 Q-16 31 -16 15Z', far ? skin.shade : skin.base, 4);
  ink(ctx, 'M-12 -5 L-4 -8 L-4 18 L0 36 L-9 45 L-13 33 L-15 16Z', skin.shade);
  if (keeper) {
    ink(ctx, 'M-12 36 L8 34 L13 37 L17 36 L22 40 L15 48 L14 58 Q9 68 -8 64 Q-19 61 -16 50Z', '#eff7ff', 4);
    ink(ctx, 'M-14 39 L10 36 L12 43 L-14 48Z M-9 58 L2 61 L10 58 L8 63 L-5 63Z', trim.base);
  } else {
    ink(ctx, 'M-11 39 Q-5 35 7 38 L13 43 L12 51 L6 57 L-8 58 L-14 51Z', far ? skin.shade : skin.base, 3.8);
    if (detailed) ink(ctx, 'M-10 49 L-4 46 L5 48 L7 53 L-6 55Z', skin.shade);
  }
  ctx.restore();

  ink(ctx, 'M-22 -12 Q-15 -27 5 -25 Q23 -25 25 -4 L20 31 Q1 38 -22 31 Q-27 6 -22 -12Z', far ? shirt.middle : shirt.base, 5);
  ink(ctx, 'M-22 2 Q-13 -13 -3 -13 L-9 3 L-11 20 L-3 32 L-22 31 Q-24 16 -22 2Z', shirt.shade);
  ink(ctx, 'M-14 -18 Q5 -29 17 -16 L15 -11 Q3 -20 -13 -12Z M-21 23 Q0 29 20 25 L19 29 Q0 35 -21 30Z', far ? trim.middle : trim.rim);
  if (detailed && !far) ink(ctx, 'M5 -8 L20 -4 L18 9 L10 11 L13 2Z', shirt.light);
  ctx.restore();
}

function jersey(
  ctx: CanvasRenderingContext2D,
  player: Player,
  m: KitMaterials,
  left: boolean,
  rear: boolean,
  detailed: boolean,
) {
  const { shirt, trim, skin } = m;
  ink(ctx, 'M-41 3 Q-46 -24 -55 -61 Q-62 -101 -49 -117 Q-33 -131 -10 -130 L25 -125 Q60 -126 57 -96 L50 -66 Q46 -33 40 -4 Q15 12 -41 3Z', shirt.base, 5.6);
  ink(ctx, rear
    ? 'M-47 -108 L-30 -114 L-34 -66 L-20 -52 L-24 -21 L-15 -10 L-39 1 L-48 -29 L-53 -65Z M34 -110 L52 -107 L51 -69 L44 -55 L41 -79Z'
    : 'M-48 -113 L-25 -115 L-10 -102 L-28 -76 L-16 -62 L-24 -42 L-13 -16 L17 -11 L-10 4 L-39 1 L-46 -27 L-54 -67Z M42 -112 L53 -100 L48 -74 L36 -64 L41 -82Z', shirt.shade);
  ink(ctx, 'M-44 -103 L-36 -102 L-40 -71 L-31 -39 L-37 -13 L-24 -1 L-39 -1 L-47 -32 L-51 -63Z M-6 -10 L15 -15 L34 -10 L22 -3 L-9 3Z', shirt.deep);
  ink(ctx, rear
    ? 'M-39 -117 L-25 -123 L-12 -117 L22 -117 L42 -112 L32 -104 L9 -108 L-18 -107Z'
    : 'M-44 -115 L-26 -123 L-10 -116 L10 -102 L0 -97 L-17 -107 L-32 -104 L-47 -103Z M20 -111 L27 -122 L44 -117 L52 -110 L45 -105 L34 -110Z', trim.base);
  ink(ctx, 'M-43 -117 L-26 -124 L-13 -119 L-31 -116 L-47 -106Z M-43 -72 L-36 -29 L-39 -20 L-47 -55Z', shirt.rim);
  ink(ctx, 'M-18 -121 Q-17 -129 -14 -143 L13 -140 L18 -124 L26 -120 L11 -108 L-4 -110Z', skin.base, 3.2);
  ink(ctx, 'M-17 -126 L-13 -142 L-3 -142 L2 -132 L16 -128 L15 -118 L8 -113 L-3 -115Z', skin.shade);
  ink(ctx, rear ? 'M-17 -122 Q-1 -111 24 -121 L27 -116 Q0 -105 -19 -116Z'
    : 'M-20 -121 L0 -110 L8 -110 L24 -123 L29 -119 L10 -104 L-1 -104 L-24 -116Z', trim.deep);
  if (detailed) {
    ink(ctx, 'M-10 -96 L14 -92 L31 -99 L39 -86 L31 -79 L17 -83 L-3 -83Z M31 -29 L40 -48 L39 -34 L32 -16 L15 -11 L26 -21 L13 -20Z', shirt.light);
    ink(ctx, 'M-26 -54 L-9 -44 L-19 -45 L-14 -34 L-25 -41Z M-11 -20 L9 -25 L18 -26 L10 -20 L-9 -16Z M27 -13 L39 -22 L37 -14 L25 -7Z', shirt.middle);
  }

  ctx.save();
  ctx.translate(rear ? 2 : 8, rear ? -57 : -55);
  if (left) ctx.scale(-1, 1);
  ctx.font = 'bold 52px Impact, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6.5;
  ctx.strokeStyle = INK;
  ctx.fillStyle = '#f7faff';
  ctx.strokeText(String(player.number), 0, 0, 57);
  ctx.fillText(String(player.number), 0, 0, 57);
  ctx.restore();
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
  const rear = player.facing.y < -0.7 && player.aerialTimer <= 0;
  const detailed = u >= 10;
  const scale = u * 0.011;
  ctx.save();
  ctx.translate(screenX, screenY);
  ctx.scale(facingLeft ? -scale : scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.translate(pose.pelvisX * 100, pose.pelvisY * 116 - 6);

  const dx = Math.sin(pose.torsoAngle);
  const dy = -Math.cos(pose.torsoAngle);
  const shoulderWidth = 42 + 4 * Math.abs(player.facing.y);
  ctx.save();
  ctx.translate(dx * 103 + shoulderWidth, dy * 103);
  arm(ctx, pose.shoulderBack, pose.elbowBack, material, keeper, true, detailed);
  ctx.restore();

  leg(ctx, pose.hipBack, pose.kneeBack, pose.footBack, material, true, detailed);
  ink(ctx, 'M-36 -19 L34 -19 L37 15 Q10 29 -34 20Z', material.shorts.middle, 5);
  leg(ctx, pose.hipFront, pose.kneeFront, pose.footFront, material, false, detailed);

  ctx.save();
  ctx.rotate(pose.torsoAngle);
  jersey(ctx, player, material, facingLeft, rear, detailed);
  ctx.restore();

  ctx.save();
  ctx.translate(dx * 107 - shoulderWidth, dy * 107 + 3);
  arm(ctx, pose.shoulderFront, pose.elbowFront, material, keeper, false, detailed);
  ctx.restore();

  ctx.translate(dx * 138 + (rear ? 1 : 7), dy * 138 - 2);
  ctx.rotate(pose.torsoAngle + pose.headNod);
  ctx.scale(0.88, 0.88);
  drawPlayerHead(ctx, player, material.skin, material.trim, pose.effort, rear, detailed);
  ctx.restore();
}
