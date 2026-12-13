export type MatchImpact = 'pass' | 'shot' | 'rocket' | 'header' | 'flip' | 'board' |
  'woodwork' | 'tackle' | 'glove' | 'net' | 'swish';

interface ImpactProfile {
  seconds: number;
  body: number;
  decay: number;
  grit: number;
  tail: number;
  ring: number;
}

const IMPACTS: Record<MatchImpact, ImpactProfile> = {
  pass: { seconds: 0.085, body: 115, decay: 54, grit: 0.23, tail: 63, ring: 0 },
  shot: { seconds: 0.15, body: 91, decay: 33, grit: 0.43, tail: 35, ring: 0 },
  rocket: { seconds: 0.29, body: 68, decay: 19, grit: 0.67, tail: 17, ring: 185 },
  header: { seconds: 0.12, body: 150, decay: 37, grit: 0.27, tail: 38, ring: 0 },
  flip: { seconds: 0.31, body: 82, decay: 23, grit: 0.56, tail: 13, ring: 242 },
  board: { seconds: 0.12, body: 124, decay: 40, grit: 0.38, tail: 38, ring: 338 },
  woodwork: { seconds: 0.43, body: 162, decay: 27, grit: 0.26, tail: 35, ring: 718 },
  tackle: { seconds: 0.19, body: 96, decay: 32, grit: 0.7, tail: 20, ring: 0 },
  glove: { seconds: 0.19, body: 87, decay: 24, grit: 0.30, tail: 28, ring: 0 },
  net: { seconds: 0.24, body: 62, decay: 18, grit: 0.5, tail: 17, ring: 0 },
  swish: { seconds: 0.20, body: 180, decay: 34, grit: 0.56, tail: 14, ring: 0 },
};

/** A filtered noise strike, a falling body resonance and an optional hollow ring. */
export function makeImpactSamples(impact: MatchImpact, rate: number): Float32Array {
  const profile = IMPACTS[impact];
  const samples = new Float32Array(Math.ceil(rate * profile.seconds));
  let previous = 0;
  let noiseSeed = (0x3e71a19 + profile.body * 127) >>> 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    noiseSeed = (Math.imul(noiseSeed, 1664525) + 1013904223) >>> 0;
    const noise = (noiseSeed / 0xffffffff) * 2 - 1;
    previous += (noise - previous) * 0.27;
    const contact = (0.84 * previous + 0.18 * noise) * profile.grit * Math.exp(-t * profile.tail);
    const body = Math.sin(Math.PI * 2 * (profile.body * t + 1.05 * (1 - Math.exp(-t * 42))))
      * Math.exp(-t * profile.decay) * 0.48;
    const ring = profile.ring
      ? (Math.sin(2 * Math.PI * profile.ring * t) + 0.4 * Math.sin(2 * Math.PI * profile.ring * 1.63 * t))
        * Math.exp(-t * (impact === 'woodwork' ? 8.8 : 28)) * 0.16
      : 0;
    const attack = Math.min(1, t * (impact === 'swish' ? 95 : 770));
    const release = Math.min(1, (profile.seconds - t) * 75);
    samples[i] = (body + contact + ring) * attack * release;
  }
  return samples;
}
