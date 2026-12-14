import { ARENA_THEMES } from '../engine/arenaTheme';
import { USER_ATTRIBUTE_KEYS } from '../engine/attributes';
import { MAX_REPLAY_FRAMES, REPLAY_FRAME_SIZE, REPLAY_PLAYERS } from '../engine/replayArchive';
import { CAREER_SAVE_VERSION, migrateCareerSave } from './careerEngine';
import { CLUBS, LEAGUE_ORDER } from './clubs';
import type { CareerState } from './types';
import { REPLAY_ALBUM_LIMIT } from './replayAlbum';

const CODE_PREFIX = 'OR6V6-1.';
const MAX_SAVE_BYTES = 2 * 1024 * 1024;
const MAX_CODE_LENGTH = Math.ceil(MAX_SAVE_BYTES * 4 / 3) + 4096;

type Validator = (value: unknown) => boolean;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const text: Validator = value => typeof value === 'string';
const number: Validator = value => typeof value === 'number' && Number.isFinite(value);
const flag: Validator = value => typeof value === 'boolean';
const range = (min: number, max: number): Validator => value =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
// Existing long careers can have earned balances above Number.MAX_SAFE_INTEGER.
const count: Validator = value => typeof value === 'number' && Number.isInteger(value) && value >= 0;

const optional = (check: Validator): Validator => value => value == null || check(value);
const list = (check: Validator, length?: number): Validator => value =>
  Array.isArray(value) && (length === undefined || value.length === length) && value.every(check);
const oneOf = (values: readonly string[]): Validator => value => typeof value === 'string' && values.includes(value);
const shape = (fields: Record<string, Validator>): Validator => value =>
  isRecord(value) && Object.entries(fields).every(([key, check]) => check(value[key]));

const leagueId = oneOf(LEAGUE_ORDER);
const squadRole = oneOf(['starter', 'sub']);
const clubId: Validator = value => typeof value === 'string' && Object.hasOwn(CLUBS, value);
const fixture = shape({ homeClubId: clubId, awayClubId: clubId, played: flag,
  homeScore: optional(count), awayScore: optional(count) });
const league = shape({
  id: leagueId, name: text, shortName: text, rank: range(1, 4), clubIds: list(clubId, 7),
  standings: list(shape({ clubId, played: count, won: count, drawn: count, lost: count,
    gf: count, ga: count, points: count }), 7),
  schedule: list(shape({ round: range(1, 14), byeClubId: clubId, matches: list(fixture, 3) }), 14),
  topScorers: list(shape({ playerId: text, name: text, clubId, goals: count, isUser: optional(flag) })),
});
const profile = shape({
  name: text, age: range(16, Number.MAX_SAFE_INTEGER), nationality: text, number: range(1, 99),
  hairStyle: oneOf(['spiky', 'swept', 'band', 'buzz', 'floppy']),
  skinTone: text, hairColor: text, bootColor: text,
});
const feedPost = shape({
  id: text, author: text, handle: text, body: text, matchTag: text, createdAtRound: count, season: count,
  role: oneOf(['club', 'teammate', 'fan', 'scout', 'media']),
  replyOptions: optional(list(shape({ id: text, text, followerBonus: count }))),
  selectedReply: optional(text),
});
const bracketMatch = shape({
  id: text, homeClubId: text, awayClubId: text, winnerClubId: optional(text),
  homeScore: optional(count), awayScore: optional(count), isUserMatch: optional(flag),
});
const cup = shape({
  active: flag, playedThisSeason: flag, opponentClubId: clubId, roundName: text,
  stageIndex: optional(range(0, 4)), r1Byes: optional(list(clubId)),
  round1: optional(list(bracketMatch)), roundOf16: optional(list(bracketMatch)),
  quarterFinals: optional(list(bracketMatch)), semiFinals: optional(list(bracketMatch)),
  finalMatch: optional(bracketMatch), championClubId: optional(clubId),
});
const championsLeague = shape({
  userQualified: flag, active: flag, finishedForUser: flag, opponentClubId: text, roundName: text,
  stageIndex: range(0, 3), nextTriggerAppearances: count,
  roundOf16: list(bracketMatch), quarterFinals: list(bracketMatch), semiFinals: list(bracketMatch),
  finalMatch: optional(bracketMatch), championClubId: optional(text),
});
const nationalTeam = shape({ id: text, name: text, short: text, flag: text, primaryColor: text });
const internationalMatch = shape({
  id: text, home: nationalTeam, away: nationalTeam, homeScore: optional(count),
  awayScore: optional(count), winnerId: optional(text), isUserMatch: optional(flag),
});
const international = shape({
  season: count, title: text, shortTitle: text, icon: text, isWorldCup: flag,
  calledUp: flag, callUpReason: text, userTeam: nationalTeam, active: flag, completed: flag,
  stageIndex: range(0, 2), roundName: text, opponent: optional(nationalTeam),
  quarterFinals: list(internationalMatch), semiFinals: list(internationalMatch),
  finalMatch: optional(internationalMatch), champion: optional(nationalTeam),
  userWonTrophy: optional(flag), userGoalsInTournament: optional(count),
});
const transfer = shape({ id: text, clubId, leagueId, roleTitle: text, squadRole, wage: count,
  fameWageBonus: optional(count),
  style: oneOf(['direct_wall', 'short_pass']), reason: text, isStayOption: optional(flag) });
const leagueMovement = shape({ clubId, fromLeague: leagueId, toLeague: leagueId });
const seasonSummary = shape({
  season: count, promotions: list(leagueMovement), relegations: list(leagueMovement),
  userClubFinalPos: count, userClubPromoted: flag, userClubRelegated: flag, userWonTopLeague: flag,
  awards: optional(shape({ wonGoldenBoot: flag, wonPlayerOfSeason: flag, wonBallonDor: flag,
    goldenBootGoals: count, awardsCoinsBonus: count, awardsFollowersBonus: count, awardsTpBonus: count })),
});
const lastMatchReward = shape({
  round: count, opponentName: text, homeScore: count, awayScore: count, result: oneOf(['W', 'D', 'L']),
  rating: number, coinsEarned: count, tpEarned: count, followersDelta: count, scoutUpdate: optional(text),
  coachGoalMet: optional(flag), coachTrustDelta: optional(number),
  mvpAward: optional(shape({ won: flag, rating: number, coinsBonus: count,
    followersBonus: count, tpBonus: count, coachTrustBonus: count })),
  tournamentMilestone: optional(shape({
    tournament: oneOf(['cup', 'ucl', 'intl']), kind: oneOf(['reached_final', 'won_trophy']),
    title: text, subtitle: text, stamp: text,
    artPath: value => typeof value === 'string' && /^\.\/assets\/[a-z0-9_-]+\.jpg$/.test(value),
  })),
  isTrial: optional(flag), isCup: optional(flag), isChampionsLeague: optional(flag), isInternational: optional(flag),
});
const replayClub = shape({
  name: text, short: text, primary: text, stripe: text, shorts: text, socks: text, gkColor: text,
  leagueId: optional(leagueId), venueName: optional(text), venueSeed: optional(count),
  arenaTheme: optional(oneOf(ARENA_THEMES)),
});
const replayPlayer = shape({
  name: text, number: count, skinTone: text, hairStyle: oneOf(['spiky', 'swept', 'band', 'buzz', 'floppy']),
  hairColor: text, bootColor: text, isUser: flag, isRival: optional(flag),
});
const replayFrames: Validator = value =>
  Array.isArray(value) && value.length >= 2 && value.length <= MAX_REPLAY_FRAMES &&
  value.every((frame, index) =>
    Array.isArray(frame) && frame.length === REPLAY_FRAME_SIZE &&
    frame.every(range(-2_000_000, 2_000_000)) &&
    (index === 0 ? frame[0] === 0 : frame[0] > value[index - 1][0] && frame[0] <= 6_000) &&
    frame[6] > 0 && frame[6] <= 400,
  );
const replayClip = shape({
  id: text, season: count, competition: oneOf(['league', 'cup', 'champions', 'international']), winner: flag,
  kind: oneOf(['goal', 'team_goal', 'bicycle', 'header']), half: range(1, 2), score: list(count, 2), scorer: text,
  homeClub: optional(replayClub), awayClub: optional(replayClub), players: list(replayPlayer, REPLAY_PLAYERS), frames: replayFrames,
});

const careerPayload = shape({
  saveVersion: value => value === CAREER_SAVE_VERSION,
  trialCompleted: flag, trialSummary: optional(text), lastClosedRoundKey: optional(text),
  season: range(1, Number.MAX_SAFE_INTEGER), currentRound: range(1, 15), clubId, leagueId,
  wage: count, roleTitle: text, squadRole, coachTrust: number,
  coins: count, trainingPoints: count, followers: count,
  socials: optional(shape({ instaPitch: count, kickTok: count, chirpX: count, pitchTube: count })),
  profile, attributes: shape(Object.fromEntries(USER_ATTRIBUTE_KEYS.map(key => [key, range(1, 20)]))),
  ownedItemIds: list(text), activeHomeId: optional(text), activeRideId: optional(text),
  academy: optional(shape({ learned: list(text), medals: list(text), tips: list(text), giftPending: flag })),
  clubHistory: list(shape({ season: count, clubId, leagueId, goals: count, avgRating: number })),
  seasonStats: shape({ appearances: count, goals: count, assists: count, ratingSum: number,
    bestRating: optional(number), mvpAwards: optional(count), hatTricks: optional(count),
    wallPlays: count, tacklesWon: count, passesCompleted: count }),
  leagues: shape(Object.fromEntries(LEAGUE_ORDER.map(id => [id, league]))),
  scoutInterest: shape({ active: flag, scoutClubId: optional(clubId), scoutLeagueId: optional(leagueId), note: text }),
  feed: list(feedPost), pendingTransfers: optional(list(transfer)), lastSeasonSummary: optional(seasonSummary),
  lastMatchReward: optional(lastMatchReward), cupMatch: optional(cup), championsLeague: optional(championsLeague),
  internationalTournament: optional(international),
  activeSponsor: optional(shape({ brandId: text, matchesRemaining: count, totalEarned: count })),
  activeDilemmaId: optional(text), retired: optional(flag), sponsorBreakthrough: optional(flag),
  rivalry: optional(shape({
    clubId: optional(clubId), clubSeason: optional(count), meetings: count, wins: count, draws: count, losses: count,
    last: shape({
      season: count, competition: oneOf(['league', 'cup', 'champions', 'international']),
      opponent: text, home: count, away: count,
    }),
  })),
  replays: optional(value => Array.isArray(value) && value.length <= REPLAY_ALBUM_LIMIT && value.every(replayClip)),
  poorFormStreak: optional(count), benchedNextMatch: optional(flag),
  coachMissionProgress: optional(shape({
    mastery: range(0, 30), retryId: optional(text),
    recent: value => Array.isArray(value) && value.length <= 16 && value.every(text),
  })),
  ...Object.fromEntries(['cupTrophies', 'championsLeagueTrophies', 'internationalTrophies', 'worldCupTrophies',
    'internationalCaps', 'internationalGoals', 'leagueTitles', 'goldenBootAwards', 'poyAwards', 'ballonDorAwards',
    'careerTotalGoals', 'careerTotalAssists', 'careerTotalMatches', 'careerTotalMvps'].map(key => [key, optional(count)])),
});

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

async function readCompressedSave(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let text = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return text + decoder.decode();
      size += value.byteLength;
      if (size > MAX_SAVE_BYTES) throw new Error('Save too large');
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

/** Encodes the career between fixtures. Browser settings and active matches have separate storage. */
export async function encodeCareerSave(career: CareerState): Promise<string> {
  const source = new Blob([JSON.stringify(career)]);
  if (source.size > MAX_SAVE_BYTES) throw new Error('This career is too large for a save code.');

  const compress = typeof CompressionStream === 'function';
  const data = compress ? source.stream().pipeThrough(new CompressionStream('gzip')) : source.stream();
  const bytes = new Uint8Array(await new Response(data).arrayBuffer());
  return `${CODE_PREFIX}${compress ? 'g' : 'j'}.${toBase64Url(bytes)}`;
}

export async function decodeCareerSave(input: string): Promise<CareerState> {
  const code = input.replace(/\s/g, '');
  if (!code.startsWith(CODE_PREFIX) && code.startsWith('OR6V6-')) {
    throw new Error('This save code uses a different version. Update the game and try again.');
  }
  const format = code.slice(CODE_PREFIX.length, CODE_PREFIX.length + 2);
  const payload = code.slice(CODE_PREFIX.length + 2);
  if (!code.startsWith(CODE_PREFIX) || code.length > MAX_CODE_LENGTH ||
      (format !== 'g.' && format !== 'j.') || !/^[A-Za-z0-9_-]+$/.test(payload)) {
    throw new Error('That code is invalid. Copy the entire save code and try again.');
  }
  if (format === 'g.' && typeof DecompressionStream !== 'function') {
    throw new Error('Open the game in an updated browser to load this save code.');
  }

  let parsed: unknown;
  try {
    const bytes = Uint8Array.from(atob(payload.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0));
    if (bytes.length > MAX_SAVE_BYTES) throw new Error('Save too large');
    const json = format === 'g.'
      ? await readCompressedSave(bytes)
      : new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    parsed = JSON.parse(json);
  } catch {
    throw new Error('The save code is incomplete or damaged. Copy it again from the original device.');
  }
  if (isRecord(parsed) && typeof parsed.saveVersion === 'number' && parsed.saveVersion !== CAREER_SAVE_VERSION) {
    throw new Error('This career was saved by a different version of the game.');
  }
  if (!careerPayload(parsed)) throw new Error('This code does not contain a complete career.');

  const career = parsed as CareerState;
  if (!career.leagues[career.leagueId].clubIds.includes(career.clubId) ||
      (career.pendingTransfers && (!career.pendingTransfers.length || !career.lastSeasonSummary))) {
    throw new Error('This code does not contain a complete career.');
  }
  return migrateCareerSave(career);
}
