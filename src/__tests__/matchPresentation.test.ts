import { internationalArenaTheme } from '../engine/arenaTheme';
import { WORLD_CUP_TROPHY_HEIGHT, WORLD_CUP_TROPHY_SPOT } from '../render/worldCupDecor';
import { startDreamGuide } from '../engine/academy';
import { createFarewellAttributes } from '../engine/attributes';
import { HALF_GOAL_WIDTH, HALF_LENGTH } from '../engine/constants';
import { executeFakeShot } from '../engine/tricks';
import { describe, expect, it } from 'vitest';
import { chargedTiming, executeChargedShot, getShotFocusAim, getUserPlayer, updateControls } from '../engine/controls';
import { createMatchState } from '../engine/matchEngine';
import { computeShotWindow } from '../engine/targeting';
import { createProjection, project } from '../render/projection';

describe('Competition arenas', () => {
  it('gives each event in the international cycle its own venue', () => {
    const cycle = ['continental-cup', 'nations-league', 'super-cup', 'world-cup-final'];
    expect([1, 2, 3, 4].map(season => internationalArenaTheme(season))).toEqual(cycle);
    expect([5, 6, 7, 8].map(season => internationalArenaTheme(season))).toEqual(cycle);
  });
});

describe('Match framing', () => {
  it.each([
    [568, 320],
    [844, 390],
    [1024, 768],
    [1920, 1080],
  ])('keeps a high cross and the striker in view at %i by %i', (width, height) => {
    const state = createMatchState('full');
    const user = getUserPlayer(state);
    state.ball.z = 5;
    for (const side of [-1, 1]) {
      for (const wing of [-1, 1]) {
        user.pos = { x: -28 * side, y: -20 * wing };
        state.ball.pos = { x: 31 * side, y: 18 * wing };
        const p = createProjection(width, height, state);
        const feet = project(p, user.pos.x, user.pos.y);
        const ball = project(p, state.ball.pos.x, state.ball.pos.y, state.ball.z);
        for (const point of [feet, ball]) {
          expect(point.x).toBeGreaterThan(12);
          expect(point.x).toBeLessThan(width - 12);
          expect(point.y).toBeGreaterThan(42);
          expect(point.y).toBeLessThan(height - 6);
        }
      }
    }
  });

  it.each([[667, 320], [844, 390], [1366, 768]])(
    'keeps the trophy and ball in view at World Cup kick-off at %i by %i',
    (width, height) => {
      const state = createMatchState('trial', {
        homeClub: {
          name: 'Legends XI', short: 'LGD', primary: '#ffc928', stripe: '#fff5b6',
          shorts: '#0c1020', socks: '#ffc928', gkColor: '#45efb4', arenaTheme: 'world-cup-final',
        },
      });
      startDreamGuide(state);
      const camera = createProjection(width, height, state);
      const trophy = project(camera, WORLD_CUP_TROPHY_SPOT.x, WORLD_CUP_TROPHY_SPOT.y);
      const ball = project(camera, state.ball.pos.x, state.ball.pos.y, state.ball.z);
      expect(trophy.y - WORLD_CUP_TROPHY_HEIGHT * camera.ppm).toBeGreaterThan(18);
      const halfwayLine = project(camera, 0, 0);
      expect(trophy.x).toBeCloseTo(halfwayLine.x);
      expect(trophy.x).toBeGreaterThan(camera.ppm * 3);
      expect(trophy.x).toBeLessThan(width - camera.ppm * 3);
      expect(ball.y).toBeGreaterThan(trophy.y);
      expect(ball.y).toBeLessThan(height - 10);
    },
  );

  it('frames the finish more tightly on replay without moving the live camera', () => {
    const state = createMatchState('full');
    state.camera.x = 20;
    state.ball.pos = { x: 34, y: -1 };
    const before = structuredClone(state);
    const live = createProjection(1366, 768, state);
    const replay = createProjection(1366, 768, state, true);
    expect(replay.ppm).toBeGreaterThan(live.ppm);
    expect(replay.camX).toBeGreaterThan(live.camX);
    expect(state).toEqual(before);
  });
});

describe('On-pitch shot meter', () => {
  it('includes finishing improvements while charging', () => {
    const state = createMatchState('full', {
      userUpgrades: { firstTouch: 0, passing: 0, acceleration: 0, finishing: 4 },
    });
    const user = getUserPlayer(state);
    state.ball.ownerId = user.id;
    const move = { x: 1, y: 0 };
    updateControls(state, { move, actionDown: true }, 250);
    const release = computeShotWindow(user, state.players, getShotFocusAim(state, user), state.half, state.config.userTier, 4);
    expect(state.controls.shotMeter.active).toBe(true);
    expect(state.controls.shotMeter.sweetSpotWidth).toBe(release.sweetSpotWidth);
  });

  it.each([
    [1, 0.85, 0.04, 'perfect'],
    [1, 0.85, 0.08, 'wide'],
    [1, 0.6, 0.08, 'perfect'],
    [8, 0.85, 0.21, 'good'],
    [8, 0.85, 0.38, 'wide'],
  ] as const)(
    'shows the correct band with a defender at %im, power %f and offset %f',
    (distance, power, offset, expected) => {
      const state = createMatchState('full');
      const user = getUserPlayer(state);
      user.pos = { x: 10, y: 0 };
      for (const pl of state.players.filter((pl) => pl.team === 'away')) {
        pl.pos = { x: user.pos.x + distance, y: 0 };
      }
      const { perfect, good } = chargedTiming(user, state.players, 0.3, power);
      expect(offset <= perfect ? 'perfect' : offset < good ? 'good' : 'wide').toBe(expected);
      executeChargedShot(state, user, { x: 1, y: 0 }, 0.5 + offset, 0.5, 0.3, power);
      expect(state.events.find((event) => event.type === 'charged_shot')?.quality).toBe(expected);
    },
  );
});


describe('The 30-second farewell match', () => {
  it('makes the keeper commit after a fake near the box and stay put from midfield', () => {
    for (const distance of [18, 30]) {
      const state = createMatchState('trial', { trialDurationSec: 30, userAttrs: createFarewellAttributes() });
      startDreamGuide(state);
      const user = getUserPlayer(state);
      user.pos = { x: HALF_LENGTH - distance, y: 0 };
      const keeper = state.players.find(player => player.team === 'away' && player.role === 'GK')!;
      expect(executeFakeShot(state, user, { move: { x: 1, y: 1 }, actionDown: true })).toBe(true);
      expect(keeper.gkDiveTimer).toBe(distance === 18 ? 0.55 : 0);
      if (distance === 18) expect(keeper.gkDiveDir).toBe(-1);
    }
  });

  it.each([10, 19, 24])('sends a red release just outside the goal from %im', distance => {
    const state = createMatchState('trial', { trialDurationSec: 30, userAttrs: createFarewellAttributes() });
    startDreamGuide(state);
    const user = getUserPlayer(state);
    user.pos = { x: HALF_LENGTH - distance, y: -3 };
    state.ball.pos = { x: user.pos.x + 0.8, y: user.pos.y };
    executeChargedShot(state, user, { x: 1, y: 0.8 }, 0.97, 0.5, 0.3, 0.9);
    const { ball } = state;
    const yAtGoal = ball.pos.y + (HALF_LENGTH - ball.pos.x) * ball.vel.y / ball.vel.x;
    expect(Math.abs(yAtGoal)).toBeGreaterThan(HALF_GOAL_WIDTH);
    expect(Math.abs(yAtGoal)).toBeLessThan(HALF_GOAL_WIDTH + 2);
    expect(ball.vz).toBeLessThan(5);
    expect(ball.guaranteedGoalShot).toBe(false);
    expect(state.events.find(event => event.type === 'charged_shot')?.quality).toBe('wide');
  });
});
