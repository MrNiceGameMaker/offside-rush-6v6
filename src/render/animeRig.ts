import { getOpponentTierProfile, HOME_CLUB } from '../engine/constants';
import { clamp, length } from '../engine/math';
import { MatchClubVisual, OpponentTier, Player } from '../engine/types';

const INK = '#080c16';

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

  // 1. OVERHEAD BICYCLE SCISSOR KICK (Iconic MISL / Captain Tsubasa mid-air scissor!)
  if (player.aerialMove === 'bicycle' && player.aerialTimer > 0) {
    const p = 1 - player.aerialTimer / Math.max(0.01, player.aerialDuration);
    const arc = Math.sin(p * Math.PI);
    // Smoothly invert torso backward (-2.05 rad ~ -118 deg) at peak and scissor kicking leg skyward!
    const scissorSnap = clamp((p - 0.18) / 0.32, 0, 1);
    const tuckOut = clamp((p - 0.72) / 0.28, 0, 1);
    const torsoAngle = lerpAngle(-2.05 * Math.sin(Math.min(1, p * 1.45) * Math.PI * 0.5), -0.4, tuckOut);

    return {
      pelvisX: 0,
      pelvisY: -1.45 - arc * 1.95,
      torsoAngle,
      headNod: 0.35,
      // Supporting leg chambered first, then scissors down
      hipBack: lerpAngle(1.15, -0.35, scissorSnap),
      kneeBack: lerpAngle(1.25, 0.75, scissorSnap),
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
    return {
      pelvisX: 0.1,
      pelvisY: -0.95 - arc * 0.75,
      torsoAngle: 1.22,
      headNod: -0.25,
      hipBack: -1.18,
      kneeBack: 0.3,
      footBack: 0.25,
      hipFront: -0.88,
      kneeFront: 0.65,
      footFront: 0.2,
      // Both gloved arms stretched full-length forward!
      shoulderBack: 2.35,
      elbowBack: -0.15,
      shoulderFront: 2.5,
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
    const bounce = Math.abs(Math.cos(ph)) * 0.24 * speedRatio;

    // Front leg (phase = ph), Back leg (phase = ph + PI)
    const swingAmp = (0.55 + 0.45 * speedRatio) * 0.92;
    const hipF = s * swingAmp;
    const hipB = -s * swingAmp;

    // Realistic knee flexion: knee bends sharply when leg swings forward (c > 0) & cushions at stance
    const kneeF = (Math.max(0, c) * 1.25 + 0.18) * speedRatio + 0.12 * (1 - speedRatio);
    const kneeB = (Math.max(0, -c) * 1.25 + 0.18) * speedRatio + 0.12 * (1 - speedRatio);

    return {
      pelvisX: 0,
      pelvisY: -1.44 - bounce,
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
    shoulderBack: -0.12,
    elbowBack: -0.55 - breath * 0.04,
    shoulderFront: 0.16,
    elbowFront: -0.62 - breath * 0.04,
    effort: 0,
  };
}

function drawTaperedSegment(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  r0: number,
  r1: number,
  fill: string,
  shadowColor?: string,
  outlineWidth = 1.8,
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 0.001;
  const nx = -dy / len;
  const ny = dx / len;

  ctx.beginPath();
  ctx.moveTo(x0 + nx * r0, y0 + ny * r0);
  ctx.lineTo(x1 + nx * r1, y1 + ny * r1);
  ctx.arc(x1, y1, r1, Math.atan2(ny, nx), Math.atan2(-ny, -nx));
  ctx.lineTo(x0 - nx * r0, y0 - ny * r0);
  ctx.arc(x0, y0, r0, Math.atan2(-ny, -nx), Math.atan2(ny, nx));
  ctx.closePath();

  ctx.fillStyle = fill;
  ctx.fill();

  if (shadowColor) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = shadowColor;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x1 - nx * r1 * 1.2, y1 - ny * r1 * 1.2);
    ctx.lineTo(x0 - nx * r0 * 1.2, y0 - ny * r0 * 1.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.strokeStyle = INK;
  ctx.lineWidth = outlineWidth;
  ctx.stroke();
}

function drawArticulatedLeg(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  hipY: number,
  hipAngle: number,
  kneeBend: number,
  footPitch: number,
  u: number,
  player: Player,
  shortsColor: string,
  sockColor: string,
  accentColor: string,
  isBackLeg: boolean,
): void {
  const thighLen = 0.68 * u;
  const shinLen = 0.72 * u;

  // Hip angle: 0 = straight down (+Y), + = forward (+X)
  const kneeX = hipX + Math.sin(hipAngle) * thighLen;
  const kneeY = hipY + Math.cos(hipAngle) * thighLen;

  // Knee bends backward (subtracting from forward hipAngle)
  const shinAngle = hipAngle - kneeBend;
  const ankleX = kneeX + Math.sin(shinAngle) * shinLen;
  const ankleY = kneeY + Math.cos(shinAngle) * shinLen;

  const skinBase = player.skinTone;
  const skinShade = 'rgba(120, 62, 28, 0.26)';
  const dimOverlay = isBackLeg ? 'rgba(8, 12, 22, 0.22)' : undefined;

  // 1. Bare muscular lower thigh / knee
  drawTaperedSegment(
    ctx,
    hipX,
    hipY,
    kneeX,
    kneeY,
    0.23 * u,
    0.17 * u,
    skinBase,
    dimOverlay ?? skinShade,
    1.7,
  );

  // 2. Flared athletic shorts leg covering upper 68% of thigh (with crisp side trim like anime sprite!)
  const shortEndX = hipX + Math.sin(hipAngle) * (thighLen * 0.68);
  const shortEndY = hipY + Math.cos(hipAngle) * (thighLen * 0.68);
  drawTaperedSegment(
    ctx,
    hipX,
    hipY,
    shortEndX,
    shortEndY,
    0.29 * u,
    0.26 * u,
    shortsColor,
    dimOverlay ?? 'rgba(8, 12, 22, 0.24)',
    1.8,
  );

  // 3. Calf & ribbed football sock with twin top stripes
  const sockTopX = kneeX + Math.sin(shinAngle) * (shinLen * 0.12);
  const sockTopY = kneeY + Math.cos(shinAngle) * (shinLen * 0.12);
  drawTaperedSegment(
    ctx,
    sockTopX,
    sockTopY,
    ankleX,
    ankleY,
    0.18 * u,
    0.13 * u,
    sockColor,
    dimOverlay ?? 'rgba(8, 12, 22, 0.25)',
    1.7,
  );

  // Twin white anime sock stripes near top of sock
  const stripeX = kneeX + Math.sin(shinAngle) * (shinLen * 0.24);
  const stripeY = kneeY + Math.cos(shinAngle) * (shinLen * 0.24);
  const nx = Math.cos(shinAngle);
  const ny = -Math.sin(shinAngle);
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = Math.max(1.4, 0.08 * u);
  ctx.beginPath();
  ctx.moveTo(stripeX - nx * 0.16 * u, stripeY - ny * 0.16 * u);
  ctx.lineTo(stripeX + nx * 0.16 * u, stripeY + ny * 0.16 * u);
  ctx.stroke();

  // 4. Sculpted angled football cleat with studs & swoosh
  ctx.save();
  ctx.translate(ankleX, ankleY);
  ctx.rotate(-shinAngle * 0.65 + footPitch);

  const bootL = 0.44 * u;
  const bootH = 0.2 * u;
  ctx.fillStyle = player.bootColor;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(-bootL * 0.35, -bootH * 0.45);
  ctx.lineTo(bootL * 0.3, -bootH * 0.35);
  ctx.quadraticCurveTo(bootL * 0.72, -bootH * 0.1, bootL * 0.68, bootH * 0.48);
  ctx.lineTo(-bootL * 0.38, bootH * 0.48);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cleat stripe accent
  ctx.strokeStyle = player.isUser ? '#ffffff' : '#94a3b8';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-bootL * 0.12, -bootH * 0.1);
  ctx.lineTo(bootL * 0.28, bootH * 0.22);
  ctx.stroke();

  ctx.restore();
}

function drawArticulatedArm(
  ctx: CanvasRenderingContext2D,
  shX: number,
  shY: number,
  shAngle: number,
  elbowBend: number,
  u: number,
  player: Player,
  jerseyColor: string,
  isBackArm: boolean,
): void {
  const upperLen = 0.52 * u;
  const foreLen = 0.5 * u;

  const elbX = shX + Math.sin(shAngle) * upperLen;
  const elbY = shY + Math.cos(shAngle) * upperLen;

  // Elbow bends forward (subtracting negative elbowBend increases forward angle)
  const foreAngle = shAngle - elbowBend;
  const wristX = elbX + Math.sin(foreAngle) * foreLen;
  const wristY = elbY + Math.cos(foreAngle) * foreLen;

  const dim = isBackArm ? 'rgba(8, 12, 22, 0.24)' : 'rgba(120, 62, 28, 0.22)';

  // Forearm
  drawTaperedSegment(ctx, elbX, elbY, wristX, wristY, 0.15 * u, 0.12 * u, player.skinTone, dim, 1.6);

  // Jersey sleeve on upper arm with white cuff
  const sleeveEndX = shX + Math.sin(shAngle) * (upperLen * 0.82);
  const sleeveEndY = shY + Math.cos(shAngle) * (upperLen * 0.82);
  drawTaperedSegment(
    ctx,
    shX,
    shY,
    sleeveEndX,
    sleeveEndY,
    0.21 * u,
    0.18 * u,
    jerseyColor,
    isBackArm ? 'rgba(8, 12, 22, 0.28)' : 'rgba(8, 12, 22, 0.18)',
    1.7,
  );

  // Hand / Fist (or chunky white-and-cyan Goalkeeper Glove!)
  ctx.save();
  ctx.translate(wristX, wristY);
  if (player.role === 'GK') {
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.arc(0, 0, 0.22 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(-0.04 * u, -0.02 * u, 0.11 * u, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = player.skinTone;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 0.14 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawAnimeHeadAndHair(
  ctx: CanvasRenderingContext2D,
  u: number,
  player: Player,
  effort: number,
): void {
  const hr = 0.5 * u;

  // Neck with cel chin-shadow
  ctx.fillStyle = player.skinTone;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-0.14 * u, -0.22 * u, 0.28 * u, 0.28 * u, 2);
  ctx.fill();
  ctx.stroke();

  // Back hair layer behind ear/neck
  ctx.fillStyle = player.hairColor;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(-hr * 0.18, -hr * 0.85, hr * 0.96, Math.PI * 0.65, Math.PI * 1.55);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 3/4 Anime head contour (sculpted jaw & pointed chin facing right!)
  const hy = -hr * 0.82;
  ctx.fillStyle = player.skinTone;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(-hr * 0.82, hy - hr * 0.15);
  ctx.quadraticCurveTo(-hr * 0.85, hy - hr * 0.98, 0, hy - hr * 0.98);
  ctx.quadraticCurveTo(hr * 0.92, hy - hr * 0.95, hr * 0.88, hy - hr * 0.05);
  ctx.quadraticCurveTo(hr * 0.85, hy + hr * 0.62, hr * 0.25, hy + hr * 0.95);
  ctx.quadraticCurveTo(-hr * 0.45, hy + hr * 0.85, -hr * 0.76, hy + hr * 0.25);
  ctx.closePath();
  ctx.fill();

  // Warm anime cheek/jaw cel-shadow on left side
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(140, 72, 32, 0.22)';
  ctx.fillRect(-hr, hy - hr, hr * 0.58, hr * 2.1);
  ctx.restore();
  ctx.stroke();

  // Ear
  ctx.fillStyle = player.skinTone;
  ctx.beginPath();
  ctx.arc(-hr * 0.58, hy + hr * 0.08, hr * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Expressive anime eyes (3/4 view looking right)
  const eyeY = hy + hr * 0.04;
  // White sclera
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(hr * 0.05, eyeY - hr * 0.14, hr * 0.3, hr * 0.24);
  ctx.fillRect(hr * 0.52, eyeY - hr * 0.13, hr * 0.24, hr * 0.22);
  // Iris & pupil
  ctx.fillStyle = player.isUser ? '#0284c7' : '#1e293b';
  ctx.fillRect(hr * 0.16, eyeY - hr * 0.12, hr * 0.17, hr * 0.21);
  ctx.fillRect(hr * 0.58, eyeY - hr * 0.11, hr * 0.15, hr * 0.19);
  ctx.fillStyle = INK;
  ctx.fillRect(hr * 0.21, eyeY - hr * 0.08, hr * 0.09, hr * 0.13);
  ctx.fillRect(hr * 0.62, eyeY - hr * 0.07, hr * 0.08, hr * 0.12);
  // Crisp white anime eye catchlight
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(hr * 0.16, eyeY - hr * 0.1, hr * 0.07, hr * 0.07);
  ctx.fillRect(hr * 0.58, eyeY - hr * 0.09, hr * 0.06, hr * 0.06);

  // Determined angled anime eyebrows
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.9;
  const browTilt = 0.08 + effort * 0.12;
  ctx.beginPath();
  ctx.moveTo(hr * 0.02, eyeY - hr * (0.28 - browTilt));
  ctx.lineTo(hr * 0.36, eyeY - hr * (0.19 + browTilt * 0.5));
  ctx.moveTo(hr * 0.5, eyeY - hr * (0.19 + browTilt * 0.4));
  ctx.lineTo(hr * 0.78, eyeY - hr * (0.27 - browTilt));
  ctx.stroke();

  // Fierce anime grit teeth / mouth during effort (shots, tackles, headers!)
  if (effort > 0.55) {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(hr * 0.18, hy + hr * 0.44, hr * 0.36, hr * 0.18, 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(hr * 0.22, hy + hr * 0.52);
    ctx.lineTo(hr * 0.48, hy + hr * 0.49);
    ctx.stroke();
  }

  // Layered Anime Hair Silhouettes
  ctx.fillStyle = player.hairColor;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.9;
  ctx.lineJoin = 'round';

  if (player.hairStyle === 'spiky') {
    // Blue Lock / Tsubasa multi-tuft protagonist spiky hair!
    ctx.beginPath();
    ctx.moveTo(-hr * 0.92, hy + hr * 0.05);
    ctx.lineTo(-hr * 1.38, hy - hr * 0.35);
    ctx.lineTo(-hr * 0.85, hy - hr * 0.55);
    ctx.lineTo(-hr * 1.25, hy - hr * 1.05);
    ctx.lineTo(-hr * 0.55, hy - hr * 0.92);
    ctx.lineTo(-hr * 0.62, hy - hr * 1.55);
    ctx.lineTo(-hr * 0.05, hy - hr * 1.08);
    ctx.lineTo(hr * 0.35, hy - hr * 1.62);
    ctx.lineTo(hr * 0.58, hy - hr * 1.02);
    ctx.lineTo(hr * 1.22, hy - hr * 1.18);
    ctx.lineTo(hr * 0.88, hy - hr * 0.58);
    ctx.lineTo(hr * 1.18, hy - hr * 0.22);
    // Front bangs over forehead
    ctx.lineTo(hr * 0.68, hy - hr * 0.28);
    ctx.lineTo(hr * 0.45, hy - hr * 0.04);
    ctx.lineTo(hr * 0.25, hy - hr * 0.32);
    ctx.lineTo(-hr * 0.05, hy - hr * 0.08);
    ctx.lineTo(-hr * 0.35, hy - hr * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glossy anime zig-zag highlight ribbon on hair
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-hr * 0.55, hy - hr * 0.72);
    ctx.lineTo(-hr * 0.15, hy - hr * 0.88);
    ctx.lineTo(hr * 0.15, hy - hr * 0.74);
    ctx.lineTo(hr * 0.52, hy - hr * 0.86);
    ctx.stroke();
  } else if (player.hairStyle === 'band') {
    ctx.beginPath();
    ctx.arc(0, hy - hr * 0.18, hr * 1.04, Math.PI * 0.92, Math.PI * 2.08);
    ctx.lineTo(hr * 1.1, hy - hr * 0.55);
    ctx.lineTo(hr * 0.4, hy - hr * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Headband with fluttering anime ribbon tails!
    const bandColor = player.team === 'home' ? '#facc15' : '#38bdf8';
    ctx.fillStyle = bandColor;
    ctx.beginPath();
    ctx.roundRect(-hr * 0.98, hy - hr * 0.52, hr * 1.96, hr * 0.28, 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-hr * 0.95, hy - hr * 0.42);
    ctx.lineTo(-hr * 1.55, hy - hr * 0.62);
    ctx.lineTo(-hr * 1.42, hy - hr * 0.28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (player.hairStyle === 'swept') {
    ctx.beginPath();
    ctx.moveTo(-hr * 0.95, hy + hr * 0.05);
    ctx.lineTo(-hr * 1.32, hy - hr * 0.55);
    ctx.lineTo(-hr * 0.75, hy - hr * 1.15);
    ctx.lineTo(hr * 0.15, hy - hr * 1.38);
    ctx.lineTo(hr * 1.12, hy - hr * 0.92);
    ctx.lineTo(hr * 0.85, hy - hr * 0.25);
    ctx.lineTo(hr * 0.35, hy - hr * 0.18);
    ctx.lineTo(-hr * 0.25, hy - hr * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Layered athletic bangs
    ctx.beginPath();
    ctx.arc(0, hy - hr * 0.18, hr * 1.02, Math.PI * 0.95, Math.PI * 2.05);
    ctx.lineTo(hr * 0.55, hy - hr * 0.12);
    ctx.lineTo(hr * 0.18, hy - hr * 0.35);
    ctx.lineTo(-hr * 0.22, hy - hr * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

/**
 * Draws a fully articulated 15-joint cel-shaded 2D anime footballer at `(screenX, screenY)`
 * where `u` is 1 character unit (`~player.radius * ppm * scale`).
 */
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
    player.team === 'home'
      ? (homeClubOverride ?? HOME_CLUB)
      : (awayClubOverride ?? awayProfile);
  const jerseyMain =
    player.recoveryTimer > 0.06 ? '#64748b' : player.role === 'GK' ? club.gkColor : club.primary;
  const jerseyDark =
    player.recoveryTimer > 0.06
      ? '#475569'
      : player.role === 'GK'
        ? '#b45309'
        : 'rgba(15, 23, 42, 0.34)';
  const shortsColor = player.role === 'GK' ? '#1e293b' : club.shorts;
  const sockColor = player.role === 'GK' ? '#1e293b' : club.socks;

  ctx.save();
  ctx.translate(screenX, screenY);
  if (facingLeft) {
    ctx.scale(-1, 1);
  }

  const px = pose.pelvisX * u;
  const py = pose.pelvisY * u;

  const torsoLen = 0.96 * u;
  const shoulderCenterX = px + Math.sin(pose.torsoAngle) * torsoLen;
  const shoulderCenterY = py - Math.cos(pose.torsoAngle) * torsoLen;

  // 1. BACK ARM (behind torso)
  drawArticulatedArm(
    ctx,
    shoulderCenterX - 0.1 * u,
    shoulderCenterY + 0.08 * u,
    pose.shoulderBack,
    pose.elbowBack,
    u,
    player,
    jerseyDark,
    true,
  );

  // 2. BACK LEG (behind pelvis)
  drawArticulatedLeg(
    ctx,
    px - 0.12 * u,
    py,
    pose.hipBack,
    pose.kneeBack,
    pose.footBack,
    u,
    player,
    shortsColor,
    sockColor,
    '#ffffff',
    true,
  );

  // 3. SHORTS PELVIS / WAIST
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(pose.torsoAngle * 0.45);
  ctx.fillStyle = shortsColor;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-0.36 * u, -0.22 * u, 0.72 * u, 0.42 * u, 0.12 * u);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 4. TORSO (V-Tapered Anime Football Jersey with White Side Panel & V-Collar!)
  ctx.save();
  ctx.translate(px, py - 0.08 * u);
  ctx.rotate(pose.torsoAngle);

  const wBot = 0.35 * u;
  const wTop = 0.48 * u;
  const hTorso = 0.98 * u;

  ctx.beginPath();
  ctx.moveTo(-wBot, 0);
  ctx.lineTo(-wTop, -hTorso + 0.12 * u);
  ctx.quadraticCurveTo(0, -hTorso - 0.06 * u, wTop, -hTorso + 0.12 * u);
  ctx.lineTo(wBot, 0);
  ctx.closePath();

  ctx.fillStyle = jerseyMain;
  ctx.fill();

  ctx.save();
  ctx.clip();
  // Cel-shaded back shadow half
  ctx.fillStyle = jerseyDark;
  ctx.fillRect(-wTop - 2, -hTorso - 4, wTop * 0.78, hTorso + 8);
  // Crisp white anime side panel & shoulder piping (matches player-home.jpg!)
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(wBot * 0.42, 0);
  ctx.lineTo(wTop * 0.55, -hTorso * 0.68);
  ctx.lineTo(wTop * 1.05, -hTorso * 0.85);
  ctx.lineTo(wBot * 0.92, 0);
  ctx.closePath();
  ctx.fill();
  // Rim-light on leading chest edge
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.fillRect(wTop * 0.65, -hTorso, wTop * 0.35, hTorso);
  ctx.restore();

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.0;
  ctx.stroke();

  // Crisp White V-Neck Collar
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.8, 0.1 * u);
  ctx.beginPath();
  ctx.moveTo(-0.16 * u, -hTorso + 0.06 * u);
  ctx.lineTo(0.05 * u, -hTorso + 0.26 * u);
  ctx.lineTo(0.22 * u, -hTorso + 0.05 * u);
  ctx.stroke();

  // Jersey Number (kept upright-readable on chest/side)
  ctx.save();
  if (facingLeft) {
    ctx.scale(-1, 1);
  }
  ctx.font = `900 ${Math.max(8, Math.round(0.46 * u))}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = INK;
  ctx.strokeText(String(player.number), 0, -hTorso * 0.46);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(player.number), 0, -hTorso * 0.46);
  ctx.restore();

  // 5. HEAD & LAYERED ANIME HAIR (attached at top of torso)
  ctx.save();
  ctx.translate(0.04 * u, -hTorso + 0.02 * u);
  ctx.rotate(pose.headNod);
  drawAnimeHeadAndHair(ctx, u, player, pose.effort);
  ctx.restore();

  ctx.restore();

  // 6. FRONT LEG (in front of torso/shorts for dynamic 3/4 depth!)
  drawArticulatedLeg(
    ctx,
    px + 0.1 * u,
    py + 0.02 * u,
    pose.hipFront,
    pose.kneeFront,
    pose.footFront,
    u,
    player,
    shortsColor,
    sockColor,
    '#ffffff',
    false,
  );

  // 7. FRONT ARM (in front of chest)
  drawArticulatedArm(
    ctx,
    shoulderCenterX + 0.06 * u,
    shoulderCenterY + 0.1 * u,
    pose.shoulderFront,
    pose.elbowFront,
    u,
    player,
    jerseyMain,
    false,
  );

  ctx.restore();
}
