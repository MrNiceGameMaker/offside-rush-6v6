import { GOAL_IMPACT_SECONDS, goalImpactElapsed } from './goalMoments';
import { lerp } from './math';
import type { MatchPhase, MatchState } from './types';

const REPLAY_DURATION_MS = 2500;
const FINISH_HOLD_MS = 150;
const PLAYBACK_MS = REPLAY_DURATION_MS - FINISH_HOLD_MS;
const HISTORY_WINDOW_MS = PLAYBACK_MS / 2;

export type GoalReplayFrame = Pick<
  MatchState,
  | 'simTimeMs'
  | 'phase'
  | 'phaseTimer'
  | 'lastScorerTeam'
  | 'lastGoalKind'
  | 'lastGoalByUser'
  | 'players'
  | 'ball'
  | 'camera'
  | 'cameraShake'
  | 'particles'
  | 'popups'
  | 'speedLinesTimer'
  | 'goalFlashTimer'
>;

function captureFrame(state: MatchState): GoalReplayFrame {
  return {
    simTimeMs: state.simTimeMs,
    phase: state.phase,
    phaseTimer: state.phaseTimer,
    lastScorerTeam: state.lastScorerTeam,
    lastGoalKind: state.lastGoalKind,
    lastGoalByUser: state.lastGoalByUser,
    players: state.players.map((player) => ({
      ...player,
      pos: { ...player.pos },
      vel: { ...player.vel },
      facing: { ...player.facing },
      trick: { ...player.trick, dir: { ...player.trick.dir } },
    })),
    ball: {
      ...state.ball,
      pos: { ...state.ball.pos },
      vel: { ...state.ball.vel },
      trail: state.ball.trail.slice(),
    },
    camera: { ...state.camera },
    cameraShake: 0,
    particles: state.particles.map((particle) => ({ ...particle })),
    popups: state.popups.map((popup) => ({ ...popup })),
    speedLinesTimer: state.speedLinesTimer,
    goalFlashTimer: state.goalFlashTimer,
  };
}

// A short guided kick may have less than a second of motion to play back.
// Interpolate only the displayed poses. The actual outcome and the captured
// frames stay untouched, including the exact instant the ball crosses the line.
function betweenFrames(a: GoalReplayFrame, b: GoalReplayFrame, time: number): GoalReplayFrame {
  if (time <= a.simTimeMs) return a;
  if (time >= b.simTimeMs) return b;
  const t = (time - a.simTimeMs) / (b.simTimeMs - a.simTimeMs);
  const position = (from: { x: number; y: number }, to: { x: number; y: number }) => ({
    x: lerp(from.x, to.x, t), y: lerp(from.y, to.y, t),
  });
  const samePhase = a.phase === b.phase;
  return {
    ...a,
    simTimeMs: time,
    phaseTimer: samePhase ? lerp(a.phaseTimer, b.phaseTimer, t) : a.phaseTimer,
    goalFlashTimer: samePhase ? lerp(a.goalFlashTimer, b.goalFlashTimer, t) : a.goalFlashTimer,
    camera: { ...position(a.camera, b.camera), zoom: lerp(a.camera.zoom, b.camera.zoom, t) },
    ball: { ...a.ball, pos: position(a.ball.pos, b.ball.pos), z: lerp(a.ball.z, b.ball.z, t) },
    players: a.players.map((player, i) => {
      const next = b.players[i];
      if (next?.id !== player.id || a.phase === 'goal_scored') return player;
      return {
        ...player, pos: position(player.pos, next.pos),
        stridePhase: lerp(player.stridePhase, next.stridePhase, t),
        aerialTimer: player.aerialMove === next.aerialMove
          ? lerp(player.aerialTimer, next.aerialTimer, t) : player.aerialTimer,
      };
    }),
  };
}

/** Holds a short, in-memory history of the pitch for playback through the same renderer. */
export class GoalReplay {
  private match: MatchState | null = null;
  private frames: GoalReplayFrame[] = [];
  private frameIndex = -1;
  private displayed?: GoalReplayFrame;
  private elapsedMs = 0;
  private waitingForImpact = false;

  public get frame(): GoalReplayFrame | undefined {
    return this.displayed;
  }

  public followMatch(state: MatchState): void {
    if (this.match === state) return;
    this.match = state;
    this.stop();
  }

  /** Returns true when the live net impact has played and the replay can start. */
  public recordStep(state: MatchState, previousPhase: MatchPhase, sampleIntervalMs = 0): boolean {
    if (state.coach?.mode === 'practice') return false;
    if (state.phase === 'playing' && state.coach?.lesson && this.frames.at(-1)?.simTimeMs === state.simTimeMs) {
      return false;
    }
    const qualifyingGoal =
      previousPhase === 'playing' &&
      state.phase === 'goal_scored' &&
      state.lastGoalByUser &&
      (state.lastGoalKind === 'clutch_winner' ||
        state.ball.lastShotKind === 'bicycle' ||
        (state.config.guaranteedFirstShotGoal && state.lastGoalCount === 1) ||
        (state.config.mode === 'trial' && state.lastGoalCount === 7));

    if (state.phase === 'playing' && !state.stats.userSubbedOff) {
      const latest = this.frames.at(-1);
      if (!latest || state.simTimeMs - latest.simTimeMs >= sampleIntervalMs) this.append(state);
    } else if (state.phase === 'goal_scored' &&
      (this.waitingForImpact || (qualifyingGoal && this.frames.length >= 2))) {
      this.waitingForImpact = true;
      const ready = goalImpactElapsed(state) >= GOAL_IMPACT_SECONDS;
      const latest = this.frames.at(-1);
      if (ready || !latest || state.simTimeMs - latest.simTimeMs >= sampleIntervalMs) {
        // Keep the shot in the buffer while adding the net's reaction.
        this.frames.push(captureFrame(state));
      }
      if (ready) {
        this.waitingForImpact = false;
        this.frameIndex = 0;
        this.displayed = this.frames[0];
        this.elapsedMs = 0;
        return true;
      }
    } else if (this.frames.length > 0) {
      this.stop();
    }
    return false;
  }

  private append(state: MatchState): void {
    this.frames.push(captureFrame(state));
    const cutoff = state.simTimeMs - HISTORY_WINDOW_MS;
    while (this.frames.length > 1 && this.frames[0].simTimeMs < cutoff) {
      this.frames.shift();
    }
  }

  public advance(deltaMs: number): void {
    if (this.frameIndex < 0) return;
    this.elapsedMs += deltaMs;
    if (this.elapsedMs >= REPLAY_DURATION_MS) {
      this.stop();
      return;
    }

    const start = this.frames[0].simTimeMs;
    const end = this.frames[this.frames.length - 1].simTimeMs;
    const playhead = start + (end - start) * Math.min(1, this.elapsedMs / PLAYBACK_MS);
    while (
      this.frameIndex < this.frames.length - 1 &&
      this.frames[this.frameIndex].simTimeMs < playhead
    ) {
      this.frameIndex += 1;
    }
    const current = this.frames[this.frameIndex];
    this.displayed = this.frameIndex > 0 && this.elapsedMs < PLAYBACK_MS
      ? betweenFrames(this.frames[this.frameIndex - 1], current, playhead)
      : current;
  }

  public stop(): void {
    this.frames = [];
    this.frameIndex = -1;
    this.displayed = undefined;
    this.elapsedMs = 0;
    this.waitingForImpact = false;
  }
}
