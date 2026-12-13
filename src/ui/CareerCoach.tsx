import { useState } from 'react';
import { canSignSponsor, SPONSOR_BRANDS, sponsorsAvailable } from '../career/sponsors';
import { getPendingFirstPressQuestion, hasTrainingUpgrade } from '../career/careerEngine';
import type { CareerState, CareerTip } from '../career/types';

export type HubTab = 'home' | 'squad' | 'training' | 'feed' | 'shop' | 'profile';

const guide: Record<CareerTip, { tab: HubTab; title: string; action: string; hint: string; target?: string }> = {
  upgrade: {
    tab: 'training', title: 'Power up your player', action: 'Open Lab',
    hint: 'Spend training points (TP) on Pace or Stamina.',
    target: '.can-upgrade .aaa-upgrade-btn',
  },
  fans: {
    tab: 'feed', title: 'Meet your fans', action: 'Open Social',
    hint: 'Pick a reply under a post to gain fans. More fans can help you land better deals.',
    target: '.aaa-reply-pill',
  },
  shopping: {
    tab: 'shop', title: 'Your first shopping trip', action: 'Open shop',
    hint: 'Pick boots or any item you can afford. You can return to Matchday and keep saving.',
    target: '.aaa-buy-btn',
  },
  sponsor: {
    tab: 'feed', title: 'Your first sponsor', action: 'See deals',
    hint: 'Compare the signing bonus, match pay and goal bonus. Pick one deal until the contract ends.',
    target: '.sponsor-offer-card.unlocked button',
  },
  squad: {
    tab: 'squad', title: 'Know your team', action: 'Squad',
    hint: 'Check your teammates’ ratings and see who leads the Golden Boot race.',
  },
  profile: {
    tab: 'profile', title: 'Your football story', action: 'Dossier',
    hint: 'See trophies, edit your player or move your save.',
  },
  matchday: {
    tab: 'home', title: 'Ready for matchday?', action: 'Matchday',
    hint: 'Press Kick Off to play. Meet the coach’s goal for coins.',
    target: '.play-next-btn',
  },
  transfers: {
    tab: 'home', title: 'Transfer window', action: 'See offers',
    hint: 'Compare your role, division and wages. A starter plays from kick-off. A sub usually joins after half-time.',
  },
};

export function nextTip(career: CareerState, tab: HubTab): CareerTip | undefined {
  const games = career.careerTotalMatches ?? career.seasonStats.appearances;
  const unseen = (tip: CareerTip) => !career.academy.tips.includes(tip);
  if (tab === 'home' && career.pendingTransfers) return unseen('transfers') ? 'transfers' : undefined;
  if (tab === 'squad' || tab === 'profile') return unseen(tab) ? tab : undefined;
  if ((tab === 'home' || tab === 'feed') && games === 3 && getPendingFirstPressQuestion(career)) return 'fans';
  if (tab === 'home' || tab === 'feed') {
    if (unseen('sponsor') && SPONSOR_BRANDS.some(brand => canSignSponsor(career, brand))) return 'sponsor';
  }
  if ((tab === 'home' || tab === 'shop') && games >= 2 && unseen('shopping')) return 'shopping';
  if ((tab === 'home' || tab === 'feed') && games >= 3 && unseen('fans') &&
      career.feed.some(post => !post.selectedReply && post.replyOptions?.length)) return 'fans';
  if ((tab === 'home' || tab === 'training') && games >= 1 && unseen('upgrade') && hasTrainingUpgrade(career)) {
    return 'upgrade';
  }
  if (tab === 'home' && games >= 1 && unseen('matchday')) return 'matchday';
}

export function getCareerEntryTab(career: CareerState): HubTab {
  if (career.pendingTransfers || career.internationalTournament) return 'home';
  const games = career.careerTotalMatches ?? career.seasonStats.appearances;
  if (games === 2 && nextTip(career, 'shop') === 'shopping') return 'shop';
  if (games === 3 && getPendingFirstPressQuestion(career)) return 'feed';
  return 'home';
}

export function CareerCoach({ career, tab, tip, navigate, dismiss, offers, finishTraining }: {
  career: CareerState;
  tab: HubTab;
  tip: CareerTip;
  navigate: (tab: HubTab) => void;
  dismiss: () => void;
  offers: () => void;
  finishTraining?: () => void;
}) {
  const info = guide[tip];
  const firstInterview = tip === 'fans' && getPendingFirstPressQuestion(career);
  const targetSelector = firstInterview ? '.first-press-question .aaa-reply-pill' : info.target;
  const inPlace = tab === info.tab;
  const training = tip === 'upgrade' && inPlace;
  const show = () => {
    if (tip === 'transfers') return offers();
    navigate(info.tab);
    requestAnimationFrame(() => {
      if (!targetSelector) return;
      const target = document.querySelector<HTMLElement>('.aaa-hub-stage ' + targetSelector);
      if (!target) return;
      target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
      target.focus({ preventScroll: true });
      target.animate([
        { boxShadow: '0 0 0 2px #fff' },
        { boxShadow: '0 0 0 6px #27fff2, 0 0 26px 12px #0fe4ffa8' },
        { boxShadow: '0 0 0 2px #fff' },
      ], { duration: 850, iterations: 3 });
    });
  };
  return (
    <aside className={training ? 'career-coach training-coach' : 'career-coach'} aria-label="Coach tip">
      <img src="./assets/academy-coach.webp" alt="" />
      <div>
        <strong aria-live="polite">{training ? `⚡ ${career.trainingPoints} TP left` : firstInterview ? 'Your first interview' : info.title}</strong>
        <p>{tip === 'upgrade' && !training ? `${career.trainingPoints} TP ready! ` : ''}
          {tip === 'sponsor' && career.sponsorBreakthrough && career.season === 1 ? 'Your cup heroics got noticed! ' : ''}
          {training ? 'Tap +1 to upgrade any skill. You can save points for later.'
            : firstInterview ? 'A reporter has a question for you. Pick a reply to gain fans.' : info.hint}
        </p>
      </div>
      {training && finishTraining ? (
        <button type="button" className="coach-go" onClick={finishTraining}>Done for now ❯</button>
      ) : (info.target || tip === 'transfers') && (
        <button className="coach-go" onClick={show}>{inPlace && info.target ? 'Show me' : info.action} ❯</button>
      )}
      <button className="coach-close" aria-label="Dismiss tip" onClick={dismiss}>×</button>
    </aside>
  );
}

export function CareerPlaybook({ career, navigate }: { career: CareerState; navigate: (tab: HubTab) => void }) {
  const [selected, select] = useState<CareerTip>('upgrade');
  const entry = guide[selected];
  const topics: Record<CareerTip, string> = {
    upgrade: 'Training', fans: 'Fans', shopping: 'Shopping', sponsor: 'Sponsors',
    squad: 'Team', profile: 'Profile', matchday: 'Matches', transfers: 'Transfers',
  };
  return (
    <div className="career-playbook">
      <div className="guide-topics">
        {(Object.keys(guide) as CareerTip[]).map(tip => (
          <button key={tip} type="button" aria-pressed={tip === selected} onClick={() => select(tip)}>
            {topics[tip]}
          </button>
        ))}
      </div>
      <p>{selected === 'sponsor' && !sponsorsAvailable(career) ? sponsorLock : entry.hint}</p>
      <button className="guide-open" type="button" onClick={() => navigate(entry.tab)}>{entry.action} ❯</button>
    </div>
  );
}

export const sponsorLock = 'Finish season one or shine in the cup against a Division 1 team. Win MVP, score twice or help your team advance with a goal or assist.';
