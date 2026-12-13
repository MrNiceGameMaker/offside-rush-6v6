import { describe, expect, it } from 'vitest';
import { getGoalCelebration, getGoalFlavor } from '../engine/goalMoments';
import { createMatchState } from '../engine/matchEngine';
import { makeImpactSamples } from '../engine/matchSounds';

describe('Goal presentation and impact audio', () => {
  it('alternates routine panels and leaves an ordinary opponent goal on the scoreboard', () => {
    const match = createMatchState('full');
    match.phase = 'goal_scored';
    match.lastScorerTeam = 'home';
    match.lastScorerName = 'Test Player';
    match.lastGoalByUser = true;
    match.stats.homeScore = 1;
    const first = getGoalCelebration(match);
    match.stats.homeScore = 2;
    expect(getGoalCelebration(match)?.art).not.toBe(first?.art);
    expect(getGoalCelebration(match)?.scorer).toBe('Test Player');
    match.lastScorerTeam = 'away';
    expect(getGoalCelebration(match)).toBeNull();
  });

  it('keeps a teammate winner distinct from an aerial shot and a bank-pass goal', () => {
    const match = createMatchState('full', { startAtHalf2: true });
    match.phase = 'goal_scored';
    match.lastScorerTeam = 'home';
    match.lastScorerName = 'Test Teammate';
    match.stats.homeScore = 1;
    match.clockSec = 3;
    expect(getGoalCelebration(match)).toMatchObject({ flavor: 'clutch_winner', art: './assets/goals/winner.webp' });
    match.clockSec = 36;
    match.ball.lastShotKind = 'header';
    expect(getGoalFlavor(match)).toBe('header');
    match.ball.lastShotKind = 'normal';
    match.lastGoalAssist = 'Test Passer';
    match.lastGoalViaWall = true;
    expect(getGoalCelebration(match)).toMatchObject({ flavor: 'wall', assist: 'Test Passer' });
  });

  it('generates distinct short, bounded impacts for a board, the woodwork, and a rocket', () => {
    const rate = 48_000;
    const board = makeImpactSamples('board', rate);
    const woodwork = makeImpactSamples('woodwork', rate);
    const rocket = makeImpactSamples('rocket', rate);
    expect(woodwork.length).toBeGreaterThan(rocket.length);
    expect(rocket.length).toBeGreaterThan(board.length);
    expect(board).not.toEqual(woodwork.slice(0, board.length));
    for (const sound of [board, woodwork, rocket]) {
      expect(Math.abs(sound[0])).toBe(0);
      expect(sound.every(sample => Number.isFinite(sample) && Math.abs(sample) <= 1)).toBe(true);
    }
  });
});
