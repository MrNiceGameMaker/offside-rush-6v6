import type { MatchClubVisual, MatchPhase, MatchState, Player } from './types';

const SAMPLE_MS = 80;
const HISTORY_MS = 4_600;
const MAX_MATCH_RECORDINGS = 8;
export const MAX_REPLAY_FRAMES = 60;
export const REPLAY_PLAYERS = 12;
export const REPLAY_END_HOLD_MS = 650;

const AERIALS = ['none', 'header', 'jump_header', 'bicycle'] as const;
const TRICKS = ['none', 'burst', 'roulette', 'feint', 'croqueta', 'fake_shot'] as const;
const FRAME_HEADER = 9;
const PLAYER_FIELDS = 17;
export const REPLAY_FRAME_SIZE = FRAME_HEADER + PLAYER_FIELDS * REPLAY_PLAYERS;

type ReplayAppearance = Pick<Player, 'name' | 'number' | 'skinTone' | 'hairStyle' | 'hairColor' | 'bootColor' | 'isUser' | 'isRival'>;
export type ReplayKind = 'goal' | 'team_goal' | 'bicycle' | 'header';

export interface ReplayRecording {
  kind: ReplayKind;
  half: 1 | 2;
  score: [number, number];
  scorer: string;
  homeClub?: MatchClubVisual;
  awayClub?: MatchClubVisual;
  players: ReplayAppearance[];
  frames: number[][];
}

const pack = (value: number) => Math.round(value * 100);
const facingAngle = (vector: { x: number; y: number }) => Math.atan2(vector.y, vector.x);

function captureSample(state: MatchState): number[] {
  const { ball, camera } = state;
  const frame = [
    Math.round(state.simTimeMs),
    pack(ball.pos.x), pack(ball.pos.y), pack(ball.z),
    pack(camera.x), pack(camera.y), pack(camera.zoom),
    state.players.findIndex(player => player.id === ball.ownerId),
    Number(Boolean(ball.isPowerShot)),
  ];
  for (const player of state.players) {
    frame.push(
      pack(player.pos.x), pack(player.pos.y), pack(player.vel.x), pack(player.vel.y),
      pack(facingAngle(player.facing)), pack(player.stridePhase), pack(player.kickAnimTimer),
      pack(player.tackleTimer), pack(player.gkDiveTimer), player.gkDiveDir,
      AERIALS.indexOf(player.aerialMove), pack(player.aerialTimer), pack(player.aerialDuration),
      TRICKS.indexOf(player.trick.active), pack(player.trick.timer), pack(player.trick.duration),
      pack(facingAngle(player.trick.dir)),
    );
  }
  return frame;
}

function replayKind(state: MatchState): ReplayKind {
  if (state.ball.lastShotKind === 'bicycle') return 'bicycle';
  if (state.ball.lastShotKind === 'header') return 'header';
  return state.events.some(event => event.type === 'goal' && event.targetId) ? 'team_goal' : 'goal';
}

export class CareerReplayRecorder {
  private match: MatchState | null = null;
  private samples: number[][] = [];

  record(state: MatchState, previousPhase: MatchPhase): boolean {
    if (this.match !== state) {
      this.match = state;
      this.samples = [];
    }

    const last = this.samples.at(-1);
    if (state.phase === 'playing') {
      if (!last || state.simTimeMs - last[0] >= SAMPLE_MS) {
        this.samples.push(captureSample(state));
        while (this.samples.length > MAX_REPLAY_FRAMES - 1 || this.samples[0][0] < state.simTimeMs - HISTORY_MS) {
          this.samples.shift();
        }
      }
      return false;
    }

    const scored = previousPhase === 'playing' && state.phase === 'goal_scored' && state.lastScorerTeam === 'home';
    const samples = this.samples;
    this.samples = [];
    if (!scored || !last || state.players.length !== REPLAY_PLAYERS) return false;

    const finish = captureSample(state);
    if (finish[0] <= last[0]) return false;
    const start = samples[0][0];
    const recording: ReplayRecording = {
      kind: replayKind(state),
      half: state.half,
      score: [state.stats.homeScore, state.stats.awayScore],
      scorer: state.lastScorerName ?? state.config.homeClub?.name ?? 'Home',
      homeClub: state.config.homeClub,
      awayClub: state.config.awayClub,
      players: state.players.map(({ name, number, skinTone, hairStyle, hairColor, bootColor, isUser, isRival }) =>
        ({ name, number, skinTone, hairStyle, hairColor, bootColor, isUser, isRival })),
      frames: [...samples, finish].map(([time, ...values]) => [time - start, ...values]),
    };
    const prior = state.recordedReplays ?? [];
    state.recordedReplays = [...prior, recording].slice(-MAX_MATCH_RECORDINGS);
    return true;
  }
}

export function replayLength(recording: ReplayRecording): number {
  return (recording.frames.at(-1)?.[0] ?? 0) + REPLAY_END_HOLD_MS;
}

export function applyReplaySample(state: MatchState, recording: ReplayRecording, elapsed: number): void {
  const { frames } = recording;
  const end = frames[frames.length - 1][0];
  const time = Math.min(elapsed, end);
  let index = frames.findIndex(frame => frame[0] >= time);
  if (index < 1) index = 1;
  const previous = frames[index - 1];
  const current = frames[index];
  const progress = (time - previous[0]) / (current[0] - previous[0]);
  const closest = progress < 0.5 ? previous : current;
  const unpack = (field: number) => (previous[field] + (current[field] - previous[field]) * progress) / 100;

  state.half = recording.half;
  state.simTimeMs = elapsed;
  state.phase = elapsed >= end ? 'goal_scored' : 'playing';
  state.phaseTimer = Math.max(0, (end + REPLAY_END_HOLD_MS - elapsed) / 1000);
  state.lastScorerTeam = elapsed >= end ? 'home' : null;
  state.goalFlashTimer = elapsed >= end ? state.phaseTimer * 0.75 : 0;
  state.ball.pos = { x: unpack(1), y: unpack(2) };
  state.ball.z = unpack(3);
  state.camera = { x: unpack(4), y: unpack(5), zoom: unpack(6) };
  state.ball.ownerId = state.players[closest[7]]?.id ?? null;
  state.ball.isPowerShot = Boolean(closest[8]);
  state.ball.trail = state.ball.isPowerShot
    ? frames.slice(Math.max(0, index - 4), index).map(frame => ({ x: frame[1] / 100, y: frame[2] / 100, z: frame[3] / 100 }))
    : [];

  state.players.forEach((player, playerIndex) => {
    const offset = FRAME_HEADER + playerIndex * PLAYER_FIELDS;
    const value = (field: number) => unpack(offset + field);
    player.pos = { x: value(0), y: value(1) };
    player.vel = { x: value(2), y: value(3) };
    const angle = closest[offset + 4] / 100;
    player.facing = { x: Math.cos(angle), y: Math.sin(angle) };
    player.stridePhase = value(5);
    player.kickAnimTimer = value(6);
    player.tackleTimer = value(7);
    player.gkDiveTimer = value(8);
    player.gkDiveDir = closest[offset + 9];
    player.aerialMove = AERIALS[closest[offset + 10]] ?? 'none';
    player.aerialTimer = value(11);
    player.aerialDuration = value(12);
    player.trick.active = TRICKS[closest[offset + 13]] ?? 'none';
    player.trick.timer = value(14);
    player.trick.duration = value(15);
    const trickAngle = closest[offset + 16] / 100;
    player.trick.dir = { x: Math.cos(trickAngle), y: Math.sin(trickAngle) };
  });
}
