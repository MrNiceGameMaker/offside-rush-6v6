import { describe, expect, it } from 'vitest';
import { updateAllBotAI } from '../engine/ai';
import { FIXED_DT, getTeamAttackDir, HALF_GOAL_WIDTH, HALF_LENGTH, HALF_WIDTH } from '../engine/constants';
import {
  cancelShotFocus, executeAerialFinish, executeChargedShot, executePass, executeQuickShot,
  getShotFocusAim, getUserPlayer, isShotFocusActive, updateControls,
} from '../engine/controls';
import { checkCoachSubstitutions, createMatchState, stepMatch } from '../engine/matchEngine';
import { dist, normalize } from '../engine/math';
import { movePlayerTowardVelocity, updateBallPhysics } from '../engine/physics';
import { computeShotWindow, findPassTarget } from '../engine/targeting';
import { executeFakeShot, updateUserTricks } from '../engine/tricks';

const idle = { move: { x: 0, y: 0 }, actionDown: false };

function playUntilGoal(state: ReturnType<typeof createMatchState>) {
  for (let i = 0; i < 240 && state.phase === 'playing'; i++) {
    stepMatch(state, idle, FIXED_DT);
  }
  expect(state.phase).toBe('goal_scored');
}

function setupPossessionScenario() {
  const state = createMatchState('full');
  const user = getUserPlayer(state);
  user.pos = { x: 0, y: 0 };
  user.vel = { x: 0, y: 0 };
  user.facing = { x: 1, y: 0 };

  // Place teammates at known coordinates
  const mates = state.players.filter((p) => p.team === 'home' && !p.isUser);
  // Mate 0: straight right (+x) at 8m
  mates[0].pos = { x: 8, y: 0 };
  // Mate 1: straight right (+x) further away at 17m
  mates[1].pos = { x: 17, y: 0.4 };
  // Mate 2: up (-y) at 9m
  mates[2].pos = { x: 0, y: -9 };
  // Move remaining mates out of range/behind
  for (let i = 3; i < mates.length; i++) {
    mates[i].pos = { x: -20, y: 12 };
  }

  // Give user the ball
  state.ball.ownerId = user.id;
  state.ball.pos = { x: 1, y: 0 };
  state.events.length = 0;

  return { state, user, nearRight: mates[0], farRight: mates[1], upMate: mates[2] };
}

describe('Section 7 — 180ms Single-Button Control System', () => {
  it('releases a pass at 179ms when a teammate is in the aimed direction', () => {
    const { state, nearRight } = setupPossessionScenario();

    // Press and hold for 179ms
    updateControls(state, { move: { x: 1, y: 0 }, actionDown: true }, 179);
    expect(state.controls.isHoldingBallAction).toBe(true);
    expect(state.controls.shotMeter.active).toBe(false);

    // Release
    updateControls(state, { move: { x: 1, y: 0 }, actionDown: false }, 1);

    const passEvent = state.events.find((e) => e.type === 'pass');
    expect(passEvent).toBeDefined();
    expect(passEvent?.targetId).toBe(nearRight.id);
    expect(state.events.find((e) => e.type === 'charged_shot')).toBeUndefined();
  });

  it('releases a charged shot at 180ms even when a teammate stands in the aimed direction', () => {
    const { state } = setupPossessionScenario();

    // Press and hold for exactly 180ms
    updateControls(state, { move: { x: 1, y: 0 }, actionDown: true }, 180);
    expect(state.controls.shotMeter.active).toBe(true);
    expect(state.controls.actionLabel).toBe('Shoot');

    // Release
    updateControls(state, { move: { x: 1, y: 0 }, actionDown: false }, 1);

    const shotEvent = state.events.find((e) => e.type === 'charged_shot');
    expect(shotEvent).toBeDefined();
    expect(state.events.find((e) => e.type === 'pass')).toBeUndefined();
  });

  it('uses release-time direction when player changes direction before releasing (<180ms)', () => {
    const { state, upMate } = setupPossessionScenario();

    // Start holding while aiming right
    updateControls(state, { move: { x: 1, y: 0 }, actionDown: true }, 80);
    // Switch aim up while still holding
    updateControls(state, { move: { x: 0, y: -1 }, actionDown: true }, 70);
    // Release at 150ms aiming up
    updateControls(state, { move: { x: 0, y: -1 }, actionDown: false }, 1);

    const passEvent = state.events.find((e) => e.type === 'pass');
    expect(passEvent).toBeDefined();
    expect(passEvent?.targetId).toBe(upMate.id);
  });

  it('fires a Quick Shot on short release when input is neutral or no teammate is in direction', () => {
    const { state } = setupPossessionScenario();

    // Neutral input
    updateControls(state, { move: { x: 0, y: 0 }, actionDown: true }, 100);
    expect(state.controls.actionLabel).toBe('Quick Shot');
    updateControls(state, { move: { x: 0, y: 0 }, actionDown: false }, 1);

    expect(state.events.find((e) => e.type === 'quick_shot')).toBeDefined();
  });

  it('counts a collected pass once and leaves a teammate collecting a shot out of the pass tally', () => {
    const { state, user, nearRight } = setupPossessionScenario();
    executeQuickShot(state, user, { x: 1, y: 0 });
    Object.assign(state.ball, { pos: { ...nearRight.pos }, vel: { x: 0, y: 0 }, z: 0, vz: 0 });
    updateBallPhysics(state, FIXED_DT);
    expect(state.ball.ownerId).toBe(nearRight.id);
    expect(state.stats.userPassesCompleted).toBe(0);

    executePass(state, user, nearRight);
    Object.assign(state.ball, { pos: { ...nearRight.pos }, vel: { x: 0, y: 0 }, z: 0, vz: 0 });
    updateBallPhysics(state, FIXED_DT);
    updateBallPhysics(state, FIXED_DT);
    expect(state.stats.userPassesAttempted).toBe(1);
    expect(state.stats.userPassesCompleted).toBe(1);
  });

  it.each([false, true])('credits a scoring pass to the correct player when subbed off is %s', subbedOff => {
    const { state, user, nearRight } = setupPossessionScenario();
    state.phase = 'playing';
    state.stats.userSubbedOff = subbedOff;
    user.isUser = !subbedOff;
    executePass(state, user, nearRight);
    Object.assign(state.ball, { pos: { ...nearRight.pos }, vel: { x: 0, y: 0 }, z: 0, vz: 0 });
    updateBallPhysics(state, FIXED_DT);
    expect(state.lastCompletedPass).toEqual({ passerId: user.id, receiverId: nearRight.id });

    Object.assign(state.ball, {
      ownerId: null, pos: { x: HALF_LENGTH - 0.05, y: 0 }, vel: { x: 24, y: 0 },
    });
    stepMatch(state, idle, FIXED_DT);
    expect(state.stats.homeScore).toBe(1);
    expect(user.matchAssists).toBe(1);
    expect(state.stats.userAssists).toBe(subbedOff ? 0 : 1);
    expect(state.lastCompletedPass).toBeUndefined();
  });

  it('cancels an active hold immediately if the player loses possession while holding', () => {
    const { state } = setupPossessionScenario();
    const opponent = state.players.find((p) => p.team === 'away')!;

    // Hold past 180ms so shot meter is active
    updateControls(state, { move: { x: 1, y: 0 }, actionDown: true }, 220);
    expect(state.controls.shotMeter.active).toBe(true);

    // Opponent steals the ball mid-hold
    state.ball.ownerId = opponent.id;
    state.events.length = 0;

    updateControls(state, { move: { x: 1, y: 0 }, actionDown: true }, 16);
    expect(state.controls.isHoldingBallAction).toBe(false);
    expect(state.controls.shotMeter.active).toBe(false);
    expect(state.events.find((e) => e.type === 'action_cancelled')).toBeDefined();

    // Releasing the button afterward must NOT trigger a shot or pass
    state.events.length = 0;
    updateControls(state, { move: { x: 1, y: 0 }, actionDown: false }, 16);
    expect(state.events.find((e) => e.type === 'charged_shot')).toBeUndefined();
    expect(state.events.find((e) => e.type === 'pass')).toBeUndefined();
  });

  it('prioritizes the nearer teammate when two teammates are in a similar direction', () => {
    const { state, user, nearRight } = setupPossessionScenario();
    const preview = findPassTarget(user, state.players, { x: 1, y: 0 });
    expect(preview.targetId).toBe(nearRight.id);
  });

  it('rebounds the ball back into play off the indoor arena walls', () => {
    const state = createMatchState('full');
    state.ball.ownerId = null;
    state.ball.pos = { x: 0, y: HALF_WIDTH - 0.35 };
    state.ball.vel = { x: 6, y: 12 };
    state.ball.wallBouncedSinceTouch = false;
    state.events.length = 0;

    updateBallPhysics(state, 1 / 60);

    expect(state.ball.vel.y).toBeLessThan(0);
    expect(state.ball.wallBouncedSinceTouch).toBe(true);
    expect(state.events.find((e) => e.type === 'wall_bounce')).toBeDefined();
  });

  it('leads a pass accurately into the stride of a moving teammate 18m away', () => {
    const state = createMatchState('full');
    const user = getUserPlayer(state);
    const passer = state.players.find((p) => p.team === 'home' && p.role === 'CM')!;

    // Move all other players far away
    for (const p of state.players) {
      if (p.id !== user.id && p.id !== passer.id) {
        p.pos = { x: -24, y: -14 };
      }
    }

    passer.pos = { x: -8, y: 2 };
    passer.vel = { x: 0, y: 0 };
    user.pos = { x: 10, y: -2 }; // 18.4m away
    user.vel = { x: 5.5, y: -3.0 }; // sprinting diagonally forward

    state.ball.ownerId = passer.id;
    state.ball.pos = { ...passer.pos };
    executePass(state, passer, user);

    // Simulate 1.2s of user continuing their run while ball travels
    let caughtByUser = false;
    for (let i = 0; i < 75; i++) {
      user.pos.x += user.vel.x * (1 / 60);
      user.pos.y += user.vel.y * (1 / 60);
      updateBallPhysics(state, 1 / 60);
      if (state.ball.ownerId === user.id) {
        caughtByUser = true;
        break;
      }
    }

    expect(caughtByUser).toBe(true);
  });

  it('puts a well-aimed box shot on target, while off-target/mis-timed shots can miss wide', () => {
    const state = createMatchState('full');
    const user = getUserPlayer(state);
    user.pos = { x: 24, y: -1.5 };
    user.vel = { x: 0, y: 0 };
    state.ball.ownerId = user.id;
    state.ball.pos = { x: 25, y: -1.5 };

    // 1. Aiming right toward goal with perfect center-bar timing -> on target
    executeChargedShot(state, user, { x: 1, y: 0 }, 0.5, 0.5, 0.3, 0.7);
    const dx1 = HALF_LENGTH - state.ball.pos.x;
    const yAtGoal1 = state.ball.pos.y + state.ball.vel.y * (dx1 / state.ball.vel.x);
    expect(Math.abs(yAtGoal1)).toBeLessThan(HALF_GOAL_WIDTH);

    // 2. Shooting from midfield (x = 0, y = -10) straight right -> misses wide of goal mouth!
    user.pos = { x: 0, y: -10 };
    state.ball.ownerId = user.id;
    state.ball.pos = { x: 1, y: -10 };
    executeChargedShot(state, user, { x: 1, y: 0 }, 0.5, 0.5, 0.3, 0.8);
    const dx2 = HALF_LENGTH - state.ball.pos.x;
    const yAtGoal2 = state.ball.pos.y + state.ball.vel.y * (dx2 / state.ball.vel.x);
    expect(Math.abs(yAtGoal2)).toBeGreaterThan(HALF_GOAL_WIDTH);
  });

  it('triggers a diving header or overhead bicycle flip when pressing Space on an airborne ball', () => {
    const state = createMatchState('full');
    const user = getUserPlayer(state);
    user.pos = { x: 22, y: 0 };
    user.facing = { x: 1, y: 0 };

    // 1. Mid-height airborne ball facing goal -> Diving Header
    state.ball.ownerId = null;
    state.ball.pos = { x: 23.2, y: 0 };
    state.ball.z = 0.8;
    state.events.length = 0;

    // Hold to aim, release to finish towards the opponent's goal.
    updateControls(state, { move: { x: -1, y: 0 }, actionDown: true }, 16);
    expect(state.controls.aerialQte.active).toBe(true);
    expect(user.aerialMove).toBe('header');
    updateControls(state, { move: { x: -1, y: 0 }, actionDown: true }, 16);
    expect(state.controls.aerialQte.active).toBe(true);
    updateControls(state, { move: { x: -1, y: 0 }, actionDown: false }, 16);
    expect(state.controls.aerialQte.active).toBe(false);
    expect(state.events.find((e) => e.type === 'aerial_header')).toBeDefined();
    expect(state.ball.vel.x).toBeGreaterThan(10); // Always aimed at opponent goal (+x), never own goal!

    // Release & reset for bicycle kick test
    updateControls(state, { move: { x: 1, y: 0 }, actionDown: false }, 16);
    user.aerialMove = 'none';
    user.aerialTimer = 0;

    // 2. High airborne ball (z = 1.6m) -> Overhead Bicycle Flip QTE!
    state.ball.ownerId = null;
    state.ball.pos = { x: 23.0, y: 0 };
    state.ball.z = 1.6;
    state.events.length = 0;

    updateControls(state, { move: { x: 1, y: 0 }, actionDown: true }, 16);
    expect(state.controls.aerialQte.active).toBe(true);
    expect(user.aerialMove).toBe('bicycle');
    updateControls(state, { move: { x: 1, y: 0 }, actionDown: false }, 16);
    expect(state.controls.aerialQte.active).toBe(false);
    expect(state.events.find((e) => e.type === 'aerial_bicycle')).toBeDefined();
    expect(state.ball.vel.x).toBeGreaterThan(10);
  });

  it('makes goal-side defenders step forward to confront the ball carrier instead of retreating', () => {
    const state = createMatchState('full');
    const user = getUserPlayer(state);

    // Move all players out of the way first
    for (const p of state.players) {
      if (!p.isUser && p.role !== 'GK') {
        p.pos = { x: p.team === 'home' ? -22 : -20, y: 15 };
        p.vel = { x: 0, y: 0 };
      }
    }

    // Place user dribbling at x = 8 toward away goal (+36)
    user.pos = { x: 8, y: 0 };
    user.vel = { x: 6, y: 0 };
    user.facing = { x: 1, y: 0 };
    state.ball.ownerId = user.id;
    state.ball.pos = { x: 9, y: 0 };

    // Place an away forward BEHIND user (x = 4, 5m away) and an away defender IN FRONT (x = 17, 8m away)
    const awayForward = state.players.find((p) => p.team === 'away' && p.role === 'ST')!;
    const awayDefender = state.players.find((p) => p.team === 'away' && p.role === 'LD')!;
    awayForward.pos = { x: 4, y: 0 };
    awayDefender.pos = { x: 17, y: 0 };
    awayDefender.vel = { x: 0, y: 0 };

    const startDefX = awayDefender.pos.x;
    for (let i = 0; i < 20; i++) {
      updateAllBotAI(state, 1 / 60);
    }

    // Defender MUST step forward (-x toward user at x=8), NEVER retreat toward +36!
    expect(awayDefender.pos.x).toBeLessThan(startDefX - 0.8);
  });

  it('pops the ball into the air off the MISL curved hockey-rink corner boards', () => {
    const state = createMatchState('full');
    state.ball.ownerId = null;
    state.ball.pos = { x: HALF_LENGTH - 2.1, y: HALF_WIDTH - 2.1 };
    state.ball.vel = { x: 18, y: 14 };
    state.ball.z = 0;
    state.ball.vz = 0;

    updateBallPhysics(state, 1 / 60);

    expect(state.ball.vz).toBeGreaterThan(2.0);
    expect(state.ball.wallBouncedSinceTouch).toBe(true);
  });

  it('keeps normal medium passes on the ground while lofting wide crosses into the box', () => {
    const state = createMatchState('full');
    const cm = state.players.find((p) => p.team === 'home' && p.role === 'CM')!;
    const winger = state.players.find((p) => p.team === 'home' && p.role === 'W')!;
    const user = getUserPlayer(state);

    // 1. Normal 12m midfield pass -> stays crisp on the turf (vz === 0)
    cm.pos = { x: -4, y: 0 };
    winger.pos = { x: 8, y: -2 };
    winger.vel = { x: 0, y: 0 };
    state.ball.ownerId = cm.id;
    state.ball.pos = { ...cm.pos };
    executePass(state, cm, winger);
    expect(state.ball.vz).toBe(0);

    // 2. Wide wing cross into the attacking box -> lofts into the air for header/bicycle!
    winger.pos = { x: 18, y: -13 };
    user.pos = { x: 24, y: 1 };
    user.vel = { x: 0, y: 0 };
    state.ball.ownerId = winger.id;
    state.ball.pos = { ...winger.pos };
    executePass(state, winger, user);
    expect(state.ball.vz).toBeGreaterThan(4.0);
  });

  it('makes home defenders track and challenge an away striker lurking near the home goal', () => {
    const state = createMatchState('full');
    const homeDefs = state.players.filter((p) => p.team === 'home' && (p.role === 'LD' || p.role === 'RD'));
    const awayStriker = state.players.find((p) => p.team === 'away' && p.role === 'ST')!;
    const awayMid = state.players.find((p) => p.team === 'away' && p.role === 'CM')!;

    // Away midfielder holds ball at midfield while away striker lurks deep at x = -22
    awayMid.pos = { x: 6, y: 0 };
    awayMid.aiDecisionTimer = 5.0; // Hold ball so we isolate off-ball defender tracking
    state.ball.ownerId = awayMid.id;
    state.ball.lastTouchTeam = 'away';
    state.ball.pos = { x: 6, y: 0 };

    awayStriker.pos = { x: -22, y: -3 };
    awayStriker.vel = { x: 0, y: 0 };
    homeDefs[0].pos = { x: -12, y: -6 };
    homeDefs[1].pos = { x: -12, y: 8 };

    const minDefDist = () =>
      Math.min(...homeDefs.map((d) => Math.hypot(d.pos.x - awayStriker.pos.x, d.pos.y - awayStriker.pos.y)));

    const initialGap = minDefDist();
    for (let i = 0; i < 40; i++) {
      updateAllBotAI(state, 1 / 60);
    }
    const finalGap = minDefDist();

    expect(finalGap).toBeLessThan(initialGap - 3.5);
  });

  it('makes the goalkeeper rush out for a loose ball in the box and bisect the shooting angle', () => {
    const state = createMatchState('full', { opponentTier: 3 });
    const awayGk = state.players.find((p) => p.team === 'away' && p.role === 'GK')!;

    // Move all outfield players away from the box
    for (const p of state.players) {
      if (p.role !== 'GK') p.pos = { x: 0, y: 0 };
    }

    // Place a loose slow ball inside the away box (x = 28, y = 4)
    awayGk.pos = { x: HALF_LENGTH - 1.5, y: 0 };
    awayGk.vel = { x: 0, y: 0 };
    state.ball.ownerId = null;
    state.ball.pos = { x: 28, y: 4 };
    state.ball.vel = { x: 0, y: 0 };
    state.ball.z = 0;

    const startDist = Math.hypot(awayGk.pos.x - state.ball.pos.x, awayGk.pos.y - state.ball.pos.y);
    for (let i = 0; i < 30; i++) {
      updateAllBotAI(state, 1 / 60);
    }
    const endDist = Math.hypot(awayGk.pos.x - state.ball.pos.x, awayGk.pos.y - state.ball.pos.y);

    // GK must rush decisively off the goal line toward the loose ball
    expect(endDist).toBeLessThan(startDist - 2.0);
  });

  it('scales opponent speed monotonically across the 5 difficulty tiers', () => {
    const lv1 = createMatchState('full', { opponentTier: 1 });
    const lv3 = createMatchState('full', { opponentTier: 3 });
    const lv5 = createMatchState('full', { opponentTier: 5 });

    const speedOf = (s: ReturnType<typeof createMatchState>) =>
      s.players.find((p) => p.team === 'away' && p.role === 'LD')!.maxSpeed;

    expect(speedOf(lv1)).toBeLessThan(speedOf(lv3));
    expect(speedOf(lv3)).toBeLessThan(speedOf(lv5));
  });

  it('puts an open well-timed shot cleanly on target while a pressured overpowered shot flies wild', () => {
    const state = createMatchState('full');
    const user = getUserPlayer(state);
    const awayDef = state.players.find((p) => p.team === 'away' && p.role === 'LD')!;

    // 1. Completely open (all defenders far away), off-center at (22, -5), green timing -> on target!
    for (const p of state.players) {
      if (p.team === 'away' && p.role !== 'GK') p.pos = { x: -15, y: 12 };
    }
    user.pos = { x: 22, y: -5 };
    user.vel = { x: 0, y: 0 };
    state.ball.ownerId = user.id;
    state.ball.pos = { x: 23, y: -5 };

    executeChargedShot(state, user, { x: 1, y: 0 }, 0.5, 0.5, 0.34, 0.55);
    const yOpen = state.ball.pos.y + state.ball.vel.y * ((HALF_LENGTH - state.ball.pos.x) / state.ball.vel.x);
    expect(Math.abs(yOpen)).toBeLessThan(HALF_GOAL_WIDTH);

    // 2. Tight defender pressure (1.4m away) + overpowered (0.95) + off-center timing -> flies wild!
    awayDef.pos = { x: 23.4, y: -5 };
    state.ball.ownerId = user.id;
    state.ball.pos = { x: 23, y: -5 };
    executeChargedShot(state, user, { x: 1, y: 0 }, 0.68, 0.5, 0.16, 0.95);
    const yPressured = state.ball.pos.y + state.ball.vel.y * ((HALF_LENGTH - state.ball.pos.x) / state.ball.vel.x);
    expect(Math.abs(yPressured) > HALF_GOAL_WIDTH || state.ball.vz > 7.5).toBe(true);
  });

  it('switches team attack directions and goal scoring sides in the second half', () => {
    expect(getTeamAttackDir('home', 1)).toBe(1);
    expect(getTeamAttackDir('home', 2)).toBe(-1);
    expect(getTeamAttackDir('away', 2)).toBe(1);

    const state = createMatchState('full');
    state.half = 2;
    state.ball.ownerId = null;
    state.ball.pos = { x: -HALF_LENGTH - 0.1, y: 0 };
    state.ball.vel = { x: -20, y: 0 };
    state.ball.z = 0.5;

    const scorer = updateBallPhysics(state, 1 / 60);
    expect(scorer).toBe('home');
  });

  it('detects Burst (double-tap), Feint (back-to-forward), and Zidane Roulette (3-direction spin)', () => {
    // 1. Double-tap -> Burst
    const s1 = createMatchState('full');
    const u1 = getUserPlayer(s1);
    u1.facing = { x: 1, y: 0 };
    s1.simTimeMs = 100;
    updateUserTricks(s1, u1, { move: { x: 1, y: 0 }, actionDown: false }, 1 / 60);
    s1.simTimeMs = 180;
    updateUserTricks(s1, u1, { move: { x: 0, y: 0 }, actionDown: false }, 1 / 60);
    s1.simTimeMs = 240;
    updateUserTricks(s1, u1, { move: { x: 1, y: 0 }, actionDown: false }, 1 / 60);
    expect(u1.trick.active).toBe('burst');

    // 2. Back -> Forward with ball -> Feint (and freezes nearby defender)
    const s2 = createMatchState('full');
    const u2 = getUserPlayer(s2);
    const def = s2.players.find((p) => p.team === 'away' && p.role === 'LD')!;
    u2.pos = { x: 10, y: 0 };
    def.pos = { x: 12.5, y: 0 };
    s2.ball.ownerId = u2.id;
    s2.simTimeMs = 100;
    updateUserTricks(s2, u2, { move: { x: -1, y: 0 }, actionDown: false }, 1 / 60);
    s2.simTimeMs = 220;
    updateUserTricks(s2, u2, { move: { x: 1, y: 0 }, actionDown: false }, 1 / 60);
    expect(u2.trick.active).toBe('feint');
    expect(def.recoveryTimer).toBeGreaterThan(0.3);

    // 3. 3-direction spin with ball -> Zidane Roulette
    const s3 = createMatchState('full');
    const u3 = getUserPlayer(s3);
    s3.ball.ownerId = u3.id;
    s3.simTimeMs = 100;
    updateUserTricks(s3, u3, { move: { x: 1, y: 0 }, actionDown: false }, 1 / 60);
    s3.simTimeMs = 200;
    updateUserTricks(s3, u3, { move: { x: 0, y: 1 }, actionDown: false }, 1 / 60);
    s3.simTimeMs = 300;
    updateUserTricks(s3, u3, { move: { x: -1, y: 0 }, actionDown: false }, 1 / 60);
    expect(u3.trick.active).toBe('roulette');
  });

  it('triggers diagonal Burst from staggered 2-key keyboard chords (e.g. D then W+D)', () => {
    const state = createMatchState('full');
    const user = getUserPlayer(state);
    user.facing = { x: 0.707, y: -0.707 };

    // Tap 1: D arrives at 100ms, W joins 20ms later -> diagonal (1, -1)
    state.simTimeMs = 100;
    updateUserTricks(state, user, { move: { x: 1, y: 0 }, actionDown: false }, 1 / 60);
    state.simTimeMs = 120;
    updateUserTricks(state, user, { move: { x: 1, y: -1 }, actionDown: false }, 1 / 60);
    // Release
    state.simTimeMs = 180;
    updateUserTricks(state, user, { move: { x: 0, y: 0 }, actionDown: false }, 1 / 60);
    // Tap 2: W arrives first at 240ms, D joins 20ms later -> diagonal (1, -1)
    state.simTimeMs = 240;
    updateUserTricks(state, user, { move: { x: 0, y: -1 }, actionDown: false }, 1 / 60);
    state.simTimeMs = 260;
    updateUserTricks(state, user, { move: { x: 1, y: -1 }, actionDown: false }, 1 / 60);

    expect(user.trick.active).toBe('burst');
    expect(user.trick.dir.x).toBeGreaterThan(0.6);
    expect(user.trick.dir.y).toBeLessThan(-0.6);
  });

  it('executes a Double-Tap Space Fake Shot that pulls the ball back and throws the GK diving', () => {
    const state = createMatchState('full');
    const user = getUserPlayer(state);
    const oppGk = state.players.find((p) => p.team === 'away' && p.role === 'GK')!;

    user.pos = { x: 22, y: 0 };
    user.facing = { x: 1, y: 0 };
    oppGk.pos = { x: HALF_LENGTH - 1.5, y: 0 };
    oppGk.gkDiveTimer = 0;

    state.ball.ownerId = user.id;
    state.ball.pos = { x: 23, y: 0 };

    // Tap 1: press & release Space (Quick Shot starts)
    state.simTimeMs = 100;
    updateControls(state, { move: { x: 0, y: 0 }, actionDown: true }, 16);
    state.simTimeMs = 160;
    updateControls(state, { move: { x: 0, y: 0 }, actionDown: false }, 16);

    // Tap 2: press Space again 90ms later while steering down -> FAKE SHOT!!
    state.simTimeMs = 250;
    updateControls(state, { move: { x: 0, y: 1 }, actionDown: true }, 16);

    expect(user.trick.active).toBe('fake_shot');
    expect(state.ball.ownerId).toBe(user.id);
    expect(oppGk.gkDiveTimer).toBeGreaterThan(0.2);
  });

  it('makes higher-tier GKs and defenders resist Fake Shots that fool lower tiers', () => {
    // From 15m out (x = 21): Lv 1 GK bites easily, Lv 5 Elite GK reads it and stays planted!
    const runFakeAt15m = (tier: 1 | 5) => {
      const s = createMatchState('full', { opponentTier: tier });
      const u = getUserPlayer(s);
      const gk = s.players.find((p) => p.team === 'away' && p.role === 'GK')!;
      u.pos = { x: 21, y: 0 };
      u.facing = { x: 1, y: 0 };
      gk.pos = { x: HALF_LENGTH - 1.5, y: 0 };
      gk.gkDiveTimer = 0;
      s.ball.ownerId = u.id;
      s.ball.pos = { x: 22, y: 0 };

      s.simTimeMs = 100;
      updateControls(s, { move: { x: 0, y: 0 }, actionDown: true }, 16);
      s.simTimeMs = 150;
      updateControls(s, { move: { x: 0, y: 0 }, actionDown: false }, 16);
      s.simTimeMs = 230;
      updateControls(s, { move: { x: 0, y: 1 }, actionDown: true }, 16);
      return gk.gkDiveTimer;
    };

    expect(runFakeAt15m(1)).toBeGreaterThan(0.4);
    expect(runFakeAt15m(5)).toBe(0);
  });

  it('uses player personality on a clear-lane 2v1 breakaway (selfish shoots, playmaker squares pass)', () => {
    const runBreakaway = (personality: 'selfish' | 'playmaker') => {
      const state = createMatchState('full', { homeTier: 4, opponentTier: 3 });
      // Use a home bot (CM) as the ball carrier on a clean 2v1 with the user striker beside them
      const carrier = state.players.find((p) => p.team === 'home' && p.role === 'CM')!;
      const mate = state.players.find((p) => p.team === 'home' && p.role === 'W')!;
      carrier.personality = personality;
      carrier.pos = { x: 24, y: -3.2 };
      carrier.facing = { x: 1, y: 0 };
      carrier.aiDecisionTimer = 0;

      // Open teammate running alongside in a better central spot
      mate.pos = { x: 25.5, y: 2.5 };
      mate.vel = { x: 4, y: 0 };

      // Move all other players far behind the play (only GK left in goal)
      for (const p of state.players) {
        if (p.id === carrier.id || p.id === mate.id) continue;
        if (p.team === 'away' && p.role === 'GK') {
          p.pos = { x: HALF_LENGTH - 1.5, y: 0 };
        } else {
          p.pos = { x: -18, y: p.role === 'LD' ? -8 : 8 };
        }
      }

      state.ball.ownerId = carrier.id;
      state.ball.pos = { x: carrier.pos.x + 0.8, y: carrier.pos.y };
      state.events.length = 0;

      updateAllBotAI(state, 1 / 60);
      return state;
    };

    const selfishState = runBreakaway('selfish');
    expect(selfishState.events.some((e) => e.type === 'charged_shot')).toBe(true);
    expect(selfishState.events.some((e) => e.type === 'pass')).toBe(false);

    const playmakerState = runBreakaway('playmaker');
    expect(playmakerState.events.some((e) => e.type === 'pass')).toBe(true);
    expect(playmakerState.events.some((e) => e.type === 'charged_shot')).toBe(false);
  });

  it('plays a through-ball behind a high defensive line when a faster team outpaces slower defenders', () => {
    const state = createMatchState('full', { homeTier: 5, opponentTier: 1 });
    const passer = state.players.find((p) => p.team === 'home' && p.role === 'CM')!;
    const runner = state.players.find((p) => p.team === 'home' && p.role === 'W')!;

    passer.pos = { x: -6, y: 0 };
    passer.facing = { x: 1, y: 0 };
    passer.aiDecisionTimer = 0;

    // Fast runner right on the shoulder of the high defensive line
    runner.pos = { x: 6, y: -4 };
    runner.vel = { x: 5, y: 0 };

    // Push all away outfield defenders high up near x = 4..8 (leaving ~28m of space behind!)
    for (const p of state.players) {
      if (p.team === 'away' && p.role !== 'GK') {
        p.pos = { x: 6, y: p.role === 'LD' ? -1 : p.role === 'RD' ? 1 : 6 };
      } else if (p.team === 'away' && p.role === 'GK') {
        p.pos = { x: HALF_LENGTH - 1.5, y: 0 };
      } else if (p.team === 'home' && p.id !== passer.id && p.id !== runner.id && p.role !== 'GK') {
        p.pos = { x: -16, y: 8 };
      }
    }

    state.ball.ownerId = passer.id;
    state.ball.pos = { x: passer.pos.x + 0.8, y: passer.pos.y };
    state.events.length = 0;

    updateAllBotAI(state, 1 / 60);

    expect(state.ball.ownerId).toBeNull();
    expect(state.events.some((e) => e.type === 'pass')).toBe(true);
    // Ball should be sent forward with high pace into the space behind the line
    expect(state.ball.vel.x).toBeGreaterThan(15);
  });

  it('scales user player speed/shot window by userTier and home teammates independently by homeTier', () => {
    const sLow = createMatchState('full', { userTier: 1, homeTier: 1, opponentTier: 3 });
    const sMid = createMatchState('full', { userTier: 3, homeTier: 3, opponentTier: 3 });
    const sHigh = createMatchState('full', { userTier: 5, homeTier: 5, opponentTier: 3 });

    const uLow = getUserPlayer(sLow);
    const uMid = getUserPlayer(sMid);
    const uHigh = getUserPlayer(sHigh);

    expect(uLow.maxSpeed).toBeLessThan(uMid.maxSpeed);
    expect(uMid.maxSpeed).toBeLessThan(uHigh.maxSpeed);

    const mateLow = sLow.players.find((p) => p.team === 'home' && !p.isUser && p.role === 'W')!;
    const mateMid = sMid.players.find((p) => p.team === 'home' && !p.isUser && p.role === 'W')!;
    const mateHigh = sHigh.players.find((p) => p.team === 'home' && !p.isUser && p.role === 'W')!;

    expect(mateLow.maxSpeed).toBeLessThan(mateMid.maxSpeed);
    expect(mateMid.maxSpeed).toBeLessThan(mateHigh.maxSpeed);

    // Changing homeTier alone does not change user speed
    const sMixed = createMatchState('full', { userTier: 1, homeTier: 5, opponentTier: 3 });
    expect(getUserPlayer(sMixed).maxSpeed).toBeCloseTo(uLow.maxSpeed, 5);
    expect(
      sMixed.players.find((p) => p.team === 'home' && !p.isUser && p.role === 'W')!.maxSpeed,
    ).toBeCloseTo(mateHigh.maxSpeed, 5);

    // Shot sweet-spot window widens with userTier
    const winLow = computeShotWindow(uLow, sLow.players, { x: 1, y: 0 }, 1, 1);
    const winHigh = computeShotWindow(uHigh, sHigh.players, { x: 1, y: 0 }, 1, 5);
    expect(winHigh.sweetSpotWidth).toBeGreaterThan(winLow.sweetSpotWidth);
  });

  it('triggers diagonal Burst when holding one direction key and double-tapping the perpendicular key', () => {
    const state = createMatchState('full');
    const user = getUserPlayer(state);
    const dt = 1 / 60;

    // Holding Up (0, -1) while running, then double-tapping Right (0.707, -0.707) -> Diagonal BURST!
    state.simTimeMs = 100;
    updateUserTricks(state, user, { move: { x: 0, y: -1 }, actionDown: false }, dt);
    state.simTimeMs = 160;
    updateUserTricks(state, user, { move: { x: 0.707, y: -0.707 }, actionDown: false }, dt);
    state.simTimeMs = 220;
    updateUserTricks(state, user, { move: { x: 0, y: -1 }, actionDown: false }, dt);
    state.simTimeMs = 280;
    updateUserTricks(state, user, { move: { x: 0.707, y: -0.707 }, actionDown: false }, dt);

    expect(user.trick.active).toBe('burst');
    expect(user.trick.dir.x).toBeGreaterThan(0.6);
    expect(user.trick.dir.y).toBeLessThan(-0.6);

    // Reset cooldown & test holding Right (1, 0) and double-tapping Up -> Diagonal BURST!
    user.trick.active = 'none';
    user.trick.timer = 0;
    user.trick.cooldown = 0;

    state.simTimeMs = 1000;
    updateUserTricks(state, user, { move: { x: 1, y: 0 }, actionDown: false }, dt);
    state.simTimeMs = 1060;
    updateUserTricks(state, user, { move: { x: 0.707, y: -0.707 }, actionDown: false }, dt);
    state.simTimeMs = 1120;
    updateUserTricks(state, user, { move: { x: 1, y: 0 }, actionDown: false }, dt);
    state.simTimeMs = 1180;
    updateUserTricks(state, user, { move: { x: 0.707, y: -0.707 }, actionDown: false }, dt);

    expect(user.trick.active).toBe('burst');
    expect(user.trick.dir.x).toBeGreaterThan(0.6);
    expect(user.trick.dir.y).toBeLessThan(-0.6);
  });

  it('makes higher-tier AI bots execute skill-move tricks while Tier 1 bots do not', () => {
    const runPressedCarrier = (tier: 1 | 5) => {
      const state = createMatchState('full', { opponentTier: tier, homeTier: 3 });
      const carrier = state.players.find((p) => p.team === 'away' && p.role === 'ST')!;
      carrier.pos = { x: 0, y: 0 };
      carrier.facing = { x: -1, y: 0 };
      carrier.aiDecisionTimer = 0;
      carrier.trick.cooldown = 0;

      // Place two home defenders pressing right in front of the away carrier
      const homeDefs = state.players.filter((p) => p.team === 'home' && p.role !== 'GK');
      homeDefs[0].pos = { x: -2.1, y: -0.8 };
      homeDefs[1].pos = { x: -2.3, y: 1.1 };

      state.ball.ownerId = carrier.id;
      state.ball.pos = { x: carrier.pos.x - 0.8, y: 0 };
      state.simTimeMs = 420; // deterministic roll inside Lv 5 trickChance (0.80)

      updateAllBotAI(state, 1 / 60);
      return carrier.trick.active;
    };

    expect(runPressedCarrier(1)).toBe('none');
    expect(runPressedCarrier(5)).not.toBe('none');
  });

  it('makes Lv 1 bots hoof/kick forward without an obvious pass while Lv 5 bots find open passes', () => {
    const runMidfieldDecision = (tier: 1 | 5) => {
      const state = createMatchState('full', { opponentTier: tier, homeTier: 3 });
      const carrier = state.players.find((p) => p.team === 'away' && p.role === 'CM')!;
      const mate = state.players.find((p) => p.team === 'away' && p.role === 'W')!;

      carrier.pos = { x: 2, y: 0 };
      carrier.facing = { x: -1, y: 0 };
      carrier.aiDecisionTimer = 0;
      carrier.trick.cooldown = 5; // isolate pass vs kick decision

      // Moderate pass option: open lane forward-left, defended at ~3.2m (good for Lv 5, not obvious enough for Lv 1)
      mate.pos = { x: -4.5, y: -5.5 };
      mate.vel = { x: -3.5, y: 0 };

      for (const p of state.players) {
        if (p.id === carrier.id || p.id === mate.id) continue;
        if (p.team === 'home' && p.role === 'CM') {
          p.pos = { x: -0.2, y: 0.4 }; // pressing carrier closely at 2.2m
        } else if (p.team === 'home' && p.role === 'LD') {
          p.pos = { x: -6.5, y: -8.0 }; // 3.2m from mate
        } else if (p.role === 'GK') {
          p.pos = { x: (p.team === 'home' ? -1 : 1) * (HALF_LENGTH - 1.5), y: 0 };
        } else {
          p.pos = { x: p.team === 'away' ? 18 : -18, y: 12 };
        }
      }

      state.ball.ownerId = carrier.id;
      state.ball.pos = { x: carrier.pos.x - 0.8, y: 0 };
      state.events.length = 0;

      // Sample across a few timestamps because low-composure bots panic-clear sometimes (not 100% of ticks)
      for (const t of [20, 75, 130, 185, 240]) {
        state.simTimeMs = t;
        carrier.aiDecisionTimer = 0;
        state.ball.ownerId = carrier.id;
        updateAllBotAI(state, 1 / 60);
        if (state.events.length > 0) break;
      }
      return state.events;
    };

    const lv1Events = runMidfieldDecision(1);
    expect(lv1Events.some((e) => e.type === 'charged_shot')).toBe(true);
    expect(lv1Events.some((e) => e.type === 'pass')).toBe(false);

    const lv5Events = runMidfieldDecision(5);
    expect(lv5Events.some((e) => e.type === 'pass')).toBe(true);
    expect(lv5Events.some((e) => e.type === 'charged_shot')).toBe(false);
  });

  it('lets a Lv 5 striker clinically score 1v1 against a Lv 1 goalkeeper', () => {
    const state = createMatchState('full', { homeTier: 1, opponentTier: 5 });
    const striker = state.players.find((p) => p.team === 'away' && p.role === 'ST')!;
    const gk = state.players.find((p) => p.team === 'home' && p.role === 'GK')!;

    striker.pos = { x: -23.5, y: -1.5 };
    striker.facing = { x: -1, y: 0 };
    striker.aiDecisionTimer = 0;
    striker.trick.cooldown = 5;

    gk.pos = { x: -HALF_LENGTH + 2.0, y: -0.4 };
    gk.vel = { x: 0, y: 0 };
    gk.gkDiveTimer = 0;

    // Move all other players away from the 1v1
    for (const p of state.players) {
      if (p.id === striker.id || p.id === gk.id) continue;
      p.pos = { x: 15, y: p.number % 2 === 0 ? -12 : 12 };
    }

    state.ball.ownerId = striker.id;
    state.ball.pos = { x: striker.pos.x - 0.8, y: striker.pos.y };

    let scoredBy: string | null = null;
    for (let i = 0; i < 90; i++) {
      state.simTimeMs += 16.67;
      updateAllBotAI(state, 1 / 60);
      const res = updateBallPhysics(state, 1 / 60);
      if (res) {
        scoredBy = res;
        break;
      }
    }

    expect(scoredBy).toBe('away');
  });

  it('keeps low-tier carriers dribbling/passing when unpressured instead of blindly kicking away', () => {
    const state = createMatchState('full', { opponentTier: 1, homeTier: 3 });
    const carrier = state.players.find((p) => p.team === 'away' && p.role === 'CM')!;
    carrier.pos = { x: 2, y: 0 };
    carrier.facing = { x: -1, y: 0 };
    carrier.aiDecisionTimer = 0;

    // Keep all home defenders far away (>12m) — zero pressure on the Lv 1 carrier!
    for (const p of state.players) {
      if (p.id === carrier.id) continue;
      if (p.team === 'home') {
        p.pos = { x: -18, y: p.number % 2 === 0 ? -8 : 8 };
      } else if (p.role !== 'GK') {
        p.pos = { x: 18, y: p.number % 2 === 0 ? -10 : 10 };
      }
    }

    state.ball.ownerId = carrier.id;
    state.ball.pos = { x: carrier.pos.x - 0.8, y: 0 };
    state.events.length = 0;

    updateAllBotAI(state, 1 / 60);

    // Unpressured low-tier player must NOT panic-hoof the ball away!
    expect(state.events.some((e) => e.type === 'charged_shot')).toBe(false);
    expect(state.ball.ownerId).toBe(carrier.id);
  });

  it('penalizes shot accuracy and blocks Burst when player stamina is exhausted', () => {
    const state = createMatchState('full');
    const user = getUserPlayer(state);
    user.pos = { x: 15, y: 0 };

    user.stamina = 100;
    const freshWin = computeShotWindow(user, state.players, { x: 1, y: 0 }, 1, 3);
    user.stamina = 10;
    const tiredWin = computeShotWindow(user, state.players, { x: 1, y: 0 }, 1, 3);
    expect(tiredWin.sweetSpotWidth).toBeLessThan(freshWin.sweetSpotWidth);

    // Exhausted player (<16 stamina) cannot execute Burst
    state.simTimeMs = 100;
    updateUserTricks(state, user, { move: { x: 1, y: 0 }, actionDown: false }, 1 / 60);
    state.simTimeMs = 160;
    updateUserTricks(state, user, { move: { x: 0, y: 0 }, actionDown: false }, 1 / 60);
    state.simTimeMs = 220;
    updateUserTricks(state, user, { move: { x: 1, y: 0 }, actionDown: false }, 1 / 60);
    expect(user.trick.active).toBe('none');

    // Red-zone stamina (e.g. 15%) STILL runs at full speed; ONLY 0% stamina drops speed by HALF!
    user.stamina = 15;
    user.vel = { x: user.maxSpeed, y: 0 };
    movePlayerTowardVelocity(user, { x: user.maxSpeed, y: 0 }, 1 / 60, false);
    expect(user.vel.x).toBeCloseTo(user.maxSpeed, 1);

    // At 0 stamina, top running speed drops by HALF (50%)!
    user.stamina = 0;
    user.vel = { x: user.maxSpeed, y: 0 };
    for (let i = 0; i < 60; i++) {
      movePlayerTowardVelocity(user, { x: user.maxSpeed, y: 0 }, 1 / 60, false);
    }
    expect(user.vel.x).toBeCloseTo(user.maxSpeed * 0.5, 1);
  });

  it('recharges stamina faster with high Recovery attribute', () => {
    const baseAttrs = {
      pace: 10, acceleration: 10, burstPower: 10, stamina: 10, recovery: 2,
      dribbling: 10, tricks: 10, shotPower: 10, finishing: 10, leadership: 10,
    };
    const sLow = createMatchState('full', { userAttrs: { ...baseAttrs, recovery: 2 } });
    const sHigh = createMatchState('full', { userAttrs: { ...baseAttrs, recovery: 20 } });
    const uLow = getUserPlayer(sLow);
    const uHigh = getUserPlayer(sHigh);
    uLow.stamina = 20;
    uHigh.stamina = 20;
    uLow.vel = { x: 0, y: 0 };
    uHigh.vel = { x: 0, y: 0 };

    for (let i = 0; i < 60; i++) {
      movePlayerTowardVelocity(uLow, { x: 0, y: 0 }, 1 / 60, false);
      movePlayerTowardVelocity(uHigh, { x: 0, y: 0 }, 1 / 60, false);
    }
    expect(uHigh.stamina).toBeGreaterThan(uLow.stamina + 10);
  });

  it('enters +ET stoppage time at 0:00 while an attack is active and blows the whistle once cleared', () => {
    const state = createMatchState('full', { startAtHalf2: true });
    const user = getUserPlayer(state);
    state.clockSec = 0.01;
    // Half 2: home attacks -x, so x = -18 is deep in the opponent's half!
    user.pos = { x: -18, y: 0 };
    state.ball.ownerId = user.id;
    state.ball.pos = { x: -18.8, y: 0 };

    stepMatch(state, { move: { x: -1, y: 0 }, actionDown: false }, 1 / 60);
    expect(state.phase).toBe('playing');
    expect(state.clockSec).toBe(0);
    expect(state.addedTimeSec).toBeGreaterThan(0);

    // Once the goalkeeper catches the ball, the referee immediately blows full time!
    const awayGk = state.players.find((p) => p.team === 'away' && p.role === 'GK')!;
    state.ball.ownerId = awayGk.id;
    state.ball.pos = { ...awayGk.pos };
    stepMatch(state, { move: { x: 0, y: 0 }, actionDown: false }, 1 / 60);
    expect(state.phase).toBe('fulltime');
  });

  it.each([-1, 1])('turns through the front view as soon as a sprint reverses from x=%i', (direction) => {
    const state = createMatchState('full');
    const user = getUserPlayer(state);
    user.pos = { x: 0, y: 6 };
    user.facing = { x: direction, y: 0 };
    state.ball.ownerId = user.id;
    const run = { move: { x: direction, y: 0 }, actionDown: false };
    for (let i = 0; i < 14; i++) stepMatch(state, run, FIXED_DT);
    const positionBeforeTurn = user.pos.x;
    const input = { move: { x: -direction, y: 0 }, actionDown: false };

    stepMatch(state, input, FIXED_DT);
    expect(user.trick.active).toBe('none');
    expect((user.pos.x - positionBeforeTurn) * direction).toBeLessThan(0);
    expect(user.facing.y).toBeGreaterThan(0.25);
    for (let i = 0; i < 3; i++) stepMatch(state, input, FIXED_DT);
    expect(user.facing.y).toBeGreaterThan(0.8); // Front-view sprite.
    for (let i = 0; i < 4; i++) stepMatch(state, input, FIXED_DT);
    expect(user.facing).toEqual(input.move);
    expect(state.ball.ownerId).toBe(user.id);
  });

  it('turns through the back view when an analog stick cuts diagonally upfield', () => {
    const state = createMatchState('full');
    const user = getUserPlayer(state);
    user.pos = { x: 0, y: 6 };
    user.vel = { x: user.maxSpeed, y: 0 };
    user.facing = { x: 1, y: 0 };
    const input = { move: { x: -0.35, y: -0.35 }, actionDown: false };

    stepMatch(state, input, FIXED_DT);
    expect(user.facing.y).toBeLessThan(-0.25);
    expect(user.vel.x + user.vel.y).toBeLessThan(0);
    for (let i = 0; i < 5; i++) stepMatch(state, input, FIXED_DT);
    expect(user.facing).toEqual(normalize(input.move));
  });

  it('walks slowly and conserves/recharges stamina when holding Space while moving off the ball', () => {
    const state = createMatchState('full');
    const user = getUserPlayer(state);
    user.pos = { x: -10, y: 0 };
    user.stamina = 40;
    // Keep ball far away with a teammate so Space+Move walks instead of tackling
    const mate = state.players.find((p) => p.team === 'home' && !p.isUser && p.role === 'CM')!;
    mate.pos = { x: 10, y: 0 };
    state.ball.ownerId = mate.id;
    state.ball.pos = { x: 10.8, y: 0 };

    for (let i = 0; i < 60; i++) {
      stepMatch(state, { move: { x: 1, y: 0 }, actionDown: true }, 1 / 60);
    }

    expect(user.vel.x).toBeLessThan(user.maxSpeed * 0.65);
    expect(user.stamina).toBeGreaterThan(40);
  });

  it('increases stamina drain after heavy match distance and makes angry teammates ignore ball-hog calls', () => {
    const sFresh = createMatchState('full');
    const sHeavy = createMatchState('full');
    const uFresh = getUserPlayer(sFresh);
    const uHeavy = getUserPlayer(sHeavy);
    uFresh.distanceRunM = 0;
    uHeavy.distanceRunM = 420;
    uFresh.stamina = 80;
    uHeavy.stamina = 80;
    uFresh.vel = { x: uFresh.maxSpeed, y: 0 };
    uHeavy.vel = { x: uHeavy.maxSpeed, y: 0 };

    for (let i = 0; i < 60; i++) {
      movePlayerTowardVelocity(uFresh, { x: uFresh.maxSpeed, y: 0 }, 1 / 60, false);
      movePlayerTowardVelocity(uHeavy, { x: uHeavy.maxSpeed, y: 0 }, 1 / 60, false);
    }
    // Heavy legs (420m already run) drain stamina noticeably faster!
    expect(uHeavy.stamina).toBeLessThan(uFresh.stamina - 1.5);

    // Angry teammates ignore a selfish ball-hog calling for a pass and shout "PASS IT!!"
    const state = createMatchState('full');
    const user = getUserPlayer(state);
    const mate = state.players.find((p) => p.team === 'home' && !p.isUser && p.role === 'CM')!;
    mate.pos = { x: 0, y: 0 };
    mate.aiDecisionTimer = 0;
    user.pos = { x: 8, y: 0 };
    user.callForPassTimer = 1.0;
    state.ball.ownerId = mate.id;
    state.ball.pos = { x: 0.8, y: 0 };
    state.userSelfishness = 85;

    updateAllBotAI(state, 1 / 60);
    expect(state.popups.some((p) => p.text === 'PASS IT!!')).toBe(true);
    expect(user.callForPassTimer).toBe(0);
  });

  it('prevents low-Tricks rookies from cheesing goalkeepers with Fake Shot', () => {
    const rookieAttrs = {
      pace: 2, acceleration: 2, burstPower: 2, stamina: 2, recovery: 2,
      dribbling: 2, tricks: 2, shotPower: 2, finishing: 2, leadership: 2,
    };
    const eliteAttrs = { ...rookieAttrs, tricks: 20 };

    const countBites = (userAttrs: typeof rookieAttrs, oppTier: 1 | 5) => {
      let bites = 0;
      for (let trial = 0; trial < 20; trial++) {
        const s = createMatchState('full', { opponentTier: oppTier, userAttrs });
        const u = getUserPlayer(s);
        const gk = s.players.find((p) => p.team === 'away' && p.role === 'GK')!;
        u.pos = { x: HALF_LENGTH - 8.5, y: (trial % 5) - 2 };
        u.facing = { x: 1, y: 0 };
        gk.pos = { x: HALF_LENGTH - 1.5, y: 0 };
        gk.gkDiveTimer = 0;
        s.ball.ownerId = u.id;
        s.ball.pos = { x: u.pos.x + 0.8, y: u.pos.y };

        s.simTimeMs = 100 + trial * 47;
        updateControls(s, { move: { x: 0, y: 0 }, actionDown: true }, 16);
        s.simTimeMs += 50;
        updateControls(s, { move: { x: 0, y: 0 }, actionDown: false }, 16);
        s.simTimeMs += 80;
        updateControls(s, { move: { x: 0, y: 1 }, actionDown: true }, 16);
        if (gk.gkDiveTimer > 0) bites += 1;
      }
      return bites;
    };

    const rookieVsWeak = countBites(rookieAttrs, 1);
    const rookieVsElite = countBites(rookieAttrs, 5);
    const eliteVsWeak = countBites(eliteAttrs, 1);

    expect(rookieVsWeak).toBeLessThan(8); // Low-tricks rookie rarely fools even a weak GK!
    expect(rookieVsElite).toBeLessThanOrEqual(2); // Almost never fools an elite GK!
    expect(eliteVsWeak).toBeGreaterThan(rookieVsWeak + 6); // 20 Tricks fools weak GKs much more reliably!
  });

  it('subs off tired poorly-rated players, keeps tired stars playing well, and populates all-player stats at fulltime', () => {
    const state = createMatchState('full', { startAtHalf2: true });
    state.clockSec = 35;

    // Make home CM exhausted (10% stamina) but playing GREAT (7.8) -> must NOT be subbed off!
    const starCm = state.players.find((p) => p.team === 'home' && p.role === 'CM')!;
    starCm.stamina = 10;
    starCm.matchRating = 7.8;

    // Make away W exhausted (12% stamina) AND mediocre (6.0) -> MUST be subbed off for fresh bench player!
    const tiredW = state.players.find((p) => p.team === 'away' && p.role === 'W')!;
    const originalName = tiredW.name;
    tiredW.stamina = 12;
    tiredW.matchRating = 6.0;

    state.ball.ownerId = null;
    checkCoachSubstitutions(state);

    expect(starCm.subbedIn).toBeFalsy();
    expect(tiredW.subbedIn).toBe(true);
    expect(tiredW.name).not.toBe(originalName);
    expect(tiredW.stamina).toBe(100);
    expect(state.subbedOffRows.some((r) => r.name === originalName && r.subbedOut)).toBe(true);

    // Finish match and verify all-player box score includes both teams + subbed-off player!
    state.clockSec = 0.01;
    state.ball.pos = { x: 0, y: 0 };
    state.ball.vel = { x: 0, y: 0 };
    stepMatch(state, { move: { x: 0, y: 0 }, actionDown: false }, 1 / 60);

    expect(state.phase).toBe('fulltime');
    expect(state.stats.playerStats.length).toBe(13); // 12 on pitch + 1 subbed off!
    expect(state.stats.playerStats.some((r) => r.team === 'home')).toBe(true);
    expect(state.stats.playerStats.some((r) => r.team === 'away')).toBe(true);
  });

  it('makes green-zone shots & bicycle kicks lethal and cleanly subs off an exhausted struggling user', () => {
    // 1. Green-zone bicycle kick rockets into the open corner & stuns GK
    const sBike = createMatchState('full');
    const user = getUserPlayer(sBike);
    const gk = sBike.players.find((p) => p.team === 'away' && p.role === 'GK')!;
    user.pos = { x: HALF_LENGTH - 9.0, y: 0 };
    gk.pos = { x: HALF_LENGTH - 1.5, y: 1.2 }; // GK slightly off-center (+y)
    sBike.ball.ownerId = null;
    sBike.ball.pos = { x: user.pos.x + 0.5, y: 0 };
    sBike.ball.z = 1.5;

    executeAerialFinish(sBike, user, { move: { x: 1, y: 0 }, actionDown: false }, 'bicycle', undefined, 'perfect');
    expect(sBike.ball.lastShotKind).toBe('bicycle');
    expect(sBike.ball.vel.x).toBeGreaterThan(30);
    expect(sBike.ball.vel.y).toBeLessThan(0); // Aimed away from GK (+1.2) into the open -y corner!
    expect(gk.gkReactionTimer).toBeGreaterThanOrEqual(0.34);

    // 2. User can be substituted off in 2nd half — match CONTINUES with a fresh AI replacement while user watches from bench!
    const sSub = createMatchState('full', { startAtHalf2: true });
    sSub.clockSec = 32;
    const uSub = getUserPlayer(sSub);
    const origUserName = uSub.name;
    uSub.stamina = 18;
    sSub.stats.userRating = 5.9;
    sSub.ball.ownerId = null;

    checkCoachSubstitutions(sSub);
    expect(sSub.stats.userSubbedOff).toBe(true);
    expect(sSub.phase).toBe('playing'); // Match does NOT end immediately!
    expect(uSub.isUser).toBe(false); // Fresh AI bench replacement now plays!
    expect(uSub.subbedIn).toBe(true);
    expect(uSub.stamina).toBe(100);
    expect(sSub.subbedOffRows.some((r) => r.isUser && r.name === origUserName && r.subbedOut)).toBe(true);

    // Stepping match while user is on the bench runs smoothly without crashing!
    for (let i = 0; i < 30; i++) {
      stepMatch(sSub, { move: { x: 0, y: 0 }, actionDown: false }, 1 / 60);
    }
    expect(sSub.clockSec).toBeLessThan(32);
  });

  it('forces defenders of all tiers to mark a striker camping in the center of the penalty box (tighter at high tiers)', () => {
    const runBoxCamp = (tier: 1 | 5) => {
      const s = createMatchState('full', { opponentTier: tier });
      const user = getUserPlayer(s);
      const mate = s.players.find((p) => p.team === 'home' && !p.isUser && p.role === 'CM')!;
      // User stands stationary right in the center of the away penalty box!
      user.pos = { x: 22.0, y: 0 };
      user.vel = { x: 0, y: 0 };
      // Teammate holds the ball in midfield
      mate.pos = { x: 2.0, y: 4.0 };
      s.ball.ownerId = mate.id;
      s.ball.pos = { x: 2.8, y: 4.0 };
      // Start away defenders 8m away from the user
      for (const p of s.players) {
        if (p.team === 'away' && (p.role === 'LD' || p.role === 'RD')) {
          p.pos = { x: 16.0, y: p.role === 'LD' ? -6.0 : 6.0 };
        }
      }
      for (let i = 0; i < 95; i++) {
        updateAllBotAI(s, 1 / 60);
      }
      const nearestDef = Math.min(
        ...s.players
          .filter((p) => p.team === 'away' && p.role !== 'GK')
          .map((p) => Math.hypot(p.pos.x - user.pos.x, p.pos.y - user.pos.y)),
      );
      return nearestDef;
    };

    const tier1Dist = runBoxCamp(1);
    const tier5Dist = runBoxCamp(5);

    expect(tier1Dist).toBeLessThan(3.2); // Even weak Tier 1 defenders close in on a box camper!
    expect(tier5Dist).toBeLessThan(2.0); // Good Tier 5 defenders tightly lock onto the box camper!
    expect(tier5Dist).toBeLessThan(tier1Dist); // Higher tier marks tighter than lower tier!
  });

  it('caps goalkeeper rating when conceding 3+ goals unless facing an extreme barrage of saves', () => {
    const s = createMatchState('full', { startAtHalf2: true });
    const awayGk = s.players.find((p) => p.team === 'away' && p.role === 'GK')!;
    // Away GK makes 6 saves but concedes 3 goals -> must NOT steal MVP with a 9.0 rating!
    s.stats.homeScore = 3;
    awayGk.matchSaves = 6;
    awayGk.matchRating = 8.2;
    s.clockSec = 0.01;
    s.ball.pos = { x: 0, y: 0 };
    s.ball.vel = { x: 0, y: 0 };

    stepMatch(s, { move: { x: 0, y: 0 }, actionDown: false }, 1 / 60);
    expect(s.phase).toBe('fulltime');
    const gkRow = s.stats.playerStats.find((r) => r.id === awayGk.id)!;
    expect(gkRow.rating).toBeLessThanOrEqual(6.6);

    // Same 3 goals conceded, but facing an absolute shooting gallery (11 saves) -> allowed up to ~7.2!
    const sBarrage = createMatchState('full', { startAtHalf2: true });
    const barrageGk = sBarrage.players.find((p) => p.team === 'away' && p.role === 'GK')!;
    sBarrage.stats.homeScore = 3;
    barrageGk.matchSaves = 11;
    barrageGk.matchRating = 8.2;
    sBarrage.clockSec = 0.01;
    sBarrage.ball.pos = { x: 0, y: 0 };
    sBarrage.ball.vel = { x: 0, y: 0 };

    stepMatch(sBarrage, { move: { x: 0, y: 0 }, actionDown: false }, 1 / 60);
    const barrageRow = sBarrage.stats.playerStats.find((r) => r.id === barrageGk.id)!;
    expect(barrageRow.rating).toBeGreaterThan(6.6);
    expect(barrageRow.rating).toBeLessThanOrEqual(7.8);
  });

  it('triggers special clutch_winner celebration when user scores a go-ahead goal in the final 5 seconds', () => {
    const s = createMatchState('full', { startAtHalf2: true });
    const user = getUserPlayer(s);
    s.stats.homeScore = 1;
    s.stats.awayScore = 1;
    s.clockSec = 3.2; // Inside final 5 seconds of 2nd half!
    // In Half 2, home attacks -x (left goal at x = -HALF_LENGTH)
    user.pos = { x: -HALF_LENGTH + 3.0, y: 0 };
    s.ball.ownerId = null;
    s.ball.lastTouchId = user.id;
    s.ball.lastTouchTeam = 'home';
    s.ball.pos = { x: -HALF_LENGTH - 0.1, y: 0 };
    s.ball.vel = { x: -24, y: 0 };
    s.ball.z = 0.4;

    // Move GK out of the way so the shot crosses the line
    const awayGk = s.players.find((p) => p.team === 'away' && p.role === 'GK')!;
    awayGk.pos = { x: -HALF_LENGTH + 4, y: 8 };

    stepMatch(s, { move: { x: 0, y: 0 }, actionDown: false }, 1 / 60);
    expect(s.phase).toBe('goal_scored');
    expect(s.lastGoalByUser).toBe(true);
    expect(s.lastGoalKind).toBe('clutch_winner');
    expect(s.phaseTimer).toBeGreaterThanOrEqual(3.0);
  });

  it('makes the goalkeeper rush, snatch, and boom-clear the ball when an attacker dribbles straight into him', () => {
    const s = createMatchState('full', { opponentTier: 3 });
    const user = getUserPlayer(s);
    const awayGk = s.players.find((p) => p.team === 'away' && p.role === 'GK')!;

    // Half 1: home attacks +x (away goal at +HALF_LENGTH)
    awayGk.pos = { x: HALF_LENGTH - 2.2, y: 0 };
    awayGk.gkReactionTimer = 0;
    awayGk.gkDiveTimer = 0;

    // User tries to dribble straight up to / behind the goalkeeper
    user.pos = { x: HALF_LENGTH - 3.6, y: 0.2 };
    s.ball.ownerId = user.id;
    s.ball.pos = { x: HALF_LENGTH - 2.8, y: 0.2 };

    updateAllBotAI(s, 1 / 60);

    // GK immediately snatches the ball and blasts it clear toward -x (away from goal)!
    expect(s.ball.ownerId).toBeNull();
    expect(s.ball.lastTouchId).toBe(awayGk.id);
    expect(s.ball.vel.x).toBeLessThan(-18);
    expect(s.ball.vz).toBeGreaterThan(4);
    expect(s.popups.some((p) => p.text === 'GK CLEAR!!')).toBe(true);
  });

  it('starts the 30s farewell dream goal count at 6 so scoring 3 more is 9 goals and never falsely a Hat-Trick', () => {
    const s = createMatchState('trial', {
      initialScore: { home: 6, away: 0 },
      initialUserGoals: 6,
    });
    const user = getUserPlayer(s);
    const awayGk = s.players.find((p) => p.team === 'away' && p.role === 'GK')!;
    expect(s.stats.userGoals).toBe(6);

    for (const expectedGoalNum of [7, 8, 9]) {
      s.phase = 'playing';
      s.clockSec = 18;
      awayGk.pos = { x: HALF_LENGTH - 3, y: 10 };
      user.pos = { x: HALF_LENGTH - 3.5, y: 0 };
      s.ball.ownerId = null;
      s.ball.lastTouchId = user.id;
      s.ball.lastTouchTeam = 'home';
      s.ball.pos = { x: HALF_LENGTH + 0.1, y: 0 };
      s.ball.vel = { x: 24, y: 0 };
      s.ball.z = 0.4;
      s.ball.lastShotKind = 'normal';

      stepMatch(s, { move: { x: 0, y: 0 }, actionDown: false }, 1 / 60);
      expect(s.stats.userGoals).toBe(expectedGoalNum);
      expect(s.lastGoalCount).toBe(expectedGoalNum);
      expect(s.lastGoalKind).not.toBe('hattrick');
    }
  });

  it('guarantees the user first shot scores in the first 3 career matches and restores normal saves on shot #2', () => {
    const s = createMatchState('full', {
      opponentTier: 5,
      guaranteedFirstShotGoal: true,
    });
    const user = getUserPlayer(s);
    const awayGk = s.players.find((p) => p.team === 'away' && p.role === 'GK')!;

    user.pos = { x: 10, y: 0 };
    awayGk.pos = { x: HALF_LENGTH - 1.5, y: 0 };
    s.ball.ownerId = user.id;
    s.ball.pos = { x: 10.8, y: 0 };

    // First shot (even a quick tap / poor timing under pressure!) MUST sail straight into the net!
    executeQuickShot(s, user, { x: 1, y: 0 });
    expect(s.ball.guaranteedGoalShot).toBe(true);

    playUntilGoal(s);
    expect(s.stats.userGoals).toBe(1);
    expect(s.assistedGoalHalf).toBe(1);

    // Matches two and three only get one assisted finish, even across halftime.
    s.half = 2;
    s.ball.ownerId = user.id;
    s.ball.pos = { x: 10.8, y: 0 };
    executeQuickShot(s, user, { x: -1, y: 0 });
    expect(s.ball.guaranteedGoalShot).toBe(false);
  });

  it('waits for a player shot in each half of the debut and protects the late second-half shot', () => {
    const state = createMatchState('full', { guaranteedFirstShotGoal: 'each-half', opponentTier: 5 });
    const user = getUserPlayer(state);
    user.pos = { x: 10, y: 0 };
    state.ball.ownerId = user.id;
    state.ball.pos = { x: 11, y: 0 };

    stepMatch(state, idle, FIXED_DT);
    expect(state.stats.userShots).toBe(0);
    stepMatch(state, { ...idle, actionDown: true }, FIXED_DT);
    stepMatch(state, idle, FIXED_DT);
    playUntilGoal(state);
    expect(state.stats.userGoals).toBe(1);

    state.clockSec = 0;
    state.phaseTimer = 0;
    stepMatch(state, idle, FIXED_DT);
    expect(state.phase).toBe('halftime');
    state.phaseTimer = 0;
    stepMatch(state, idle, FIXED_DT);
    expect(state.half).toBe(2);
    state.phaseTimer = 0;
    stepMatch(state, idle, FIXED_DT);

    user.pos = { x: 22, y: 8 };
    state.ball.ownerId = user.id;
    state.ball.pos = { x: 21, y: 8 };
    state.clockSec = FIXED_DT * 2.5;
    stepMatch(state, { ...idle, actionDown: true }, FIXED_DT);
    expect(state.stats.userShots).toBe(1);
    stepMatch(state, idle, FIXED_DT);
    expect(state.stats.userShots).toBe(2);
    expect(state.ball.guaranteedGoalShot).toBe(true);

    const restored = JSON.parse(JSON.stringify(state)) as typeof state;
    playUntilGoal(restored);
    expect(restored.clockSec).toBe(0);
    expect(restored.stats.userGoals).toBe(2);
    expect(restored.assistedGoalHalf).toBe(2);

    executeQuickShot(restored, getUserPlayer(restored), { x: -1, y: 0 });
    expect(restored.ball.guaranteedGoalShot).toBe(false);
  });

  it('keeps the opening assist when a player cancels the shot with a fake', () => {
    const state = createMatchState('full', { guaranteedFirstShotGoal: true });
    const user = getUserPlayer(state);
    user.pos = { x: 14, y: 0 };
    state.ball.pos = { x: 15, y: 0 };
    state.ball.ownerId = user.id;
    executeQuickShot(state, user, { x: 1, y: 0 });
    expect(state.ball.guaranteedGoalShot).toBe(true);

    expect(executeFakeShot(state, user, idle)).toBe(true);
    expect(state.ball.ownerId).toBe(user.id);
    expect(state.assistedGoalHalf).toBeNull();

    executeQuickShot(state, user, { x: 1, y: 0 });
    expect(state.ball.guaranteedGoalShot).toBe(true);
    playUntilGoal(state);
    expect(state.stats.userGoals).toBe(1);
  });

  it('guides an airborne opening shot inside the post from a tight angle', () => {
    const state = createMatchState('full', { guaranteedFirstShotGoal: true, opponentTier: 5 });
    const user = getUserPlayer(state);
    user.pos = { x: HALF_LENGTH - 1.1, y: HALF_GOAL_WIDTH + 5 };
    state.ball.pos = { x: HALF_LENGTH - 0.4, y: user.pos.y };
    state.ball.z = 2.4;
    executeAerialFinish(state, user, idle, 'bicycle', undefined, 'wide');

    playUntilGoal(state);
    expect(state.stats.homeScore).toBe(1);
    expect(Math.abs(state.ball.pos.y)).toBeLessThan(HALF_GOAL_WIDTH);
  });
});

describe('Slow-motion shot aiming', () => {
  const hold = { ...idle, actionDown: true };

  function openShotScenario(airHeight = 0, assisted = false) {
    const state = createMatchState('full', { guaranteedFirstShotGoal: assisted });
    for (const player of state.players) {
      player.pos = { x: -12 - player.number, y: player.team === 'home' ? -14 : 14 };
    }
    const user = getUserPlayer(state);
    user.pos = { x: 21, y: 0 };
    user.vel = { x: 4, y: 0 };
    user.facing = { x: 1, y: 0 };
    Object.assign(state.ball, {
      ownerId: airHeight ? null : user.id,
      pos: { x: 23.5, y: 0.3 },
      vel: { x: 12, y: 3 },
      z: airHeight,
      vz: -2.5,
      pickupCooldown: 0,
    });
    return { state, user };
  }

  it.each([[0, 'charged_shot'], [0.88, 'aerial_header'], [1.85, 'aerial_bicycle']] as const)(
    'plants the player, preserves contact, and steers a %s m ball through the displayed arrow',
    (height, eventType) => {
      const { state, user } = openShotScenario(height);
      for (let i = 0; i < 15 && !isShotFocusActive(state); i++) stepMatch(state, hold, FIXED_DT);
      expect(isShotFocusActive(state)).toBe(true);

      const contact = structuredClone(state.ball.pos);
      const planted = { ...user.pos };
      const startAim = getShotFocusAim(state, user);
      for (let i = 0; i < 15; i++) {
        stepMatch(state, { move: { x: 0, y: -1 }, actionDown: true }, FIXED_DT);
      }

      expect(state.ball.pos).toEqual(contact);
      expect(state.ball.z).toBe(height);
      expect(user.pos).toEqual(planted);
      expect(user.vel).toEqual({ x: 0, y: 0 });
      if (height) expect(dist(planted, contact)).toBeLessThan(1.11);
      const aim = getShotFocusAim(state, user);
      expect(aim.y).toBeLessThan(startAim.y - 0.05);
      const meter = height ? state.controls.aerialQte : state.controls.shotMeter;
      meter.cursor = 0.5;
      stepMatch(state, { move: { x: 1, y: 0 }, actionDown: false }, FIXED_DT);
      expect(state.events).toContainEqual(expect.objectContaining({ type: eventType, quality: 'perfect' }));
      expect(isShotFocusActive(state)).toBe(false);
      expect(normalize(state.ball.vel).y).toBeCloseTo(aim.y, 1);
      expect(state.ball.pos.x).toBeGreaterThan(contact.x);
      expect(user.pos).toEqual(planted);

      for (let i = 0; i < 45; i++) {
        stepMatch(state, { move: { x: -1, y: 0 }, actionDown: false }, FIXED_DT);
      }
      expect(user.pos.x).toBeLessThan(planted.x);
    },
  );

  it.each([[0, 'charged_shot'], [1.85, 'aerial_bicycle']] as const)(
    'plays one weak shot on timeout at height %s and saves the opening goal assist for a deliberate shot',
    (height, eventType) => {
      const { state, user } = openShotScenario(height, true);
      for (let i = 0; i < 120 && state.stats.userShots === 0; i++) stepMatch(state, hold, FIXED_DT);
      expect(isShotFocusActive(state)).toBe(false);
      expect(state.events).toContainEqual(expect.objectContaining({ type: eventType, quality: 'wide' }));
      expect(state.popups.some(popup => popup.text === 'TOO LATE!')).toBe(true);
      expect(Math.hypot(state.ball.vel.x, state.ball.vel.y)).toBeLessThan(22);
      expect(state.ball.guaranteedGoalShot).toBe(false);

      stepMatch(state, hold, FIXED_DT);
      stepMatch(state, idle, FIXED_DT);
      expect(state.stats.userShots).toBe(1);
      expect(state.assistedGoalHalf).toBeNull();
      executeQuickShot(state, user, { x: 1, y: 0 });
      expect(state.ball.guaranteedGoalShot).toBe(true);
    },
  );

  it('lets an interrupted aerial ball continue without firing a shot', () => {
    const { state, user } = openShotScenario(1.85);
    stepMatch(state, hold, FIXED_DT);
    const contact = { ...state.ball.pos };
    cancelShotFocus(state);
    stepMatch(state, idle, FIXED_DT);
    expect(state.stats.userShots).toBe(0);
    expect(user.aerialMove).toBe('none');
    expect(state.ball.pos.x).toBeGreaterThan(contact.x);
  });
});
