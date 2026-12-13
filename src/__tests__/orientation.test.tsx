import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';

function launch({ portrait, touch }: { portrait: boolean; touch: boolean }) {
  vi.stubGlobal('navigator', { maxTouchPoints: touch ? 5 : 0 });
  vi.stubGlobal('window', {
    localStorage: { getItem: () => null },
    matchMedia: (query: string) => ({
      matches: query === '(orientation: portrait)' ? portrait : touch && query.includes('pointer: coarse'),
    }),
  });
  return renderToStaticMarkup(<App />);
}

describe('Landscape-only play on mobile', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows only the rotation instructions on an upright phone with no bypass button', () => {
    const page = launch({ portrait: true, touch: true });
    expect(page).toContain('rotate-overlay');
    expect(page).not.toContain('hero-play-btn');
    expect(page).not.toMatch(/<(button|a|input|select)\b/);
  });

  it.each([
    { portrait: false, touch: true },
    { portrait: true, touch: false },
    { portrait: false, touch: false },
  ])('opens the title for portrait=$portrait touch=$touch', device => {
    const page = launch(device);
    expect(page).toContain('hero-play-btn');
    expect(page).not.toContain('rotate-overlay');
  });
});
