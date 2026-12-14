import { HALF_LENGTH, PENALTY_AREA_LENGTH, PENALTY_AREA_WIDTH } from './constants';
import { clamp } from './math';
import { makeImpactSamples, type MatchImpact } from './matchSounds';
import { GameEvent, GoalFlavor, MatchPhase, Vec2 } from './types';

type AudioScene = 'menu' | 'arena' | 'quiet';

const SHOT_FOCUS_PLAYBACK_RATE = 0.58;

interface CrowdClips {
  terrace: AudioBuffer;
  stadium: AudioBuffer;
  goal: AudioBuffer;
}

interface CrowdLoop {
  source: AudioBufferSourceNode;
  level: GainNode;
}

interface CrowdAudio {
  output: GainNode;
  terrace?: CrowdLoop;
  stadium?: CrowdLoop;
}

async function loadCrowdClip(ctx: AudioContext, name: string): Promise<AudioBuffer> {
  const response = await fetch(`./assets/audio/crowd-${name}.mp3?v=3`);
  if (!response.ok) throw new Error(`Could not load crowd clip: ${name}`);
  return ctx.decodeAudioData(await response.arrayBuffer());
}

function startCrowdLoop(ctx: AudioContext, buffer: AudioBuffer, output: GainNode): CrowdLoop {
  const source = ctx.createBufferSource();
  const level = ctx.createGain();
  level.gain.value = 0;
  source.buffer = buffer;
  source.loop = true;
  source.connect(level).connect(output);
  source.start(0, Math.random() * buffer.duration);
  return { source, level };
}

/**
 * Match and UI effects, recorded stadium ambience, and a menu soundtrack.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private effects: GainNode | null = null;
  private impacts = new Map<MatchImpact, AudioBuffer>();
  private lastImpact = new Map<MatchImpact, number>();
  private playingImpacts = new Map<AudioBufferSourceNode, number>();
  private crowd: CrowdAudio | null = null;
  private crowdClips: Partial<CrowdClips> = {};
  private loadingCrowd = false;
  private crowdRetryAfter = 0;
  private crowdSize = 0.35;
  private crowdPressure = 0;
  private shotFocus = false;
  private music: HTMLAudioElement | null = null;
  private scene: AudioScene = 'quiet';
  private unlocked = false;
  private muted = false;
  private musicMuted = false;

  public unlock(): void {
    const firstInteraction = !this.unlocked;
    this.unlocked = true;
    if (this.ctx && this.ctx.state !== 'running') this.ensureContext();
    this.syncMusic();
    if (firstInteraction) this.syncCrowd();
  }

  public suspend(): void {
    this.unlocked = false;
    this.setScene('quiet');
  }

  public setScene(scene: AudioScene, crowdSize = 0.35): void {
    if (this.scene === scene && (scene !== 'arena' || this.crowdSize === crowdSize)) return;
    this.scene = scene;
    if (scene !== 'arena') this.setShotFocus(false);
    this.crowdSize = crowdSize;
    this.crowdPressure = 0;
    this.syncMusic();
    this.syncCrowd();
  }

  public setShotFocus(active: boolean): void {
    const focusing = this.scene === 'arena' && active;
    if (this.shotFocus === focusing) return;
    this.shotFocus = focusing;
    this.updateCrowdPitch();
    if (this.ctx) {
      const rate = focusing ? SHOT_FOCUS_PLAYBACK_RATE : 1;
      for (const [source, baseRate] of this.playingImpacts) {
        source.playbackRate.setTargetAtTime(baseRate * rate, this.ctx.currentTime, 0.055);
      }
    }
    if (focusing && this.unlocked) this.playImpact('swish', 0.28, 0);
  }

  public setMusicMuted(muted: boolean): void {
    this.musicMuted = muted;
    this.syncMusic();
  }

  public setSfxMuted(muted: boolean): void {
    this.muted = muted;
    if (this.effects && this.ctx) this.effects.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.018);
    this.syncCrowd();
  }

  private syncMusic(): void {
    if (this.scene !== 'menu' || this.musicMuted || !this.unlocked) {
      this.music?.pause();
      return;
    }
    if (!this.music) {
      this.music = new Audio();
      this.music.preload = 'none';
      this.music.src = './assets/audio/arena-ignition.mp3?v=2';
      this.music.loop = true;
      this.music.volume = 0.32;
    }
    if (this.music.paused) {
      // Browsers may require another interaction before playback can begin.
      void this.music.play().catch(() => {});
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined' || document.hidden) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state !== 'running' && this.ctx.state !== 'closed') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private async loadCrowd(ctx: AudioContext): Promise<void> {
    if (this.loadingCrowd || Date.now() < this.crowdRetryAfter) return;
    this.loadingCrowd = true;
    try {
      // CC0 field recordings: Freesound 274516 (stomachache) and 829454/829455 (itmightgetloud).
      const priority = this.crowdSize >= 0.43 ? 'stadium' : 'terrace';
      const other = priority === 'stadium' ? 'terrace' : 'stadium';
      for (const name of [priority, 'goal', other] as const) {
        if (this.scene !== 'arena' || this.muted) break;
        if (this.crowdClips[name]) continue;
        try {
          this.crowdClips[name] = await loadCrowdClip(ctx, name);
          this.syncCrowd();
        } catch {
          this.crowdRetryAfter = Date.now() + 15_000;
        }
      }
    } finally {
      this.loadingCrowd = false;
    }
  }

  private syncCrowd(): void {
    const active = this.scene === 'arena' && this.unlocked && !this.muted;
    const ctx = active ? this.ensureContext() : this.ctx;
    if (!ctx) return;

    if (!active) {
      const crowd = this.crowd;
      if (!crowd) return;
      this.crowd = null;
      crowd.output.gain.setTargetAtTime(0, ctx.currentTime, 0.075);
      const lastLoop = crowd.stadium ?? crowd.terrace;
      lastLoop?.source.addEventListener('ended', () => crowd.output.disconnect(), { once: true });
      crowd.terrace?.source.stop(ctx.currentTime + 0.35);
      crowd.stadium?.source.stop(ctx.currentTime + 0.35);
      return;
    }

    const { terrace, stadium, goal } = this.crowdClips;
    if (!terrace || !stadium || !goal) void this.loadCrowd(ctx);
    if (!terrace && !stadium) return;

    if (!this.crowd) {
      const output = ctx.createGain();
      output.gain.value = 0;
      output.connect(ctx.destination);
      this.crowd = { output };
      output.gain.setTargetAtTime(1, ctx.currentTime, 0.16);
    }
    if (terrace && !this.crowd.terrace) this.crowd.terrace = startCrowdLoop(ctx, terrace, this.crowd.output);
    if (stadium && !this.crowd.stadium) this.crowd.stadium = startCrowdLoop(ctx, stadium, this.crowd.output);
    this.updateCrowdMix();
    this.updateCrowdPitch();
  }

  public updateCrowd(ball: Vec2, playing: boolean): void {
    if (this.scene !== 'arena' || this.muted) return;
    const distanceToBox = Math.hypot(
      Math.max(0, HALF_LENGTH - PENALTY_AREA_LENGTH - Math.abs(ball.x)),
      Math.max(0, Math.abs(ball.y) - PENALTY_AREA_WIDTH / 2),
    );
    this.crowdPressure = playing ? clamp(1 - distanceToBox / 14, 0, 1) : 0;
    if (!this.crowd || (!this.loadingCrowd && Date.now() >= this.crowdRetryAfter &&
      (!this.crowdClips.terrace || !this.crowdClips.stadium || !this.crowdClips.goal))) {
      this.syncCrowd();
      return;
    }
    this.updateCrowdMix();
  }

  private updateCrowdMix(): void {
    if (!this.crowd || !this.ctx) return;
    const now = this.ctx.currentTime;
    const terrace = (0.24 - 0.10 * this.crowdSize) * (1 + 0.42 * this.crowdPressure);
    const stadium = (0.02 + 0.42 * this.crowdSize ** 1.45) * (1 + 0.72 * this.crowdPressure);
    this.crowd.terrace?.level.gain.setTargetAtTime(terrace, now, 0.24);
    this.crowd.stadium?.level.gain.setTargetAtTime(stadium, now, 0.24);
  }

  private updateCrowdPitch(): void {
    if (!this.crowd || !this.ctx) return;
    const rate = this.shotFocus ? SHOT_FOCUS_PLAYBACK_RATE : 1;
    const now = this.ctx.currentTime;
    this.crowd.terrace?.source.playbackRate.setTargetAtTime(rate, now, 0.075);
    this.crowd.stadium?.source.playbackRate.setTargetAtTime(rate, now, 0.075);
  }

  private cheerForGoal(): void {
    if (!this.crowd || !this.crowdClips.goal || !this.ctx || this.scene !== 'arena' || this.muted) return;
    const reaction = this.ctx.createBufferSource();
    const level = this.ctx.createGain();
    reaction.buffer = this.crowdClips.goal;
    level.gain.value = 0.24 + 0.65 * this.crowdSize;
    reaction.connect(level).connect(this.crowd.output);
    reaction.addEventListener('ended', () => level.disconnect(), { once: true });
    reaction.start();
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.effectsBus(ctx));
    osc.start(now);
    osc.stop(now + duration);
  }

  private effectsBus(ctx: AudioContext): GainNode {
    if (!this.effects) {
      this.effects = ctx.createGain();
      this.effects.connect(ctx.destination);
    }
    return this.effects;
  }

  private playImpact(impact: MatchImpact, volume: number, variant: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - (this.lastImpact.get(impact) ?? -Infinity) < 0.048) return;
    this.lastImpact.set(impact, now);
    let buffer = this.impacts.get(impact);
    if (!buffer) {
      const samples = makeImpactSamples(impact, ctx.sampleRate);
      buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      buffer.getChannelData(0).set(samples);
      this.impacts.set(impact, buffer);
    }
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    const baseRate = 1 + Math.sin(variant * 0.034) * 0.085;
    source.playbackRate.value = baseRate * (this.shotFocus ? SHOT_FOCUS_PLAYBACK_RATE : 1);
    this.playingImpacts.set(source, baseRate);
    gain.gain.value = volume;
    source.connect(gain).connect(this.effectsBus(ctx));
    source.addEventListener('ended', () => {
      this.playingImpacts.delete(source);
      gain.disconnect();
    }, { once: true });
    source.start();
  }

  private playGoalFanfare(flavor: GoalFlavor): void {
    const big = flavor === 'clutch_winner' || flavor === 'clutch_equalizer' || flavor === 'hattrick';
    const acrobatic = flavor === 'bicycle' || flavor === 'header' || flavor === 'power';
    const phrase = big ? [146.83, 220, 293.66, 440] : acrobatic ? [196, 293.66, 392] : [261.63, 329.63, 392];
    phrase.forEach((note, index) => {
      const delay = index * (big ? 0.10 : 0.07);
      this.playTone(note, note * 0.99, big ? 0.28 : 0.16, 'triangle', big ? 0.12 : 0.09, delay);
      this.playTone(note * 2, note * 1.98, 0.13, 'sine', 0.034, delay);
    });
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

  public playEvents(events: GameEvent[], phase: MatchPhase): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'pass':
          this.playImpact('pass', 0.33, ev.time);
          break;
        case 'quick_shot':
          this.playImpact('shot', 0.58, ev.time);
          break;
        case 'charged_shot':
          this.playImpact(ev.quality === 'perfect' ? 'rocket' : 'shot', 0.70, ev.time);
          break;
        case 'aerial_header':
          this.playImpact('header', 0.55, ev.time);
          break;
        case 'aerial_bicycle':
          this.playImpact('flip', 0.72, ev.time);
          break;
        case 'wall_bounce':
          this.playImpact(ev.surface === 'woodwork' ? 'woodwork' : 'board', 0.43, ev.time);
          break;
        case 'pass_call':
          this.playTone(540, 720, 0.09, 'sine', 0.1);
          break;
        case 'tackle_win':
          this.playImpact('tackle', 0.53, ev.time);
          break;
        case 'trick':
          this.playImpact('swish', 0.30, ev.time);
          break;
        case 'save':
          this.playImpact('glove', 0.63, ev.time);
          break;
        case 'goal':
          this.playImpact('net', 0.55, ev.time);
          this.cheerForGoal();
          if (ev.team === 'home') this.playGoalFanfare(ev.goalFlavor ?? 'normal');
          break;
        case 'whistle':
          if (phase === 'halftime') this.playTone(2200, 2350, 0.24, 'sine', 0.09);
          break;
        default:
          break;
      }
    }
  }
}
