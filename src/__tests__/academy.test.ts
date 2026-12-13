import { describe, expect, it } from 'vitest';
import { DRILLS, resumeLesson, selectDrill, skipLesson, startDreamGuide, startLeagueGuide, startPractice } from '../engine/academy';
import { createNewCareer, completeLeagueMatch, buyOrEquipShopItem } from '../career/careerEngine';
import { TRICK_BOOTS_ID, TRICK_BOOTS } from '../engine/constants';
import { getUserPlayer } from '../engine/controls';
import { createMatchState, stepMatch } from '../engine/matchEngine';
import type { MatchState } from '../engine/types';

function play(state: MatchState, count = 1, x = 0, y = 0, actionDown = false) {
  for (let i = 0; i < count; i++) stepMatch(state, { move: { x, y }, actionDown }, 1 / 60);
}

function finish(state: MatchState) {
  play(state, 150, 0, 0, true);
  expect(state.coach?.phase).toBe('release');
  play(state);
  expect(state.ball.guaranteedGoalShot).toBe(true);
  play(state, 90);
  expect(state.phase).toBe('goal_scored');
}

describe('striker academy', () => {
  it('teaches a run, pass call, dash and seventh goal without ticking the dream clock', () => {
    const state = createMatchState('trial', { initialScore: { home: 6, away: 0 }, initialUserGoals: 6 });
    state.phase = 'playing';
    startDreamGuide(state);
    const clock = state.clockSec;
    play(state, 65, 1);
    play(state, 70);
    expect(state.coach?.lesson).toBe('call');
    play(state, 1, 0, 0, true);
    play(state, 80);
    expect(state.coach?.lesson).toBe('burst');
    play(state, 4, 1);
    play(state, 3);
    play(state, 3, 1);
    play(state, 60);
    expect(state.coach?.lesson).toBe('shoot');
    play(state, 5, 0, 0, true);
    play(state);
    expect(state.coach?.phase).toBe('retry');
    play(state, 90);
    expect(state.clockSec).toBe(clock);
    finish(state);
    expect(state.stats.userGoals).toBe(7);
  });

  it('turns the opening pass into an overhead kick and restores interrupted timing', () => {
    const state = createMatchState('full', { userAttrs: createNewCareer('Rookie').attributes });
    state.phase = 'playing';
    startLeagueGuide(state, [], true);
    play(state, 2, 0, -1, true);
    play(state, 1, 0, -1);
    expect(state.coach?.phase).toBe('trying');
    play(state, 315);
    expect(state.coach?.lesson).toBe('bicycle');
    play(state, 35, 0, 0, true);
    const saved: MatchState = JSON.parse(JSON.stringify(state));
    resumeLesson(saved);
    expect(saved.coach?.phase).toBe('prompt');
    finish(saved);
    expect(saved.coach?.learned).toEqual(['pass', 'bicycle']);
    expect(saved.stats.userPassesCompleted).toBe(1);
    expect(saved.lastGoalKind).toBe('bicycle');
    expect(saved.players.find(p => p.team === 'home' && p.role === 'W')?.matchAssists).toBe(1);
  });

  it('coaches low stamina, a steal and the first attacking header only once', () => {
    const state = createMatchState('full');
    state.phase = 'playing';
    startLeagueGuide(state, [], false);
    const user = getUserPlayer(state);
    user.stamina = 18;
    play(state, 60);
    expect(state.coach?.lesson).toBe('recover');
    // Stop at the handoff to open play, before the opposing AI starts a possession.
    for (let tick = 0; tick < 300 && state.coach?.lesson === 'recover'; tick++) play(state);
    expect(user.stamina).toBeGreaterThanOrEqual(32);
    expect(state.coach?.learned).toContain('recover');
    expect(state.coach?.lesson).toBeNull();
    const away = state.players.find(p => p.team === 'away' && p.role === 'W')!;
    state.ball.ownerId = away.id;
    state.ball.pos = { x: user.pos.x + 3, y: user.pos.y };
    play(state);
    expect(state.coach?.lesson).toBe('tackle');
    expect(state.coach?.targetId).toBe(away.id);
    play(state, 1, 0, 0, true);
    play(state, 30);
    expect(state.coach?.phase).toBe('success');
    expect(state.coach?.targetId).toBeUndefined();
    for (let tick = 0; tick < 60 && state.coach?.lesson === 'tackle'; tick++) play(state);
    expect(state.coach?.learned).toContain('tackle');
    expect(state.coach?.lesson).toBeNull();
    user.pos = { x: 20, y: 0 };
    user.facing = { x: 1, y: 0 };
    Object.assign(state.ball, { pos: user.pos, z: 0.8, ownerId: null });
    play(state);
    expect(state.coach?.lesson).toBe('header');
    skipLesson(state);
    play(state);
    expect(state.coach?.lesson).toBeNull();
  });

  it('lets players earn each medal with real controls and replay a drill', () => {
    const state = createMatchState('full');
    startPractice(state, [], false);
    for (const drill of DRILLS) {
      expect(state.coach?.lesson).toBe(drill);
      const keys = {
        burst: 'DD', feint: 'AD', roulette: 'DWA', croqueta: 'WW', fake_shot: 'XX',
      }[drill];
      for (const key of keys) {
        play(state, 4, Number(key === 'D') - Number(key === 'A'), -Number(key === 'W'), key === 'X');
        play(state, 3);
      }
      expect(state.coach?.medals).toContain(drill);
      play(state, 75);
    }
    expect(state.coach?.phase).toBe('complete');
    selectDrill(state, 'roulette');
    for (let i = 0; i <= 20; i++) play(state, 1, Math.cos(i * Math.PI / 20), -Math.sin(i * Math.PI / 20));
    expect(state.coach?.phase).toBe('success');
    expect(state.coach?.medals).toEqual(DRILLS);
    skipLesson(state);
    expect(state.coach?.phase).toBe('menu');
  });

  it('reserves the boots for the debut and awards them once', () => {
    const career = createNewCareer('Rookie');
    expect(buyOrEquipShopItem(career, TRICK_BOOTS_ID)).toBe(career);
    const stats = createMatchState('full').stats;
    const debut = completeLeagueMatch(career, stats);
    expect(debut.academy.giftPending).toBe(true);
    expect(debut.profile.bootColor).toBe(TRICK_BOOTS);
    debut.academy.giftPending = false;
    const next = completeLeagueMatch(debut, stats);
    expect(next.academy.giftPending).toBe(false);
    expect(next.ownedItemIds.filter(id => id === TRICK_BOOTS_ID)).toHaveLength(1);
  });

  it('gives slower gestures another chance without awarding a medal for a wrong move', () => {
    const state = createMatchState('full', { userAttrs: createNewCareer('Rookie').attributes });
    startPractice(state, [], false);
    play(state, 6, -1);
    play(state, 6, 1);
    expect(state.coach?.phase).toBe('retry');
    play(state, 45);
    expect(state.coach?.medals).toEqual([]);
    play(state, 8, 1);
    play(state, 17);
    play(state, 2, 1);
    expect(state.coach?.medals).toEqual(['burst']);
    selectDrill(state, 'fake_shot');
    play(state, 4, 0, 0, true);
    play(state, 10);
    play(state, 4, 0, 0, true);
    expect(state.coach?.medals).toEqual(['burst', 'fake_shot']);
  });
});
