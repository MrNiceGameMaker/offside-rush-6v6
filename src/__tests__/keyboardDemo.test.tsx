import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { CoachState, Lesson } from '../engine/types';
import { CoachHud } from '../ui/Academy';

function example(lesson: Lesson, phase: CoachState['phase'] = 'prompt', touch = false) {
  const noop = () => {};
  return renderToStaticMarkup(<CoachHud
    coach={{mode:'dream', lesson, phase, elapsed:0, learned:[], attempts:0, medals:[]}}
    touch={touch} stamina={55} onSkip={noop} onExit={noop} onDrill={noop} onReview={noop} />);
}

describe('Keyboard coaching', () => {
  it('draws the right key in every interactive drill', () => {
    for (const [lesson, mode, key] of [
      ['run','hold','right'], ['burst','twice','right'], ['croqueta','twice','up'],
      ['call','tap','bar'], ['tackle','tap','bar'], ['fake_shot','twice','bar'],
      ['shoot','hold','bar'], ['bicycle','hold','bar'], ['header','hold','bar'],
      ['pass','pass','up'], ['pass','pass','bar'], ['roulette','sequence','up'], ['feint','sequence','left'],
    ] as const) {
      const html = example(lesson);
      expect(html).toContain('key-demo mode-' + mode);
      expect(html).toContain('data-key="' + key + '" class="demo-key target');
      expect(html).not.toMatch(/>[^<>]*\bspace\b/i);
    }
  });
  it('switches to a lift gesture at the right time and never asks for a new input on a retry', () => {
    for (const shot of ['shoot','bicycle','header'] as const) {
      expect(example(shot,'trying')).toContain('mode-hold');
      expect(example(shot,'release')).toContain('mode-lift');
      expect(example(shot,'retry')).toContain('mode-rest');
    }
    expect(example('pass','trying')).not.toContain('key-demo');
    expect(example('burst','success')).not.toContain('key-demo');
  });
  it('keeps finger gestures on touch screens', () => {
    const html = example('shoot','release',true);
    expect(html).toContain('dojo-finger');
    expect(html).not.toContain('key-demo');
  });
});
