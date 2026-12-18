import { describe, expect, it, vi } from 'vitest';
import { MatchQuality, paintMatch } from '../render/matchDisplay';
import { renderMatch } from '../render/renderer';
import { createMatchState } from '../engine/matchEngine';
import { createProjection, project } from '../render/projection';
import { HALF_LENGTH, HALF_WIDTH } from '../engine/constants';

vi.mock('../render/renderer', () => ({ renderMatch: vi.fn() }));

describe('match display under load', () => {
  it('starts small on four cores and only uses the lowest resolution under sustained overload', () => {
    expect(new MatchQuality(false, 8).lite).toBe(false);
    const low = new MatchQuality(false, 4);
    expect(low.lite).toBe(true);
    const scale = () => low.scale(1366, 768, 1);
    const start = scale();
    for (let i = 0; i < 16; i++) low.record(55);
    expect(scale()).toBeLessThan(start);
    const reduced = scale();
    for (let i = 0; i < 31; i++) low.record(55);
    expect(scale()).toBe(reduced);
    low.record(55);
    expect(scale()).toBeLessThan(reduced);
    const minimum = scale();
    low.reduce();
    expect(scale()).toBe(minimum);
  });

  it('reacts to a slow first eight frames without saving a permanent downgrade', () => {
    const quality = new MatchQuality(false);
    for (const ms of [60, 50, 17, 80, 60, 17, 53, 50]) quality.record(ms);
    expect(quality.lite).toBe(true);
    expect(new MatchQuality(false).lite).toBe(false);
  });

  it.each([false, true])('aligns live players, goals and markings with the cached field (replay %s)', replay => {
    const state = createMatchState('full');
    for (const side of [-1, 1]) {
      state.camera = { x: side * 18, y: side * 9, zoom: 1 };
      state.ball.pos = { x: side * 28, y: side * 15 };
      const p = createProjection(1366, 768, state, replay, true);
      const center = project(p, 0, 0);
      const base = { width: 1664, height: 928, cx: 832, cy: 528, ppm: 16, camX: 0, camY: 0 };
      for (const x of [-HALF_LENGTH, 0, HALF_LENGTH]) {
        for (const y of [-HALF_WIDTH, -3.5, 3.5, HALF_WIDTH]) {
          const live = project(p, x, y);
          const pixel = project(base, x, y);
          expect(live.x).toBeCloseTo(center.x + (pixel.x - base.cx) * p.ppm / base.ppm * p.pitchScaleX!);
          expect(live.y).toBeCloseTo(center.y + (pixel.y - base.cy) * p.ppm / base.ppm);
        }
      }
    }
  });

  it('ignores isolated stalls and time spent in a background tab', () => {
    const quality = new MatchQuality(false);
    for (let i = 0; i < 120; i++) quality.record(i % 10 ? 16.7 : 120);
    for (let i = 0; i < 20; i++) quality.record(2000);
    expect(quality.lite).toBe(false);
    expect(quality.scale(1366, 768, 1)).toBe(1);
  });

  it('reduces raster work in stages without changing the viewport or oscillating', () => {
    const quality = new MatchQuality(false);
    for (let i = 0; i < 16; i++) quality.record(60);
    expect(quality.lite).toBe(true);
    const scale = quality.scale(1366, 768, 2);
    expect(scale).toBeLessThan(1);
    for (let i = 0; i < 32; i++) quality.record(33.33);
    expect(quality.scale(1366, 768, 2)).toBe(scale);
    for (let i = 0; i < 16; i++) quality.record(70);
    expect(quality.scale(1366, 768, 2)).toBeLessThan(scale);
    expect(new MatchQuality(true).scale(800, 400, 3)).toBe(1);
  });

  it('redraws the live players immediately when a replay draw throws', () => {
    const state = createMatchState('full');
    const quality = new MatchQuality(false);
    const ctx = { canvas: { width: 960, height: 540 }, save: vi.fn(), restore: vi.fn(), setTransform: vi.fn() };
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      vi.mocked(renderMatch).mockImplementationOnce(() => { throw new Error('Lost image'); });
      const frame = { ...state, simTimeMs: 100 };
      expect(paintMatch(ctx as unknown as CanvasRenderingContext2D, 960, 540, state, frame, 1, quality)).toBe(false);
      expect(renderMatch).toHaveBeenLastCalledWith(ctx, 960, 540, state, undefined, 1, true);
      expect(ctx.restore).toHaveBeenCalledOnce();
    } finally {
      warn.mockRestore();
    }
  });
});
