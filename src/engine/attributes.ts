import { clamp } from './math';
import { OpponentTier, PlayerAttributes, PlayerRole, UserAttributes } from './types';

export type AttributeKey = keyof PlayerAttributes;
export type UserAttributeKey = keyof UserAttributes;

export const USER_ATTRIBUTE_KEYS: UserAttributeKey[] = [
  'pace',
  'acceleration',
  'burstPower',
  'stamina',
  'recovery',
  'dribbling',
  'tricks',
  'shotPower',
  'finishing',
  'leadership',
];

export const USER_ATTRIBUTE_META: Record<
  UserAttributeKey,
  { label: string; short: string; description: string }
> = {
  pace: { label: 'Pace', short: 'PAC', description: 'Top running speed across the pitch' },
  acceleration: { label: 'Acceleration', short: 'ACC', description: 'Explosive first step and sharp direction changes' },
  burstPower: { label: 'Burst Power', short: 'BST', description: 'Dash speed, duration, and shorter Burst cooldown' },
  stamina: { label: 'Stamina', short: 'STA', description: 'Slower energy drain (at 0% stamina speed drops by 50%!)' },
  recovery: { label: 'Recovery', short: 'REC', description: 'Faster stamina recharge when slowing down & quicker tackle recovery' },
  dribbling: { label: 'Dribbling', short: 'DRI', description: 'Faster speed with the ball and crisp first-touch control' },
  tricks: { label: 'Tricks & Feints', short: 'TRK', description: 'Makes defenders & keepers buy your Feints, Roulettes & Fake Shots' },
  shotPower: { label: 'Shot Power', short: 'PWR', description: 'Harder shots, diving headers, and overhead bicycle rockets' },
  finishing: { label: 'Finishing', short: 'FIN', description: 'Wider green accuracy zone in shots and Slow-Mo aerial QTE' },
  leadership: { label: 'Leadership', short: 'LDR', description: 'Teammates pass to you faster and through tighter lanes when you Call' },
};

export function getUserOverallRating(attrs: UserAttributes): number {
  return (
    attrs.pace +
    attrs.acceleration +
    attrs.burstPower +
    attrs.stamina +
    attrs.recovery +
    attrs.dribbling +
    attrs.tricks +
    attrs.shotPower +
    attrs.finishing +
    attrs.leadership
  );
}

/** Starting attributes for a young 16-year-old Division 4 wonderkid (exact 20/200 OVR) */
export function createRookieUserAttributes(): UserAttributes {
  return {
    pace: 2,
    acceleration: 2,
    burstPower: 2,
    stamina: 2,
    recovery: 2,
    dribbling: 2,
    tricks: 2,
    shotPower: 2,
    finishing: 2,
    leadership: 2,
  };
}

/** The GOAT: MaraPele's retirement match attributes — 20 in every single category (200/200 OVR)! */
export function createMaraPeleAttributes(): UserAttributes {
  return {
    pace: 20,
    acceleration: 20,
    burstPower: 20,
    stamina: 20,
    recovery: 20,
    dribbling: 20,
    tricks: 20,
    shotPower: 20,
    finishing: 20,
    leadership: 20,
  };
}

/** Maps a UserAttributes profile to a compatible PlayerAttributes fallback for shared helpers */
export function userAttrsToBotView(u: UserAttributes): PlayerAttributes {
  return {
    pace: u.pace,
    acceleration: u.acceleration,
    dribbling: u.dribbling,
    passing: Math.round((u.dribbling + u.leadership) * 0.5),
    vision: u.leadership,
    finishing: u.finishing,
    composure: u.leadership,
    offTheBall: u.stamina,
    tackling: u.recovery,
    marking: u.leadership,
  };
}

export const ATTRIBUTE_KEYS: AttributeKey[] = [
  'pace',
  'acceleration',
  'dribbling',
  'passing',
  'vision',
  'finishing',
  'composure',
  'offTheBall',
  'tackling',
  'marking',
];

export const ATTRIBUTE_META: Record<
  AttributeKey,
  { label: string; short: string; description: string }
> = {
  pace: { label: 'Pace', short: 'PAC', description: 'Top sprint speed across the arena' },
  acceleration: { label: 'Acceleration', short: 'ACC', description: 'Explosive first step and Burst speed' },
  dribbling: { label: 'Dribbling', short: 'DRI', description: 'Close control, quick turns, and skill-move flair' },
  passing: { label: 'Passing', short: 'PAS', description: 'Pass velocity and directional consistency' },
  vision: { label: 'Vision', short: 'VIS', description: 'Spotting open teammates and through-balls' },
  finishing: { label: 'Finishing', short: 'FIN', description: 'Shot accuracy window, corner aim, and power' },
  composure: { label: 'Composure', short: 'CMP', description: 'Calm decisions and accuracy under defender pressure' },
  offTheBall: { label: 'Off the Ball', short: 'OTB', description: 'Finding open pockets and timing runs in behind' },
  tackling: { label: 'Tackling', short: 'TAC', description: 'Clean steals, lunge timing, and recovery' },
  marking: { label: 'Marking', short: 'MRK', description: 'Defensive positioning (or GK reflexes & reach)' },
};

export function getOverallRating(attrs: PlayerAttributes): number {
  return (
    attrs.pace +
    attrs.acceleration +
    attrs.dribbling +
    attrs.passing +
    attrs.vision +
    attrs.finishing +
    attrs.composure +
    attrs.offTheBall +
    attrs.tackling +
    attrs.marking
  );
}

/**
 * Maximum level any single attribute can reach at a given player age.
 * Prevents a 16-year-old from maxing Pace to 20 immediately and encourages balanced growth!
 */
export function getAgeAttributeCap(age: number): number {
  if (age < 18) return 7;
  if (age < 20) return 10;
  if (age < 22) return 12;
  if (age < 24) return 14;
  if (age < 26) return 16;
  if (age < 28) return 18;
  return 20;
}

/**
 * Long-career TP cost curve (Age 16 -> 34):
 * Total cost from 20 OVR to 200 OVR = 630 TP (~15-16 elite seasons -> peak 200 OVR around age 31-32!).
 */
export function getAttributeUpgradeCost(currentVal: number): number {
  if (currentVal >= 20) return Infinity;
  if (currentVal < 5) return 1;
  if (currentVal < 9) return 2;
  if (currentVal < 13) return 3;
  if (currentVal < 16) return 4;
  if (currentVal < 18) return 6;
  return 8;
}

/** Deterministic PRNG helper in [0, 1) */
function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/** Role weights so strikers lean toward finishing/pace, defenders toward tackling/marking, etc. */
const ROLE_WEIGHTS: Record<PlayerRole, Record<AttributeKey, number>> = {
  GK: {
    pace: 0.75,
    acceleration: 0.9,
    dribbling: 0.35,
    passing: 0.95,
    vision: 0.85,
    finishing: 0.2,
    composure: 1.35,
    offTheBall: 0.3,
    tackling: 0.9,
    marking: 1.85, // Represents GK Reflexes & Positioning
  },
  LD: {
    pace: 0.95,
    acceleration: 0.95,
    dribbling: 0.7,
    passing: 0.95,
    vision: 0.8,
    finishing: 0.45,
    composure: 1.05,
    offTheBall: 0.65,
    tackling: 1.65,
    marking: 1.65,
  },
  RD: {
    pace: 1.0,
    acceleration: 0.95,
    dribbling: 0.7,
    passing: 0.95,
    vision: 0.8,
    finishing: 0.45,
    composure: 1.05,
    offTheBall: 0.65,
    tackling: 1.6,
    marking: 1.65,
  },
  CM: {
    pace: 0.9,
    acceleration: 0.9,
    dribbling: 1.2,
    passing: 1.5,
    vision: 1.55,
    finishing: 0.85,
    composure: 1.25,
    offTheBall: 1.15,
    tackling: 0.9,
    marking: 0.85,
  },
  W: {
    pace: 1.55,
    acceleration: 1.5,
    dribbling: 1.45,
    passing: 0.95,
    vision: 0.95,
    finishing: 1.15,
    composure: 0.9,
    offTheBall: 1.3,
    tackling: 0.45,
    marking: 0.4,
  },
  ST: {
    pace: 1.3,
    acceleration: 1.25,
    dribbling: 1.15,
    passing: 0.8,
    vision: 0.85,
    finishing: 1.65,
    composure: 1.3,
    offTheBall: 1.45,
    tackling: 0.35,
    marking: 0.3,
  },
};

/**
 * Generates a realistic Manager-style 10-attribute profile summing closely to `targetOvr` (10..200).
 * Allows spiky specialists (e.g., a 100-OVR winger with 18 Pace and 2 Tackling) while respecting role.
 */
export function generatePlayerAttributes(
  targetOvr: number,
  role: PlayerRole,
  seed: number,
): PlayerAttributes {
  const clampedTarget = clamp(Math.round(targetOvr), 10, 200);
  const baseWeights = ROLE_WEIGHTS[role];

  // Give each player 2–3 random "spike" or "weakness" multipliers so teammates feel distinct!
  const weights: Record<AttributeKey, number> = {} as Record<AttributeKey, number>;
  let weightSum = 0;
  ATTRIBUTE_KEYS.forEach((k, idx) => {
    const r = seededRand(seed * 31 + idx * 17 + 5);
    // Wide variance [0.35 .. 1.75] creates memorable specialists (e.g. fast but raw finisher)
    const variance = 0.35 + r * 1.4;
    const w = baseWeights[k] * variance;
    weights[k] = w;
    weightSum += w;
  });

  // Start every stat at 1 (minimum), distribute remaining (clampedTarget - 10) points
  const attrs: PlayerAttributes = {
    pace: 1,
    acceleration: 1,
    dribbling: 1,
    passing: 1,
    vision: 1,
    finishing: 1,
    composure: 1,
    offTheBall: 1,
    tackling: 1,
    marking: 1,
  };

  let remaining = clampedTarget - 10;
  // First proportional pass
  for (const k of ATTRIBUTE_KEYS) {
    const share = Math.floor((weights[k] / weightSum) * remaining);
    const add = Math.min(19, share);
    attrs[k] += add;
  }

  // Recompute remaining and top up / trim cleanly to hit exact targetOvr
  remaining = clampedTarget - getOverallRating(attrs);
  const sortedByWeight = [...ATTRIBUTE_KEYS].sort((a, b) => weights[b] - weights[a]);
  let guard = 0;
  while (remaining > 0 && guard < 300) {
    const k = sortedByWeight[guard % sortedByWeight.length];
    if (attrs[k] < 20) {
      attrs[k] += 1;
      remaining -= 1;
    }
    guard += 1;
  }
  while (remaining < 0 && guard < 600) {
    const k = sortedByWeight[sortedByWeight.length - 1 - (guard % sortedByWeight.length)];
    if (attrs[k] > 1) {
      attrs[k] -= 1;
      remaining += 1;
    }
    guard += 1;
  }

  return attrs;
}

/**
 * Distributes a club's total 6-player `teamBudget` (e.g., 1000 for a Div 1 giant, 240 for a Div 4 minnow)
 * across its 6 squad slots with realistic star/weak-link variance (e.g., four ~180s and one ~120).
 */
export function distributeTeamBudget(
  teamBudget: number,
  roles: PlayerRole[],
  clubSeed: number,
): PlayerAttributes[] {
  const n = roles.length;
  const avg = teamBudget / Math.max(1, n);

  // Create asymmetric slot multipliers (1 star +20%, 1 weak link -25%, rest varied)
  const rawMults = roles.map((_, i) => {
    const r = seededRand(clubSeed * 53 + i * 19 + 11);
    return 0.72 + r * 0.52; // [0.72 .. 1.24]
  });
  const multSum = rawMults.reduce((a, b) => a + b, 0);

  // Target per-player OVRs preserving exact teamBudget (clamped to [12..200])
  const targets = rawMults.map((m) => clamp(Math.round((m / multSum) * teamBudget), 12, 200));

  // Small rebalance pass so sum(targets) stays very close to teamBudget
  let diff = Math.round(teamBudget) - targets.reduce((a, b) => a + b, 0);
  let idx = 0;
  while (diff !== 0 && idx < 200) {
    const slot = idx % n;
    if (diff > 0 && targets[slot] < 200) {
      targets[slot] += 1;
      diff -= 1;
    } else if (diff < 0 && targets[slot] > 12) {
      targets[slot] -= 1;
      diff += 1;
    }
    idx += 1;
  }

  // Ensure at least a subtle spread when avg > 30
  if (avg > 30 && Math.max(...targets) - Math.min(...targets) < 12) {
    targets[n - 1] = clamp(targets[n - 1] + 8, 12, 200);
    targets[1] = clamp(targets[1] - 8, 12, 200);
  }

  return roles.map((role, i) => generatePlayerAttributes(targets[i], role, clubSeed * 97 + i * 41 + 3));
}

/** Legacy fallback: maps a 1..5 tier into a clean Manager-style attribute profile for quick/unit tests */
export function attributesFromLegacyTier(
  tier: OpponentTier,
  role: PlayerRole,
  seed: number,
): PlayerAttributes {
  const tierOvr: Record<OpponentTier, number> = {
    1: 30,
    2: 68,
    3: 108,
    4: 150,
    5: 186,
  };
  return generatePlayerAttributes(tierOvr[tier], role, seed);
}

// ───────── CONTINUOUS ATTRIBUTE -> ENGINE PHYSICS / AI MAPPERS ─────────

/** Maps Pace (1..20) to player maxSpeed multiplier [0.78 .. 1.18] (Pace 10 = 0.97, Pace 11 = 0.99) */
export function attrSpeedMult(pace: number): number {
  return 0.76 + (clamp(pace, 1, 20) / 20) * 0.42;
}

/** Maps Acceleration (1..20) to acceleration & Burst multiplier [0.80 .. 1.24] */
export function attrAccelMult(acc: number): number {
  return 0.78 + (clamp(acc, 1, 20) / 20) * 0.46;
}

/** Maps Passing (1..20) to angular pass error (rad): Passing 1 = 0.26 rad, Passing 20 = 0.0 */
export function attrPassErrorRad(passing: number): number {
  const t = clamp((20 - passing) / 19, 0, 1);
  return t * t * 0.26;
}

/** Maps Finishing (1..20) to angular shot error (rad): Finishing 1 = 0.30 rad, Finishing 20 = 0.0 */
export function attrShotErrorRad(finishing: number): number {
  const t = clamp((20 - finishing) / 19, 0, 1);
  return t * t * 0.3;
}

/** Maps Finishing (1..20) to user shot sweet-spot bonus [-0.05 .. +0.10] */
export function attrShotWindowBonus(finishing: number): number {
  return -0.05 + (clamp(finishing, 1, 20) / 20) * 0.15;
}

/** Maps Vision + Composure (1..20) to AI decision cooldown (s): slow 0.78s down to razor-sharp 0.20s */
export function attrDecisionCooldown(vision: number, composure: number): number {
  const avg = (clamp(vision, 1, 20) + clamp(composure, 1, 20)) * 0.5;
  return 0.8 - (avg / 20) * 0.6;
}

/** Maps Dribbling (1..20) to bot skill-move chance [0.0 .. 0.80] */
export function attrTrickChance(dribbling: number): number {
  if (dribbling < 5) return 0;
  return clamp(((dribbling - 4) / 16) * 0.82, 0, 0.82);
}

/** Maps Marking + Composure (1..20) to how easily a defender buys Feints [1.0 .. 0.16] */
export function attrFeintSusceptibility(marking: number, composure: number): number {
  const avg = (clamp(marking, 1, 20) + clamp(composure, 1, 20)) * 0.5;
  return clamp(1.04 - (avg / 20) * 0.88, 0.16, 1.0);
}

/** Maps GK Marking + Composure + Pace (1..20) to GK skill [0.74 .. 1.18] */
export function attrGkSkill(attrs: PlayerAttributes): number {
  const score = attrs.marking * 0.55 + attrs.composure * 0.25 + attrs.pace * 0.2;
  return 0.72 + (clamp(score, 1, 20) / 20) * 0.46;
}
