import { isRivalMatch, RIVAL_ART, RIVAL_NAME } from '../career/rivalry';
import type { CareerCompetition, CareerState, ClubInfo } from '../career/types';
import { getClubMatchPlan, OPPONENT_PLANS } from '../engine/opponentPlans';
import './careerFeatures.css';

export function MatchdayScout({ career, opponent, competition }: {
  career: CareerState;
  opponent: ClubInfo;
  competition: CareerCompetition;
}) {
  const plan = OPPONENT_PLANS[getClubMatchPlan(opponent)];
  const rivalry = career.rivalry;
  return (
    <>
      <aside className="scout-plan">
        <strong>Coach’s read · {plan.label}</strong>
        <p>{plan.advice}</p>
      </aside>
      {isRivalMatch(career, opponent.id, competition) && (
        <article className="rival-match-card">
          <img src={`./assets/${RIVAL_ART}`} alt="" loading="lazy" decoding="async" />
          <div className="rival-match-copy">
            <small>Rivalry · Chapter {(rivalry?.meetings ?? 0) + 1}</small>
            <h3>{RIVAL_NAME}</h3>
            <p>#9 · {opponent.name}</p>
            {rivalry
              ? <p>Last meeting {rivalry.last.home}–{rivalry.last.away} · {rivalry.wins} wins, {rivalry.draws} draws, {rivalry.losses} losses</p>
              : <p>“I’ll see you at the top.”</p>}
          </div>
        </article>
      )}
    </>
  );
}
