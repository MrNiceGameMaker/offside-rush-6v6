import { HALF_LENGTH, PENALTY_AREA_LENGTH, PENALTY_AREA_WIDTH } from './constants';
import { clamp } from './math';
import { GameEvent, Vec2 } from './types';

type AudioScene = 'menu' | 'arena' | 'quiet';

interface CrowdAudio {
  output: GainNode;
  ambience: GainNode;
  cheer: GainNode;
  presence: BiquadFilterNode;
}

/**
 * Procedural match and UI effects, with a separate soundtrack for the menus.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private crowd: CrowdAudio | null = null;
  private music: HTMLAudioElement | null = null;
  private scene: AudioScene = 'quiet';
  private unlocked = false;
  private muted = false;
  private musicMuted = false;

  public unlock(): void {
    this.unlocked = true;
    this.syncMusic();
    this.syncCrowd();
  }

  public setScene(scene: AudioScene): void {
    if (this.scene === scene) return;
    this.scene = scene;
    this.syncMusic();
    this.syncCrowd();
  }

  public setMusicMuted(muted: boolean): void {
    this.musicMuted = muted;
    this.syncMusic();
  }

  public setSfxMuted(muted: boolean): void {
    this.muted = muted;
    this.syncCrowd();
  }

  private syncMusic(): void {
    if (this.scene !== 'menu' || this.musicMuted || !this.unlocked) {
      this.music?.pause();
      return;
    }
    if (!this.music) {
      this.music = new Audio('./assets/audio/menu-theme.wav');
      this.music.loop = true;
      this.music.volume = 0.36;
    }
    if (this.music.paused) {
      // Browsers may require another interaction before playback can begin.
      void this.music.play().catch(() => {});
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createCrowd(ctx: AudioContext): CrowdAudio {
    // A layered noise bed suggests distant voices under the brighter goal cheer.
    const source = ctx.createBufferSource();
    const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const samples = noise.getChannelData(0);
    let low = 0;
    for (let i = 0; i < samples.length; i++) {
      const white = Math.random() * 2 - 1;
      low = low * 0.97 + white * 0.03;
      const phase = 2 * Math.PI * i / samples.length;
      const swell = 0.82 + 0.11 * Math.sin(phase * 5) + 0.07 * Math.sin(phase * 13);
      samples[i] = (white * 0.38 + low * 1.8) * swell;
    }
    source.buffer = noise;
    source.loop = true;

    const output = ctx.createGain();
    const ambience = ctx.createGain();
    const cheer = ctx.createGain();
    const presence = ctx.createBiquadFilter();
    const cheerFilter = ctx.createBiquadFilter();
    output.gain.value = 0;
    ambience.gain.value = 0.16;
    cheer.gain.value = 0;
    presence.type = 'bandpass';
    presence.frequency.value = 360;
    presence.Q.value = 0.5;
    cheerFilter.type = 'bandpass';
    cheerFilter.frequency.value = 960;
    cheerFilter.Q.value = 0.65;

    source.connect(presence).connect(ambience).connect(output);
    source.connect(cheerFilter).connect(cheer).connect(output);
    output.connect(ctx.destination);
    source.start();
    return { output, ambience, cheer, presence };
  }

  private syncCrowd(): void {
    const active = this.scene === 'arena' && this.unlocked && !this.muted;
    const ctx = active ? this.ensureContext() : this.ctx;
    if (!ctx) return;
    if (active && !this.crowd) this.crowd = this.createCrowd(ctx);
    this.crowd?.output.gain.setTargetAtTime(active ? 1 : 0, ctx.currentTime, 0.12);
  }

  public updateCrowd(ball: Vec2, playing: boolean): void {
    if (!this.crowd || !this.ctx || this.scene !== 'arena' || this.muted) return;
    const distanceToBox = Math.hypot(
      Math.max(0, HALF_LENGTH - PENALTY_AREA_LENGTH - Math.abs(ball.x)),
      Math.max(0, Math.abs(ball.y) - PENALTY_AREA_WIDTH / 2),
    );
    const pressure = playing ? clamp(1 - distanceToBox / 14, 0, 1) : 0;
    const now = this.ctx.currentTime;
    this.crowd.ambience.gain.setTargetAtTime(0.16 + 0.34 * pressure, now, 0.18);
    this.crowd.presence.frequency.setTargetAtTime(360 + 310 * pressure, now, 0.22);
  }

  private cheerForGoal(): void {
    if (!this.crowd || !this.ctx || this.scene !== 'arena' || this.muted) return;
    const now = this.ctx.currentTime;
    const { gain } = this.crowd.cheer;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(1.15, now + 0.13);
    gain.exponentialRampToValueAtTime(0.55, now + 0.9);
    gain.exponentialRampToValueAtTime(0.005, now + 2.65);
    gain.linearRampToValueAtTime(0, now + 2.9);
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
          this.cheerForGoal();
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
