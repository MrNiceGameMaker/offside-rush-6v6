import { describe, expect, it } from 'vitest';
import { FIXED_DT, HALF_LENGTH } from '../engine/constants';
import { getUserPlayer } from '../engine/controls';
import { createMatchState, stepMatch } from '../engine/matchEngine';

const neutral = { move: { x: 0, y: 0 }, actionDown: false };

describe('Halftime during an attack', () => {
  it('lets a charge and the resulting long-range shot continue across 0:00', () => {
    const state = createMatchState('full');
    const user = getUserPlayer(state);
    user.pos = { x: -11, y: 0 };
    state.ball.pos = { ...user.pos };
    state.ball.ownerId = user.id;
    state.clockSec = 0.20;

    for (let i = 0; i < 27; i++) {
      stepMatch(state, { ...neutral, actionDown: true }, FIXED_DT);
    }
    expect(state.phase).toBe('playing');
    expect(state.clockSec).toBe(0);
    expect(state.controls.shotMeter.active).toBe(true);

    stepMatch(state, neutral, FIXED_DT);
    expect(state.stats.userShots).toBe(1);
    const afterReleaseX = state.ball.pos.x;
    for (let i = 0; i < 8; i++) stepMatch(state, neutral, FIXED_DT);
    expect(state.ball.pos.x).toBeGreaterThan(afterReleaseX);
    expect(state.ball.pos.x).toBeLessThan(6);
    expect(state.phase).toBe('playing');
  });

  it('shows a keeper catch for about twelve frames before going to halftime', () => {
    const state = createMatchState('full');
    const user = getUserPlayer(state);
    const keeper = state.players.find((player) => player.team === 'away' && player.role === 'GK')!;
    keeper.pos = { x: HALF_LENGTH - 1.4, y: 0 };
    keeper.gkReactionTimer = 0.4;
    state.clockSec = 0;
    state.addedTimeSec = 12;
    state.firstHalfShot = { shooterId: user.id, team: user.team };
    state.ball.ownerId = null;
    state.ball.lastTouchId = user.id;
    state.ball.lastTouchTeam = user.team;
    state.ball.pos = { x: keeper.pos.x - 1.18, y: 0 };
    state.ball.vel = { x: 21, y: 0 };

    stepMatch(state, neutral, FIXED_DT);
    expect(state.events.some((event) => event.type === 'save')).toBe(true);
    expect(state.ball.ownerId).toBe(keeper.id);
    expect(state.phase).toBe('playing');
    for (let frame = 0; frame < 11; frame++) {
      stepMatch(state, neutral, FIXED_DT);
      expect(state.phase).toBe('playing');
      expect(state.ball.ownerId).toBe(keeper.id);
    }
    for (let frame = 0; frame < 2 && state.phase === 'playing'; frame++) {
      stepMatch(state, neutral, FIXED_DT);
    }
    expect(state.phase).toBe('halftime');
  });

  it('keeps a dangerous rebound in play after a parry', () => {
    const state = createMatchState('full');
    const user = getUserPlayer(state);
    const keeper = state.players.find((player) => player.team === 'away' && player.role === 'GK')!;
    keeper.pos = { x: HALF_LENGTH - 1.4, y: 0 };
    keeper.gkReactionTimer = 0.4;
    state.clockSec = 0;
    state.firstHalfShot = { shooterId: user.id, team: user.team };
    state.ball.ownerId = null;
    state.ball.lastTouchId = user.id;
    state.ball.lastTouchTeam = user.team;
    state.ball.pos = { x: keeper.pos.x - 1.58, y: 0 };
    state.ball.vel = { x: 28, y: 0 };

    stepMatch(state, neutral, FIXED_DT);
    expect(state.events.some((event) => event.type === 'save')).toBe(true);
    expect(state.ball.ownerId).toBeNull();
    for (let frame = 0; frame < 14; frame++) stepMatch(state, neutral, FIXED_DT);
    expect(state.phase).toBe('playing');
    expect(state.ball.pos.x).toBeGreaterThan(18.5);
  });
});
