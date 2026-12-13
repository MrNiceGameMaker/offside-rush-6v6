import { HALF_LENGTH } from './constants';
import {
  aerialTiming, chargedTiming, createInitialControlState, detectAerialMove,
  executePass, getUserPlayer, updateControls,
} from './controls';
import { dist, length, normalize, scale, sub } from './math';
import { updateBallPhysics, updatePlayerTimersAndTackles, updateUserMovement } from './physics';
import { findPassTarget } from './targeting';
import { updateUserTricks } from './tricks';
import type { CoachState, Drill, InputState, Lesson, MatchState, Player, Vec2 } from './types';

export const DRILLS: readonly Drill[] = ['burst', 'feint', 'roulette', 'croqueta', 'fake_shot'];
export const DREAM: readonly Lesson[] = ['run', 'call', 'burst', 'shoot'];
const STILL = { x: 0, y: 0 };
const FORWARD = { x: 1, y: 0 };
const neutral: InputState = { move: STILL, actionDown: false };

export function isGuidedShot(coach: CoachState | undefined) {
  return coach?.lesson === 'shoot' || coach?.lesson === 'bicycle' || coach?.lesson === 'header';
}

function createCoach(mode: CoachState['mode']): CoachState {
  return { mode, lesson: null, phase: 'prompt', attempts: 0, elapsed: 0, learned: [], medals: [] };
}

function phase(coach: CoachState, next: CoachState['phase']) {
  coach.phase = next;
  coach.elapsed = 0;
}

function teach(coach: CoachState, lesson: Lesson, targetId?: string) {
  coach.lesson = lesson;
  coach.targetId = targetId;
  coach.attempts = 0;
  coach.waitForNeutral = false;
  phase(coach, 'prompt');
}

function remember(coach: CoachState) {
  if (coach.lesson && !coach.learned.includes(coach.lesson)) {
    coach.learned = [...coach.learned, coach.lesson];
  }
}

function succeed(coach: CoachState) {
  remember(coach);
  coach.targetId = undefined;
  phase(coach, 'success');
}

function stand(player: Player, x: number, y: number) {
  player.pos = { x, y };
  player.vel = { ...STILL };
  player.facing = { x: player.team === 'home' ? 1 : -1, y: 0 };
}

function giveBall(state: MatchState, player: Player) {
  Object.assign(state.ball, {
    ownerId: player.id, lastTouchId: player.id, lastTouchTeam: player.team,
    pos: { x: player.pos.x + 1, y: player.pos.y }, vel: { ...STILL }, z: 0, vz: 0,
    passTargetId: null, pickupCooldown: 0, isPowerShot: false, guaranteedGoalShot: false, trail: [],
  });
}

export function startDreamGuide(state: MatchState) {
  const coach = createCoach('dream');
  state.coach = coach;
  state.trialPrompt = { step: 'done', visible: false, text: '' };
  const user = getUserPlayer(state);
  const passer = state.players.find(p => p.team === 'home' && p.role === 'CM')!;
  stand(user, 13, 0);
  stand(passer, 6, 2);
  giveBall(state, passer);
  state.camera = { x: 12, y: 0, zoom: 1 };
  teach(coach, 'run');
}

export function startLeagueGuide(state: MatchState, learned: Lesson[], debut: boolean) {
  const coach = createCoach('league');
  state.coach = coach;
  coach.learned = [...learned];
  if (!debut || state.half !== 1) return;

  const user = getUserPlayer(state);
  const midfielder = state.players.find(p => p.team === 'home' && p.role === 'CM')!;
  const winger = state.players.find(p => p.team === 'home' && p.role === 'W')!;
  stand(midfielder, -9, 5);
  stand(user, -1, 0);
  stand(winger, -1, -8);
  giveBall(state, user);
  state.camera = { x: 1, y: -2, zoom: 1 };
  teach(coach, 'pass', winger.id);
}

function setUpDrill(state: MatchState) {
  const user = getUserPlayer(state);
  const defender = state.players.find(p => p.role === 'LD')!;
  const keeper = state.players.find(p => p.role === 'GK')!;
  stand(user, 20, 0);
  // Leave the shot lane open for the second tap of a fake shot.
  stand(defender, 24, state.coach?.lesson === 'fake_shot' ? 3.2 : 0.4);
  stand(keeper, HALF_LENGTH - 2, 0);
  for (const p of state.players) {
    p.trick = { active: 'none', timer: 0, duration: 0, cooldown: 0, dir: { ...FORWARD } };
    p.stamina = 100;
    p.kickAnimTimer = p.recoveryTimer = p.touchSettleTimer = p.gkDiveTimer = 0;
  }
  state.controls = createInitialControlState();
  state.camera = { x: 23, y: 0, zoom: 1.16 };
  state.popups = [];
  state.particles = [];
  giveBall(state, user);
}

export function startPractice(state: MatchState, medals: Drill[], showMenu: boolean) {
  const coach = createCoach('practice');
  state.coach = coach;
  coach.medals = [...medals];
  state.phase = 'playing';
  state.players = state.players.filter(p => p.isUser || (p.team === 'away' && (p.role === 'LD' || p.role === 'GK')));
  if (showMenu) {
    setUpDrill(state);
    phase(coach, 'menu');
  } else selectDrill(state, DRILLS.find(drill => !medals.includes(drill)) ?? 'burst');
}

export function selectDrill(state: MatchState, drill: Drill) {
  const coach = state.coach;
  if (coach?.mode !== 'practice') return;
  teach(coach, drill);
  setUpDrill(state);
}

export function skipLesson(state: MatchState) {
  const coach = state.coach;
  if (!coach) return;
  if (coach.mode === 'practice') {
    coach.lesson = null;
    phase(coach, 'menu');
  } else {
    remember(coach);
    coach.lesson = null;
    phase(coach, 'prompt');
    if (coach.mode === 'dream') state.coach = undefined;
  }
  state.controls = createInitialControlState();
  getUserPlayer(state).aerialTimer = 0;
}

/** Return to the beginning of an interrupted gesture, keeping every earned step. */
export function resumeLesson(state: MatchState) {
  const coach = state.coach;
  if (!coach?.lesson || coach.phase === 'success') return;
  if (coach.lesson === 'pass' && coach.phase === 'trying') return;
  if (coach.mode === 'practice') setUpDrill(state);
  if (coach.lesson === 'tackle') {
    const defender = getUserPlayer(state);
    defender.tackleTimer = defender.tackleCooldown = 0;
  }
  if (coach.mode === 'dream' && coach.lesson === 'burst') {
    const striker = getUserPlayer(state);
    stand(striker, 16, 0);
    giveBall(state, striker);
    striker.stamina = 100;
  }
  state.controls = createInitialControlState();
  const user = getUserPlayer(state);
  user.aerialTimer = 0;
  user.aerialMove = 'none';
  user.trick.active = 'none';
  user.trick.timer = user.trick.cooldown = 0;
  coach.waitForNeutral = false;
  phase(coach, 'prompt');
}

function retry(state: MatchState, coach: CoachState) {
  coach.attempts++;
  phase(coach, 'retry');
  state.controls = createInitialControlState();
  const user = getUserPlayer(state);
  user.vel = { ...STILL };
  user.aerialMove = 'none';
  user.aerialTimer = 0;
}

function nextLesson(state: MatchState, coach: CoachState) {
  if (coach.mode === 'practice') {
    const next = DRILLS.find(drill => !coach.medals.includes(drill));
    if (next) selectDrill(state, next);
    else {
      coach.lesson = null;
      phase(coach, 'complete');
    }
  } else if (coach.mode === 'dream' && coach.lesson) {
    const next = DREAM[DREAM.indexOf(coach.lesson) + 1];
    teach(coach, next);
    coach.waitForNeutral = next === 'burst';
    state.controls = createInitialControlState();
  } else {
    coach.lesson = null;
    state.controls = createInitialControlState();
    phase(coach, 'prompt');
  }
}

// Contextual league tips can wait for a later possession if the player is already busy.
function noticeOpportunity(state: MatchState, coach: CoachState, user: Player, input: InputState) {
  if (state.stats.userSubbedOff || state.clockSec <= 0 || input.actionDown || state.ball.guaranteedGoalShot ||
      state.controls.prevActionDown || state.controls.aerialQte.active || state.ball.pickupCooldown > 0 ||
      user.trick.active !== 'none' || user.tackleTimer > 0 || user.recoveryTimer > 0) return;

  const aerial = detectAerialMove(state, user);
  if ((aerial === 'header' || aerial === 'bicycle') && !coach.learned.includes(aerial)) {
    teach(coach, aerial);
  } else if (!coach.learned.includes('recover') && user.stamina <= 20 && state.ball.ownerId !== null) {
    teach(coach, 'recover');
  } else if (!coach.learned.includes('tackle') && user.tackleCooldown <= 0 &&
      dist(user.pos, state.ball.pos) < 3.6 &&
      state.players.some(p => p.id === state.ball.ownerId && p.team !== user.team && p.role !== 'GK')) {
    teach(coach, 'tackle', state.ball.ownerId!);
  }
}

function approach(player: Player, target: Vec2, speed: number, dt: number) {
  const delta = sub(target, player.pos);
  if (length(delta) < 0.05) {
    player.vel = { ...STILL };
    return;
  }
  player.facing = normalize(delta);
  player.vel = scale(player.facing, Math.min(speed, length(delta) / dt));
  player.pos.x += player.vel.x * dt;
  player.pos.y += player.vel.y * dt;
  player.stridePhase += dt * speed * 2.15;
}

// Rehearse a real one-two. Release the winger's cross only when the striker reaches the box.
function playCross(state: MatchState, coach: CoachState, user: Player, dt: number) {
  const winger = state.players.find(p => p.id === coach.targetId)!;
  const { ball } = state;
  user.kickAnimTimer = Math.max(0, user.kickAnimTimer - dt);
  winger.kickAnimTimer = Math.max(0, winger.kickAnimTimer - dt);
  if (ball.lastTouchId === user.id) {
    updateBallPhysics(state, dt);
    if (ball.ownerId !== winger.id) return;
  }
  if (ball.ownerId === winger.id) {
    approach(user, { x: 18, y: 0 }, 8, dt);
    approach(winger, { x: 16, y: -11 }, 7.4, dt);
    for (const player of state.players) {
      if (player.team !== 'away' || player.role === 'GK') continue;
      const fullback = player.role === 'LD' || player.role === 'RD';
      const lane = player.role === 'CM' ? -4 : player.homeAnchor.y;
      approach(player, { x: fullback ? 25 : 10, y: lane }, 6, dt);
    }
    updateBallPhysics(state, dt);
    if (user.pos.x < 17.99) return;
    user.vel = { ...STILL };
    executePass(state, winger, user);
    ball.vel = scale(normalize(sub(user.pos, ball.pos)), 16);
    ball.vz = 6.7;
  }
  updateBallPhysics(state, dt);
  if (detectAerialMove(state, user) === 'bicycle') {
    state.controls = createInitialControlState();
    teach(coach, 'bicycle');
  }
}

function shootingLesson(state: MatchState, coach: CoachState, input: InputState, dt: number) {
  const ctrl = state.controls;
  const aerial = coach.lesson !== 'shoot';
  const meter = aerial ? ctrl.aerialQte : ctrl.shotMeter;
  const user = getUserPlayer(state);
  // A release anywhere inside the displayed green band counts, even before the center stop.
  if (coach.phase === 'trying' && !input.actionDown && meter.active) {
    const timing = aerial ? aerialTiming(user, state.config.difficulty) :
      chargedTiming(user, state.players, ctrl.shotMeter.sweetSpotWidth, ctrl.shotMeter.power);
    if (Math.abs(meter.cursor - 0.5) <= timing.perfect) phase(coach, 'release');
  }
  if (coach.phase === 'release') {
    if (input.actionDown) return;
    updateControls(state, neutral, 0);
    remember(coach);
    coach.lesson = null;
    phase(coach, 'prompt');
    return;
  }
  if (!input.actionDown) {
    if (coach.phase === 'trying') retry(state, coach);
    return;
  }
  if (coach.phase === 'prompt') phase(coach, 'trying');
  const pace = coach.attempts ? 0.32 : 0.58;
  updateControls(state, { move: STILL, actionDown: true }, dt * 1000 * pace);
  if (meter.active && meter.cursor >= 0.5) {
    meter.cursor = 0.5;
    phase(coach, 'release');
  }
}

function tryTrick(state: MatchState, coach: CoachState, user: Player, input: InputState, dt: number) {
  const fake = coach.lesson === 'fake_shot';
  if (coach.phase === 'prompt') {
    if (length(input.move) < 0.28 && !input.actionDown && user.trick.active === 'none') return;
    phase(coach, 'trying');
  }
  if (fake) updateControls(state, input, dt * (coach.attempts ? 550 : 1000));
  updateUserTricks(state, user, input, dt);
  updateUserMovement(state, user, input.move, dt);
  updateBallPhysics(state, fake && coach.attempts ? dt * 0.55 : dt);
  if (user.trick.active === coach.lesson) {
    if (coach.mode === 'practice' && !coach.medals.includes(user.trick.active)) {
      coach.medals = [...coach.medals, user.trick.active];
    }
    succeed(coach);
  } else if (user.trick.active !== 'none' || coach.elapsed > 1.6 || (fake && state.ball.pos.x > 28)) {
    retry(state, coach);
  }
}

/** While a lesson owns play the game clock is frozen. Actions still use the match controls. */
export function stepCoach(state: MatchState, input: InputState, dt: number): boolean {
  const coach = state.coach;
  if (!coach) return false;
  if (coach.mode === 'practice' && !coach.lesson) return true;
  const user = getUserPlayer(state);
  if (coach.mode === 'league' && !coach.lesson) noticeOpportunity(state, coach, user, input);
  if (!coach.lesson) return false;

  if (coach.waitForNeutral) {
    if (input.actionDown || length(input.move) > 0.16) return true;
    coach.waitForNeutral = false;
  }
  coach.elapsed += dt;
  if (coach.phase === 'retry') {
    if (coach.elapsed > 0.65) {
      if (input.actionDown || length(input.move) > 0.16) return true;
      resumeLesson(state);
    }
    return true;
  }
  if (coach.phase === 'success') {
    if (coach.lesson === 'call') {
      updateBallPhysics(state, dt);
      if (coach.elapsed > 1.25 && state.ball.ownerId !== user.id) giveBall(state, user);
      if (state.ball.ownerId !== user.id) return true;
    } else if (user.trick.active !== 'none') {
      updateUserTricks(state, user, neutral, dt);
      updateUserMovement(state, user, STILL, dt);
      updateBallPhysics(state, dt);
    }
    if (coach.elapsed >= (coach.mode === 'practice' ? 1.05 : 0.72)) {
      nextLesson(state, coach);
      if (coach.waitForNeutral && !input.actionDown && length(input.move) <= 0.16) coach.waitForNeutral = false;
      state.controls.prevActionDown = input.actionDown;
    }
    return true;
  }

  switch (coach.lesson) {
    case 'run':
      if (input.move.x > 0.16 && coach.phase === 'prompt') phase(coach, 'trying');
      if (coach.phase === 'trying') {
        updateUserMovement(state, user, { x: Math.max(0, input.move.x), y: 0 }, dt);
        if (user.pos.x >= 16) {
          user.vel = { ...STILL };
          succeed(coach);
        }
      }
      break;
    case 'call':
      if (input.actionDown) {
        updateControls(state, input, dt * 1000);
        const passer = state.players.find(p => p.id === state.ball.ownerId)!;
        executePass(state, passer, user);
        state.ball.vel = scale(normalize(sub(user.pos, state.ball.pos)), 17);
        user.callForPassTimer = 0;
        succeed(coach);
      }
      break;
    case 'pass':
      if (coach.phase === 'trying') {
        playCross(state, coach, user, dt);
        if (coach.lesson === 'pass' && coach.elapsed > 5) {
          remember(coach);
          coach.lesson = null;
        }
      } else {
        const target = findPassTarget(user, state.players, input.move);
        state.controls.passPreview = target;
        if (target.targetId === coach.targetId || state.controls.prevActionDown) {
          const aimed = { move: { x: 0, y: -1 }, actionDown: input.actionDown };
          if (input.actionDown && state.controls.holdElapsedMs + dt * 1000 >= state.config.passHoldThresholdMs) {
            retry(state, coach);
            break;
          }
          updateControls(state, aimed, dt * 1000);
          if (state.ball.ownerId !== user.id) {
            remember(coach);
            phase(coach, 'trying');
          }
        } else if (input.actionDown) retry(state, coach);
      }
      break;
    case 'tackle':
      if (input.actionDown && coach.phase === 'prompt') {
        updateControls(state, { move: STILL, actionDown: true }, dt * 1000);
        phase(coach, 'trying');
      }
      if (coach.phase === 'trying') {
        updateUserMovement(state, user, STILL, dt);
        updatePlayerTimersAndTackles(state, dt);
        if (state.ball.ownerId === user.id) succeed(coach);
        else if (user.tackleTimer <= 0) {
          user.tackleCooldown = user.recoveryTimer = 0;
          retry(state, coach);
        }
      }
      break;
    case 'recover': {
      const speed = length(input.move);
      if (coach.phase === 'prompt' && coach.elapsed < 1.6) break;
      if (speed <= 0.66 || (input.actionDown && state.ball.ownerId !== user.id)) {
        if (coach.phase === 'prompt') phase(coach, 'trying');
        // Let the player see the real stamina bar refill before play resumes.
        const position = { ...user.pos };
        const distance = user.distanceRunM;
        updateUserMovement(state, user, input.move, dt, input.actionDown);
        // Hold the whole match in place so jogging can't bypass defenders or leave the field.
        user.pos = position;
        user.distanceRunM = distance;
        if (user.stamina >= 32) succeed(coach);
      }
      break;
    }
    case 'shoot':
    case 'bicycle':
    case 'header':
      shootingLesson(state, coach, input, dt);
      break;
    default:
      tryTrick(state, coach, user, input, dt);
  }
  return true;
}
