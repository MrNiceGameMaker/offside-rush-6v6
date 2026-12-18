import { describe, expect, it, vi } from 'vitest';
import { MatchQuality, paintMatch } from '../render/matchDisplay';
import { renderMatch } from '../render/renderer';
import { createMatchState } from '../engine/matchEngine';

vi.mock('../render/renderer', () => ({ renderMatch: vi.fn() }));

describe('match display under load', () => {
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
