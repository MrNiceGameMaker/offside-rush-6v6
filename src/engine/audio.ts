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

  public playUiSound(kind: 'click' | 'cta' | 'tab' | 'upgrade' | 'cash'): void {
    switch (kind) {
      case 'cta':
        // Explosive anime arcade confirm slash!
        this.playTone(330, 880, 0.11, 'sawtooth', 0.16);
        this.playTone(140, 58, 0.12, 'triangle', 0.2);
        setTimeout(() => this.playTone(660, 1320, 0.13, 'triangle', 0.15), 45);
        break;
      case 'tab':
        // Fast manga page / katana whoosh
        this.playTone(260, 740, 0.065, 'triangle', 0.13);
        break;
      case 'upgrade':
        // Heroic 3-note anime stat level-up chime!
        this.playTone(523, 587, 0.08, 'triangle', 0.16);
        setTimeout(() => this.playTone(659, 784, 0.09, 'triangle', 0.16), 60);
        setTimeout(() => this.playTone(1046, 1318, 0.16, 'triangle', 0.18), 125);
        break;
      case 'cash':
        // Arcade purchase coin + sparkle ring!
        this.playTone(987, 1318, 0.07, 'sine', 0.15);
        setTimeout(() => this.playTone(1318, 1975, 0.15, 'triangle', 0.16), 55);
        break;
      case 'click':
      default:
        // Crisp tactile neon snap
        this.playTone(540, 860, 0.045, 'triangle', 0.11);
        this.playTone(150, 75, 0.04, 'sine', 0.12);
        break;
    }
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
