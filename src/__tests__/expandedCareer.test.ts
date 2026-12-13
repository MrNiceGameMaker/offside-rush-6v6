import { describe, expect, it } from 'vitest';
import { completeLeagueMatch, createNewCareer, getNextUserFixture } from '../career/careerEngine';
import { getClub, getClubRosterAttributes } from '../career/clubs';
import { archiveMatchReplays } from '../career/replayAlbum';
import { getMatchRival, isRivalMatch, RIVAL_NAME } from '../career/rivalry';
import { decodeCareerSave, encodeCareerSave } from '../career/saveCodes';
import { updateAllBotAI } from '../engine/ai';
import { FIXED_DT, HALF_LENGTH } from '../engine/constants';
import { getUserPlayer, updateControls } from '../engine/controls';
import { getGoalCelebration } from '../engine/goalMoments';
import { createMatchState, stepMatch } from '../engine/matchEngine';
import { getClubMatchPlan } from '../engine/opponentPlans';
import { applyReplaySample, CareerReplayRecorder, MAX_REPLAY_FRAMES } from '../engine/replayArchive';
import type { MatchDifficulty, OpponentPlan } from '../engine/types';

const neutral = { move: { x: 0, y: 0 }, actionDown: false };

describe('Goal Giant career expansion', () => {
  it('gives a Rookie longer windows and makes Elite timing quicker', () => {
    const meter = (difficulty: MatchDifficulty) => {
      const match = createMatchState('full', { difficulty });
      match.ball.ownerId = getUserPlayer(match).id;
      match.controls.isHoldingBallAction = true;
      match.controls.prevActionDown = true;
      match.controls.holdElapsedMs = match.config.passHoldThresholdMs;
      updateControls(match, { move: { x: 1, y: 0 }, actionDown: true }, 40);
      return match.controls.shotMeter;
    };
    const rookie = meter('rookie');
    const standard = meter('standard');
    const elite = meter('elite');
    expect(rookie.sweetSpotWidth).toBeGreaterThan(standard.sweetSpotWidth);
    expect(elite.sweetSpotWidth).toBeLessThan(standard.sweetSpotWidth);
    expect(rookie.cursor).toBeLessThan(standard.cursor);
    expect(elite.cursor).toBeGreaterThan(standard.cursor);
  });

  it('pushes a pressing striker up and drops a counter team into its block', () => {
    const closingSpeed = (opponentPlan: OpponentPlan, difficulty: MatchDifficulty) => {
      const state = createMatchState('full', { opponentPlan, difficulty });
      const user = getUserPlayer(state);
      const striker = state.players.find(p => p.team === 'away' && p.role === 'ST')!;
      user.pos = { x: -26, y: 0 };
      striker.pos = { x: -11, y: 0 };
      state.ball.ownerId = user.id;
      state.ball.pos = { ...user.pos };
      for (let i = 0; i < 14; i++) updateAllBotAI(state, FIXED_DT);
      return striker.vel.x;
    };
    expect(closingSpeed('high_press', 'standard')).toBeLessThan(0);
    expect(closingSpeed('counter_attack', 'standard')).toBeGreaterThan(0);
    expect(closingSpeed('high_press', 'elite')).toBeLessThan(closingSpeed('high_press', 'rookie'));
  });

  it('makes a Wall Play club bank the ball towards a runner', () => {
    const state = createMatchState('full', { opponentPlan: 'wall_play', opponentTier: 2 });
    const carrier = state.players.find(p => p.team === 'away' && p.role === 'W')!;
    const runner = state.players.find(p => p.team === 'away' && p.role === 'ST')!;
    const user = getUserPlayer(state);
    carrier.pos = { x: 2, y: 12 };
    carrier.aiDecisionTimer = 0;
    runner.pos = { x: -6, y: 14 };
    user.pos = { x: 3, y: 17 };
    state.players.find(p => p.team === 'home' && p.role === 'LD')!.pos.x = -32;
    state.ball.pos = { ...carrier.pos };
    state.ball.ownerId = carrier.id;
    state.ball.lastTouchTeam = 'away';
    expect(getClubMatchPlan(getClub('dockside_rovers'))).toBe('wall_play');
    updateAllBotAI(state, FIXED_DT);
    const pass = state.events.find(event => event.text === 'wall_pass');
    expect(pass).toMatchObject({ type: 'pass', actorId: carrier.id, targetId: runner.id });
    expect(state.ball.vel.y).toBeGreaterThan(0);
    expect(state.ball.vel.x).toBeLessThan(0);
  });

  it('introduces the same rival after onboarding and remembers the first score at the rematch', () => {
    let career = createNewCareer('Harbor Rookie');
    career.trialCompleted = true;
    const stats = { ...createMatchState('full').stats, homeScore: 2, awayScore: 1 };
    for (let i = 0; i < 3; i++) {
      const opponent = getNextUserFixture(career)!.opponent;
      expect(isRivalMatch(career, opponent.id, 'league')).toBe(false);
      career = completeLeagueMatch(career, stats);
    }
    const opponent = getNextUserFixture(career)!.opponent;
    const roster = getClubRosterAttributes(opponent.id);
    const rival = getMatchRival(career, opponent.id, 'league', roster);
    const appearance = createMatchState('full', { awayRosterAttrs: roster, awayRival: rival })
      .players.find(player => player.isRival);
    expect(appearance?.name).toBe(RIVAL_NAME);
    expect(appearance?.attrs.finishing).toBeGreaterThan(roster[5].finishing);
    career = completeLeagueMatch(career, stats);
    expect(career.rivalry).toMatchObject({ meetings: 1, wins: 1, clubId: opponent.id });
    for (let guard = 0; guard < 12 && career.rivalry?.meetings === 1 && getNextUserFixture(career); guard++) {
      career = completeLeagueMatch(career, { ...stats, homeScore: 1, awayScore: 1 });
    }
    expect(career.rivalry?.meetings).toBe(2);
    expect(career.feed.some(post => post.id.startsWith('rival-') && post.body.includes('Last time it ended 2–1'))).toBe(true);
  });

  it('records a real assisted goal, renders its trajectory, and transfers it in the career save', async () => {
    const state = createMatchState('full');
    const scorer = getUserPlayer(state);
    const mate = state.players.find(p => p.team === 'home' && p.role === 'W')!;
    const keeper = state.players.find(p => p.team === 'away' && p.role === 'GK')!;
    const recorder = new CareerReplayRecorder();
    state.phase = 'playing';
    state.ball.ownerId = null;
    state.ball.lastTouchId = scorer.id;
    state.ball.lastTouchTeam = 'home';
    state.ball.z = 0.4;
    keeper.pos = { x: HALF_LENGTH - 3, y: 10 };
    state.lastCompletedPass = { passerId: mate.id, receiverId: scorer.id };
    for (let i = 0; i < 70; i++) {
      state.simTimeMs += 82;
      state.ball.pos = { x: HALF_LENGTH - 18 + i * 0.22, y: 0 };
      recorder.record(state, 'playing');
    }
    state.ball.pos = { x: HALF_LENGTH + 0.1, y: 0 };
    state.ball.vel.x = 22;
    stepMatch(state, neutral, FIXED_DT);
    expect(state.phase).toBe('goal_scored');
    expect(getGoalCelebration(state)).toMatchObject({ flavor: 'team', scorer: scorer.name, assist: mate.name });
    expect(recorder.record(state, 'playing')).toBe(true);
    const clip = state.recordedReplays![0];
    expect(clip.kind).toBe('team_goal');
    expect(clip.frames.length).toBeLessThanOrEqual(MAX_REPLAY_FRAMES);
    const playback = createMatchState('full');
    applyReplaySample(playback, clip, 0);
    const startX = playback.ball.pos.x;
    applyReplaySample(playback, clip, clip.frames.at(-1)![0]);
    expect(playback.ball.pos.x).toBeGreaterThan(startX);
    expect(playback.phase).toBe('goal_scored');
    const before = { ...createNewCareer(), trialCompleted: true };
    const after = completeLeagueMatch(before, state.stats);
    archiveMatchReplays(after, before, 'league', state.recordedReplays, state.stats);
    expect(after.replays?.[0]).toMatchObject({ winner: true, kind: 'team_goal' });
    const restored = await decodeCareerSave(await encodeCareerSave(after));
    expect(restored.replays).toEqual(JSON.parse(JSON.stringify(after.replays)));
  });
});
