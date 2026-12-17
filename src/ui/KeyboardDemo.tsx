import { useEffect, useState } from 'react';
import type { Lesson } from '../engine/types';
import './keyboardDemo.css';

type Key = 'right' | 'left' | 'up' | 'down' | 'bar';
type Action = 'hold' | 'tap' | 'twice' | 'sequence' | 'pass' | 'lift' | 'rest';
const moves: Record<Lesson, [Action, ...Key[]]> = {
  run: ['hold', 'right'],
  call: ['tap', 'bar'],
  burst: ['twice', 'right'],
  shoot: ['hold', 'bar'],
  pass: ['pass', 'up', 'bar'],
  tackle: ['tap', 'bar'],
  recover: ['rest'],
  bicycle: ['hold', 'bar'],
  header: ['hold', 'bar'],
  feint: ['sequence', 'left', 'right'],
  roulette: ['sequence', 'right', 'up', 'left'],
  croqueta: ['twice', 'up'],
  fake_shot: ['twice', 'bar'],
};
const codes: Record<string, Key> = {
  ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left',
  KeyD: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', Space: 'bar',
};
const labels = { right: '→', left: '←', up: '↑', down: '↓', bar: '␣' };
const hints: Record<Action, string> = {
  tap: 'Tap once', twice: 'Tap twice quickly', hold: 'Hold down',
  lift: 'Lift your finger', sequence: 'Tap in order', pass: 'Hold up and tap the spacebar', rest: 'Release all keys',
};

// Coordinates of the key centres. Keep the arrow keys in the same inverted T as a real keyboard.
const keys: Record<Key, [number, number]> = {
  bar: [114, 73], left: [253, 73], down: [294, 73], right: [335, 73], up: [294, 33],
};

export function SpaceKey() {
  return <svg className="space-key" viewBox="0 0 98 32" role="img" aria-label="Spacebar">
    <rect x="1" y="2" width="96" height="29" rx="6" fill="#bb7304" />
    <rect x="1" y="1" width="96" height="24" rx="5" fill="#ffdc33" stroke="#fff494" strokeWidth="2" />
    <path d="M29 10v6h40v-6" stroke="#101937" strokeWidth="3.5" strokeLinejoin="round" fill="none" />
  </svg>;
}

function Glove({ x, y, motion }: { x: number; y: number; motion: string }) {
  return <g transform={`translate(${x} ${y})`}>
    <g className={`demo-glove ${motion}`}>
      <g stroke="#05112a" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        <path fill="#fff" d="M-5 22V5C-5-2 5-2 5 5V15Q11 11 14 17Q20 14 23 20Q32 18 31 29L27 42H-4L-17 26C-21 20-13 15-9 20L-5 24Z" />
        <path d="M5 15v7m9-5v7m9-4v6" fill="none" />
        <path fill="#23d9f6" d="M-5 39h33v9H-5z" />
      </g>
    </g>
  </g>;
}

function CueArrow({ x, lift = false }: { x: number; lift?: boolean }) {
  const path = 'M0 16V-16M-14-2L0-16 14-2';
  return <g transform={`translate(${x} 29) rotate(${lift ? 0 : 180})`} className="cue-arrow"
    strokeLinecap="round" strokeLinejoin="round" fill="none">
    <path d={path} stroke="#061026" strokeWidth="15" />
    <path d={path} stroke={lift ? '#2bffe3' : '#ffda32'} strokeWidth="8" />
  </g>;
}

export function KeyboardDemo({ lesson, release, reset }: { lesson: Lesson; release: boolean; reset: boolean }) {
  const [action, ...targets] = moves[lesson];
  const mode = reset ? 'rest' : release ? 'lift' : action;
  const [pressed, setPressed] = useState<string[]>([]);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (codes[e.code] && !e.repeat) setPressed(prev => [...prev, e.code]);
    };
    const up = (e: KeyboardEvent) => {
      if (codes[e.code]) setPressed(prev => prev.filter(code => code !== e.code));
    };
    const clear = () => setPressed([]);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
    };
  }, []);
  const name = (k: Key) => k === 'bar' ? 'spacebar' : k + ' arrow';
  const description = hints[mode] + (mode === 'pass' || mode === 'rest' ? '' : ' · ' + targets.map(name).join(', '));
  const motion = (k: Key) => mode === 'pass' ? k === 'up' ? 'hold' : 'tap' :
    mode === 'sequence' ? 'step-' + targets.indexOf(k) : mode;

  return <svg className={`key-demo mode-${mode}`} role="img" aria-label={description} viewBox="0 0 371 126">
    <rect x="4" y="7" width="362" height="94" rx="12" fill="#02081c" stroke="#6a87ba" strokeWidth="2" />
    <g fill="#435779" stroke="#8096bc" strokeWidth="1">
      {Array.from({ length: 10 }, (_, i) => <rect key={i} x={13 + i*21} y="15" width="18" height="14" rx="3" />)}
      {Array.from('ZXCVBNM').map((letter,i) => <g key={letter}>
        <rect x={34 + i*24} y="33" width="21" height="18" rx="3" />
        <text x={44.5+i*24} y="46" fill="#d8e6ff" stroke="none" textAnchor="middle" fontSize="12">{letter}</text>
      </g>)}
      <path d="M13 33h17v18H13zM202 33h18v18h-18z" />
      {[13,186].map(x => <g key={x}>
        <rect x={x} y="56" width="34" height="34" rx="5" />
        <text x={x+17} y="77" fill="#d8e6ff" stroke="none" textAnchor="middle" fontSize="13">Alt</text>
      </g>)}
    </g>
    {(Object.keys(keys) as Key[]).map(k => {
      const [x,y] = keys[k];
      const w = k === 'bar' ? 131 : 36;
      const target = mode !== 'rest' && targets.includes(k);
      const active = pressed.some(code => codes[code] === k);
      return <g key={k} transform={`translate(${x} ${y})`} data-key={k}
        className={`demo-key ${target ? 'target ' + motion(k) : ''} ${active ? 'pressed' : ''}`}>
        <rect x={-w/2} y="-13" width={w} height="32" rx="6" fill={target?'#ab6700':'#1a2948'} />
        <g className="key-top">
          <rect x={-w/2} y="-17" width={w} height="32" rx="6" strokeWidth="2" />
          {k === 'bar' ? <path d="M-23 -5v7h46v-7" stroke="currentColor" fill="none" strokeWidth="3.5" strokeLinejoin="round" /> :
            <path transform={`rotate(${{right:0,up:-90,left:180,down:90}[k]})`} d="M-10 0H10M2-8l8 8-8 8"
              stroke="currentColor" fill="none" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />}
        </g>
      </g>;
    })}
    {mode === 'sequence' && <g transform="translate(22 22)">
      <rect width="190" height="62" rx="9" fill="#0e1a3a" />
      {targets.map((k,i) => <g key={k} transform={`translate(${i*61+10} 8)`}>
        <rect width="47" height="46" rx="7" fill="#ffda32" />
        <text x="23" y="35" fontSize="36" fontWeight="bold" textAnchor="middle" fill="#07132b">{labels[k]}</text>
        <circle cx="0" cy="0" r="11" fill="white" stroke="#09132b" strokeWidth="2"/>
        <text x="0" y="5" textAnchor="middle" fontSize="15" fontWeight="900" fill="#07132b">{i+1}</text>
      </g>)}
    </g>}
    {mode === 'twice' && <g transform={targets[0]==='bar'?'translate(116 33)':'translate(117 53)'}>
      <rect x="-39" y="-21" width="78" height="41" rx="10" fill="#ffda32" stroke="#081123" strokeWidth="3" />
      <text y="11" textAnchor="middle" fill="#09132b" fontSize="31" fontWeight="900">×2</text>
    </g>}
    {mode === 'hold' && <CueArrow x={keys[targets[0]][0]} />}
    {mode === 'tap' && <g stroke="#ffda32" strokeWidth="5" strokeLinecap="round">
      <path d="M89 45l-9-9m34 4V25m25 20 9-9" stroke="#061026" strokeWidth="11" />
      <path d="M89 45l-9-9m34 4V25m25 20 9-9" />
    </g>}
    {mode === 'rest' ? <><CueArrow x={114} lift /><CueArrow x={335} lift /></> :
      mode === 'lift' ? <><CueArrow x={114} lift /><Glove x={114} y={55} motion="lift" /></> :
        targets.map(k => <Glove key={k} x={keys[k][0]} y={keys[k][1]+6} motion={motion(k)} />)}
  </svg>;
}
