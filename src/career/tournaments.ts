import { ClubInfo, ClubKit, ClubStyle } from './types';

function makeIntlClub(
  id: string,
  name: string,
  short: string,
  teamBudget: number,
  style: ClubStyle,
  kit: ClubKit,
  rosterSeed: number,
): ClubInfo {
  return {
    id,
    name,
    short,
    leagueId: 'div1',
    teamBudget,
    tier: 5,
    style,
    styleLabel: style === 'short_pass' ? 'Short Pass' : 'Direct Wall',
    kit,
    baseWage: 360,
    coachGoal: 'Shine on the Champions League stage',
    rosterSeed,
  };
}

/**
 * 14 Elite International Super-Clubs that join the Top 2 Division 1 clubs
 * in the 16-Club Arena Champions League!
 */
export const CHAMPIONS_LEAGUE_CLUBS: Record<string, ClubInfo> = {
  cl_real_solis: makeIntlClub(
    'cl_real_solis',
    'Real Solis (ESP)',
    'RLS',
    1185,
    'short_pass',
    { primary: '#f8fafc', stripe: '#facc15', shorts: '#f8fafc', socks: '#facc15', gkColor: '#0ea5e9' },
    501,
  ),
  cl_skyline_city: makeIntlClub(
    'cl_skyline_city',
    'Skyline City (ENG)',
    'SKY',
    1180,
    'short_pass',
    { primary: '#38bdf8', stripe: '#e0f2fe', shorts: '#f8fafc', socks: '#0284c7', gkColor: '#f97316' },
    502,
  ),
  cl_bayern_blitz: makeIntlClub(
    'cl_bayern_blitz',
    'Bayern Blitz (GER)',
    'BYN',
    1170,
    'direct_wall',
    { primary: '#dc2626', stripe: '#fef2f2', shorts: '#dc2626', socks: '#991b1b', gkColor: '#22c55e' },
    503,
  ),
  cl_catalonia_six: makeIntlClub(
    'cl_catalonia_six',
    'Catalonia Six (ESP)',
    'CAT',
    1165,
    'short_pass',
    { primary: '#9f1239', stripe: '#1d4ed8', shorts: '#1e3a8a', socks: '#9f1239', gkColor: '#eab308' },
    504,
  ),
  cl_paris_lumiere: makeIntlClub(
    'cl_paris_lumiere',
    'Paris Lumière (FRA)',
    'PAR',
    1160,
    'short_pass',
    { primary: '#1e3a8a', stripe: '#ef4444', shorts: '#0f172a', socks: '#1e3a8a', gkColor: '#a855f7' },
    505,
  ),
  cl_london_crown: makeIntlClub(
    'cl_london_crown',
    'London Crown (ENG)',
    'LDN',
    1150,
    'direct_wall',
    { primary: '#b91c1c', stripe: '#f8fafc', shorts: '#f8fafc', socks: '#b91c1c', gkColor: '#14b8a6' },
    506,
  ),
  cl_milano_nova: makeIntlClub(
    'cl_milano_nova',
    'Milano Nova (ITA)',
    'MIL',
    1140,
    'direct_wall',
    { primary: '#18181b', stripe: '#dc2626', shorts: '#09090b', socks: '#dc2626', gkColor: '#38bdf8' },
    507,
  ),
  cl_rio_samba: makeIntlClub(
    'cl_rio_samba',
    'Rio Samba FC (BRA)',
    'RIO',
    1125,
    'short_pass',
    { primary: '#eab308', stripe: '#16a34a', shorts: '#1d4ed8', socks: '#facc15', gkColor: '#0f172a' },
    508,
  ),
  cl_torino_striker: makeIntlClub(
    'cl_torino_striker',
    'Torino Striker (ITA)',
    'TOR',
    1118,
    'short_pass',
    { primary: '#334155', stripe: '#f8fafc', shorts: '#0f172a', socks: '#f8fafc', gkColor: '#f59e0b' },
    509,
  ),
  cl_buenos_azul: makeIntlClub(
    'cl_buenos_azul',
    'Buenos Azul (ARG)',
    'BUE',
    1112,
    'direct_wall',
    { primary: '#1d4ed8', stripe: '#facc15', shorts: '#1e3a8a', socks: '#facc15', gkColor: '#ef4444' },
    510,
  ),
  cl_tokyo_raijin: makeIntlClub(
    'cl_tokyo_raijin',
    'Tokyo Raijin (JPN)',
    'TKY',
    1108,
    'short_pass',
    { primary: '#4338ca', stripe: '#38bdf8', shorts: '#0f172a', socks: '#38bdf8', gkColor: '#f43f5e' },
    511,
  ),
  cl_ruhr_spark: makeIntlClub(
    'cl_ruhr_spark',
    'Ruhr Spark (GER)',
    'RHR',
    1102,
    'direct_wall',
    { primary: '#facc15', stripe: '#18181b', shorts: '#18181b', socks: '#facc15', gkColor: '#0ea5e9' },
    512,
  ),
  cl_amsterdam_oranje: makeIntlClub(
    'cl_amsterdam_oranje',
    'Amsterdam Oranje (NED)',
    'AMS',
    1095,
    'short_pass',
    { primary: '#f97316', stripe: '#f8fafc', shorts: '#0f172a', socks: '#f97316', gkColor: '#22c55e' },
    513,
  ),
  cl_porto_atlantico: makeIntlClub(
    'cl_porto_atlantico',
    'Porto Atlântico (POR)',
    'PRT',
    1088,
    'direct_wall',
    { primary: '#0369a1', stripe: '#f8fafc', shorts: '#0369a1', socks: '#f8fafc', gkColor: '#facc15' },
    514,
  ),
};

export const CHAMPIONS_LEAGUE_CLUB_IDS = Object.keys(CHAMPIONS_LEAGUE_CLUBS);

export interface NationalTeamInfo {
  id: string;
  name: string;
  short: string;
  flag: string;
  teamBudget: number;
  style: ClubStyle;
  kit: ClubKit;
  rosterSeed: number;
}

export const POWERHOUSE_NATIONS: NationalTeamInfo[] = [
  {
    id: 'nat_brazil',
    name: 'Brazil',
    short: 'BRA',
    flag: '🇧🇷',
    teamBudget: 1175,
    style: 'short_pass',
    kit: { primary: '#eab308', stripe: '#16a34a', shorts: '#1d4ed8', socks: '#f8fafc', gkColor: '#0f172a' },
    rosterSeed: 601,
  },
  {
    id: 'nat_argentina',
    name: 'Argentina',
    short: 'ARG',
    flag: '🇦🇷',
    teamBudget: 1170,
    style: 'short_pass',
    kit: { primary: '#38bdf8', stripe: '#f8fafc', shorts: '#0f172a', socks: '#f8fafc', gkColor: '#22c55e' },
    rosterSeed: 602,
  },
  {
    id: 'nat_france',
    name: 'France',
    short: 'FRA',
    flag: '🇫🇷',
    teamBudget: 1168,
    style: 'direct_wall',
    kit: { primary: '#1e3a8a', stripe: '#ef4444', shorts: '#f8fafc', socks: '#dc2626', gkColor: '#facc15' },
    rosterSeed: 603,
  },
  {
    id: 'nat_spain',
    name: 'Spain',
    short: 'ESP',
    flag: '🇪🇸',
    teamBudget: 1158,
    style: 'short_pass',
    kit: { primary: '#dc2626', stripe: '#facc15', shorts: '#1e3a8a', socks: '#dc2626', gkColor: '#38bdf8' },
    rosterSeed: 604,
  },
  {
    id: 'nat_england',
    name: 'England',
    short: 'ENG',
    flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
    teamBudget: 1150,
    style: 'direct_wall',
    kit: { primary: '#f8fafc', stripe: '#dc2626', shorts: '#1e3a8a', socks: '#f8fafc', gkColor: '#22c55e' },
    rosterSeed: 605,
  },
  {
    id: 'nat_germany',
    name: 'Germany',
    short: 'GER',
    flag: '🇩🇪',
    teamBudget: 1145,
    style: 'direct_wall',
    kit: { primary: '#e2e8f0', stripe: '#0f172a', shorts: '#0f172a', socks: '#f8fafc', gkColor: '#f97316' },
    rosterSeed: 606,
  },
  {
    id: 'nat_portugal',
    name: 'Portugal',
    short: 'POR',
    flag: '🇵🇹',
    teamBudget: 1138,
    style: 'short_pass',
    kit: { primary: '#991b1b', stripe: '#15803d', shorts: '#15803d', socks: '#991b1b', gkColor: '#eab308' },
    rosterSeed: 607,
  },
  {
    id: 'nat_italy',
    name: 'Italy',
    short: 'ITA',
    flag: '🇮🇹',
    teamBudget: 1128,
    style: 'short_pass',
    kit: { primary: '#2563eb', stripe: '#f8fafc', shorts: '#f8fafc', socks: '#2563eb', gkColor: '#f43f5e' },
    rosterSeed: 608,
  },
  {
    id: 'nat_netherlands',
    name: 'Netherlands',
    short: 'NED',
    flag: '🇳🇱',
    teamBudget: 1125,
    style: 'short_pass',
    kit: { primary: '#f97316', stripe: '#0f172a', shorts: '#0f172a', socks: '#f97316', gkColor: '#38bdf8' },
    rosterSeed: 609,
  },
  {
    id: 'nat_japan',
    name: 'Japan',
    short: 'JPN',
    flag: '🇯🇵',
    teamBudget: 1120,
    style: 'short_pass',
    kit: { primary: '#1d4ed8', stripe: '#f8fafc', shorts: '#0f172a', socks: '#1d4ed8', gkColor: '#facc15' },
    rosterSeed: 610,
  },
  {
    id: 'nat_israel',
    name: 'Israel',
    short: 'ISR',
    flag: '🇮🇱',
    teamBudget: 1095,
    style: 'short_pass',
    kit: { primary: '#2563eb', stripe: '#f8fafc', shorts: '#f8fafc', socks: '#2563eb', gkColor: '#f59e0b' },
    rosterSeed: 611,
  },
];

const NATIONAL_KIT_PALETTES: ClubKit[] = [
  { primary: '#2563eb', stripe: '#f8fafc', shorts: '#0f172a', socks: '#2563eb', gkColor: '#facc15' },
  { primary: '#dc2626', stripe: '#f8fafc', shorts: '#0f172a', socks: '#dc2626', gkColor: '#38bdf8' },
  { primary: '#16a34a', stripe: '#facc15', shorts: '#0f172a', socks: '#16a34a', gkColor: '#f43f5e' },
  { primary: '#eab308', stripe: '#0f172a', shorts: '#0f172a', socks: '#eab308', gkColor: '#38bdf8' },
  { primary: '#0ea5e9', stripe: '#f8fafc', shorts: '#0f172a', socks: '#0ea5e9', gkColor: '#f97316' },
];

/** Resolves any nationality string (e.g. "🇮🇱 Israel" or "🇧🇷 Brazil") into a full playable NationalTeamInfo! */
export function resolveNationalTeam(nationalityRaw: string): NationalTeamInfo {
  const cleaned = nationalityRaw.trim();
  const parts = cleaned.split(/\s+/);
  const flag = parts.length > 1 ? parts[0] : '🌍';
  const countryName = parts.length > 1 ? parts.slice(1).join(' ') : cleaned || 'Israel';
  const lower = countryName.toLowerCase();

  const known = POWERHOUSE_NATIONS.find((n) => n.name.toLowerCase() === lower);
  if (known) return known;

  // Deterministic kit & short code for any of the ~197 world countries!
  let hash = 0;
  for (let i = 0; i < countryName.length; i++) {
    hash = (hash * 31 + countryName.charCodeAt(i)) % 997;
  }
  const letters = countryName.replace(/[^A-Za-z]/g, '').toUpperCase();
  const short = (letters.slice(0, 3) || 'NAT').padEnd(3, 'X');
  return {
    id: `nat_${letters.toLowerCase() || 'custom'}`,
    name: countryName,
    short,
    flag,
    teamBudget: 1090 + (hash % 55),
    style: hash % 2 === 0 ? 'short_pass' : 'direct_wall',
    kit: NATIONAL_KIT_PALETTES[hash % NATIONAL_KIT_PALETTES.length],
    rosterSeed: 620 + (hash % 80),
  };
}

/** Converts a NationalTeamInfo into a ClubInfo so the match engine can play it directly! */
export function nationalTeamToClubInfo(nat: NationalTeamInfo): ClubInfo {
  return {
    id: nat.id,
    name: `${nat.flag} ${nat.name}`,
    short: nat.short,
    leagueId: 'div1',
    teamBudget: nat.teamBudget,
    tier: 5,
    style: nat.style,
    styleLabel: nat.style === 'short_pass' ? 'Short Pass' : 'Direct Wall',
    kit: nat.kit,
    baseWage: 400,
    coachGoal: `Carry ${nat.name} to international glory!`,
    rosterSeed: nat.rosterSeed,
  };
}

/** 4-year rotating international tournament calendar played every off-season! */
export function getInternationalTournamentMeta(season: number): {
  title: string;
  shortTitle: string;
  isWorldCup: boolean;
  icon: string;
} {
  const mod = season % 4;
  if (mod === 0) {
    return {
      title: '6v6 World Cup',
      shortTitle: 'WORLD CUP',
      isWorldCup: true,
      icon: '🌍',
    };
  }
  if (mod === 1) {
    return {
      title: 'Continental Championship',
      shortTitle: 'CONTINENTAL CUP',
      isWorldCup: false,
      icon: '🏆',
    };
  }
  if (mod === 2) {
    return {
      title: 'World Nations League Finals',
      shortTitle: 'NATIONS LEAGUE',
      isWorldCup: false,
      icon: '⚡',
    };
  }
  return {
    title: 'Intercontinental Super Cup',
    shortTitle: 'SUPER CUP',
    isWorldCup: false,
    icon: '🌟',
  };
}
