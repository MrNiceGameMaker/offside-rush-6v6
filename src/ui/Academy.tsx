import { FitPanel } from './PanelLayout';
import type { CSSProperties } from 'react';
import { DRILLS, DREAM } from '../engine/academy';
import type { CoachState, Drill, Lesson } from '../engine/types';
import './academy.css';

const portrait = './assets/academy-coach.webp';
const boots = './assets/trick-master.webp';

const lessons: Record<Lesson, { title: string; keys: string[]; pc: string; phone: string; praise: string }> = {
  run: {
    title: 'Run for goal', keys: ['→'], pc: 'Hold → or D. Steer with arrows or WASD.',
    phone: 'Drag right on the left half of the pitch.', praise: 'Great run!',
  },
  call: {
    title: 'Call for the ball', keys: ['SPACE'], pc: 'Your teammate has it. Tap Space!',
    phone: 'Teammate has it? Tap anywhere on the right.', praise: 'Here it comes!',
  },
  burst: {
    title: 'Speed burst', keys: ['→', '→'], pc: 'Tap → or D twice, fast!',
    phone: 'Drag right on the left side. Lift and tap again!', praise: 'Blazing speed!',
  },
  shoot: {
    title: 'Score number 7', keys: ['SPACE'], pc: 'Hold Space. Release on green!',
    phone: 'Hold the right side. Lift on green!', praise: 'What a finish!',
  },
  pass: {
    title: 'Pass to the wing', keys: ['↑', '+', 'SPACE'], pc: 'Hold ↑ or W and tap Space.',
    phone: 'Drag up on the left. Keep it there and tap right.', praise: 'Perfect pass!',
  },
  tackle: {
    title: 'Win it back', keys: ['SPACE'], pc: 'Tap Space near a rival to tackle.',
    phone: 'Tap the right side near a rival to tackle.', praise: 'Clean tackle!',
  },
  recover: {
    title: 'Low energy', keys: ['REST'], pc: 'Rest or hold Space while running off the ball to jog.',
    phone: 'Rest or drag the stick gently to jog and recharge.', praise: 'Back in action!',
  },
  bicycle: {
    title: 'Bicycle kick', keys: ['SPACE'], pc: 'High cross! Hold Space, release on green.',
    phone: 'High cross! Hold right, then lift on green.', praise: 'Spectacular!',
  },
  header: {
    title: 'Head it in', keys: ['SPACE'], pc: 'Low cross! Hold Space, release on green.',
    phone: 'Low cross! Hold right, then lift on green.', praise: 'Perfect header!',
  },
  feint: {
    title: 'Pull-back feint', keys: ['←', '→'], pc: 'Quickly tap ← then → to fool your rival.',
    phone: 'Swipe left, then right in one fast move.', praise: 'Fooled them!',
  },
  roulette: {
    title: 'Roulette', keys: ['→', '↑', '←'], pc: 'Tap → ↑ ← in a quick sweep.',
    phone: 'Spin the stick from right to left through the top.', praise: 'What a spin!',
  },
  croqueta: {
    title: 'La Croqueta', keys: ['↑', '↑'], pc: 'Facing right? Tap ↑ twice to slip sideways.',
    phone: 'Flick up, back to center and up again. Keep touching!', praise: 'Silky feet!',
  },
  fake_shot: {
    title: 'Fake shot', keys: ['SPACE', 'SPACE'], pc: 'Tap Space twice fast to cancel a shot.',
    phone: 'Double-tap the right side to fake a shot.', praise: 'So convincing!',
  },
};

function Gesture({ lesson, touch, release }: { lesson: Lesson; touch: boolean; release: boolean }) {
  const keys = lessons[lesson].keys;
  const hold = lesson === 'bicycle' || lesson === 'shoot' || lesson === 'header';
  if (touch) return (
    <div aria-hidden="true" className={`dojo-demo gesture-${lesson} ${release ? 'lift' : hold ? 'hold' : ''}`}>
      <span className="dojo-pad" />
      <svg className="dojo-finger" viewBox="0 0 32 38">
        <path d="M10 20V5Q10 0 15 3L16 15Q19 12 21 16Q24 14 26 18Q31 17 30 24L27 35H12L2 23Q0 17 6 19Z" />
        <path d="M16 15v6m5-5v6m5-4v5" />
      </svg>
      {lesson === 'pass' && <b>+ TAP</b>}
    </div>
  );
  return (
    <div aria-hidden="true" className={`dojo-keys ${release ? 'lift' : hold ? 'hold' : ''}`}>
      {keys.map((key, i) => key === '+' ? <b key={i}>+</b> :
        <kbd key={i} style={{ '--beat': i } as CSSProperties}>{key}</kbd>)}
    </div>
  );
}

type GuideProps = {
  coach: CoachState;
  touch: boolean;
  stamina: number;
  onSkip: () => void;
  onExit: () => void;
  onDrill: (drill: Drill) => void;
  onReview: (mode: 'dream' | 'league') => void;
};

export function CoachHud({ coach, touch, stamina, onSkip, onExit, onDrill, onReview }: GuideProps) {
  const { lesson, mode, phase, medals } = coach;
  const practice = mode === 'practice';
  if (practice && !lesson) return (
    <div className="dojo-screen">
      <FitPanel><section className="dojo-menu">
        <div className="dojo-heading">
          <img src={portrait} alt="" />
          <div>
            <small>TRICK LAB　/　{medals.length} OF 5</small>
            <h2>{phase === 'complete' ? 'Trick master!' : 'Pick your trick'}</h2>
          </div>
        </div>
        <div className="dojo-drills">
          {DRILLS.map((drill, i) => (
            <button key={drill} onClick={() => onDrill(drill)} className={medals.includes(drill) ? 'earned' : ''}>
              <b>{medals.includes(drill) ? '✓' : '0' + (i + 1)}</b>
              {lessons[drill].title}<span>❯</span>
            </button>
          ))}
        </div>
        <div className="dojo-review">
          <button onClick={() => onReview('dream')}>↻ Dream basics</button>
          <button onClick={() => onReview('league')}>↻ Pass &amp; bicycle</button>
        </div>
        <button className="dojo-cta" onClick={onExit}>Back to career ❯❯</button>
      </section></FitPanel>
    </div>
  );
  if (!lesson) return null;
  const success = phase === 'success';
  const retry = phase === 'retry';
  const release = phase === 'release';
  const cross = lesson === 'pass' && phase === 'trying';
  const info = lessons[lesson];
  const count = mode === 'dream' ? `DREAM　${DREAM.indexOf(lesson) + 1}/4` :
    practice ? `TRICK LAB　${medals.length}/5` : 'MATCH TIP';
  const title = success ? info.praise : release ? 'Release now!' : retry ? 'Try again!' :
    cross ? 'Perfect pass!' : info.title;
  const text = coach.waitForNeutral ? 'Let go, then start the next move.' :
    release ? (touch ? 'Lift your finger!' : 'Let go of Space!') :
    retry ? 'Let go. Take another turn!' : cross ? 'Watch the return cross…' :
    success ? (practice ? '✓ Skill mastered' : '✓ Nice work') : touch ? info.phone : info.pc;
  const movement = !info.keys.includes('SPACE') && lesson !== 'recover';
  return (
    <div className={`coach-layer ${touch ? 'is-touch' : ''} focus-${movement ? 'move' : lesson} ${phase}`}>
      <div key={lesson} className="coach-card">
        <div className="coach-face"><img src={portrait} alt="" /></div>
        <div className="coach-tip" role="status">
          <small>⚡ {count}</small>
          <strong>{title}</strong>
          <span>{text}</span>
        </div>
        {lesson === 'recover' ? (
          <div className="dojo-energy"><b>⚡ {Math.round(stamina)}%</b><small>0% = HALF SPEED</small></div>
        ) : success || cross ? <b className="dojo-tick">✓</b> :
          <Gesture lesson={lesson} touch={touch} release={release} />}
        <button type="button" onClick={onSkip}>{practice ? 'All tricks' : mode === 'dream' ? 'Skip guide' : 'Skip tip'} ›</button>
      </div>
    </div>
  );
}

export function TrickGift({ onTrain, onLater }: { onTrain: () => void; onLater: () => void }) {
  return (
    <div className="dojo-screen dojo-gift" style={{ '--dojo-bg': "url('./assets/menu-training.jpg')" } as CSSProperties}>
      <FitPanel><section>
        <div className="gift-art"><img src={boots} alt="Electric turquoise boots bursting out of a shoe box" /></div>
        <div className="gift-copy">
          <small>★　DEBUT REWARD　★</small>
          <h1>Trick Master<br /><em>Boots!</em></h1>
          <p>Yours to keep! Every trick leaves a trail of lightning.</p>
          <button className="dojo-cta" onClick={onTrain}>Train in my boots ❯❯</button>
          <button className="dojo-later" onClick={onLater}>Later · Find training in the Lab</button>
        </div>
      </section></FitPanel>
    </div>
  );
}
