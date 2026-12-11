import { attrShotWindowBonus } from './attributes';
import {
  getTeamAttackDir,
  getUserTierProfile,
  HALF_LENGTH,
  INPUT_DEADZONE,
  PASS_MAX_ANGLE_RAD,
  PASS_MAX_RANGE,
  PASS_MIN_RANGE,
} from './constants';
import { angleBetween, clamp, dist, length, normalize, sub } from './math';
import { OpponentTier, PassTargetPreview, Player, Vec2 } from './types';

/**
 * Selects the best teammate pass target for `passer` given `aimInput`.
 * Spec rules:
 * - Neutral input returns no target (triggers Quick Shot on short release).
 * - Filters teammates by angle cone and range.
 * - Among valid teammates in a similar direction, the nearer one gets priority.
 */
export function findPassTarget(
  passer: Player,
  players: Player[],
  aimInput: Vec2,
): PassTargetPreview {
  const inputMag = length(aimInput);
  if (inputMag < INPUT_DEADZONE) {
    return { targetId: null, score: Infinity, isNeutralInput: true };
  }

  const aimDir = normalize(aimInput);
  let bestId: string | null = null;
  let bestScore = Infinity;

  for (const candidate of players) {
    if (candidate.id === passer.id || candidate.team !== passer.team) continue;

    const toCandidate = sub(candidate.pos, passer.pos);
    const d = length(toCandidate);
    if (d < PASS_MIN_RANGE || d > PASS_MAX_RANGE) continue;

    const angle = angleBetween(aimDir, toCandidate);
    if (angle > PASS_MAX_ANGLE_RAD) continue;

    // Nearer teammate wins strongly when two targets lie in a similar direction
    const score = d + angle * 4.0;
    if (score < bestScore) {
      bestScore = score;
      bestId = candidate.id;
    }
  }

  return {
    targetId: bestId,
    score: bestScore,
    isNeutralInput: false,
  };
}

/**
 * Computes shooting difficulty [0..1] and corresponding sweet-spot width [0.13..0.36].
 * Running fast, tight angle, or close defender pressure narrows the accuracy zone.
 */
export function computeShotWindow(
  shooter: Player,
  players: Player[],
  aimDir: Vec2,
  half: 1 | 2 = 1,
  userTier: OpponentTier = 3,
  finishingUpgrade = 0,
): { difficulty: number; sweetSpotWidth: number } {
  const targetGoalX = getTeamAttackDir(shooter.team, half) * HALF_LENGTH;
  const goalCenter = { x: targetGoalX, y: 0 };
  const toGoal = sub(goalCenter, shooter.pos);
  const distToGoal = length(toGoal);

  // 1. Movement speed penalty (stopping before shooting gives a bigger sweet spot)
  const speedRatio = clamp(length(shooter.vel) / Math.max(shooter.maxSpeed, 0.1), 0, 1);

  // 2. Angle difficulty: off-axis aim or tight wide angle near byline
  const aimAngleOffGoal = angleBetween(aimDir, toGoal);
  const bylineTightness = clamp(Math.abs(shooter.pos.y) / 14, 0, 1) * clamp(1 - distToGoal / 24, 0, 1);
  const anglePenalty = clamp(aimAngleOffGoal / (Math.PI * 0.65), 0, 1) * 0.55 + bylineTightness * 0.45;

  // 3. Defender pressure within 4.2m
  let nearestOppDist = Infinity;
  for (const p of players) {
    if (p.team === shooter.team) continue;
    const d = dist(shooter.pos, p.pos);
    if (d < nearestOppDist) nearestOppDist = d;
  }
  const pressurePenalty = clamp((4.2 - nearestOppDist) / 3.2, 0, 1);
  // 4. Stamina fatigue penalty: only kicks in heavily once energy is nearly empty (<15%)!
  const fatiguePenalty = shooter.stamina < 15 ? clamp((15 - shooter.stamina) / 15, 0, 1) * 0.4 : 0;

  const difficulty = clamp(
    speedRatio * 0.34 + anglePenalty * 0.32 + pressurePenalty * 0.36 + fatiguePenalty,
    0,
    1,
  );

  // Sweet spot narrows from 0.36 (calm, open) down to 0.13, plus Finishing attribute & userTier!
  const tierBonus = shooter.isUser
    ? finishingUpgrade > 0
      ? getUserTierProfile(userTier).shotWindowBonus + finishingUpgrade * 0.016
      : shooter.attrs
        ? (getUserTierProfile(userTier).shotWindowBonus + attrShotWindowBonus(shooter.attrs.finishing)) * 0.5
        : getUserTierProfile(userTier).shotWindowBonus
    : 0;
  const sweetSpotWidth = clamp(0.4 - difficulty * 0.21 + tierBonus, 0.14, 0.52);

  return { difficulty, sweetSpotWidth };
}
