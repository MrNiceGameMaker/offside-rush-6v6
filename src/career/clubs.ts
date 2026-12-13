import { distributeTeamBudget } from '../engine/attributes';
import { FORMATION_6V6 } from '../engine/constants';
import { OpponentTier, PlayerAttributes } from '../engine/types';
import { ClubInfo, ClubKit, ClubStyle, LeagueId, ShopItem } from './types';
import { LIFESTYLE_SHOP_ITEMS } from './lifestyleShop';
import { TRICK_BOOTS, TRICK_BOOTS_ID } from '../engine/constants';
import { CHAMPIONS_LEAGUE_CLUBS, nationalTeamToClubInfo, POWERHOUSE_NATIONS, resolveNationalTeam } from './tournaments';

function budgetToTier(teamBudget: number): OpponentTier {
  const avg = teamBudget / 6;
  if (avg < 48) return 1;
  if (avg < 85) return 2;
  if (avg < 125) return 3;
  if (avg < 162) return 4;
  return 5;
}

function makeClub(
  id: string,
  name: string,
  short: string,
  leagueId: LeagueId,
  teamBudget: number,
  style: ClubStyle,
  kit: ClubKit,
  baseWage: number,
  coachGoal: string,
  rosterSeed: number,
): ClubInfo {
  return {
    id,
    name,
    short,
    leagueId,
    teamBudget,
    tier: budgetToTier(teamBudget),
    style,
    styleLabel: style === 'short_pass' ? 'Short Pass' : 'Direct Wall',
    kit,
    baseWage,
    coachGoal,
    rosterSeed,
  };
}

export const LEAGUE_ORDER: LeagueId[] = ['div4', 'div3', 'div2', 'div1'];

export const LEAGUE_NAMES: Record<LeagueId, { name: string; shortName: string; rank: number }> = {
  div4: { name: 'Division 4', shortName: 'DIV 4', rank: 4 },
  div3: { name: 'Division 3', shortName: 'DIV 3', rank: 3 },
  div2: { name: 'Division 2', shortName: 'DIV 2', rank: 2 },
  div1: { name: 'Division 1', shortName: 'DIV 1', rank: 1 },
};

export function getHigherLeague(id: LeagueId): LeagueId | null {
  const idx = LEAGUE_ORDER.indexOf(id);
  return idx >= 0 && idx < LEAGUE_ORDER.length - 1 ? LEAGUE_ORDER[idx + 1] : null;
}

export function getLowerLeague(id: LeagueId): LeagueId | null {
  const idx = LEAGUE_ORDER.indexOf(id);
  return idx > 0 ? LEAGUE_ORDER[idx - 1] : null;
}

export const STARTING_CLUB_ID = 'harbor_fc';

export const CLUBS: Record<string, ClubInfo> = {
  // ───────── DIVISION 4 (Avg OVR 26–64 · Budget 155–385 · Harbor FC starts as the weakest!) ─────────
  harbor_fc: makeClub(
    'harbor_fc', 'Harbor FC', 'HRB', 'div4', 155, 'short_pass',
    { primary: '#2563eb', stripe: '#60a5fa', shorts: '#0f172a', socks: '#2563eb', gkColor: '#f59e0b' },
    45, 'Complete 3 passes or score on a clean run', 103,
  ),
  dockside_rovers: makeClub(
    'dockside_rovers', 'Dockside Rovers', 'DKR', 'div4', 180, 'direct_wall',
    { primary: '#ea580c', stripe: '#fb923c', shorts: '#1e293b', socks: '#ea580c', gkColor: '#a855f7' },
    48, 'Use the boards and press early', 101,
  ),
  milltown_fc: makeClub(
    'milltown_fc', 'Milltown FC', 'MLT', 'div4', 215, 'direct_wall',
    { primary: '#db2777', stripe: '#f472b6', shorts: '#f8fafc', socks: '#db2777', gkColor: '#14b8a6' },
    52, 'Break behind defenders with fast runs', 102,
  ),
  brickyard_utd: makeClub(
    'brickyard_utd', 'Brickyard Utd', 'BRK', 'div4', 255, 'direct_wall',
    { primary: '#b45309', stripe: '#f59e0b', shorts: '#1c1917', socks: '#b45309', gkColor: '#38bdf8' },
    56, 'Win a tackle and launch a quick counter', 104,
  ),
  canal_athletic: makeClub(
    'canal_athletic', 'Canal Athletic', 'CNL', 'div4', 300, 'short_pass',
    { primary: '#0d9488', stripe: '#2dd4bf', shorts: '#0f172a', socks: '#0d9488', gkColor: '#f43f5e' },
    62, 'Link 1-touch passes in the final third', 105,
  ),
  westgate_sc: makeClub(
    'westgate_sc', 'Westgate SC', 'WGT', 'div4', 345, 'short_pass',
    { primary: '#4f46e5', stripe: '#818cf8', shorts: '#f8fafc', socks: '#4f46e5', gkColor: '#eab308' },
    66, 'Create a goal or assist from open space', 106,
  ),
  ironworks_6: makeClub(
    'ironworks_6', 'Ironworks Six', 'IRN', 'div4', 385, 'direct_wall',
    { primary: '#475569', stripe: '#94a3b8', shorts: '#0f172a', socks: '#334155', gkColor: '#22c55e' },
    70, 'Hold your nerve and punish turnovers', 107,
  ),

  // ───────── DIVISION 3 (Avg OVR 53–104 · Budget 320–625 · ~15 OVR overlap with Div 4) ─────────
  metro_united: makeClub(
    'metro_united', 'Metro United', 'MTU', 'div3', 320, 'short_pass',
    { primary: '#dc2626', stripe: '#ef4444', shorts: '#f8fafc', socks: '#dc2626', gkColor: '#0ea5e9' },
    85, 'Keep tempo high with quick combinations', 201,
  ),
  northstar_fc: makeClub(
    'northstar_fc', 'Northstar FC', 'NST', 'div3', 370, 'short_pass',
    { primary: '#0284c7', stripe: '#38bdf8', shorts: '#0f172a', socks: '#0284c7', gkColor: '#f97316' },
    90, 'Find space between the lines and finish', 202,
  ),
  redline_indoor: makeClub(
    'redline_indoor', 'Redline Indoor', 'RDL', 'div3', 420, 'direct_wall',
    { primary: '#991b1b', stripe: '#f87171', shorts: '#18181b', socks: '#991b1b', gkColor: '#eab308' },
    94, 'Attack fast off wall rebounds', 203,
  ),
  emerald_city: makeClub(
    'emerald_city', 'Emerald City', 'EMC', 'div3', 470, 'short_pass',
    { primary: '#15803d', stripe: '#4ade80', shorts: '#f8fafc', socks: '#15803d', gkColor: '#a855f7' },
    98, 'Stay composed under heavy press', 204,
  ),
  apex_athletic: makeClub(
    'apex_athletic', 'Apex Athletic', 'APX', 'div3', 520, 'short_pass',
    { primary: '#7c3aed', stripe: '#a78bfa', shorts: '#0f172a', socks: '#7c3aed', gkColor: '#eab308' },
    106, 'Dominate possession and finish clinically', 205,
  ),
  valkyrie_sc: makeClub(
    'valkyrie_sc', 'Valkyrie SC', 'VLK', 'div3', 575, 'direct_wall',
    { primary: '#be123c', stripe: '#fb7185', shorts: '#0f172a', socks: '#be123c', gkColor: '#38bdf8' },
    112, 'Lead the high press and score in transition', 206,
  ),
  crown_city: makeClub(
    'crown_city', 'Crown City', 'CRW', 'div3', 625, 'short_pass',
    { primary: '#0369a1', stripe: '#7dd3fc', shorts: '#f8fafc', socks: '#0369a1', gkColor: '#f43f5e' },
    120, 'Deliver a 7.5+ performance against title rivals', 207,
  ),

  // ───────── DIVISION 2 (Avg OVR 93–149 · Budget 555–895 · ~15 OVR overlap with Div 3) ─────────
  cobalt_rovers: makeClub(
    'cobalt_rovers', 'Cobalt Rovers', 'CBL', 'div2', 555, 'short_pass',
    { primary: '#1d4ed8', stripe: '#93c5fd', shorts: '#f8fafc', socks: '#1d4ed8', gkColor: '#f59e0b' },
    135, 'Split the high press with sharp wall passes', 301,
  ),
  foundry_sc: makeClub(
    'foundry_sc', 'Foundry SC', 'FND', 'div2', 615, 'direct_wall',
    { primary: '#c2410c', stripe: '#fdba74', shorts: '#18181b', socks: '#c2410c', gkColor: '#22d3ee' },
    142, 'Punish high lines with through-balls', 302,
  ),
  solaris_fc: makeClub(
    'solaris_fc', 'Solaris FC', 'SOL', 'div2', 675, 'short_pass',
    { primary: '#ca8a04', stripe: '#fde047', shorts: '#0f172a', socks: '#ca8a04', gkColor: '#6366f1' },
    150, 'Control tempo and finish 1v1 chances', 303,
  ),
  silver_arrows: makeClub(
    'silver_arrows', 'Silver Arrows', 'SLV', 'div2', 730, 'direct_wall',
    { primary: '#64748b', stripe: '#e2e8f0', shorts: '#0f172a', socks: '#475569', gkColor: '#f43f5e' },
    160, 'Outpace defenders in transition', 304,
  ),
  obsidian_6: makeClub(
    'obsidian_6', 'Obsidian Six', 'OBS', 'div2', 790, 'short_pass',
    { primary: '#1e1b4b', stripe: '#818cf8', shorts: '#020617', socks: '#312e81', gkColor: '#4ade80' },
    170, 'Beat tight marking with feints and 1-touch play', 305,
  ),
  dynamo_metro: makeClub(
    'dynamo_metro', 'Dynamo Metro', 'DYN', 'div2', 845, 'direct_wall',
    { primary: '#0f766e', stripe: '#5eead4', shorts: '#f8fafc', socks: '#0f766e', gkColor: '#fb923c' },
    180, 'Dominate both ends of the rink', 306,
  ),
  phoenix_indoor: makeClub(
    'phoenix_indoor', 'Phoenix Indoor', 'PHX', 'div2', 895, 'short_pass',
    { primary: '#b91c1c', stripe: '#fbbf24', shorts: '#0f172a', socks: '#b91c1c', gkColor: '#38bdf8' },
    190, 'Lead the promotion charge with goals and assists', 307,
  ),

  // ───────── DIVISION 1 (Avg OVR 138–189 · Budget 825–1135 · ~15 OVR overlap with Div 2) ─────────
  titan_athletic: makeClub(
    'titan_athletic', 'Titan Athletic', 'TTN', 'div1', 825, 'direct_wall',
    { primary: '#334155', stripe: '#38bdf8', shorts: '#0f172a', socks: '#1e293b', gkColor: '#facc15' },
    210, 'Survive the top flight with ruthless counters', 401,
  ),
  aurora_united: makeClub(
    'aurora_united', 'Aurora United', 'AUR', 'div1', 885, 'short_pass',
    { primary: '#0891b2', stripe: '#a5f3fc', shorts: '#0f172a', socks: '#0891b2', gkColor: '#f472b6' },
    225, 'Play fearless one-touch football under press', 402,
  ),
  crimson_kings: makeClub(
    'crimson_kings', 'Crimson Kings', 'KNG', 'div1', 940, 'direct_wall',
    { primary: '#881337', stripe: '#fda4af', shorts: '#18181b', socks: '#881337', gkColor: '#facc15' },
    240, 'Break elite keepers with fake shots and corners', 403,
  ),
  nova_galacticos: makeClub(
    'nova_galacticos', 'Nova Galacticos', 'NVA', 'div1', 995, 'short_pass',
    { primary: '#4338ca', stripe: '#c7d2fe', shorts: '#f8fafc', socks: '#4338ca', gkColor: '#22c55e' },
    260, 'Outplay world-class midfields and finish clinically', 404,
  ),
  zenith_indoor: makeClub(
    'zenith_indoor', 'Zenith Indoor', 'ZNT', 'div1', 1045, 'short_pass',
    { primary: '#065f46', stripe: '#6ee7b7', shorts: '#0f172a', socks: '#065f46', gkColor: '#f59e0b' },
    280, 'Deliver match-winning moments against giants', 405,
  ),
  imperial_fc: makeClub(
    'imperial_fc', 'Imperial FC', 'IMP', 'div1', 1090, 'direct_wall',
    { primary: '#581c87', stripe: '#e9d5ff', shorts: '#f8fafc', socks: '#581c87', gkColor: '#38bdf8' },
    300, 'Rule the arena with relentless pace and skill', 406,
  ),
  olympus_elite: makeClub(
    'olympus_elite', 'Olympus Elite', 'OLY', 'div1', 1135, 'short_pass',
    { primary: '#0f172a', stripe: '#facc15', shorts: '#0f172a', socks: '#facc15', gkColor: '#ef4444' },
    330, 'Claim the Division 1 indoor championship', 407,
  ),
};

export const INITIAL_LEAGUE_CLUBS: Record<LeagueId, string[]> = {
  div4: ['dockside_rovers', 'milltown_fc', 'harbor_fc', 'brickyard_utd', 'canal_athletic', 'westgate_sc', 'ironworks_6'],
  div3: ['metro_united', 'northstar_fc', 'redline_indoor', 'emerald_city', 'apex_athletic', 'valkyrie_sc', 'crown_city'],
  div2: ['cobalt_rovers', 'foundry_sc', 'solaris_fc', 'silver_arrows', 'obsidian_6', 'dynamo_metro', 'phoenix_indoor'],
  div1: ['titan_athletic', 'aurora_united', 'crimson_kings', 'nova_galacticos', 'zenith_indoor', 'imperial_fc', 'olympus_elite'],
};

export function getClub(clubId: string): ClubInfo {
  if (CLUBS[clubId]) return CLUBS[clubId];
  if (CHAMPIONS_LEAGUE_CLUBS[clubId]) return CHAMPIONS_LEAGUE_CLUBS[clubId];
  if (clubId.startsWith('nat_')) {
    const known = POWERHOUSE_NATIONS.find((n) => n.id === clubId);
    if (known) return nationalTeamToClubInfo(known);
    return nationalTeamToClubInfo(resolveNationalTeam(clubId.replace(/^nat_/, '')));
  }
  return CLUBS.harbor_fc;
}

const SQUAD_ROLES = FORMATION_6V6.map((s) => s.role);

const PLAYER_FIRST_INITIALS = ['L.', 'M.', 'D.', 'A.', 'K.', 'R.', 'N.', 'S.', 'T.', 'J.', 'E.', 'P.', 'C.', 'V.', 'F.', 'H.', 'I.', 'O.', 'B.', 'G.'];
const PLAYER_SURNAMES = [
  'Silva', 'Kovacs', 'Varga', 'Mendez', 'Takeda', 'Moreau', 'Costa', 'Novak',
  'Sato', 'Bauer', 'Ramos', 'Lind', 'Bello', 'Okafor', 'Rossi', 'Keller',
  'Diallo', 'Nunez', 'Kato', 'Sorensen', 'Moura', 'Babic', 'Alvarez', 'Bianchi',
  'Camara', 'Delgado', 'Eriksen', 'Ferreira', 'Gomez', 'Hansen', 'Ibrahim', 'Jansen',
  'Kowalski', 'Lopez', 'Martins', 'Nakamura', 'Oliveira', 'Petrov', 'Quintero', 'Reyes',
  'Santos', 'Torres', 'Ueda', 'Valdez', 'Wagner', 'Xavi', 'Yilmaz', 'Zoric',
  'Aoki', 'Bruno', 'Castro', 'Diaz', 'Esposito', 'Fontana', 'Garcia', 'Haddad',
  'Ito', 'Jovic', 'Klein', 'Levy', 'Mendes', 'Ndiaye', 'Ortega', 'Pereira',
];

/** Generates 6 unique deterministic player names for any club (consistent across Squad, Match & Stats!) */
export function getClubRosterNames(clubId: string): string[] {
  const club = getClub(clubId);
  const used = new Set<string>();
  const names: string[] = [];
  for (let i = 0; i < 6; i++) {
    let step = 0;
    let candidate = '';
    do {
      const sIdx = (club.rosterSeed * 13 + i * 7 + step * 5) % PLAYER_SURNAMES.length;
      const fIdx = (club.rosterSeed * 7 + i * 11 + step * 3) % PLAYER_FIRST_INITIALS.length;
      candidate = `${PLAYER_FIRST_INITIALS[fIdx]} ${PLAYER_SURNAMES[sIdx]}`;
      step++;
    } while (used.has(candidate) && step < 40);
    used.add(candidate);
    names.push(candidate);
  }
  return names;
}

/** Generates the 6-player Manager-style attribute roster for any club from its `teamBudget`. */
export function getClubRosterAttributes(clubId: string): PlayerAttributes[] {
  const club = getClub(clubId);
  return distributeTeamBudget(club.teamBudget, SQUAD_ROLES, club.rosterSeed);
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

/** Perceptual weighted RGB distance (redmean) in [0..765] */
export function colorDistance(hexA: string, hexB: string): number {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const rMean = (r1 + r2) * 0.5;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt((2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db);
}

const HIGH_CONTRAST_AWAY_KITS: ClubKit[] = [
  { primary: '#f8fafc', stripe: '#cbd5e1', shorts: '#0f172a', socks: '#f8fafc', gkColor: '#f59e0b' }, // Crisp White
  { primary: '#ef4444', stripe: '#fca5a5', shorts: '#ffffff', socks: '#ef4444', gkColor: '#0ea5e9' }, // Blaze Red
  { primary: '#facc15', stripe: '#fef08a', shorts: '#0f172a', socks: '#facc15', gkColor: '#7c3aed' }, // Bright Yellow
  { primary: '#2563eb', stripe: '#93c5fd', shorts: '#f8fafc', socks: '#2563eb', gkColor: '#f97316' }, // Royal Blue
  { primary: '#f97316', stripe: '#fdba74', shorts: '#0f172a', socks: '#f97316', gkColor: '#14b8a6' }, // Neon Orange
];

/**
 * Guarantees unmistakable visual separation between Home and Away kits on the pitch!
 * If the away club's primary kit clashes with the home kit (perceptual distance < 220),
 * automatically swaps to the highest-contrast alternate away kit.
 */
export function resolveContrastingAwayKit(homeKit: ClubKit, awayKit: ClubKit): ClubKit {
  if (colorDistance(homeKit.primary, awayKit.primary) >= 290) {
    return awayKit;
  }
  let best = HIGH_CONTRAST_AWAY_KITS[0];
  let bestDist = -1;
  for (const cand of HIGH_CONTRAST_AWAY_KITS) {
    const d = colorDistance(homeKit.primary, cand.primary);
    if (d > bestDist) {
      bestDist = d;
      best = cand;
    }
  }
  return {
    ...best,
    gkColor: colorDistance(homeKit.primary, awayKit.gkColor) >= 180 ? awayKit.gkColor : best.gkColor,
  };
}

export const SHOP_ITEMS: ShopItem[] = [
  // Boots
  {
    id: 'boot_gold',
    name: 'Solar Gold Boots',
    category: 'boot',
    price: 0,
    value: '#facc15',
    icon: '👟',
    previewColor: '#facc15',
    description: 'Default rookie indoor boots',
  },
  {
    id: TRICK_BOOTS_ID,
    name: 'Trick Master Boots',
    category: 'boot',
    price: 0,
    value: TRICK_BOOTS,
    icon: '⚡',
    previewColor: TRICK_BOOTS,
    description: 'Debut reward · Spark a lightning trail with every trick!',
  },
  {
    id: 'boot_neon_cyan',
    name: 'Volt Cyan Boots',
    category: 'boot',
    price: 110,
    value: '#22d3ee',
    icon: '👟',
    previewColor: '#22d3ee',
    description: 'Electric cyan turf grip',
  },
  {
    id: 'boot_crimson',
    name: 'Blaze Red Boots',
    category: 'boot',
    price: 160,
    value: '#ef4444',
    icon: '👟',
    previewColor: '#ef4444',
    description: 'Striker signature crimson boots',
  },
  {
    id: 'boot_phantom_pink',
    name: 'Hyper Pink Boots',
    category: 'boot',
    price: 320,
    value: '#f472b6',
    icon: '👟',
    previewColor: '#f472b6',
    description: 'Pro-tier flash boots seen from the stands',
  },
  // Hairstyles
  {
    id: 'hair_spiky',
    name: 'Anime Spiky',
    category: 'hairStyle',
    price: 0,
    value: 'spiky',
    icon: '⚡',
    description: 'Classic striker spikes',
  },
  {
    id: 'hair_band',
    name: 'Headband Cut',
    category: 'hairStyle',
    price: 120,
    value: 'band',
    icon: '🥷',
    description: 'Matchday headband look',
  },
  {
    id: 'hair_swept',
    name: 'Wind Swept',
    category: 'hairStyle',
    price: 150,
    value: 'swept',
    icon: '💨',
    description: 'Sleek playmaker swept style',
  },
  {
    id: 'hair_floppy',
    name: 'Flowing Locks',
    category: 'hairStyle',
    price: 240,
    value: 'floppy',
    icon: '💇',
    description: 'Long dynamic anime hair',
  },
  // Hair Colors
  {
    id: 'color_ink',
    name: 'Midnight Ink',
    category: 'hairColor',
    price: 0,
    value: '#0f172a',
    icon: '🖌️',
    previewColor: '#0f172a',
    description: 'Natural dark hair',
  },
  {
    id: 'color_silver',
    name: 'Silver Frost',
    category: 'hairColor',
    price: 180,
    value: '#e2e8f0',
    icon: '🖌️',
    previewColor: '#e2e8f0',
    description: 'Rival ace silver dye',
  },
  {
    id: 'color_gold',
    name: 'Golden Aura',
    category: 'hairColor',
    price: 300,
    value: '#facc15',
    icon: '🖌️',
    previewColor: '#facc15',
    description: 'Standout golden dye',
  },
  ...LIFESTYLE_SHOP_ITEMS,
];
