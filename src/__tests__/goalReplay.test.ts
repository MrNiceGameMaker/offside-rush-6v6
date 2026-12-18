import { GOAL_IMPACT_SECONDS } from '../engine/goalMoments';
import { describe, expect, it } from 'vitest';
import { FIXED_DT, HALF_LENGTH } from '../engine/constants';
import { getUserPlayer } from '../engine/controls';
import { GoalReplay } from '../engine/goalReplay';
import { createMatchState, stepMatch } from '../engine/matchEngine';

function setup(beforeGoals: number, awayGoals: number, timeLeft: number) {
  const replay = new GoalReplay();
  const state = createMatchState('full', { startAtHalf2: true });
  const user = getUserPlayer(state);
  const awayKeeper = state.players.find((player) => player.team === 'away' && player.role === 'GK')!;
  const input = { move: { x: 0, y: 0 }, actionDown: false };
  state.clockSec = timeLeft;
  state.stats.homeScore = beforeGoals;
  state.stats.userGoals = beforeGoals;
  state.stats.awayScore = awayGoals;
  user.pos = { x: -HALF_LENGTH + 3, y: 0 };
  awayKeeper.pos = { x: -HALF_LENGTH + 4, y: 8 };
  state.ball.ownerId = null;
  state.ball.lastTouchId = user.id;
  state.ball.lastTouchTeam = 'home';
  state.ball.z = 0.4;
  replay.followMatch(state);
  return { replay, state, input };
}

function playNetImpact(replay: GoalReplay, state: ReturnType<typeof createMatchState>, input: Parameters<typeof stepMatch>[1]) {
  const startTimer = state.phaseTimer;
  expect(replay.recordStep(state, 'playing')).toBe(false);
  expect(replay.frame).toBeUndefined();
  for (let i = 0; i < Math.ceil(GOAL_IMPACT_SECONDS / FIXED_DT) + 1; i++) {
    stepMatch(state, input, FIXED_DT);
    if (replay.recordStep(state, 'goal_scored')) {
      expect(startTimer - state.phaseTimer).toBeGreaterThanOrEqual(GOAL_IMPACT_SECONDS);
      expect(startTimer - state.phaseTimer).toBeLessThan(GOAL_IMPACT_SECONDS + FIXED_DT);
      return;
    }
    expect(replay.frame).toBeUndefined();
  }
  throw new Error('The replay did not start after the net impact.');
}

describe('Instant Goal Replay', () => {
  it('plays a late winner from frozen history without changing the live match or its result', () => {
    const { replay, state, input } = setup(1, 1, 3.2);
    for (let i = 0; i < 90; i++) {
      state.simTimeMs += FIXED_DT * 1000;
      state.ball.pos.x = -HALF_LENGTH + (90 - i) * 0.11;
      replay.recordStep(state, 'playing');
    }
    state.ball.pos = { x: -HALF_LENGTH - 0.1, y: 0 };
    state.ball.vel = { x: -24, y: 0 };
    stepMatch(state, input, FIXED_DT);
    expect(state.lastGoalKind).toBe('clutch_winner');
    playNetImpact(replay, state, input);
    const start = replay.frame!;
    expect(start.phase).toBe('playing');
    expect(start.ball.pos.x).toBeGreaterThan(-HALF_LENGTH);
    expect(state.simTimeMs - start.simTimeMs).toBeGreaterThan(1740);
    expect(state.simTimeMs - start.simTimeMs).toBeLessThan(1840);

    const scoreAndTimers = [state.stats.homeScore, state.clockSec, state.phaseTimer, state.simTimeMs];
    // Two short display refreshes must move the shot within a single 60 Hz
    // capture step, without moving the stored starting position.
    const startX = start.ball.pos.x;
    replay.advance(5);
    const intermediate = replay.frame!.ball.pos.x;
    replay.advance(5);
    expect(intermediate).toBeLessThan(startX);
    expect(replay.frame!.ball.pos.x).toBeLessThan(intermediate);
    expect(replay.frame!.ball.pos.x).toBeGreaterThan(startX - 0.11);
    expect(start.ball.pos.x).toBe(startX);
    replay.advance(1240);
    expect(replay.frame!.simTimeMs).toBeGreaterThan(start.simTimeMs);
    replay.advance(1150);
    expect(replay.frame?.phase).toBe('goal_scored');
    expect(replay.frame?.phaseTimer).toBeCloseTo(state.phaseTimer);
    replay.advance(100);
    expect(replay.frame).toBeUndefined();
    expect([state.stats.homeScore, state.clockSec, state.phaseTimer, state.simTimeMs]).toEqual(scoreAndTimers);
    expect(state.stats.homeScore).toBe(2);
    stepMatch(state, input, FIXED_DT);
    expect(state.phaseTimer).toBeLessThan(scoreAndTimers[2]);
    expect(state.stats.homeScore).toBe(2);
  });

  it('replays a bicycle goal even when the celebration is a hat-trick and supports skipping', () => {
    const { replay, state, input } = setup(2, 0, 30);
    state.ball.pos = { x: -HALF_LENGTH + 1.5, y: 0 };
    state.ball.lastShotKind = 'bicycle';
    replay.recordStep(state, 'playing');
    state.simTimeMs += 16;
    state.ball.pos.x -= 0.5;
    replay.recordStep(state, 'playing');
    state.ball.pos.x = -HALF_LENGTH - 0.1;
    state.ball.vel.x = -24;
    stepMatch(state, input, FIXED_DT);

    expect(state.lastGoalKind).toBe('hattrick');
    playNetImpact(replay, state, input);
    expect(replay.frame?.ball.pos.x).toBe(-HALF_LENGTH + 1.5);
    replay.stop();
    expect(replay.frame).toBeUndefined();
    expect(state.stats.userGoals).toBe(3);
    expect(state.phase).toBe('goal_scored');
    state.phaseTimer = 0;
    stepMatch(state, input, FIXED_DT);
    expect(state.phase).toBe('playing');
    expect(state.camera).toEqual({ x: 0, y: 0, zoom: 1 });
    expect(state.ball.trail).toHaveLength(0);
    expect(state.players).toHaveLength(12);
    expect(state.speedLinesTimer).toBe(0);
  });

  it.each(['each-half', true] as const)('gives the first assisted career goal a replay (%s)', assist => {
    const { replay, state, input } = setup(0, 1, 30);
    state.config.guaranteedFirstShotGoal = assist;
    replay.recordStep(state, 'playing');
    state.simTimeMs += 16;
    replay.recordStep(state, 'playing');
    state.ball.pos = { x: -HALF_LENGTH - 0.1, y: 0 };
    state.ball.vel = { x: -24, y: 0 };
    stepMatch(state, input, FIXED_DT);
    expect(state.lastGoalKind).toBe('normal');
    expect(state.stats.userGoals).toBe(1);
    playNetImpact(replay, state, input);
    expect(replay.frame?.phase).toBe('playing');
  });

  it('leaves regular goals and a newly started match out of the replay', () => {
    const { replay, state, input } = setup(0, 0, 30);
    replay.recordStep(state, 'playing');
    state.simTimeMs += 16;
    replay.recordStep(state, 'playing');
    state.ball.pos = { x: -HALF_LENGTH - 0.1, y: 0 };
    state.ball.vel.x = -24;
    stepMatch(state, input, FIXED_DT);
    expect(state.phase).toBe('goal_scored');
    expect(replay.recordStep(state, 'playing')).toBe(false);
    expect(replay.frame).toBeUndefined();

    const nextMatch = createMatchState('full');
    replay.followMatch(nextMatch);
    nextMatch.phase = 'goal_scored';
    nextMatch.ball.lastShotKind = 'bicycle';
    nextMatch.lastGoalByUser = true;
    expect(replay.recordStep(nextMatch, 'playing')).toBe(false);
  });
});
