import React, { useState } from 'react';
import {
  formatCompactCount,
  getCareerSocials,
  getNextUserFixture,
  getSocialFameTier,
  getUserClubSquad,
  getUserLeaguePosition,
  sortStandings,
} from '../career/careerEngine';
import { getClub, LEAGUE_ORDER, SHOP_ITEMS } from '../career/clubs';
import { SHOP_CATEGORY_GROUPS } from '../career/lifestyleShop';
import { CareerState, LeagueId, UpgradeKey } from '../career/types';
import {
  getAgeAttributeCap,
  getAttributeUpgradeCost,
  getUserOverallRating,
  USER_ATTRIBUTE_KEYS,
  USER_ATTRIBUTE_META,
} from '../engine/attributes';

interface CareerHubProps {
  career: CareerState;
  onPlayNextMatch: () => void;
  onOpenTransfers: () => void;
  onUpgrade: (key: UpgradeKey) => void;
  onBuyOrEquip: (itemId: string) => void;
  onReplyPost: (postId: string, replyId: string) => void;
  onUpdateProfile: (patch: { name?: string; number?: number }) => void;
  onReturnTitle: () => void;
  onResetCareer: () => void;
  canInstallApp?: boolean;
  onInstallApp?: () => void;
  onUpdateApp?: () => void;
}

type HubTab = 'home' | 'squad' | 'training' | 'feed' | 'shop' | 'profile';

export const CareerHub: React.FC<CareerHubProps> = ({
  career,
  onPlayNextMatch,
  onOpenTransfers,
  onUpgrade,
  onBuyOrEquip,
  onReplyPost,
  onUpdateProfile,
  onReturnTitle,
  onResetCareer,
  canInstallApp,
  onInstallApp,
  onUpdateApp,
}) => {
  const [tab, setTab] = useState<HubTab>('home');
  const [shopGroupId, setShopGroupId] = useState<string>('gear');
  const [showLeagueOverCup, setShowLeagueOverCup] = useState<boolean>(false);
  const [tableLeague, setTableLeague] = useState<LeagueId>(career.leagueId);
  const [nameInput, setNameInput] = useState<string>(career.profile.name);
  const [numInput, setNumInput] = useState<number>(career.profile.number);

  const club = getClub(career.clubId);
  const league = career.leagues[career.leagueId];
  const userPos = getUserLeaguePosition(career);
  const nextFix = getNextUserFixture(career);
  const activeCupOpp = career.cupMatch?.active ? getClub(career.cupMatch.opponentClubId) : null;
  const viewedLeague = career.leagues[tableLeague];
  const sortedRows = sortStandings(viewedLeague.standings);
  const userOvr = getUserOverallRating(career.attributes);
  const squad = getUserClubSquad(career);
  const socials = getCareerSocials(career);
  const fame = getSocialFameTier(career.followers);
  const activeHome = SHOP_ITEMS.find((i) => i.id === (career.activeHomeId ?? 'home_parents'));
  const activeRide = SHOP_ITEMS.find((i) => i.id === (career.activeRideId ?? 'car_bicycle'));
  const totalNetWorth = career.ownedItemIds.reduce((sum, id) => {
    const found = SHOP_ITEMS.find((i) => i.id === id);
    return sum + (found?.price ?? 0);
  }, career.coins);
  const topScorers = [...(viewedLeague.topScorers ?? [])]
    .sort((a, b) => b.goals - a.goals)
    .slice(0, 10);

  const avgRating =
    career.seasonStats.appearances > 0
      ? (career.seasonStats.ratingSum / career.seasonStats.appearances).toFixed(1)
      : '—';

  const isEquipped = (itemId: string): boolean => {
    const item = SHOP_ITEMS.find((i) => i.id === itemId);
    if (!item) return false;
    if (item.category === 'boot') return career.profile.bootColor === item.value;
    if (item.category === 'hairStyle') return career.profile.hairStyle === item.value;
    if (item.category === 'hairColor') return career.profile.hairColor === item.value;
    if (item.category === 'home') return (career.activeHomeId ?? 'home_parents') === item.id;
    if (item.category === 'car') return (career.activeRideId ?? 'car_bicycle') === item.id;
    return false;
  };

  return (
    <div className="career-shell">
      <div className="career-topbar career-hero-header">
        <img src="./assets/career-locker.jpg" alt="" className="career-header-bg" />
        <div className="career-header-scrim" />

        <div className="career-header-left">
          <div className="fifa-mini-card" style={{ borderColor: club.kit.primary }}>
            <span className="fifa-mini-ovr">{userOvr}</span>
            <span className="fifa-mini-pos">ST</span>
            <span className="fifa-mini-num">#{career.profile.number}</span>
          </div>
          <div className="career-club-badge">
            <span className="career-club-dot" style={{ backgroundColor: club.kit.primary }} />
            <div>
              <div className="career-club-name">
                {club.name} <span className="career-pill">{league.shortName}</span>
                <span className="career-pos-pill">#{userPos}</span>
              </div>
              <div className="career-club-sub">
                <strong>{career.profile.name}</strong> ({career.profile.nationality} · Age {career.profile.age}) · S{career.season} ·{' '}
                <strong style={{ color: '#fde047' }}>{career.squadRole === 'sub' ? 'Impact Sub' : 'Starter'}</strong> · Trust {career.coachTrust ?? 65}%
              </div>
            </div>
          </div>
        </div>

        <div className="career-resources">
          <span className="res-chip coins" title="Match Wages & Coins">
            🪙 {formatCompactCount(career.coins)}
          </span>
          <span className="res-chip tp" title="Training Points">
            ⚡ {career.trainingPoints} TP
          </span>
          <span className="res-chip followers" title="Total Social Followers">
            🔥 {formatCompactCount(career.followers)}
          </span>
          {canInstallApp && onInstallApp && (
            <button type="button" className="secondary-btn compact-btn" onClick={onInstallApp}>
              📲 Install
            </button>
          )}
          {onUpdateApp && (
            <button type="button" className="ghost-btn compact-btn" onClick={onUpdateApp}>
              ↻ Update
            </button>
          )}
          <button type="button" className="ghost-btn compact-btn" onClick={onReturnTitle}>
            Title
          </button>
        </div>
      </div>

      <div className="career-tabs">
        {(
          [
            ['home', '🏠 Matchday'],
            ['squad', '👥 Squad & Goals'],
            ['training', `⚡ Train (${userOvr}/200)`],
            ['feed', '📰 Feed & Scout'],
            ['shop', '👟 Shop'],
            ['profile', '👤 Profile'],
          ] as Array<[HubTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`career-tab-btn ${tab === id ? 'active' : ''}`}
            onClick={() => setTab(id)}
          >
            {label}
            {id === 'training' && career.trainingPoints > 0 && (
              <span className="tab-notify-dot">+{career.trainingPoints}</span>
            )}
          </button>
        ))}
      </div>

      <div className="career-body">
        {tab === 'home' && (
          <div className="career-grid">
            <div className="career-card next-match-card">
              {career.pendingTransfers ? (
                <>
                  <span className="eyebrow">SEASON {career.season} COMPLETE</span>
                  <h2>Transfer Window Open!</h2>
                  <p className="career-muted">
                    Review promotions & relegations across all 4 divisions and pick your club for Season{' '}
                    {career.season + 1}.
                  </p>
                  <button type="button" className="primary-btn" onClick={onOpenTransfers}>
                    Open Transfer Window
                  </button>
                </>
              ) : activeCupOpp ? (
                <>
                  <div className="next-match-head">
                    <span className="eyebrow" style={{ color: '#facc15' }}>
                      🏆 {career.cupMatch!.roundName.toUpperCase()} · DIVISION 1 GIANT
                    </span>
                    <span className="style-tag">{activeCupOpp.styleLabel}</span>
                  </div>
                  <div className="matchup-banner">
                    <div className="matchup-side">
                      <span className="club-swatch" style={{ backgroundColor: club.kit.primary }} />
                      <strong>{club.name}</strong>
                      <span className="career-muted">Squad {club.teamBudget}</span>
                    </div>
                    <span className="matchup-vs">VS</span>
                    <div className="matchup-side">
                      <span
                        className="club-swatch"
                        style={{ backgroundColor: activeCupOpp.kit.primary }}
                      />
                      <strong>{activeCupOpp.name}</strong>
                      <span className="career-muted" style={{ color: '#fde047' }}>
                        DIV 1 · Squad {activeCupOpp.teamBudget}
                      </span>
                    </div>
                  </div>
                  <div className="coach-goal-box" style={{ borderLeftColor: '#facc15' }}>
                    <strong>Giant-Killer Bonus:</strong> Score even 1 goal against this Division 1
                    powerhouse for <strong>+150 Coins, +3 TP, +450 Fans</strong> &amp; instant Scout watch!
                  </div>
                  <button type="button" className="primary-btn play-next-btn" onClick={onPlayNextMatch}>
                    🏆 Play Arena Cup Match
                  </button>
                </>
              ) : nextFix ? (
                <>
                  <div className="next-match-head">
                    <span className="eyebrow">
                      ROUND {nextFix.round} / 14 · {nextFix.isHome ? 'HOME' : 'AWAY'}
                    </span>
                    <span className="style-tag">{nextFix.opponent.styleLabel}</span>
                  </div>
                  <div className="matchup-banner">
                    <div className="matchup-side">
                      <span className="club-swatch" style={{ backgroundColor: club.kit.primary }} />
                      <strong>{club.name}</strong>
                      <span className="career-muted">Squad {club.teamBudget}</span>
                    </div>
                    <span className="matchup-vs">VS</span>
                    <div className="matchup-side">
                      <span
                        className="club-swatch"
                        style={{ backgroundColor: nextFix.opponent.kit.primary }}
                      />
                      <strong>{nextFix.opponent.name}</strong>
                      <span className="career-muted">Squad {nextFix.opponent.teamBudget}</span>
                    </div>
                  </div>
                  <div className="coach-goal-box">
                    <strong>Coach Goal (+30 Coins):</strong> {club.coachGoal}
                    {career.benchedNextMatch ? (
                      <div style={{ marginTop: 4, color: '#fb923c', fontWeight: 700 }}>
                        🪑 Benched for 1 match after back-to-back poor performances — you&rsquo;ll enter in the 2nd half!
                      </div>
                    ) : career.squadRole === 'sub' ? (
                      <div style={{ color: '#fde047', marginTop: 4 }}>
                        Role: <strong>Impact Sub</strong> — you enter at 2nd Half kickoff (reach 70% Trust to start!).
                      </div>
                    ) : null}
                  </div>
                  <button type="button" className="primary-btn play-next-btn" onClick={onPlayNextMatch}>
                    Play Next Match
                  </button>
                </>
              ) : null}

              {career.lastMatchReward && (
                <div className="last-reward-bar">
                  <strong>
                    Last:{' '}
                    {career.lastMatchReward.isCup
                      ? '🏆 Cup'
                      : career.lastMatchReward.isTrial
                        ? 'Trial'
                        : `R${career.lastMatchReward.round}`}{' '}
                    {career.lastMatchReward.homeScore}-{career.lastMatchReward.awayScore} vs{' '}
                    {career.lastMatchReward.opponentName}
                  </strong>
                  <div className="reward-chips">
                    <span>RTG {career.lastMatchReward.rating.toFixed(1)}</span>
                    <span>+{career.lastMatchReward.coinsEarned} Coins</span>
                    <span>+{career.lastMatchReward.tpEarned} TP</span>
                    <span>+{career.lastMatchReward.followersDelta} Fans</span>
                  </div>
                  {career.lastMatchReward.scoutUpdate && (
                    <div className="scout-alert-inline">{career.lastMatchReward.scoutUpdate}</div>
                  )}
                </div>
              )}
            </div>

            <div className="career-card standings-card">
              {career.cupMatch?.active && !showLeagueOverCup ? (
                <div className="cup-bracket-card">
                  <div className="standings-head">
                    <h3 style={{ color: '#fde047' }}>🏆 Arena Cup — Road to Trophy</h3>
                    <button
                      type="button"
                      className="mini-tab"
                      onClick={() => setShowLeagueOverCup(true)}
                    >
                      League Table
                    </button>
                  </div>
                  <p className="career-muted" style={{ marginTop: 0 }}>
                    Round 1 vs a Division 1 Giant · Semi-Finals &amp; Final are open draw across ALL 4 divisions!
                    {(career.cupTrophies ?? 0) > 0 ? ` · 🏆 Won: ${career.cupTrophies}` : ''}
                  </p>
                  <div className="cup-bracket-grid">
                    <div className="bracket-col">
                      <div className="bracket-col-title">Quarter-Finals</div>
                      {(career.cupMatch.quarterFinals ?? []).map((m) => {
                        const h = getClub(m.homeClubId);
                        const a = getClub(m.awayClubId);
                        return (
                          <div
                            key={m.id}
                            className={`bracket-match ${m.isUserMatch ? 'user-tie' : ''}`}
                          >
                            <div className={m.winnerClubId === h.id ? 'bracket-win' : ''}>
                              <span>
                                {h.short} <small>({h.leagueId.toUpperCase()})</small>
                              </span>
                              <strong>{m.homeScore ?? '–'}</strong>
                            </div>
                            <div className={m.winnerClubId === a.id ? 'bracket-win' : ''}>
                              <span>
                                {a.short} <small>({a.leagueId.toUpperCase()})</small>
                              </span>
                              <strong>{m.awayScore ?? '–'}</strong>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="bracket-col">
                      <div className="bracket-col-title">Semi-Finals</div>
                      {(career.cupMatch.semiFinals && career.cupMatch.semiFinals.length > 0
                        ? career.cupMatch.semiFinals
                        : [
                            { id: 'sf_tbd_0', homeClubId: '', awayClubId: '' },
                            { id: 'sf_tbd_1', homeClubId: '', awayClubId: '' },
                          ]
                      ).map((m) => {
                        const h = m.homeClubId ? getClub(m.homeClubId) : null;
                        const a = m.awayClubId ? getClub(m.awayClubId) : null;
                        return (
                          <div
                            key={m.id}
                            className={`bracket-match ${'isUserMatch' in m && m.isUserMatch ? 'user-tie' : ''}`}
                          >
                            <div className={'winnerClubId' in m && h && m.winnerClubId === h.id ? 'bracket-win' : ''}>
                              <span>{h ? `${h.short} (${h.leagueId.toUpperCase()})` : 'Winner QF'}</span>
                              <strong>{'homeScore' in m ? (m.homeScore ?? '–') : '–'}</strong>
                            </div>
                            <div className={'winnerClubId' in m && a && m.winnerClubId === a.id ? 'bracket-win' : ''}>
                              <span>{a ? `${a.short} (${a.leagueId.toUpperCase()})` : 'Winner QF'}</span>
                              <strong>{'awayScore' in m ? (m.awayScore ?? '–') : '–'}</strong>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="bracket-col">
                      <div className="bracket-col-title">🏆 FINAL</div>
                      {(() => {
                        const fm = career.cupMatch.finalMatch;
                        const h = fm?.homeClubId ? getClub(fm.homeClubId) : null;
                        const a = fm?.awayClubId ? getClub(fm.awayClubId) : null;
                        return (
                          <div className={`bracket-match final-tie ${fm?.isUserMatch ? 'user-tie' : ''}`}>
                            <div className={fm && h && fm.winnerClubId === h.id ? 'bracket-win' : ''}>
                              <span>{h ? `${h.short} (${h.leagueId.toUpperCase()})` : 'Winner SF 1'}</span>
                              <strong>{fm?.homeScore ?? '–'}</strong>
                            </div>
                            <div className={fm && a && fm.winnerClubId === a.id ? 'bracket-win' : ''}>
                              <span>{a ? `${a.short} (${a.leagueId.toUpperCase()})` : 'Winner SF 2'}</span>
                              <strong>{fm?.awayScore ?? '–'}</strong>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                </div>
              ) : (
                <>
              <div className="standings-head">
                <h3>{viewedLeague.name}</h3>
                <div className="league-toggle">
                  {career.cupMatch?.active && (
                    <button
                      type="button"
                      className="mini-tab"
                      style={{ borderColor: '#facc15', color: '#fde047' }}
                      onClick={() => setShowLeagueOverCup(false)}
                    >
                      🏆 Bracket
                    </button>
                  )}
                  {LEAGUE_ORDER.map((lid) => (
                    <button
                      key={lid}
                      type="button"
                      className={`mini-tab ${tableLeague === lid ? 'active' : ''}`}
                      onClick={() => setTableLeague(lid)}
                    >
                      {career.leagues[lid].shortName}
                    </button>
                  ))}
                </div>
              </div>
              <table className="standings-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Club</th>
                    <th>OVR</th>
                    <th>P</th>
                    <th>W</th>
                    <th>D</th>
                    <th>L</th>
                    <th>GD</th>
                    <th>PTS</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedRows.map((row, idx) => {
                    const c = getClub(row.clubId);
                    const isUserClub = row.clubId === career.clubId;
                    const isPromo = tableLeague !== 'div1' && idx === 0;
                    const isReleg = tableLeague !== 'div4' && idx === sortedRows.length - 1;
                    return (
                      <tr
                        key={row.clubId}
                        className={`${isUserClub ? 'user-row' : ''} ${isPromo ? 'promo-row' : ''} ${isReleg ? 'releg-row' : ''}`}
                      >
                        <td>{idx + 1}</td>
                        <td className="club-cell">
                          <span className="tiny-dot" style={{ backgroundColor: c.kit.primary }} />
                          <span>{c.name}</span>
                        </td>
                        <td>{c.teamBudget}</td>
                        <td>{row.played}</td>
                        <td>{row.won}</td>
                        <td>{row.drawn}</td>
                        <td>{row.lost}</td>
                        <td>{row.gf - row.ga}</td>
                        <td>
                          <strong>{row.points}</strong>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="standings-legend">
                {tableLeague === 'div4'
                  ? '1st promoted to Division 3 · OVR = 6-player squad rating budget'
                  : tableLeague === 'div1'
                    ? '1st = Arena Champions · Last relegated to Division 2'
                    : '1st promoted · Last relegated'}
              </div>
                </>
              )}
            </div>
          </div>
        )}

        {tab === 'squad' && (
          <div className="career-grid">
            <div className="career-card">
              <div className="section-head">
                <h3>{club.name} Squad (Budget {club.teamBudget})</h3>
                <span className="style-tag">{club.styleLabel}</span>
              </div>
              <table className="standings-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Pos</th>
                    <th>Player</th>
                    <th>OVR</th>
                  </tr>
                </thead>
                <tbody>
                  {squad.map((p, idx) => (
                    <tr key={idx} className={p.isUser ? 'user-row' : ''}>
                      <td>{p.number}</td>
                      <td>{p.role}</td>
                      <td>{p.name}{p.isUser ? ' (You)' : ''}</td>
                      <td><strong>{p.ovr} / 200</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="standings-legend">
                Coach Trust: <strong>{career.coachTrust ?? 65}%</strong> · Role:{' '}
                <strong>{career.squadRole === 'sub' ? 'Impact Sub (2nd Half)' : 'Starting XI'}</strong>
              </div>
            </div>

            <div className="career-card">
              <div className="standings-head">
                <h3>{viewedLeague.name} Top Scorers</h3>
                <div className="league-toggle">
                  {LEAGUE_ORDER.map((lid) => (
                    <button
                      key={lid}
                      type="button"
                      className={`mini-tab ${tableLeague === lid ? 'active' : ''}`}
                      onClick={() => setTableLeague(lid)}
                    >
                      {career.leagues[lid].shortName}
                    </button>
                  ))}
                </div>
              </div>
              {topScorers.length === 0 ? (
                <p className="career-muted">No goals scored yet this season. Play Round 1!</p>
              ) : (
                <table className="standings-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Player</th>
                      <th>Club</th>
                      <th>Goals</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topScorers.map((s, idx) => (
                      <tr key={s.playerId} className={s.isUser ? 'user-row' : ''}>
                        <td>{idx + 1}</td>
                        <td>{s.name}</td>
                        <td>{getClub(s.clubId).short}</td>
                        <td><strong>{s.goals}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {tab === 'training' && (
          <div className="career-card">
            <div className="tab-visual-banner">
              <img src="./assets/menu-training.jpg" alt="" className="tab-banner-img" />
              <div className="tab-banner-scrim" />
              <div className="tab-banner-content">
                <span className="eyebrow">⚡ PERFORMANCE LAB</span>
                <h3>Manager Attributes ({userOvr} / 200 OVR)</h3>
                <p>
                  Age {career.profile.age} cap: <strong>{getAgeAttributeCap(career.profile.age)} / 20</strong> per stat ·{' '}
                  <strong style={{ color: '#86efac' }}>{career.trainingPoints} TP Available</strong>
                </p>
              </div>
            </div>
            <div className="upgrade-grid">
              {USER_ATTRIBUTE_KEYS.map((key) => {
                const meta = USER_ATTRIBUTE_META[key];
                const val = career.attributes[key];
                const ageCap = getAgeAttributeCap(career.profile.age);
                const isMax = val >= 20;
                const isAgeCapped = !isMax && val >= ageCap;
                const cost = getAttributeUpgradeCost(val);
                const canAfford = !isMax && !isAgeCapped && career.trainingPoints >= cost;
                const barColor =
                  val >= 16 ? '#facc15' : val >= 12 ? '#22c55e' : val >= 7 ? '#38bdf8' : '#f97316';
                return (
                  <div key={key} className="upgrade-item">
                    <div className="upgrade-top">
                      <strong>
                        {meta.label} <span className="shop-cat">{meta.short}</span>
                      </strong>
                      <span className="upgrade-lvl" style={{ color: barColor }}>
                        {val} / {ageCap < 20 ? `${ageCap} (cap)` : '20'}
                      </span>
                    </div>
                    <p className="career-muted">{meta.description}</p>
                    <div className="attr-bar-track">
                      <div
                        className="attr-bar-fill"
                        style={{ width: `${(val / 20) * 100}%`, background: barColor }}
                      />
                    </div>
                    <button
                      type="button"
                      className={canAfford ? 'primary-btn compact-btn' : 'secondary-btn compact-btn'}
                      disabled={!canAfford}
                      onClick={() => onUpgrade(key)}
                    >
                      {isMax
                        ? 'MAX (20)'
                        : isAgeCapped
                          ? `Age ${career.profile.age} Cap (${ageCap})`
                          : `+1 ${meta.short} (${cost} TP)`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'feed' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="tab-visual-banner social-banner">
              <img src="./assets/menu-social.jpg" alt="" className="tab-banner-img" />
              <div className="tab-banner-scrim" />
              <div className="tab-banner-content">
                <span className="eyebrow" style={{ color: '#facc15' }}>
                  🌟 {fame.title.toUpperCase()} · {formatCompactCount(career.followers)} TOTAL FANS
                </span>
                <h3>Social Media Empire &amp; Scout Buzz</h3>
                <p>
                  Active Contract Value Bonus: <strong style={{ color: '#4ade80' }}>+{fame.contractPct}%</strong> ·
                  Score bicycle kicks, hat-tricks &amp; buy luxury lifestyle to go viral! ·{' '}
                  <span style={{ color: '#fde047' }}>🤝 Brand Sponsors Coming Soon</span>
                </p>
              </div>
            </div>

            <div className="social-networks-grid">
              <div className="social-net-card net-insta">
                <span className="social-net-icon">📸</span>
                <div>
                  <div className="social-net-name">InstaPitch</div>
                  <strong className="social-net-count">{formatCompactCount(socials.instaPitch)}</strong>
                  <small>Lifestyle, Cars &amp; Goals</small>
                </div>
              </div>
              <div className="social-net-card net-kicktok">
                <span className="social-net-icon">🎵</span>
                <div>
                  <div className="social-net-name">KickTok</div>
                  <strong className="social-net-count">{formatCompactCount(socials.kickTok)}</strong>
                  <small>Viral Bicycles &amp; Tricks</small>
                </div>
              </div>
              <div className="social-net-card net-chirpx">
                <span className="social-net-icon">🐦</span>
                <div>
                  <div className="social-net-name">ChirpX</div>
                  <strong className="social-net-count">{formatCompactCount(socials.chirpX)}</strong>
                  <small>Media &amp; Scout Debates</small>
                </div>
              </div>
              <div className="social-net-card net-tube">
                <span className="social-net-icon">▶</span>
                <div>
                  <div className="social-net-name">PitchTube</div>
                  <strong className="social-net-count">{formatCompactCount(socials.pitchTube)}</strong>
                  <small>Highlights &amp; MVP Reels</small>
                </div>
              </div>
            </div>

            <div className="career-grid">
              <div className="career-card scout-card">
                <h3>Scout Watch</h3>
                <div className={`scout-badge ${career.scoutInterest.active ? 'hot' : ''}`}>
                  {career.scoutInterest.active ? 'ACTIVE SCOUT INTEREST' : 'BUILDING REPUTATION'}
                </div>
                <p className="career-muted">{career.scoutInterest.note}</p>
                <div className="mini-stats-row">
                  <div>
                    <span>Apps</span>
                    <strong>{career.seasonStats.appearances}</strong>
                  </div>
                  <div>
                    <span>Goals</span>
                    <strong>{career.seasonStats.goals}</strong>
                  </div>
                  <div>
                    <span>Assists</span>
                    <strong>{career.seasonStats.assists}</strong>
                  </div>
                  <div>
                    <span>Avg RTG</span>
                    <strong>{avgRating}</strong>
                  </div>
                </div>
              </div>

              <div className="career-card feed-card">
                <h3>Arena Social Feed</h3>
                <div className="feed-list">
                  {career.feed.map((post) => (
                    <div key={post.id} className={`feed-post role-${post.role}`}>
                      <div className="feed-post-head">
                        <strong>{post.author}</strong>
                        <span className="feed-handle">{post.handle}</span>
                        <span className="feed-tag">{post.matchTag}</span>
                      </div>
                      <p>{post.body}</p>
                      {post.selectedReply ? (
                        <div className="feed-replied">
                          You replied: &ldquo;{post.selectedReply}&rdquo;
                        </div>
                      ) : post.replyOptions && post.replyOptions.length > 0 ? (
                        <div className="feed-replies">
                          {post.replyOptions.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              className="reply-btn"
                              onClick={() => onReplyPost(post.id, opt.id)}
                            >
                              &ldquo;{opt.text}&rdquo; (+{opt.followerBonus} Fans)
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'shop' && (
          <div className="career-card">
            <div className="tab-visual-banner shop-banner">
              <img src="./assets/menu-shop-lifestyle.jpg" alt="" className="tab-banner-img" />
              <div className="tab-banner-scrim" />
              <div className="tab-banner-content">
                <span className="eyebrow" style={{ color: '#facc15' }}>
                  🛍 18-SEASON LIFESTYLE &amp; GEAR EMPORIUM
                </span>
                <h3>From Parents&rsquo; House &amp; Bicycle to Supercars &amp; Private Jets</h3>
                <p>
                  🏠 <strong>{activeHome?.name ?? "Parents' House"}</strong> · 🚗{' '}
                  <strong>{activeRide?.name ?? 'Old Commuter Bicycle'}</strong> · 💎 Owned:{' '}
                  <strong>
                    {career.ownedItemIds.length}/{SHOP_ITEMS.length}
                  </strong>{' '}
                  · Net Worth: <strong style={{ color: '#fde047' }}>🪙 {formatCompactCount(totalNetWorth)}</strong>
                </p>
              </div>
            </div>

            <div className="shop-category-bar">
              {SHOP_CATEGORY_GROUPS.map((grp) => {
                const groupItems = SHOP_ITEMS.filter((i) => grp.categories.includes(i.category));
                const ownedInGroup = groupItems.filter((i) => career.ownedItemIds.includes(i.id)).length;
                return (
                  <button
                    key={grp.id}
                    type="button"
                    className={`shop-cat-pill ${shopGroupId === grp.id ? 'active' : ''}`}
                    onClick={() => setShopGroupId(grp.id)}
                  >
                    <span>{grp.icon}</span>
                    <span>{grp.label}</span>
                    <small>
                      {ownedInGroup}/{groupItems.length}
                    </small>
                  </button>
                );
              })}
            </div>

            <div className="shop-grid">
              {SHOP_ITEMS.filter((item) => {
                const grp = SHOP_CATEGORY_GROUPS.find((g) => g.id === shopGroupId);
                return grp ? grp.categories.includes(item.category) : true;
              }).map((item) => {
                const owned = career.ownedItemIds.includes(item.id);
                const equipped = isEquipped(item.id);
                const isEquipable =
                  item.category === 'boot' ||
                  item.category === 'hairStyle' ||
                  item.category === 'hairColor' ||
                  item.category === 'home' ||
                  item.category === 'car';
                const canBuy = owned ? isEquipable && !equipped : career.coins >= item.price;
                return (
                  <div
                    key={item.id}
                    className={`shop-item ${equipped ? 'equipped' : owned ? 'owned-asset' : ''}`}
                  >
                    <div className="shop-item-head">
                      {item.previewColor ? (
                        <span
                          className="shop-swatch"
                          style={{ backgroundColor: item.previewColor }}
                        />
                      ) : (
                        <span className="shop-emoji-icon">{item.icon ?? '✨'}</span>
                      )}
                      <div style={{ flex: 1 }}>
                        <strong>{item.name}</strong>
                        <div className="shop-cat-row">
                          <span className="shop-cat">{item.tierTag ?? item.category}</span>
                          {item.followerBonus && item.followerBonus > 0 && (
                            <span className="shop-fame-tag">
                              +{formatCompactCount(item.followerBonus)} Fans
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <p className="career-muted">{item.description}</p>
                    <button
                      type="button"
                      className={
                        equipped || (owned && !isEquipable)
                          ? 'ghost-btn compact-btn'
                          : canBuy
                            ? 'primary-btn compact-btn'
                            : 'secondary-btn compact-btn'
                      }
                      disabled={equipped || (owned && !isEquipable) || !canBuy}
                      onClick={() => onBuyOrEquip(item.id)}
                    >
                      {equipped
                        ? item.category === 'home'
                          ? 'Living Here ✓'
                          : item.category === 'car'
                            ? 'Driving ✓'
                            : 'Equipped ✓'
                        : owned
                          ? isEquipable
                            ? item.category === 'home'
                              ? 'Move In'
                              : item.category === 'car'
                                ? 'Drive This'
                                : 'Equip'
                            : 'Owned ✓'
                          : `Buy (🪙 ${formatCompactCount(item.price)})`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'profile' && (
          <div className="career-grid">
            <div className="career-card">
              <h3>Player Profile</h3>
              <div className="profile-form">
                <label>
                  <span>Display Name</span>
                  <input
                    type="text"
                    maxLength={18}
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                  />
                </label>
                <label>
                  <span>Shirt Number (1–99)</span>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={numInput}
                    onChange={(e) => setNumInput(Number(e.target.value))}
                  />
                </label>
                <button
                  type="button"
                  className="primary-btn compact-btn"
                  onClick={() => onUpdateProfile({ name: nameInput, number: numInput })}
                >
                  Save Profile
                </button>
              </div>
              {career.trialSummary && (
                <div className="trial-log-box">
                  <strong>Career Log:</strong> {career.trialSummary}
                </div>
              )}
              <div className="profile-danger">
                <button type="button" className="secondary-btn compact-btn" onClick={onResetCareer}>
                  Reset Career Save
                </button>
              </div>
            </div>

            <div className="career-card">
              <h3>Career History</h3>
              <div className="mini-stats-row">
                <div>
                  <span>OVR</span>
                  <strong>{userOvr}/200</strong>
                </div>
                <div>
                  <span>Wage</span>
                  <strong>{career.wage}/m</strong>
                </div>
                <div>
                  <span>Style</span>
                  <strong>{club.styleLabel}</strong>
                </div>
                <div>
                  <span>Fans</span>
                  <strong>{career.followers}</strong>
                </div>
              </div>
              {career.clubHistory.length === 0 ? (
                <p className="career-muted">
                  Season 1 in progress. Completed seasons and transfers appear here.
                </p>
              ) : (
                <ul className="history-list">
                  {career.clubHistory.map((h, i) => (
                    <li key={i}>
                      Season {h.season}: <strong>{getClub(h.clubId).name}</strong> (
                      {career.leagues[h.leagueId].shortName}) — {h.goals}G · {h.avgRating} avg
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
