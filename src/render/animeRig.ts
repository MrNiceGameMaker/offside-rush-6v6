import { getOpponentTierProfile, HOME_CLUB } from '../engine/constants';
import { clamp, length } from '../engine/math';
import { MatchClubVisual, OpponentTier, Player } from '../engine/types';

import { INK } from './projection';
import { ink } from './ink';
import { drawPortrait } from './portraits';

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

// Limbs are drawn in local joint coordinates (100 units per rig unit).
// A shared edge at the knee and elbow keeps the cel silhouette continuous.
function leg(
  ctx: CanvasRenderingContext2D,
  angle: number,
  bend: number,
  pitch: number,
  pl: Player,
  shorts: string,
  socks: string,
  far: boolean,
) {
  const shin = angle - bend;
  ctx.save();
  ctx.translate(far ? -16 : 15, 0);
  ctx.rotate(-angle);
  ink(ctx, 'M-20 31 L20 31 L17 69 Q0 88 -16 70Z', pl.skinTone, 8);
  ink(ctx, 'M-18 40 L21 40 L16 56 L-18 64Z', '#55223755');
  ink(ctx, 'M-30 -5 L25 -6 L28 46 Q9 56 -30 47Z', shorts, 9);
  ink(ctx, 'M-26 -4 L-5 10 L-18 42 L-24 42Z', '#13152e58');
  ink(ctx, 'M-29 2 L-22 2 L-22 41 L-28 42Z', '#f3fbff');
  ctx.translate(0, 68);
  ctx.rotate(bend);
  ink(ctx, 'M-19 1 L20 1 Q23 18 12 69 L-14 69 Q-25 29 -19 1Z', socks, 8);
  ink(ctx, 'M-17 4 L-1 4 L-8 62 L-14 64Z', '#1016345c');
  ink(ctx, 'M-17 9 L17 9 L16 17 L-17 17Z', '#fff');
  ctx.translate(0, 68);
  ctx.rotate(shin * 0.35 + pitch);
  ink(ctx, 'M-18 -5 L7 -6 Q17 -12 26 -3 L42 3 Q52 8 48 18 L-21 18Z', pl.bootColor, 8);
  ink(ctx, 'M-21 9 L42 10 L44 14 L-21 14Z M-11 -2 L7 5 L23 -3 L10 10Z', '#08142f80');
  ink(ctx, 'M16 -4 L24 -1 L15 5 L7 4Z', '#fff');
  ctx.restore();
}

function arm(
  ctx: CanvasRenderingContext2D,
  angle: number,
  bend: number,
  pl: Player,
  kit: string,
  far: boolean,
) {
  ctx.save();
  ctx.rotate(-angle);
  ctx.translate(0, 52);
  ctx.rotate(bend);
  ink(ctx, 'M-16 -17 L14 -17 L15 43 L-14 46Z', pl.skinTone, 8);
  ink(ctx, 'M-12 -12 L-1 -7 L-6 36 L-12 42Z', '#63253c55');
  ctx.translate(0, 49);
  if (pl.role === 'GK') {
    ink(ctx, 'M-20 -15 L16 -20 L20 1 Q40 6 19 20 L-8 28 Q-34 24 -20 -15Z', '#fafcff', 8);
    ink(ctx, 'M-17 -9 L14 -13 L14 -4 L-17 1Z M-13 8 L12 4 L-6 19Z', '#1f96ea');
  } else {
    ink(ctx, 'M-15 -10 Q11 -28 17 -5 Q22 7 9 14 L-11 13 Q-24 7 -15 -10Z', pl.skinTone, 7);
    ink(ctx, 'M-13 1 L3 9 L-9 10Z', '#721d3888');
  }
  ctx.translate(0, -49);
  ctx.rotate(-bend);
  ctx.translate(0, -52);
  ink(ctx, 'M-25 4 Q-21 -28 12 -17 Q25 -11 24 4 L21 41 Q0 49 -23 41Z', kit, 8);
  ink(ctx, 'M-21 -2 L-3 -12 L-12 25 L-20 38Z', '#15204963');
  ink(ctx, 'M-19 28 L18 30 L17 37 L-19 36Z M-10 -13 Q15 -17 19 5 L12 4Z', far ? '#a8c6ec' : '#fff');
  ctx.restore();
}

function jersey(ctx: CanvasRenderingContext2D, pl: Player, kit: string, stripe: string, left: boolean) {
  ink(ctx, 'M-41 2 L-55 -80 Q-59 -109 -12 -108 L37 -102 Q61 -97 56 -70 L44 2 Q0 12 -41 2Z', kit, 9);
  ink(ctx, 'M-37 -3 L-49 -73 L-12 -81 L-19 -37 L1 -10 L-12 -6Z', '#0b144e66');
  ink(ctx, 'M-5 -96 L47 -81 L46 -61 L-16 -76Z M33 -6 L47 -70 L49 -52 L41 -3Z', stripe);
  ink(ctx, 'M-39 -89 L-15 -103 L17 -81 L42 -98 L49 -87 L16 -70Z M-29 -7 L14 -12 L6 -5Z', '#ffffffde');
  if (pl.isUser) ink(ctx, 'M-45 -79 L-32 -87 L-30 -51 L-43 -47Z', '#ffda29');
  ctx.save();
  ctx.translate(13, -40);
  if (left) ctx.scale(-1, 1);
  ctx.font = 'bold 58px Impact, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = INK;
  ctx.fillStyle = '#fff';
  ctx.strokeText(String(pl.number), 0, 0, 57);
  ctx.fillText(String(pl.number), 0, 0, 57);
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
  const club =
    player.team === 'home' ? (homeClubOverride ?? HOME_CLUB) : (awayClubOverride ?? awayProfile);
  const jerseyMain =
    player.recoveryTimer > 0.06 ? '#64748b' : player.role === 'GK' ? club.gkColor : club.primary;

  const shorts = player.role === 'GK' ? '#101830' : club.shorts;
  const socks = player.role === 'GK' ? club.gkColor : club.socks;
  ctx.save();
  ctx.translate(screenX, screenY);
  ctx.scale((facingLeft ? -u : u) / 100, u / 100);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.translate(pose.pelvisX * 100, pose.pelvisY * 100 - 6);
  const sx = Math.sin(pose.torsoAngle) * 96;
  const sy = -Math.cos(pose.torsoAngle) * 96;
  ctx.save();
  ctx.translate(sx + 40, sy + 16);
  arm(ctx, pose.shoulderBack, pose.elbowBack, player, jerseyMain, true);
  ctx.restore();

  leg(ctx, pose.hipBack, pose.kneeBack, pose.footBack, player, shorts, socks, true);
  ink(ctx, 'M-39 -19 L39 -19 L40 18 L-38 20Z', shorts, 8);
  leg(ctx, pose.hipFront, pose.kneeFront, pose.footFront, player, shorts, socks, false);
  ctx.save();
  ctx.rotate(pose.torsoAngle);
  jersey(ctx, player, jerseyMain, player.role === 'GK' ? '#ffffff66' : club.stripe, facingLeft);
  ctx.restore();

  ctx.save();
  ctx.translate(sx - 42, sy + 16);
  arm(ctx, pose.shoulderFront, pose.elbowFront, player, jerseyMain, false);
  ctx.restore();

  ctx.translate(sx + 6, sy - 2);
  ctx.rotate(pose.torsoAngle + pose.headNod);
  ctx.scale(1.02, 1.02);
  drawPortrait(ctx, player, pose.effort, club.stripe);
  ctx.restore();
}
