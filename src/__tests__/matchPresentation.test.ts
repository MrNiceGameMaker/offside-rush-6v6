import { describe, expect, it } from 'vitest';
import { chargedTiming, executeChargedShot, getUserPlayer, updateControls } from '../engine/controls';
import { createMatchState } from '../engine/matchEngine';
import { computeShotWindow } from '../engine/targeting';
import { createProjection, project } from '../render/projection';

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
    const release = computeShotWindow(user, state.players, move, state.half, state.config.userTier, 4);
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
