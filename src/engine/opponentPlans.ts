import type { OpponentPlan } from './types';

export const OPPONENT_PLANS: Record<OpponentPlan, { label: string; advice: string }> = {
  high_press: { label: 'High Press', advice: 'They chase the ball with two players. Pass early into the space they leave.' },
  counter_attack: { label: 'Deep Block & Counter', advice: 'They defend close to goal and break fast. Keep a teammate behind the ball.' },
  wall_play: { label: 'Wall Play', advice: 'They use the boards to find wide runners. Cover the return pass.' },
};

const COUNTER_CLUBS = new Set([
  'brickyard_utd', 'ironworks_6', 'northstar_fc', 'foundry_sc', 'silver_arrows', 'titan_athletic', 'zenith_indoor',
]);

export function getClubMatchPlan(club: { id: string; style: 'short_pass' | 'direct_wall'; rosterSeed: number }): OpponentPlan {
  if (COUNTER_CLUBS.has(club.id) || (club.rosterSeed >= 500 && club.rosterSeed % 3 === 0)) return 'counter_attack';
  return club.style === 'direct_wall' ? 'wall_play' : 'high_press';
}
