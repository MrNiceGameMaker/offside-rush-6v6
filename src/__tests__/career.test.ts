import { COACH_MISSIONS, coachGoalInstructions, coachGoalReached, getCoachGoal } from '../career/coachGoals';
import { describe, expect, it, vi } from 'vitest';
import {
  acceptTransferChoice,
  applyTrainingUpgrade,
  buildOffSeasonInternationalTournament,
  buildSeasonChampionsLeague,
  buyOrEquipShopItem,
  completeChampionsLeagueMatch,
  completeCupMatch,
  completeInternationalMatch,
  completeLeagueMatch,
  completeTrialMatch,
  computeLegacySummary,
  createNewCareer,
  dismissInternationalTournament,
  generate7ClubSchedule,
  getCareerSocials,
  getLifestylePerks,
  getNextUserFixture,
  getPendingFirstPressQuestion,
  getSocialContractMultiplier,
  getSocialImpactSummary,
  getUserClubSquad,
  LEGEND_FAREWELL_POST_ID,
  loadCareer,
  resolveMangaDilemma,
  replyToFeedPost,
  retireCareer,
  signSponsorDeal,
} from '../career/careerEngine';
import {
  colorDistance,
  getClub,
  getClubRosterAttributes,
  getClubRosterNames,
  INITIAL_LEAGUE_CLUBS,
  LEAGUE_ORDER,
  SHOP_ITEMS,
  resolveContrastingAwayKit,
} from '../career/clubs';
import { CareerState } from '../career/types';
import { decodeCareerSave, encodeCareerSave } from '../career/saveCodes';
import { sponsorsAvailable } from '../career/sponsors';
import { getCareerEntryTab, nextTip } from '../ui/CareerCoach';
import {
  createFarewellAttributes,
  getAttributeUpgradeCost,
  getOverallRating,
  getUserOverallRating,
  USER_ATTRIBUTE_KEYS,
} from '../engine/attributes';
import { MatchStats } from '../engine/types';

function makeStats(over: Partial<MatchStats> = {}): MatchStats {
  return {
    homeScore: 2,
    awayScore: 1,
    userGoals: 1,
    userAssists: 1,
    userPassesCompleted: 5,
    userPassesAttempted: 7,
    userShots: 3,
    userShotsOnTarget: 2,
    userTacklesWon: 1,
    userWallPasses: 1,
    userPassCalls: 2,
    userRating: 7.8,
    userDistanceM: 320,
    userHeatGrid: new Array<number>(24).fill(0),
    userShotMap: [],
    playerStats: [],
    highlights: [],
    ...over,
  };
}

function playFullSeason(start: CareerState, stats: MatchStats): CareerState {
  let c = start;
  let guard = 0;
  while (c.currentRound <= 14 && guard < 20) {
    c = completeLeagueMatch(c, stats);
    guard++;
  }
  return c;
}

describe('Stage 2 — Career Mode', () => {
  it('builds a 14-round schedule where each of 7 clubs plays 12 matches (home & away) with 2 byes', () => {
    const ids = INITIAL_LEAGUE_CLUBS.div4;
    const schedule = generate7ClubSchedule(ids);
    expect(schedule).toHaveLength(14);

    for (const id of ids) {
      const games = schedule.flatMap((r) => r.matches).filter((m) => m.homeClubId === id || m.awayClubId === id);
      const homes = games.filter((m) => m.homeClubId === id);
      const byes = schedule.filter((r) => r.byeClubId === id);
      expect(games).toHaveLength(12);
      expect(homes).toHaveLength(6);
      expect(byes).toHaveLength(2);
      const opps = new Set(games.map((m) => (m.homeClubId === id ? m.awayClubId : m.homeClubId)));
      expect(opps.size).toBe(6);
    }
  });

  it('starts in Division 4 at Harbor FC and records the trial in the career log', () => {
    const c0 = createNewCareer();
    expect(c0.leagueId).toBe('div4');
    expect(c0.clubId).toBe('harbor_fc');
    expect(c0.trialCompleted).toBe(false);

    const c1 = completeTrialMatch(c0, makeStats({ homeScore: 1, awayScore: 1, userGoals: 0, userAssists: 0 }));
    expect(c1.trialCompleted).toBe(true);
    expect(c1.trialSummary).toContain('1-1');
    expect(c1.coins).toBeGreaterThan(0);
  });

  it('updates the farewell story and a previously selected reply in existing careers', () => {
    const saved = createNewCareer('Rookie');
    const farewell = saved.feed.find(post => post.id === LEGEND_FAREWELL_POST_ID)!;
    expect(farewell.body).toContain('Rookie, the best player in football history');
    farewell.id = 'old_legend_retire_post';
    farewell.body = 'The former star retires.';
    const callup = saved.feed.find(post => post.id === 'wonderkid_callout')!;
    const reply = callup.replyOptions!.find(option => option.id === 'goat')!;
    reply.text = 'The former star started somewhere too.';
    callup.selectedReply = reply.text;
    saved.followers += reply.followerBonus;

    vi.stubGlobal('window', { localStorage: { getItem: () => JSON.stringify(saved) } });
    try {
      const loaded = loadCareer()!;
      expect(loaded.feed.find(post => post.id === LEGEND_FAREWELL_POST_ID)?.body).toContain('Rookie');
      const loadedCallup = loaded.feed.find(post => post.id === callup.id);
      expect(loadedCallup?.selectedReply).toBe('Every legend starts somewhere.');
      expect(loadedCallup?.replyOptions?.find(option => option.id === 'goat')).toMatchObject({
        text: 'Every legend starts somewhere.',
        followerBonus: 35,
      });
      expect(loaded.followers).toBe(saved.followers);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('closes each round exactly once, updates standings, and grants wage/TP/followers', () => {
    const c0 = completeTrialMatch(createNewCareer(), makeStats());
    const fix = getNextUserFixture(c0)!;
    expect(fix).not.toBeNull();

    const c1 = completeLeagueMatch(c0, makeStats());
    const userRow = c1.leagues.div4.standings.find((r) => r.clubId === 'harbor_fc')!;
    expect(userRow.played).toBe(1);
    expect(userRow.points).toBe(3);
    expect(c1.coins).toBeGreaterThan(c0.coins);
    expect(c1.trainingPoints).toBeGreaterThan(c0.trainingPoints);
    expect(c1.feed.length).toBeGreaterThan(c0.feed.length);
    expect(c1.currentRound).toBeGreaterThan(c0.currentRound);

    // Re-applying the same closed round (e.g. stale save) must not double count
    const replay = completeLeagueMatch({ ...c1, currentRound: c0.currentRound }, makeStats());
    expect(replay.leagues.div4.standings.find((r) => r.clubId === 'harbor_fc')!.played).toBe(1);

    // All other clubs' matches in that round were simulated too
    const rd = c1.leagues.div4.schedule[fix.round - 1];
    expect(rd.matches.every((m) => m.played)).toBe(true);
  });

  it('completes a full 12-match season, promotes the champion, and offers a Division 3 transfer to a star', () => {
    const c0 = completeTrialMatch(createNewCareer(), makeStats());
    const end = playFullSeason(c0, makeStats({ homeScore: 4, awayScore: 0, userGoals: 2, userRating: 8.2 }));

    expect(end.currentRound).toBe(15);
    expect(end.seasonStats.appearances).toBe(12);
    expect(end.lastSeasonSummary!.promotions.some((p) => p.clubId === 'harbor_fc' && p.toLeague === 'div3')).toBe(true);
    expect(end.lastSeasonSummary!.userClubPromoted).toBe(true);

    const offers = end.pendingTransfers!;
    expect(offers.some((o) => o.isStayOption)).toBe(true);
    expect(offers.length).toBeLessThanOrEqual(3); // stay + up to 2 offers
    // Stay option follows the promoted club into Div 3; a scout offer comes from Div 3 (one level up)
    expect(offers.find((o) => o.isStayOption)!.leagueId).toBe('div3');
    expect(offers.some((o) => !o.isStayOption && o.leagueId === 'div3')).toBe(true);

    const s2 = acceptTransferChoice(end, offers[0].id);
    expect(s2.season).toBe(2);
    expect(s2.leagueId).toBe('div3');
    expect(s2.leagues.div3.clubIds).toContain('harbor_fc');
    expect(s2.leagues.div4.clubIds).not.toContain('harbor_fc');
    expect(s2.clubHistory).toHaveLength(1);
  });

  it('prices renewals and transfer offers from the club base even after an inflated old contract', () => {
    const rookie = createNewCareer();
    rookie.followers = 20_000_000;
    rookie.socials = { instaPitch: 5_000_000, kickTok: 5_000_000, chirpX: 5_000_000, pitchTube: 5_000_000 };
    const stats = makeStats({ homeScore: 4, awayScore: 0, userGoals: 2, userRating: 8.2 });
    const season = playFullSeason(rookie, stats);
    const inflated = playFullSeason({ ...rookie, wage: 52_308_737_860_918_984 }, stats);
    expect(inflated.pendingTransfers).toEqual(season.pendingTransfers);
    expect(season.lastSeasonSummary?.userClubPromoted).toBe(true);

    const stay = season.pendingTransfers!.find(offer => offer.isStayOption)!;
    const upgrade = season.pendingTransfers!.find(offer => offer.id.startsWith('offer_up_'))!;
    const lateral = season.pendingTransfers!.find(offer => offer.id.startsWith('offer_same_'))!;
    const stayBase = getClub(stay.clubId).baseWage;
    const upgradeBase = getClub(upgrade.clubId).baseWage;
    const lateralBase = getClub(lateral.clubId).baseWage;
    expect(stay.fameWageBonus).toBe(Math.round(stayBase * 13.1));
    expect(stay.wage).toBe(Math.round(stayBase * 14.1) + 25);
    expect(upgrade.wage).toBe(upgradeBase * 16 + 20);
    expect(lateral.wage).toBe(Math.round(lateralBase * 14.4) + 8);
  });

  it('reprices legacy pending offers on import and when accepted directly', async () => {
    const season = playFullSeason(createNewCareer(), makeStats({ homeScore: 3, awayScore: 0, userRating: 8 }));
    const legacy = structuredClone(season);
    legacy.wage = 52_308_737_860_918_984;
    legacy.coins = 2 ** 60;
    for (const offer of legacy.pendingTransfers!) {
      delete offer.fameWageBonus;
      offer.wage = legacy.wage;
    }
    const imported = await decodeCareerSave(await encodeCareerSave(legacy));
    expect(imported.pendingTransfers).toEqual(season.pendingTransfers);
    expect(imported.coins).toBe(legacy.coins);
    expect(imported.wage).toBe(legacy.wage);

    for (const offer of season.pendingTransfers!) {
      expect(acceptTransferChoice(legacy, offer.id).wage).toBe(offer.wage);
      expect(acceptTransferChoice(imported, offer.id).wage).toBe(offer.wage);
    }
  });

  it('lets a player without offers still stay and play the next season', () => {
    const c0 = completeTrialMatch(createNewCareer(), makeStats());
    const end = playFullSeason(
      c0,
      makeStats({ homeScore: 0, awayScore: 2, userGoals: 0, userAssists: 0, userRating: 5.6 }),
    );
    const offers = end.pendingTransfers!;
    expect(offers).toHaveLength(1);
    expect(offers[0].isStayOption).toBe(true);

    const s2 = acceptTransferChoice(end, offers[0].id);
    expect(s2.season).toBe(2);
    expect(s2.currentRound).toBeGreaterThanOrEqual(1);
    expect(getNextUserFixture(s2)).not.toBeNull();
  });

  it('starts at exact 20 OVR, grants +5 TP on debut, and enforces a slow age 16-34 curve to 200 OVR', () => {
    const c0 = createNewCareer();
    expect(getUserOverallRating(c0.attributes)).toBe(20);
    expect(c0.trainingPoints).toBe(0);

    // First senior league match grants +5 TP debut boost
    const afterDebut = completeLeagueMatch(c0, makeStats());
    expect(afterDebut.trainingPoints).toBe(5);

    // Total TP cost from 20 OVR to 200 OVR is 630 TP (~15-16 elite seasons -> age 31-32!)
    let totalCostToMax = 0;
    for (let v = 2; v < 20; v++) {
      totalCostToMax += getAttributeUpgradeCost(v) * 10;
    }
    expect(totalCostToMax).toBe(630);

    // Spend TP on finishing and coins on shop item
    const funded = { ...afterDebut, coins: 200 };
    const up = applyTrainingUpgrade(funded, 'finishing');
    expect(up.attributes.finishing).toBe(3);
    expect(getUserOverallRating(up.attributes)).toBe(21);
    expect(up.trainingPoints).toBe(4);

    const bought = buyOrEquipShopItem(up, 'boot_neon_cyan');
    expect(bought.ownedItemIds).toContain('boot_neon_cyan');
    expect(bought.profile.bootColor).toBe('#22d3ee');
    expect(bought.coins).toBe(90);

    // Can't afford premium item
    const fail = buyOrEquipShopItem(bought, 'boot_phantom_pink');
    expect(fail.ownedItemIds).not.toContain('boot_phantom_pink');

    // Enforces age cap: a 16-year-old cannot raise any single attribute past 7
    let capped = { ...c0, trainingPoints: 50 };
    for (let i = 0; i < 10; i++) {
      capped = applyTrainingUpgrade(capped, 'pace');
    }
    expect(capped.attributes.pace).toBe(7);
  });

  it('has 4 leagues (28 clubs) with ~15-point OVR overlap and team-budget roster distribution', () => {
    expect(LEAGUE_ORDER).toHaveLength(4);
    for (const lid of LEAGUE_ORDER) {
      expect(INITIAL_LEAGUE_CLUBS[lid]).toHaveLength(7);
    }

    // Check overlap: strongest Div 4 club budget > weakest Div 3 club budget
    const div4Budgets = INITIAL_LEAGUE_CLUBS.div4.map((id) => getClub(id).teamBudget);
    const div4Max = Math.max(...div4Budgets);
    const div4Min = Math.min(...div4Budgets);
    const div3Min = Math.min(...INITIAL_LEAGUE_CLUBS.div3.map((id) => getClub(id).teamBudget));
    expect(div4Max).toBeGreaterThan(div3Min);
    // Starting club Harbor FC is the weakest underdog in Division 4!
    expect(getClub('harbor_fc').teamBudget).toBe(div4Min);

    // Every club gets its own distinct 6-player roster names (no duplicate names across clubs!)
    const hrbNames = getClubRosterNames('harbor_fc');
    const dkrNames = getClubRosterNames('dockside_rovers');
    expect(new Set(hrbNames).size).toBe(6);
    expect(hrbNames).not.toEqual(dkrNames);

    // Check 6-player roster sums closely to teamBudget and has spiky player variance
    const roster = getClubRosterAttributes('nova_galacticos');
    const ovrs = roster.map(getOverallRating);
    const total = ovrs.reduce((a, b) => a + b, 0);
    expect(Math.abs(total - getClub('nova_galacticos').teamBudget)).toBeLessThanOrEqual(12);
    expect(Math.max(...ovrs) - Math.min(...ovrs)).toBeGreaterThanOrEqual(10);
  });

  it('resolves kit clashes with high visual contrast and builds the farewell player at 200/200 OVR', () => {
    // Blue (Harbor FC) vs Indigo (Westgate SC) -> must auto-swap to high-contrast away kit!
    const home = getClub('harbor_fc').kit;
    const clashingAway = getClub('westgate_sc').kit;
    const resolved = resolveContrastingAwayKit(home, clashingAway);
    expect(colorDistance(home.primary, resolved.primary)).toBeGreaterThanOrEqual(220);

    const farewell = createFarewellAttributes();
    expect(getUserOverallRating(farewell)).toBe(200);
    expect(Object.values(farewell).every((v) => v === 20)).toBe(true);

    // 16yo Wonderkid starts with age 16, nationality, and the "not another flop" headline
    const c = createNewCareer('Yossi', { nationality: '🇮🇱 Israel', skinTone: '#d99b6c' });
    expect(c.profile.age).toBe(16);
    expect(c.profile.nationality).toBe('🇮🇱 Israel');
    expect(c.feed.some((p) => p.body.includes('not another flop'))).toBe(true);
  });

  it('triggers an Arena Cup tie vs a Division 1 giant after 5 league games and rewards scoring massively', () => {
    let c = createNewCareer('Yossi');
    for (let i = 0; i < 5; i++) {
      c = completeLeagueMatch(c, makeStats({ homeScore: 1, awayScore: 1, userGoals: 0, userRating: 6.4 }));
    }

    expect(c.cupMatch).not.toBeNull();
    expect(c.cupMatch!.active).toBe(true);
    const cupOpp = getClub(c.cupMatch!.opponentClubId);
    expect(cupOpp.leagueId).toBe('div1');
    expect(cupOpp.teamBudget).toBeGreaterThanOrEqual(990);

    // Even in a 1-5 Cup defeat, scoring 1 goal against a Div 1 powerhouse triggers huge hype, TP, coins & scout watch!
    const coinsBefore = c.coins;
    const tpBefore = c.trainingPoints;
    const fansBefore = c.followers;
    const afterCup = completeCupMatch(
      c,
      makeStats({ homeScore: 1, awayScore: 5, userGoals: 1, userAssists: 0, userRating: 7.4 }),
    );

    expect(afterCup.cupMatch!.active).toBe(false);
    expect(afterCup.cupMatch!.playedThisSeason).toBe(true);
    expect(afterCup.coins - coinsBefore).toBeGreaterThanOrEqual(190);
    expect(afterCup.trainingPoints - tpBefore).toBeGreaterThanOrEqual(4);
    expect(afterCup.followers - fansBefore).toBeGreaterThanOrEqual(450);
    expect(afterCup.scoutInterest.active).toBe(true);
    expect(afterCup.feed[0].body).toContain('GIANT-KILLER');
  });

  it('tracks Squad OVR, League Top Scorers, Coach Goal bonuses, and Impact Sub promotion via Coach Trust', () => {
    let c = createNewCareer('Yossi');
    // Force Impact Sub role with 55% trust; meeting Coach Goal + good rating should promote to Starter (>=70)!
    c = { ...c, squadRole: 'sub', coachTrust: 55 };

    const squad = getUserClubSquad(c);
    expect(squad).toHaveLength(6);
    expect(squad.find((p) => p.isUser)!.ovr).toBe(20);

    const after = completeLeagueMatch(
      c,
      makeStats({ homeScore: 3, awayScore: 1, userGoals: 2, userPassesCompleted: 4, userRating: 7.6 }),
    );
    expect(after.lastMatchReward!.coachGoalMet).toBe(true);
    expect(after.coachTrust).toBeGreaterThanOrEqual(70);
    expect(after.squadRole).toBe('starter');

    // User's 2 goals appear in League Top Scorers
    const scorers = after.leagues[after.leagueId].topScorers;
    const userRow = scorers.find((s) => s.isUser)!;
    expect(userRow).toBeDefined();
    expect(userRow.goals).toBe(2);
  });

  it('starts with Parents House & Bicycle, grows 4 social networks on fancy goals, and scales contracts & lifestyle purchases', () => {
    let c = createNewCareer('Yossi');
    expect(c.activeHomeId).toBe('home_parents');
    expect(c.activeRideId).toBe('car_bicycle');
    expect(SHOP_ITEMS.length).toBeGreaterThanOrEqual(45);

    const s0 = getCareerSocials(c);
    expect(s0.instaPitch + s0.kickTok + s0.chirpX + s0.pitchTube).toBe(c.followers);

    // Fancy bicycle-kick goals boost KickTok & total followers significantly more than plain 0-goal draws
    const afterNormal = completeLeagueMatch(
      c,
      makeStats({ homeScore: 1, awayScore: 0, userGoals: 1, userFancyGoals: 0, userRating: 7.2 }),
    );
    const afterFancy = completeLeagueMatch(
      c,
      makeStats({ homeScore: 2, awayScore: 0, userGoals: 2, userFancyGoals: 3, userRating: 8.4 }),
    );
    expect(getCareerSocials(afterFancy).kickTok).toBeGreaterThan(getCareerSocials(afterNormal).kickTok);

    // Buying a luxury ride updates activeRideId & boosts InstaPitch followers!
    c = { ...c, coins: 2000 };
    const fansBefore = c.followers;
    const afterCar = buyOrEquipShopItem(c, 'car_hatchback');
    expect(afterCar.activeRideId).toBe('car_hatchback');
    expect(afterCar.followers).toBeGreaterThan(fansBefore);
    expect(afterCar.coins).toBe(2000 - 1650);

    // Higher follower counts scale contract wage multiplier up substantially!
    expect(getSocialContractMultiplier(100)).toBe(1.0);
    expect(getSocialContractMultiplier(10_000)).toBeGreaterThan(2.5);
    expect(getSocialContractMultiplier(1_000_000)).toBeGreaterThan(7.0);
  });

  it('benches a starter for exactly 1 match after 2 consecutive poor ratings (<6.0) and never 2 in a row', () => {
    let c = createNewCareer('Yossi');
    expect(c.squadRole).toBe('starter');
    expect(c.benchedNextMatch).toBeFalsy();

    // 1st poor match (<6.0) -> warning streak = 1, not benched yet
    c = completeLeagueMatch(c, makeStats({ homeScore: 0, awayScore: 2, userGoals: 0, userRating: 5.4 }));
    expect(c.poorFormStreak).toBe(1);
    expect(c.benchedNextMatch).toBeFalsy();

    // 2nd consecutive poor match (<6.0) -> benched for next match!
    c = completeLeagueMatch(c, makeStats({ homeScore: 0, awayScore: 3, userGoals: 0, userRating: 5.2 }));
    expect(c.benchedNextMatch).toBe(true);

    // After serving the 1-match benching, benchedNextMatch MUST reset to false (never 2 in a row!)
    c = completeLeagueMatch(c, makeStats({ homeScore: 1, awayScore: 1, userGoals: 0, userRating: 5.8 }));
    expect(c.benchedNextMatch).toBe(false);
    expect(c.poorFormStreak).toBe(0);
  });

  it('builds a full ALL-28-CLUB Arena Cup bracket (12 R1 ties + 4 Div 1 Byes -> R16 -> QF -> SF -> Final)', () => {
    let c = createNewCareer('Yossi');
    for (let i = 0; i < 5; i++) {
      c = completeLeagueMatch(c, makeStats({ homeScore: 1, awayScore: 1, userGoals: 0, userRating: 6.6 }));
    }
    expect(c.cupMatch?.active).toBe(true);
    expect(c.cupMatch?.stageIndex).toBe(0);
    expect(c.cupMatch?.round1).toHaveLength(12);
    expect(c.cupMatch?.r1Byes).toHaveLength(4);
    expect(getClub(c.cupMatch!.opponentClubId).leagueId).toBe('div1');

    // Verify ALL 28 domestic clubs are uniquely represented in the Cup draw!
    const entered = new Set<string>(c.cupMatch!.r1Byes ?? []);
    for (const tie of c.cupMatch!.round1 ?? []) {
      entered.add(tie.homeClubId);
      entered.add(tie.awayClubId);
    }
    expect(entered.size).toBe(28);

    // Win R1 -> advances to Round of 16 (8 ties = 16 clubs)!
    c = completeCupMatch(c, makeStats({ homeScore: 2, awayScore: 1, userGoals: 1, userRating: 8.1 }));
    expect(c.cupMatch?.active).toBe(true);
    expect(c.cupMatch?.stageIndex).toBe(1);
    expect(c.cupMatch?.roundOf16).toHaveLength(8);

    // Win R16 -> advances to Quarter-Finals (4 ties)!
    c = completeCupMatch(c, makeStats({ homeScore: 2, awayScore: 0, userGoals: 1, userRating: 8.2 }));
    expect(c.cupMatch?.active).toBe(true);
    expect(c.cupMatch?.stageIndex).toBe(2);
    expect(c.cupMatch?.quarterFinals).toHaveLength(4);

    // Win QF -> advances to Semi-Finals (2 ties)!
    c = completeCupMatch(c, makeStats({ homeScore: 3, awayScore: 1, userGoals: 2, userRating: 8.5 }));
    expect(c.cupMatch?.active).toBe(true);
    expect(c.cupMatch?.stageIndex).toBe(3);
    expect(c.cupMatch?.semiFinals).toHaveLength(2);

    // Win SF -> advances to FINAL with dedicated Cup Final milestone artwork!
    c = completeCupMatch(c, makeStats({ homeScore: 3, awayScore: 2, userGoals: 2, userRating: 8.6 }));
    expect(c.cupMatch?.active).toBe(true);
    expect(c.cupMatch?.stageIndex).toBe(4);
    expect(c.cupMatch?.finalMatch).not.toBeNull();
    expect(c.lastMatchReward?.tournamentMilestone?.kind).toBe('reached_final');
    expect(c.lastMatchReward?.tournamentMilestone?.artPath).toBe('./assets/cup-final.jpg');

    // Win FINAL -> lifts Arena Cup trophy with dedicated Cup Victory artwork!
    c = completeCupMatch(c, makeStats({ homeScore: 2, awayScore: 0, userGoals: 1, userRating: 8.8 }));
    expect(c.cupMatch?.active).toBe(false);
    expect(c.cupTrophies).toBe(1);
    expect(c.lastMatchReward?.tournamentMilestone?.kind).toBe('won_trophy');
    expect(c.lastMatchReward?.tournamentMilestone?.artPath).toBe('./assets/cup-win.jpg');
  });

  it('runs a 16-club Arena Champions League for Top 2 Division 1 clubs through R16 -> QF -> SF -> FINAL', () => {
    let c = createNewCareer('Yossi');
    c.clubId = 'olympus_elite';
    c.leagueId = 'div1';
    c.championsLeague = buildSeasonChampionsLeague(2, ['olympus_elite', 'imperial_fc'], 'olympus_elite');
    expect(c.championsLeague.userQualified).toBe(true);
    expect(c.championsLeague.roundOf16).toHaveLength(8);

    // Verify all 16 clubs in UCL R16 are unique
    const uclClubs = new Set<string>();
    for (const m of c.championsLeague.roundOf16) {
      uclClubs.add(m.homeClubId);
      uclClubs.add(m.awayClubId);
    }
    expect(uclClubs.size).toBe(16);

    // Simulate winning all 4 knockout rounds (R16 -> QF -> SF -> FINAL)
    c.championsLeague.active = true;
    c = completeChampionsLeagueMatch(c, makeStats({ homeScore: 3, awayScore: 1, userGoals: 2, userRating: 8.5 }));
    expect(c.championsLeague?.stageIndex).toBe(1);
    expect(c.championsLeague?.quarterFinals).toHaveLength(4);

    c.championsLeague!.active = true;
    c = completeChampionsLeagueMatch(c, makeStats({ homeScore: 2, awayScore: 1, userGoals: 1, userRating: 8.3 }));
    expect(c.championsLeague?.stageIndex).toBe(2);
    expect(c.championsLeague?.semiFinals).toHaveLength(2);

    c.championsLeague!.active = true;
    c = completeChampionsLeagueMatch(c, makeStats({ homeScore: 2, awayScore: 0, userGoals: 1, userRating: 8.6 }));
    expect(c.championsLeague?.stageIndex).toBe(3);
    expect(c.championsLeague?.finalMatch).not.toBeNull();
    expect(c.lastMatchReward?.tournamentMilestone?.kind).toBe('reached_final');
    expect(c.lastMatchReward?.tournamentMilestone?.artPath).toBe('./assets/ucl-final.jpg');

    c.championsLeague!.active = true;
    c = completeChampionsLeagueMatch(c, makeStats({ homeScore: 3, awayScore: 2, userGoals: 2, userRating: 9.1 }));
    expect(c.championsLeague?.finishedForUser).toBe(true);
    expect(c.championsLeague?.championClubId).toBe('olympus_elite');
    expect(c.championsLeagueTrophies).toBe(1);
    expect(c.lastMatchReward?.tournamentMilestone?.kind).toBe('won_trophy');
    expect(c.lastMatchReward?.tournamentMilestone?.artPath).toBe('./assets/ucl-win.jpg');
  });

  it('runs off-season National Team Championships: strictly blocks non-Div1 call-ups and awards World Cup trophy in Div 1', () => {
    // 1. Even a 180 OVR star in Division 2 is NEVER called up (strictly Div 1 only!)
    const blocked = buildOffSeasonInternationalTournament(1, 'div2', 180, 9.2, 25, '🇮🇱 Israel');
    expect(blocked.calledUp).toBe(false);
    expect(blocked.completed).toBe(true);
    expect(blocked.champion).not.toBeNull();

    // 2. Weak Div 1 player below OVR/form threshold is NOT called up
    const missed = buildOffSeasonInternationalTournament(2, 'div1', 70, 6.2, 3, '🇮🇱 Israel');
    expect(missed.calledUp).toBe(false);
    expect(missed.completed).toBe(true);

    // 3. Elite Div 1 player in Season 4 (World Cup year!) IS called up & can win the 6v6 World Cup!
    let c = createNewCareer('Yossi', { nationality: '🇮🇱 Israel' });
    c.leagueId = 'div1';
    c.internationalTournament = buildOffSeasonInternationalTournament(4, 'div1', 135, 8.4, 15, '🇮🇱 Israel');
    expect(c.internationalTournament.calledUp).toBe(true);
    expect(c.internationalTournament.isWorldCup).toBe(true);
    expect(c.internationalTournament.active).toBe(true);
    expect(c.internationalTournament.quarterFinals).toHaveLength(4);

    // Win QF -> SF -> FINAL with dedicated World Cup Final & Victory artwork!
    c = completeInternationalMatch(c, makeStats({ homeScore: 2, awayScore: 1, userGoals: 1, userRating: 8.4 }));
    expect(c.internationalTournament?.stageIndex).toBe(1);
    c = completeInternationalMatch(c, makeStats({ homeScore: 3, awayScore: 1, userGoals: 2, userRating: 8.9 }));
    expect(c.internationalTournament?.stageIndex).toBe(2);
    expect(c.lastMatchReward?.tournamentMilestone?.kind).toBe('reached_final');
    expect(c.lastMatchReward?.tournamentMilestone?.artPath).toBe('./assets/intl-final.jpg');
    c = completeInternationalMatch(c, makeStats({ homeScore: 2, awayScore: 0, userGoals: 1, userRating: 9.0 }));
    expect(c.internationalTournament?.completed).toBe(true);
    expect(c.internationalTournament?.userWonTrophy).toBe(true);
    expect(c.lastMatchReward?.tournamentMilestone?.kind).toBe('won_trophy');
    expect(c.lastMatchReward?.tournamentMilestone?.artPath).toBe('./assets/intl-win.jpg');
    expect(c.internationalCaps).toBe(3);
    expect(c.internationalGoals).toBe(4);
    expect(c.internationalTrophies).toBe(1);
    expect(c.worldCupTrophies).toBe(1);

    // Dismissing closes the modal cleanly for the new season
    c = dismissInternationalTournament(c);
    expect(c.internationalTournament).toBeNull();
  });

  it('grants explicit extra Coins, Followers, Training Points & Coach Trust when winning Man of the Match (MVP)', () => {
    const base = createNewCareer('Yossi');
    const noMvp = completeLeagueMatch(
      base,
      makeStats({
        homeScore: 2,
        awayScore: 1,
        userGoals: 1,
        userRating: 8.2,
        playerStats: [
          { id: 'u', name: 'Yossi', number: 9, ovr: 20, team: 'home', role: 'ST', isUser: true, goals: 1, assists: 0, shots: 3, passes: 4, tackles: 1, saves: 0, distanceM: 420, rating: 8.2 },
          { id: 'tm', name: 'Teammate', number: 8, ovr: 28, team: 'home', role: 'CM', isUser: false, goals: 1, assists: 1, shots: 2, passes: 8, tackles: 2, saves: 0, distanceM: 410, rating: 8.9 },
        ],
      }),
    );
    const withMvp = completeLeagueMatch(
      base,
      makeStats({
        homeScore: 2,
        awayScore: 1,
        userGoals: 1,
        userRating: 8.2,
        playerStats: [
          { id: 'u', name: 'Yossi', number: 9, ovr: 20, team: 'home', role: 'ST', isUser: true, goals: 1, assists: 0, shots: 3, passes: 4, tackles: 1, saves: 0, distanceM: 420, rating: 8.9 },
          { id: 'tm', name: 'Teammate', number: 8, ovr: 28, team: 'home', role: 'CM', isUser: false, goals: 1, assists: 1, shots: 2, passes: 8, tackles: 2, saves: 0, distanceM: 410, rating: 7.4 },
        ],
      }),
    );

    expect(noMvp.lastMatchReward?.mvpAward).toBeUndefined();
    expect(withMvp.lastMatchReward?.mvpAward?.won).toBe(true);
    expect(withMvp.lastMatchReward!.mvpAward!.coinsBonus).toBeGreaterThanOrEqual(75);
    expect(withMvp.lastMatchReward!.mvpAward!.followersBonus).toBeGreaterThanOrEqual(180);
    expect(withMvp.lastMatchReward!.mvpAward!.tpBonus).toBe(2);
    expect(withMvp.coins - noMvp.coins).toBe(withMvp.lastMatchReward!.mvpAward!.coinsBonus);
    expect(withMvp.trainingPoints - noMvp.trainingPoints).toBe(2);
    expect(withMvp.followers - noMvp.followers).toBe(withMvp.lastMatchReward!.mvpAward!.followersBonus);
  });

  it('computes exact Social Impact Summary & pays passive Business Dividends + Lifestyle Fans every league match', () => {
    let base = createNewCareer('Yossi');
    base.followers = 2500; // Unlocks Fast-Track Viral Scouting (>= 2000)
    const impact = getSocialImpactSummary(base);
    expect(impact.viralScoutUnlocked).toBe(true);
    expect(impact.wageMultiplier).toBeGreaterThan(1.5);
    expect(impact.matchMediaCoins).toBeGreaterThan(0);

    // Give coins to buy a Business investment & a Lifestyle item
    const investItem = SHOP_ITEMS.find((i) => i.category === 'investment')!;
    const tvItem = SHOP_ITEMS.find((i) => i.category === 'electronics')!;
    expect(investItem).toBeDefined();
    expect(tvItem).toBeDefined();

    let enriched = { ...base, coins: investItem.price + tvItem.price + 500 };
    enriched = buyOrEquipShopItem(enriched, investItem.id);
    enriched = buyOrEquipShopItem(enriched, tvItem.id);

    const perks = getLifestylePerks(enriched);
    expect(perks.businessDividendPerMatch).toBeGreaterThan(0);
    expect(perks.lifestyleFansPerMatch).toBeGreaterThan(0);

    // Completing a league match MUST pay the passive business dividend on top of normal earnings!
    const afterBase = completeLeagueMatch(base, makeStats({ homeScore: 1, awayScore: 0, userGoals: 1, userRating: 7.4 }));
    const enrichedSameFans = { ...enriched, followers: base.followers, socials: base.socials };
    const afterEnriched = completeLeagueMatch(
      enrichedSameFans,
      makeStats({ homeScore: 1, awayScore: 0, userGoals: 1, userRating: 7.4 }),
    );
    expect(afterEnriched.lastMatchReward!.coinsEarned - afterBase.lastMatchReward!.coinsEarned).toBe(
      perks.businessDividendPerMatch,
    );
    expect(
      afterEnriched.lastMatchReward!.followersDelta - afterBase.lastMatchReward!.followersDelta,
    ).toBe(perks.lifestyleFansPerMatch);
  });

  it('guides the rookie through upgrades, the shop and then the first interview', () => {
    let player = createNewCareer('Rookie');
    expect(nextTip(player, 'home')).toBeUndefined();
    player = completeLeagueMatch(player, makeStats());
    expect(nextTip(player, 'home')).toBe('upgrade');
    player.trainingPoints = 5;
    for (const key of ['pace', 'stamina', 'dribbling', 'finishing'] as const) {
      player = applyTrainingUpgrade(player, key);
      expect(nextTip(player, 'training')).toBe('upgrade');
      expect(nextTip(player, 'home')).toBe('upgrade');
    }
    expect(player.trainingPoints).toBe(1);
    player = applyTrainingUpgrade(player, 'recovery');
    expect(player.trainingPoints).toBe(0);
    expect(nextTip(player, 'training')).toBeUndefined();
    expect(nextTip(player, 'home')).toBe('matchday');
    player = completeLeagueMatch(player, makeStats());
    expect(nextTip(player, 'home')).toBe('shopping');
    expect(getCareerEntryTab(player)).toBe('shop');
    expect(nextTip(player, 'feed')).toBeUndefined();
    expect(getPendingFirstPressQuestion(player)).toBeUndefined();
    player = buyOrEquipShopItem(player, 'boot_neon_cyan');
    expect(nextTip(player, 'shop')).toBeUndefined();
    player = completeLeagueMatch(player, makeStats());
    expect(getCareerEntryTab(player)).toBe('feed');
    expect(nextTip(player, 'feed')).toBe('fans');
    const question = getPendingFirstPressQuestion(player)!;
    expect(question.body).toMatch(/Rookie.*\?/);
    const answered = replyToFeedPost(player, question.id, 'team');
    expect(getPendingFirstPressQuestion(answered)).toBeUndefined();
    expect(answered.followers - player.followers).toBe(30);
    expect(getCareerEntryTab(answered)).toBe('home');
    expect(replyToFeedPost(answered, question.id, 'score')).toBe(answered);
    expect(sponsorsAvailable(player)).toBe(false);
  });

  it('finishes coaching only when every remaining skill is capped or too expensive', () => {
    const rookie = completeLeagueMatch(createNewCareer('Rookie'), makeStats());
    rookie.trainingPoints = 3;
    for (const key of USER_ATTRIBUTE_KEYS) {
      rookie.attributes[key] = 7;
    }
    rookie.attributes.pace = 6;
    rookie.attributes.stamina = 5;
    expect(applyTrainingUpgrade(rookie, 'recovery')).toBe(rookie);
    expect(nextTip(rookie, 'training')).toBe('upgrade');
    const upgraded = applyTrainingUpgrade(rookie, 'pace');
    expect(upgraded.trainingPoints).toBe(1);
    expect(nextTip(upgraded, 'home')).toBe('matchday');
    expect(applyTrainingUpgrade(upgraded, 'stamina')).toBe(upgraded);
    expect(nextTip({ ...upgraded, trainingPoints: 8 }, 'training')).toBeUndefined();
  });


  it('requires a season finish or an outstanding Division 1 cup performance for sponsors', () => {
    const rookie = createNewCareer('Rookie');
    rookie.followers = 1000;
    const seasonEnd = playFullSeason(rookie, makeStats());
    expect(sponsorsAvailable(seasonEnd)).toBe(true);
    expect(signSponsorDeal(seasonEnd, 'sp_streetkick').activeSponsor).toBeTruthy();
    const cup = (opponentClubId: string, stats: Partial<MatchStats>) =>
      completeCupMatch({ ...rookie, cupMatch: {
        active: true, playedThisSeason: false, opponentClubId, roundName: 'Final', stageIndex: 4,
      } }, makeStats({ userAssists: 0, ...stats }));
    expect(sponsorsAvailable(cup('dockside_rovers', { userGoals: 2 }))).toBe(false);
    expect(sponsorsAvailable(cup('olympus_elite', { userGoals: 0 }))).toBe(false);
    expect(sponsorsAvailable(cup('olympus_elite', { homeScore: 1, awayScore: 2 }))).toBe(false);
    expect(sponsorsAvailable(cup('olympus_elite', { homeScore: 2, awayScore: 3, userGoals: 2 }))).toBe(true);
    const upset = cup('olympus_elite', { userGoals: 0, userAssists: 1 });
    expect(nextTip(upset, 'home')).toBe('sponsor');
    const signed = signSponsorDeal(upset, 'sp_streetkick');
    expect(signed.activeSponsor).toBeTruthy();
    expect(signed.academy.tips).toContain('sponsor');
  });

  it('signs Sponsor Endorsements, pays per-match/goal bonuses, resolves Manga Dilemmas, honors real Penalty Shootouts & computes Awards/Legacy', () => {
    let c = createNewCareer('Yossi');
    c.followers = 300;
    const coinsBefore = c.coins;
    expect(signSponsorDeal(c, 'sp_streetkick')).toBe(c);
    c.season = 2;
    c = signSponsorDeal(c, 'sp_streetkick');
    expect(c.activeSponsor?.brandId).toBe('sp_streetkick');
    expect(signSponsorDeal(c, 'sp_corner_grill')).toBe(c);
    expect(c.coins).toBe(coinsBefore + 180); // Signing bonus paid immediately!

    // Match triggers sponsor payout (45 per match + 2*20 per goal = +85) and decrements matchesRemaining
    c = completeLeagueMatch(c, makeStats({ homeScore: 2, awayScore: 0, userGoals: 2, userRating: 8.0 }));
    expect(c.activeSponsor?.matchesRemaining).toBe(9);
    expect(c.activeSponsor?.totalEarned).toBe(180 + 45 + 40);

    // Off-pitch Manga Dilemma resolves & clears activeDilemmaId
    c.activeDilemmaId = 'dil_midnight_party';
    const tpBefore = c.trainingPoints;
    c = resolveMangaDilemma(c, 'train');
    expect(c.activeDilemmaId).toBeNull();
    expect(c.trainingPoints).toBe(tpBefore + 2);

    // Real Penalty Shootout result decides drawn Cup knockout match!
    for (let i = 0; i < 4; i++) {
      c = completeLeagueMatch(c, makeStats({ homeScore: 1, awayScore: 1, userGoals: 0, userRating: 6.5 }));
    }
    expect(c.cupMatch?.active).toBe(true);
    const cupWonPens = completeCupMatch(
      c,
      makeStats({
        homeScore: 1,
        awayScore: 1,
        userGoals: 0,
        userRating: 5.5, // Would have lost under fallback, MUST advance via real shootout!
        penaltyShootout: { homePens: 4, awayPens: 3, userWon: true },
      }),
    );
    expect(cupWonPens.cupMatch?.active).toBe(true);
    expect(cupWonPens.cupMatch?.stageIndex).toBe(1);

    const cupLostPens = completeCupMatch(
      c,
      makeStats({
        homeScore: 1,
        awayScore: 1,
        userGoals: 1,
        userRating: 8.5, // Would have won under fallback, MUST be eliminated via real shootout!
        penaltyShootout: { homePens: 3, awayPens: 4, userWon: false },
      }),
    );
    expect(cupLostPens.cupMatch?.active).toBe(false);

    // Legacy & Retirement summary
    c.ballonDorAwards = 2;
    c.worldCupTrophies = 1;
    c.championsLeagueTrophies = 2;
    const legacy = computeLegacySummary(c);
    expect(['S+', 'S', 'A+', 'A', 'B+']).toContain(legacy.grade);
    const retired = retireCareer(c);
    expect(retired.retired).toBe(true);
  });
});


describe('Career coach missions', () => {
  it('has at least a thousand distinct objectives with difficulty tiers', () => {
    expect(COACH_MISSIONS.length).toBeGreaterThanOrEqual(1000);
    const signatures = new Set(COACH_MISSIONS.map(mission => coachGoalInstructions(mission)));
    expect(signatures.size).toBe(COACH_MISSIONS.length);
    for (let tier = 0; tier <= 5; tier++) {
      expect(COACH_MISSIONS.some(mission => mission.tier === tier)).toBe(true);
    }
  });

  it('starts with two passes, retries once and replaces a twice-missed mission', () => {
    const career = createNewCareer('Orbit');
    const assignment = getCoachGoal(career);
    expect(assignment.targets).toMatchObject([{ metric: 'userPassesCompleted', amount: 2 }]);
    const failed = makeStats({ userPassesCompleted: 1, userTacklesWon: 0 });
    const afterFirstMiss = completeLeagueMatch(career, failed);
    expect(afterFirstMiss.lastMatchReward?.coachGoalMet).toBe(false);
    expect(getCoachGoal(afterFirstMiss).id).toBe(assignment.id);
    const afterSecondMiss = completeLeagueMatch(afterFirstMiss, failed);
    expect(afterSecondMiss.lastMatchReward?.coachGoalMet).toBe(false);
    const replacement = getCoachGoal(afterSecondMiss);
    expect(replacement.targets).toMatchObject([{ metric: 'userTacklesWon', amount: 1 }]);
    const afterSuccess = completeLeagueMatch(afterSecondMiss, makeStats({ userPassesCompleted: 0, userTacklesWon: 1 }));
    expect(afterSuccess.lastMatchReward?.coachGoalMet).toBe(true);
    expect(getCoachGoal(afterSuccess).id).not.toBe(replacement.id);
  });

  it('requires every target for a combined mission and only one alternative for a choice', () => {
    const career = createNewCareer('Orbit');
    const found = COACH_MISSIONS.find(mission => mission.rule === 'all' && mission.targets.length === 2)!;
    const [first, second] = found.targets;
    const result = { ...makeStats(), [first.metric]: first.amount, [second.metric]: 0 };
    expect(coachGoalReached(found, result)).toBe(false);
    expect(coachGoalReached({ ...found, rule: 'any' }, result)).toBe(true);
    expect(coachGoalReached(found, { ...result, [second.metric]: second.amount })).toBe(true);
    expect(getCoachGoal({ ...career, season: 12, coachMissionProgress: { mastery: 30, recent: [] } }).tier).toBe(5);
  });
});
