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
    expect(replay.recordStep(state, 'playing')).toBe(true);
    const start = replay.frame!;
    expect(start.phase).toBe('playing');
    expect(start.ball.pos.x).toBeGreaterThan(-HALF_LENGTH);
    expect(state.simTimeMs - start.simTimeMs).toBeGreaterThan(1100);
    expect(state.simTimeMs - start.simTimeMs).toBeLessThan(1200);

    const scoreAndTimers = [state.stats.homeScore, state.clockSec, state.phaseTimer, state.simTimeMs];
    replay.advance(1250);
    expect(replay.frame!.simTimeMs).toBeGreaterThan(start.simTimeMs);
    replay.advance(1150);
    expect(replay.frame?.phase).toBe('goal_scored');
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
    expect(replay.recordStep(state, 'playing')).toBe(true);
    expect(replay.frame?.ball.pos.x).toBe(-HALF_LENGTH + 1.5);
    replay.stop();
    expect(replay.frame).toBeUndefined();
    expect(state.stats.userGoals).toBe(3);
    expect(state.phase).toBe('goal_scored');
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
