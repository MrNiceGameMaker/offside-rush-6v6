import { GameEvent } from './types';

/**
 * Lightweight procedural Web Audio synthesizer for crisp indoor football feedback
 * with zero external audio asset dependencies.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  public playEvents(events: GameEvent[]): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'pass':
          this.playTone(210, 95, 0.08, 'triangle', 0.16);
          break;
        case 'quick_shot':
          this.playTone(260, 80, 0.11, 'sawtooth', 0.18);
          break;
        case 'charged_shot':
        case 'aerial_header':
        case 'aerial_bicycle':
          this.playTone(
            ev.type === 'aerial_bicycle' ? 420 : ev.quality === 'perfect' ? 340 : 240,
            70,
            0.16,
            'sawtooth',
            0.24,
          );
          break;
        case 'wall_bounce':
          this.playTone(150, 75, 0.07, 'sine', 0.14);
          break;
        case 'pass_call':
          this.playTone(540, 720, 0.09, 'sine', 0.1);
          break;
        case 'tackle_win':
          this.playTone(180, 120, 0.09, 'square', 0.12);
          break;
        case 'trick':
          this.playTone(320, 620, 0.11, 'triangle', 0.13);
          break;
        case 'save':
          this.playTone(300, 140, 0.12, 'triangle', 0.16);
          break;
        case 'goal':
          this.playTone(440, 660, 0.22, 'triangle', 0.2);
          setTimeout(() => this.playTone(660, 880, 0.28, 'triangle', 0.2), 140);
          break;
        case 'whistle':
          this.playTone(2200, 2350, 0.24, 'sine', 0.09);
          break;
        default:
          break;
      }
    }
  }
}
