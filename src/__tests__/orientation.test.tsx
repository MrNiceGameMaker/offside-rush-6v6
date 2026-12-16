import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { App } from '../App';
import { CharacterCreator } from '../ui/CharacterCreator';
import { LandscapeGate } from '../ui/LandscapeGate';

describe('Game entry screens', () => {
  it('opens with the loading artwork and no interactive controls', () => {
    const page = renderToStaticMarkup(<App />);
    expect(page).toContain('startup-splash');
    expect(page).toContain('goal-giant-celebration.webp');
    expect(page).toContain('<progress');
    expect(page).not.toMatch(/<(button|a|input|select)\b/);
  });

  it('keeps gameplay hidden while offering fullscreen on the phone rotation screen', () => {
    const portrait = renderToStaticMarkup(
      <LandscapeGate blocked fullscreen={() => {}}><button>Start</button></LandscapeGate>,
    );
    expect(portrait).toContain('Fullscreen');
    expect(portrait).not.toContain('Start');
    expect(renderToStaticMarkup(<LandscapeGate blocked fullscreen={() => {}} expanded>
      <button>Start</button></LandscapeGate>)).toContain('Exit Fullscreen');
  });

  it('keeps the rotation screen passive for hosts that manage their own display', () => {
    const page = renderToStaticMarkup(<LandscapeGate blocked><button>Start</button></LandscapeGate>);
    expect(page).toContain('rotate-overlay');
    expect(page).not.toMatch(/<(button|a|input|select)\b/);
  });

  it('defaults a new player to England', () => {
    const page = renderToStaticMarkup(<CharacterCreator onComplete={() => {}} onMainMenu={() => {}} />);
    expect(page).toContain('CREATE PLAYER');
    expect(page).toMatch(/<option[^>]*selected=""[^>]*>[^<]*England/);
  });
});
