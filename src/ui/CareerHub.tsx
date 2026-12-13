import { FitPanel, PagedList, PanelTabs } from './PanelLayout';
import React, { useEffect, useRef, useState } from 'react';
import interviewIllustration from '../assets/interview-thumbnail.webp?inline';
import {
  FIRST_PRESS_QUESTION_ID,
  canTrainSkill,
  formatCompactCount,
  getCareerSocials,
  getLifestylePerks,
  getNextUserFixture,
  getPendingFirstPressQuestion,
  getShopItemBenefit,
  getSocialFameTier,
  getSocialImpactSummary,
  getUserClubSquad,
  getUserLeaguePosition,
  hasTrainingUpgrade,
  LEGEND_FAREWELL_POST_ID,
  sortStandings,
} from '../career/careerEngine';
import { getClub, LEAGUE_ORDER, SHOP_ITEMS } from '../career/clubs';
import { getCoachGoal, getCoachGoalBonus } from '../career/coachGoals';
import { RIVAL_ART } from '../career/rivalry';
import { TRICK_BOOTS_ID } from '../engine/constants';
import { SHOP_CATEGORY_GROUPS } from '../career/lifestyleShop';
import { canSignSponsor, getSponsorBrand, sponsorsAvailable, SPONSOR_BRANDS } from '../career/sponsors';
import { CareerState, CareerTip, CupBracketMatch, FeedPost, LeagueId, ShopItem, UpgradeKey } from '../career/types';
import { CareerCoach, CareerPlaybook, type HubTab, nextTip, sponsorLock } from './CareerCoach';
import { CareerSaveExport } from './CareerSaveTransfer';
import {
  getAgeAttributeCap,
  getAttributeUpgradeCost,
  getUserOverallRating,
  USER_ATTRIBUTE_KEYS,
  USER_ATTRIBUTE_META,
} from '../engine/attributes';
import { BootsShowcaseCard, MangaPlayerPortrait } from './MangaPlayerPortrait';
import { MyCribShowcase } from './MyCribShowcase';
import { MatchdayScout } from './MatchdayScout';
import { PurchaseRevealModal } from './PurchaseRevealModal';

interface CareerHubProps {
  career: CareerState;
  initialTab?: HubTab;
  onPlayNextMatch: () => void;
  onOpenTransfers: () => void;
  onUpgrade: (key: UpgradeKey) => CareerState | null;
  onPractice: () => void;
  onDismissTip: (tip: CareerTip) => void;
  onBuyOrEquip: (itemId: string) => void;
  onReplyPost: (postId: string, replyId: string) => void;
  onSignSponsor: (brandId: string) => void;
  onRetireCareer: () => void;
  onUpdateProfile: (patch: { name?: string; number?: number }) => void;
  onReturnTitle: () => void;
  onResetCareer: () => void;
  onImportSave: () => void;
  musicMuted: boolean;
  onToggleMusic: () => void;
  canInstallApp?: boolean;
  onInstallApp?: () => void;
  onUpdateApp?: () => void;
  onOpenSettings: () => void;
  onOpenReplayAlbum: () => void;
  updateStatus?: string | null;
}

const TAB_BG_BY_ID: Record<HubTab, string> = {
  home: './assets/career-locker.jpg',
  squad: './assets/hero-title.jpg',
  training: './assets/menu-training.jpg',
  feed: './assets/menu-social.jpg',
  shop: './assets/menu-shop-lifestyle.jpg',
  profile: './assets/creator-manga-bg.jpg',
};

function getShopRarityClass(price: number): string {
  if (price >= 250_000) return 'rarity-goat';
  if (price >= 15_000) return 'rarity-epic';
  if (price >= 1_200) return 'rarity-pro';
  return 'rarity-street';
}

function getPressIllustration(postId: string): string {
  if (postId.startsWith('rival-')) return RIVAL_ART;
  if (postId === LEGEND_FAREWELL_POST_ID) return 'story-farewell.webp';
  if (postId === 'wonderkid_callout' || postId.startsWith('sponsor_')) return 'story-debut.webp';
  if (postId.startsWith('cup_')) return 'cup-banner.jpg';
  if (postId.startsWith('cl_')) return 'ucl-banner.jpg';
  if (postId.startsWith('intl_')) return 'intl-callup.jpg';
  if (postId.startsWith('season_awards_')) return 'manga-mvp.jpg';
  return 'manga-goal.jpg';
}

function FeedPostCard({ post, onReply }: { post: FeedPost; onReply: CareerHubProps['onReplyPost'] }) {
  const isInterview = post.id === FIRST_PRESS_QUESTION_ID;
  const firstQuestion = isInterview && !post.selectedReply;
  return (
    <article className={`feed-post role-${post.role} ${post.role === 'media' ? 'story-clipping' : 'aaa-comic-post'}${firstQuestion ? ' first-press-question' : ''}`}>
      <div className="feed-post-head">
        <strong>{post.author}</strong>
        <span className="feed-handle">{post.handle}</span>
        <span className="feed-tag">{post.matchTag}</span>
      </div>
      {post.role === 'media' ? (
        <div className="story-clipping-body">
          <img
            src={isInterview ? interviewIllustration : `./assets/${getPressIllustration(post.id)}`}
            alt=""
            loading={firstQuestion ? 'eager' : 'lazy'}
            decoding="async"
          />
          <p>{post.body}</p>
        </div>
      ) : <p>{post.body}</p>}
      {post.selectedReply ? (
        <div className="feed-replied">
          ✓ Replied: &ldquo;{post.selectedReply}&rdquo;
        </div>
      ) : post.replyOptions && post.replyOptions.length > 0 ? (
        <div className="feed-replies">
          {post.replyOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className="reply-btn aaa-reply-pill"
              onClick={() => onReply(post.id, opt.id)}
            >
              💬 &ldquo;{opt.text}&rdquo; <strong>+{opt.followerBonus} Fans</strong>
            </button>
          ))}
        </div>
      ) : null}
    </article>
  );
}

export const CareerHub: React.FC<CareerHubProps> = ({
  career,
  initialTab = 'home',
  onPlayNextMatch,
  onOpenTransfers,
  onUpgrade,
  onPractice,
  onDismissTip,
  onBuyOrEquip,
  onReplyPost,
  onSignSponsor,
  onRetireCareer,
  onUpdateProfile,
  onReturnTitle,
  onResetCareer,
  onImportSave,
  musicMuted,
  onToggleMusic,
  canInstallApp,
  onInstallApp,
  onUpdateApp,
  onOpenSettings,
  onOpenReplayAlbum,
  updateStatus,
}) => {
  const [tab, setTab] = useState<HubTab>(initialTab);
  const [shopGroupId, setShopGroupId] = useState<string>('gear');
  const [shopView, setShopView] = useState<'store' | 'crib'>('store');
  const [matchPage, setMatchPage] = useState<'match' | 'tables' | 'brief'>('match');
  const [squadPage, setSquadPage] = useState<'lineup' | 'scorers'>('lineup');
  const [profilePage, setProfilePage] = useState<'trophies' | 'seasons' | 'edit' | 'save' | 'guide'>('trophies');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeMenu = () => {
    setMenuOpen(false);
    requestAnimationFrame(() => menuButton.current?.focus({ preventScroll: true }));
  };
  const scrollable = tab === 'training' || tab === 'shop' || tab === 'feed';
  const Stage = scrollable ? React.Fragment : FitPanel;
  const shopCategories = tab === 'shop' ? SHOP_CATEGORY_GROUPS.map(group => {
    const items = SHOP_ITEMS.filter(item => group.categories.includes(item.category));
    const owned = items.filter(item => career.ownedItemIds.includes(item.id)).length;
    return { ...group, owned, total: items.length };
  }) : [];
  const [hiddenTipTab, setHiddenTipTab] = useState<HubTab | null>(null);
  const exploring = (tab === 'home' && matchPage !== 'match') ||
    (tab === 'squad' && squadPage !== 'lineup') || (tab === 'profile' && profilePage !== 'trophies');
  const tip = hiddenTipTab === tab || exploring ? undefined : nextTip(career, tab);
  const showTab = (destination: HubTab) => {
    if (destination === 'shop') {
      setShopView('store');
      setShopGroupId('gear');
    }
    setMenuOpen(false);
    setMatchPage('match');
    setSquadPage('lineup');
    setProfilePage('trophies');
    setTab(destination);
  };
  const [revealedItem, setRevealedItem] = useState<ShopItem | null>(null);
  const [rightPanel, setRightPanel] = useState<'league' | 'cup' | 'ucl'>(() =>
    career.cupMatch?.active ? 'cup' : career.championsLeague?.active ? 'ucl' : 'league',
  );
  const [cupStageTab, setCupStageTab] = useState<'r1' | 'r16' | 'ko'>('r1');
  const [uclStageTab, setUclStageTab] = useState<'r16' | 'ko'>('r16');
  const [tableLeague, setTableLeague] = useState<LeagueId>(career.leagueId);
  const [nameInput, setNameInput] = useState<string>(career.profile.name);
  const [numInput, setNumInput] = useState<number>(career.profile.number);
  const [justUpgradedKey, setJustUpgradedKey] = useState<string | null>(null);
  const [guidedKickoff, setGuidedKickoff] = useState(false);
  const kickoffNoteRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (tab !== 'home' || !guidedKickoff) return;
    const note = kickoffNoteRef.current;
    note?.focus({ preventScroll: true });
  }, [tab, guidedKickoff]);

  useEffect(() => {
    if (career.cupMatch?.active) {
      setRightPanel('cup');
      const st = career.cupMatch.stageIndex ?? 0;
      setCupStageTab(st === 0 ? 'r1' : st === 1 ? 'r16' : 'ko');
    } else if (career.championsLeague?.active) {
      setRightPanel('ucl');
      setUclStageTab(career.championsLeague.stageIndex === 0 ? 'r16' : 'ko');
    }
  }, [
    career.cupMatch?.active,
    career.cupMatch?.stageIndex,
    career.championsLeague?.active,
    career.championsLeague?.stageIndex,
  ]);

  const club = getClub(career.clubId);
  const coachGoal = getCoachGoal(club);
  const league = career.leagues[career.leagueId];
  const userPos = getUserLeaguePosition(career);
  const nextFix = getNextUserFixture(career);
  const activeCupOpp = career.cupMatch?.active ? getClub(career.cupMatch.opponentClubId) : null;
  const activeClOpp =
    !activeCupOpp && career.championsLeague?.active && career.championsLeague.opponentClubId
      ? getClub(career.championsLeague.opponentClubId)
      : null;
  const canKickOff = !career.pendingTransfers && Boolean(activeCupOpp || activeClOpp || nextFix);
  const guideToMatchday = tip === 'upgrade' && canKickOff && !career.internationalTournament;
  const upcomingOpponent = activeCupOpp ?? activeClOpp ?? nextFix?.opponent;
  const showKickoffHint = tab === 'home' && guidedKickoff && canKickOff;

  const cupWonThisSeason = career.cupMatch?.championClubId === career.clubId;
  const cupInFinal = Boolean(career.cupMatch?.active && (career.cupMatch.stageIndex ?? 0) === 4);
  const cupArtPath = cupWonThisSeason
    ? './assets/cup-win.jpg'
    : cupInFinal
      ? './assets/cup-final.jpg'
      : './assets/cup-banner.jpg';

  const uclWonThisSeason = career.championsLeague?.championClubId === career.clubId;
  const uclInFinal = Boolean(
    career.championsLeague?.active && career.championsLeague.stageIndex === 3,
  );
  const uclArtPath = uclWonThisSeason
    ? './assets/ucl-win.jpg'
    : uclInFinal
      ? './assets/ucl-final.jpg'
      : './assets/ucl-banner.jpg';

  const ambientBgSrc =
    tab === 'home'
      ? rightPanel === 'cup' || activeCupOpp
        ? cupArtPath
        : rightPanel === 'ucl' || activeClOpp
          ? uclArtPath
          : TAB_BG_BY_ID.home
      : TAB_BG_BY_ID[tab];
  const viewedLeague = career.leagues[tableLeague];
  const sortedRows = sortStandings(viewedLeague.standings);
  const userOvr = getUserOverallRating(career.attributes);
  const squad = getUserClubSquad(career);
  const socials = getCareerSocials(career);
  const fame = getSocialFameTier(career.followers);
  const socialImpact = getSocialImpactSummary(career);
  const lifestylePerks = getLifestylePerks(career);
  const activeHome = SHOP_ITEMS.find((i) => i.id === (career.activeHomeId ?? 'home_parents'));
  const activeRide = SHOP_ITEMS.find((i) => i.id === (career.activeRideId ?? 'car_bicycle'));
  const totalNetWorth = lifestylePerks.totalNetWorth;

  const handleShopItemClick = (item: ShopItem) => {
    const wasOwned = career.ownedItemIds.includes(item.id);
    onBuyOrEquip(item.id);
    if (!wasOwned && career.coins >= item.price) {
      setRevealedItem(item);
    }
  };
  const topScorers = [...(viewedLeague.topScorers ?? [])]
    .sort((a, b) => b.goals - a.goals)
    .slice(0, 10);

  const avgRating =
    career.seasonStats.appearances > 0
      ? (career.seasonStats.ratingSum / career.seasonStats.appearances).toFixed(1)
      : '—';
  const trustPct = Math.max(0, Math.min(100, career.coachTrust ?? 65));
  const unreadFeedReplies = career.feed.filter(
    (p) => !p.selectedReply && p.replyOptions && p.replyOptions.length > 0,
  ).length;
  const firstInterview = getPendingFirstPressQuestion(career);
  const trainingAvailable = hasTrainingUpgrade(career);
  const sponsorOfferAvailable = SPONSOR_BRANDS.some(brand => canSignSponsor(career, brand));
  const pendingTabAction: Partial<Record<HubTab, string>> = {
    home: career.pendingTransfers ? 'Contract offers' : undefined,
    training: trainingAvailable ? 'Upgrades available' : undefined,
    feed: firstInterview ? 'New interview' : sponsorOfferAvailable ? 'Sponsor available' : unreadFeedReplies ? 'Replies available' : undefined,
    shop: nextTip(career, 'shop') === 'shopping' ? 'Shop tutorial' : undefined,
  };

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

  const showGuidedKickoff = () => {
    setGuidedKickoff(true);
    showTab('home');
  };

  const handleTriggerUpgrade = (key: UpgradeKey) => {
    const updated = onUpgrade(key);
    if (!updated) return;
    if (guideToMatchday && updated.academy.tips.includes('upgrade')) {
      showGuidedKickoff();
      return;
    }
    setJustUpgradedKey(key);
    window.setTimeout(() => {
      setJustUpgradedKey((curr) => (curr === key ? null : curr));
    }, 520);
  };

  const handleKickoff = () => {
    if ((guidedKickoff || tip === 'matchday') && !career.academy.tips.includes('matchday')) {
      onDismissTip('matchday');
    }
    onPlayNextMatch();
  };

  return (
    <div className="career-shell aaa-manga-hub" data-tab={tab}>
      {/* Dynamic Ambient Manga Backdrop */}
      <img key={ambientBgSrc} src={ambientBgSrc} alt="" className="hub-ambient-bg" decoding="async" fetchPriority="low" />
      <div className="hub-ambient-vignette" />
      <div className="manga-halftone-layer" />
      <div className="manga-speedlines-layer" />

      {/* AAA Shonen Command Topbar */}
      <div className="career-topbar career-hero-header aaa-hub-topbar" inert={menuOpen}>
        <img src="./assets/career-locker.jpg" alt="" className="career-header-bg" />
        <div className="career-header-scrim" />

        <div className="career-header-left">
          <div
            className="fifa-mini-card aaa-ovr-shield"
            style={{ borderColor: club.kit.primary }}
            onClick={() => setTab('training')}
            title="Open Training Lab"
          >
            <span className="fifa-mini-ovr">{userOvr}</span>
            <span className="fifa-mini-pos">OVR</span>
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
                <strong>{career.profile.name}</strong> ({career.profile.nationality} · Age{' '}
                {career.profile.age}) · S{career.season} ·{' '}
                <strong style={{ color: '#fde047' }}>
                  {career.squadRole === 'sub' ? 'Impact Sub' : 'Starter'}
                </strong>
              </div>
              <div className="hub-trust-meter" title={`Coach Trust: ${trustPct}%`}>
                <span>TRUST {trustPct}%</span>
                <div className="hub-trust-track">
                  <div
                    className="hub-trust-fill"
                    style={{
                      width: `${trustPct}%`,
                      background:
                        trustPct >= 70 ? '#4ade80' : trustPct >= 40 ? '#facc15' : '#ef4444',
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="career-resources aaa-resources">
          <button
            type="button"
            className="res-chip coins res-btn"
            onClick={() => setTab('shop')}
            title="Open Lifestyle & Gear Emporium"
          >
            🪙 <strong>{formatCompactCount(career.coins)}</strong>
          </button>
          <button
            type="button"
            className="res-chip tp res-btn"
            onClick={() => setTab('training')}
            title="Spend Training Points"
          >
            ⚡ <strong>{career.trainingPoints} TP</strong>
          </button>
          <button
            type="button"
            className="res-chip followers res-btn"
            onClick={() => setTab('feed')}
            title="View Social Media Empire"
          >
            🔥 <strong>{formatCompactCount(career.followers)}</strong>
          </button>
          <button type="button" ref={menuButton} className="ghost-btn compact-btn hub-menu-toggle" aria-haspopup="dialog" aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}>☰ Menu</button>
        </div>
      </div>

      {menuOpen && <div className="hub-menu-screen" role="dialog" aria-label="Career menu" aria-modal="true"
        onKeyDown={e => { if (e.key === 'Escape') closeMenu(); }}>
        <div className="hub-menu-shade" onClick={closeMenu} />
        <div className="hub-menu-actions">
          <button
            type="button"
            className="ghost-btn compact-btn"
            aria-label="Menu music"
            aria-pressed={!musicMuted}
            onClick={onToggleMusic}
          >
            ♫ Music {musicMuted ? 'Off' : 'On'}
          </button>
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
          {updateStatus && <span className="hero-update-status" role="status">{updateStatus}</span>}
          <button type="button" className="ghost-btn compact-btn" onClick={onOpenSettings}>Options</button>
          <button type="button" className="ghost-btn compact-btn" onClick={onReturnTitle}>
            ⬅ Title
          </button>
          <button type="button" className="primary-btn compact-btn" autoFocus onClick={closeMenu}>Back</button>
        </div>
      </div>}

      {/* Skewed Manga Slash Navigation Bar */}
      <div className="career-tabs aaa-slash-tabs" inert={menuOpen}>
        {(
          [
            ['home', '01', '⚡ Matchday'],
            ['squad', '02', '👥 Squad & Boot'],
            ['training', '03', `🔥 Lab (${userOvr})`],
            ['feed', '04', '📣 Social & Scout'],
            ['shop', '05', '💎 Emporium'],
            ['profile', '06', '🏆 Dossier'],
          ] as Array<[HubTab, string, string]>
        ).map(([id, code, label]) => (
          <button
            key={id}
            type="button"
            className={`career-tab-btn aaa-tab-btn ${tab === id ? 'active' : ''}${pendingTabAction[id] ? ' has-tab-action' : ''}`}
            aria-current={tab === id ? 'page' : undefined}
            aria-label={pendingTabAction[id] ? `${label}. ${pendingTabAction[id]}` : undefined}
            onClick={() => showTab(id)}
          >
            <small className="tab-idx">{code}</small>
            <span className="tab-full">{label}</span>
            <span className="tab-short">{{ home: 'Play', squad: 'Squad', training: 'Lab', feed: 'Social', shop: 'Shop', profile: 'Dossier' }[id]}</span>
            {pendingTabAction[id] && <span className="tab-action-marker" aria-hidden="true">!</span>}
            {id === 'home' && career.pendingTransfers && (
              <span className="tab-notify-dot hot">OFFERS!</span>
            )}
            {id === 'training' && career.trainingPoints > 0 && (
              <span className="tab-notify-dot">+{career.trainingPoints}</span>
            )}
            {id === 'feed' && unreadFeedReplies > 0 && (
              <span className="tab-notify-dot cyan">{unreadFeedReplies}</span>
            )}
          </button>
        ))}
      </div>

      {/* Animated Tab Stage */}
      <div className={`career-body aaa-hub-stage ${scrollable ? 'hub-list' : 'hub-page'}`} key={tab} inert={menuOpen}>
        <Stage>
        {tip && !showKickoffHint && <CareerCoach career={career} tab={tab} tip={tip} navigate={showTab}
          finishTraining={guideToMatchday ? () => { onDismissTip('upgrade'); showGuidedKickoff(); } : undefined}
          offers={onOpenTransfers} dismiss={() => { setHiddenTipTab(tab); onDismissTip(tip); }} />}
        {tab === 'feed' && firstInterview && <FeedPostCard post={firstInterview} onReply={onReplyPost} />}
        {tab === 'home' && (
          <div className="matchday-pages" data-view={matchPage}>
            <PanelTabs label="Matchday" active={matchPage} onChange={setMatchPage}
              options={canKickOff || career.lastMatchReward
                ? [['match', 'Next up'], ['tables', 'League & cups'], ['brief', 'Match brief']]
                : [['match', 'Next up'], ['tables', 'League & cups']]} />
            <div className="aaa-matchday-layout">
            {/* Left Showcase: Live Recolored Anime Striker Card + Active Flex Status */}
            <div className="aaa-matchday-hero-col">
              <div className="aaa-hub-portrait-box">
                <MangaPlayerPortrait
                  name={career.profile.name}
                  number={career.profile.number}
                  nationality={career.profile.nationality}
                  skinTone={career.profile.skinTone}
                  hairStyle={career.profile.hairStyle}
                  hairColor={career.profile.hairColor}
                  bootColor={career.profile.bootColor}
                  jerseyColor={club.kit.primary}
                  badgeText={`S${career.season} · AGE ${career.profile.age} · ${userOvr}/200 OVR`}
                />
              </div>
              <div className="aaa-lifestyle-mini-strip">
                <span
                  onClick={() => {
                    setTab('shop');
                    setShopView('crib');
                  }}
                  title="Inspect My Crib & Estate"
                >
                  🏠 {activeHome?.name ?? "Parents' House"}
                </span>
                <span
                  onClick={() => {
                    setTab('shop');
                    setShopView('crib');
                  }}
                  title="Inspect My Garage"
                >
                  🚗 {activeRide?.name ?? 'Old Bicycle'}
                </span>
              </div>
            </div>

            {/* Center Showcase: Explosive Manga VS Poster Card */}
            <div className="career-card next-match-card aaa-vs-poster-card">
              <div className="fixture-details">
              {career.pendingTransfers ? (
                <div className="aaa-transfer-ready-box">
                  <span className="aaa-comic-tag hot">★ SEASON {career.season} COMPLETE ★</span>
                  <h2 className="aaa-poster-title">TRANSFER WINDOW OPEN!!</h2>
                  <p className="career-muted">
                    See your season stats and choose a club for Season {career.season + 1}.
                  </p>
                  <button
                    type="button"
                    className="manga-cta-btn play-next-btn"
                    onClick={onOpenTransfers}
                  >
                    ✍ RECAP &amp; OFFERS ⚡
                  </button>
                </div>
              ) : activeCupOpp ? (
                <>
                  <div className="poster-stage-banner cup-stage-banner">
                    <img src={cupArtPath} alt="Arena Cup" className="poster-stage-img" />
                    <div className="poster-stage-scrim" />
                    <div className="poster-stage-overlay">
                      <span className="aaa-comic-tag hot">
                        {cupInFinal
                          ? '🔥 GRAND FINAL SHOWDOWN!!'
                          : `🏆 ${career.cupMatch!.roundName.toUpperCase()}`}
                      </span>
                      <span className="style-tag">{activeCupOpp.styleLabel}</span>
                    </div>
                  </div>

                  <div
                    className="aaa-vs-arena"
                    style={
                      {
                        '--home-col': club.kit.primary,
                        '--away-col': activeCupOpp.kit.primary,
                      } as React.CSSProperties
                    }
                  >
                    <div className="aaa-vs-club">
                      <span className="aaa-club-crest" style={{ backgroundColor: club.kit.primary }}>
                        {club.short}
                      </span>
                      <strong>{club.name}</strong>
                      <small>PWR {club.teamBudget}</small>
                    </div>
                    <div className="aaa-vs-flash">
                      <span>VS</span>
                    </div>
                    <div className="aaa-vs-club">
                      <span
                        className="aaa-club-crest"
                        style={{ backgroundColor: activeCupOpp.kit.primary }}
                      >
                        {activeCupOpp.short}
                      </span>
                      <strong>{activeCupOpp.name}</strong>
                      <small className="gold-txt">
                        {activeCupOpp.leagueId.toUpperCase()} · PWR {activeCupOpp.teamBudget}
                      </small>
                    </div>
                  </div>

                  {activeCupOpp.leagueId === 'div1' && (
                    <div className="aaa-mission-banner gold-mission">
                      <span className="mission-tag">🏆 GIANT-KILLER BOUNTY</span>
                      <p>
                        Score a goal for <strong>+150 Coins, +3 TP and +450 Fans</strong>
                        {career.leagueId !== 'div1' && !career.scoutInterest.active && ' and interest from a higher-division scout'}.
                      </p>
                    </div>
                  )}
                </>
              ) : activeClOpp ? (
                <>
                  <div className="poster-stage-banner ucl-stage-banner">
                    <img src={uclArtPath} alt="Champions League" className="poster-stage-img" />
                    <div className="poster-stage-scrim" />
                    <div className="poster-stage-overlay">
                      <span className="aaa-comic-tag ucl">
                        {uclInFinal
                          ? '⭐ CHAMPIONS LEAGUE FINAL!!'
                          : `⭐ ${career.championsLeague!.roundName.toUpperCase()}`}
                      </span>
                      <span className="style-tag">{activeClOpp.styleLabel}</span>
                    </div>
                  </div>

                  <div
                    className="aaa-vs-arena ucl-vs-arena"
                    style={
                      {
                        '--home-col': club.kit.primary,
                        '--away-col': activeClOpp.kit.primary,
                      } as React.CSSProperties
                    }
                  >
                    <div className="aaa-vs-club">
                      <span className="aaa-club-crest" style={{ backgroundColor: club.kit.primary }}>
                        {club.short}
                      </span>
                      <strong>{club.name}</strong>
                      <small>PWR {club.teamBudget}</small>
                    </div>
                    <div className="aaa-vs-flash">
                      <span>VS</span>
                    </div>
                    <div className="aaa-vs-club">
                      <span
                        className="aaa-club-crest"
                        style={{ backgroundColor: activeClOpp.kit.primary }}
                      >
                        {activeClOpp.short}
                      </span>
                      <strong>{activeClOpp.name}</strong>
                      <small className="gold-txt">UCL ELITE · PWR {activeClOpp.teamBudget}</small>
                    </div>
                  </div>

                  <div className="aaa-mission-banner ucl-mission">
                    <span className="mission-tag">⭐ ARENA CHAMPIONS LEAGUE NIGHT</span>
                    <p>
                      {uclInFinal ? 'Win the trophy' : 'Win to advance'} and earn coins, TP and fans!
                    </p>
                  </div>
                </>
              ) : nextFix ? (
                <>
                  <div className="next-match-head">
                    <span className="aaa-comic-tag cyan">
                      ⚡ ROUND {nextFix.round} / 14 · {nextFix.isHome ? 'HOME ARENA' : 'AWAY TRIP'}
                    </span>
                    <span className="style-tag">{nextFix.opponent.styleLabel}</span>
                  </div>

                  <div
                    className="aaa-vs-arena"
                    style={
                      {
                        '--home-col': club.kit.primary,
                        '--away-col': nextFix.opponent.kit.primary,
                      } as React.CSSProperties
                    }
                  >
                    <div className="aaa-vs-club">
                      <span className="aaa-club-crest" style={{ backgroundColor: club.kit.primary }}>
                        {club.short}
                      </span>
                      <strong>{club.name}</strong>
                      <small>PWR {club.teamBudget}</small>
                    </div>
                    <div className="aaa-vs-flash">
                      <span>VS</span>
                    </div>
                    <div className="aaa-vs-club">
                      <span
                        className="aaa-club-crest"
                        style={{ backgroundColor: nextFix.opponent.kit.primary }}
                      >
                        {nextFix.opponent.short}
                      </span>
                      <strong>{nextFix.opponent.name}</strong>
                      <small>PWR {nextFix.opponent.teamBudget}</small>
                    </div>
                  </div>

                  <div className="aaa-mission-banner">
                    <span className="mission-tag">🎯 Bonus +{getCoachGoalBonus(career.leagueId)} coins</span>
                    <p>{coachGoal.targets.map(target => target.instruction).join(' or ')}.</p>
                    {career.benchedNextMatch ? (
                      <div className="mission-sub-alert warn">
                        You’ll join in the second half.
                      </div>
                    ) : career.squadRole === 'sub' ? (
                      <div className="mission-sub-alert">
                        <strong>Second-half sub</strong> · Trust {trustPct}% (70% to start)
                      </div>
                    ) : null}
                  </div>
                </>
              ) : null}

              {showKickoffHint && (
                <p id="career-kickoff-note" className="career-kickoff-note" ref={kickoffNoteRef} tabIndex={-1}>
                  Press <strong>Kick Off</strong> to start the next match.
                </p>
              )}
              {canKickOff && (
                <button
                  type="button"
                  className={`manga-cta-btn play-next-btn${activeClOpp ? ' ucl-cta-btn' : ''}`}
                  aria-describedby={showKickoffHint ? 'career-kickoff-note' : undefined}
                  onClick={handleKickoff}
                >
                  {activeCupOpp
                    ? '🏆 KICK OFF CUP MATCH'
                    : activeClOpp
                      ? '⭐ KICK OFF CHAMPIONS LEAGUE'
                      : '⚡ KICK OFF'}
                </button>
              )}

              </div>
              <div className="match-brief">
              {canKickOff && upcomingOpponent && (
                <MatchdayScout career={career} opponent={upcomingOpponent}
                  competition={activeCupOpp ? 'cup' : activeClOpp ? 'champions' : 'league'} />
              )}
              {career.lastMatchReward && (
                <div className="last-reward-bar aaa-last-recap">
                  <div className="aaa-last-scoreline">
                    <span className={`res-badge res-${career.lastMatchReward.result}`}>
                      {career.lastMatchReward.result}
                    </span>
                    <strong>
                      {career.lastMatchReward.isInternational
                        ? '🌍 Intl'
                        : career.lastMatchReward.isChampionsLeague
                          ? '⭐ UCL'
                          : career.lastMatchReward.isCup
                            ? '🏆 Cup'
                            : `R${career.lastMatchReward.round}`}{' '}
                      · {career.lastMatchReward.homeScore}–{career.lastMatchReward.awayScore} vs{' '}
                      {career.lastMatchReward.opponentName}
                    </strong>
                    {career.lastMatchReward.mvpAward?.won && (
                      <span className="mvp-tiny-tag">★ MVP</span>
                    )}
                  </div>
                  <div className="reward-chips">
                    <span>⭐ {career.lastMatchReward.rating.toFixed(1)}</span>
                    <span className="chip-gold">🪙 +{career.lastMatchReward.coinsEarned}</span>
                    <span className="chip-green">⚡ +{career.lastMatchReward.tpEarned} TP</span>
                    <span className="chip-cyan">🔥 +{career.lastMatchReward.followersDelta}</span>
                  </div>
                  {career.lastMatchReward.scoutUpdate && (
                    <div className="scout-alert-inline">📡 {career.lastMatchReward.scoutUpdate}</div>
                  )}
                </div>
              )}
              </div>
            </div>

            {/* Right Showcase: League Table | Full 28-Club Cup | 16-Club Champions League */}
            <div className="career-card standings-card aaa-standings-panel">
              <div className="tourney-panel-switcher">
                <button
                  type="button"
                  className={`tourney-switch-btn ${rightPanel === 'league' ? 'active' : ''}`}
                  onClick={() => setRightPanel('league')}
                >
                  📊 League
                </button>
                <button
                  type="button"
                  className={`tourney-switch-btn ${rightPanel === 'cup' ? 'active' : ''} ${career.cupMatch?.active ? 'pulse-gold' : ''}`}
                  onClick={() => setRightPanel('cup')}
                >
                  🏆 Cup (28)
                </button>
                <button
                  type="button"
                  className={`tourney-switch-btn ${rightPanel === 'ucl' ? 'active' : ''} ${career.championsLeague?.active ? 'pulse-ucl' : ''}`}
                  onClick={() => setRightPanel('ucl')}
                >
                  ⭐ UCL (16)
                </button>
              </div>

              {rightPanel === 'cup' ? (
                <div className="cup-bracket-card">
                  <div className="tourney-mini-banner cup-banner-strip">
                    <img src={cupArtPath} alt="" className="tourney-mini-banner-img" loading="lazy" decoding="async" />
                    <div className="tourney-mini-banner-scrim" />
                    <div className="tourney-mini-banner-row">
                      <div>
                        <span className="tourney-mini-kicker">
                          {cupWonThisSeason
                            ? '🏆 CHAMPIONS!!'
                            : cupInFinal
                              ? '🔥 FINAL STAGE!!'
                              : 'ALL 28 DOMESTIC CLUBS'}
                        </span>
                        <h3 style={{ color: '#fde047', margin: 0 }}>🏆 Arena Cup</h3>
                      </div>
                      {career.cupMatch && (
                        <div className="league-toggle">
                          <button
                            type="button"
                            className={`mini-tab ${cupStageTab === 'r1' ? 'active' : ''}`}
                            onClick={() => setCupStageTab('r1')}
                          >
                            R1 (28)
                          </button>
                          <button
                            type="button"
                            className={`mini-tab ${cupStageTab === 'r16' ? 'active' : ''}`}
                            onClick={() => setCupStageTab('r16')}
                          >
                            R16
                          </button>
                          <button
                            type="button"
                            className={`mini-tab ${cupStageTab === 'ko' ? 'active' : ''}`}
                            onClick={() => setCupStageTab('ko')}
                          >
                            QF→🏆
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {!career.cupMatch ? (
                    <div className="aaa-empty-callout compact-callout">
                      <span>🏆</span>
                      <strong>All 28 Clubs Enter After Match 5!</strong>
                      <p className="career-muted">
                        Every club across Div 1–4 competes: 4 top Div 1 clubs earn a seeded R1 Bye,
                        and all 24 remaining clubs clash in Round 1 (lower-division clubs draw a Div
                        1 giant!). Open draw from R16 onward.
                      </p>
                    </div>
                  ) : cupStageTab === 'r1' ? (
                    <>
                      <div className="cup-mini-ties-grid">
                        {(career.cupMatch.round1 ?? []).map((m: CupBracketMatch) => {
                          const h = getClub(m.homeClubId);
                          const a = getClub(m.awayClubId);
                          const isUser = h.id === career.clubId || a.id === career.clubId;
                          return (
                            <div
                              key={m.id}
                              className={`bracket-match compact-tie ${isUser ? 'user-tie' : ''}`}
                            >
                              <div className={m.winnerClubId === h.id ? 'bracket-win' : ''}>
                                <span>
                                  {h.short} <small>{h.leagueId.toUpperCase()}</small>
                                </span>
                                <strong>{m.homeScore ?? '–'}</strong>
                              </div>
                              <div className={m.winnerClubId === a.id ? 'bracket-win' : ''}>
                                <span>
                                  {a.short} <small>{a.leagueId.toUpperCase()}</small>
                                </span>
                                <strong>{m.awayScore ?? '–'}</strong>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      {(career.cupMatch.r1Byes ?? []).length > 0 && (
                        <div className="cup-byes-strip">
                          <span>⭐ R1 Byes (Top 4 Div 1 → R16):</span>
                          <strong>
                            {(career.cupMatch.r1Byes ?? [])
                              .map((id) => getClub(id).short)
                              .join(' · ')}
                          </strong>
                        </div>
                      )}
                    </>
                  ) : cupStageTab === 'r16' ? (
                    (career.cupMatch.roundOf16 ?? []).length === 0 ? (
                      <div className="aaa-empty-callout compact-callout">
                        <span>🎲</span>
                        <strong>Round of 16 Open Draw Pending</strong>
                        <p className="career-muted">
                          Complete Round 1 — 12 R1 winners + 4 Div 1 byes enter an open 16-club
                          draw!
                        </p>
                      </div>
                    ) : (
                      <div className="cup-mini-ties-grid cols-2">
                        {(career.cupMatch.roundOf16 ?? []).map((m: CupBracketMatch) => {
                          const h = getClub(m.homeClubId);
                          const a = getClub(m.awayClubId);
                          const isUser = h.id === career.clubId || a.id === career.clubId;
                          return (
                            <div
                              key={m.id}
                              className={`bracket-match compact-tie ${isUser ? 'user-tie' : ''}`}
                            >
                              <div className={m.winnerClubId === h.id ? 'bracket-win' : ''}>
                                <span>
                                  {h.short} <small>{h.leagueId.toUpperCase()}</small>
                                </span>
                                <strong>{m.homeScore ?? '–'}</strong>
                              </div>
                              <div className={m.winnerClubId === a.id ? 'bracket-win' : ''}>
                                <span>
                                  {a.short} <small>{a.leagueId.toUpperCase()}</small>
                                </span>
                                <strong>{m.awayScore ?? '–'}</strong>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )
                  ) : (
                    <>
                      <div className="cup-bracket-grid">
                        <div className="bracket-col">
                          <div className="bracket-col-title">QF (8)</div>
                          {(career.cupMatch.quarterFinals && career.cupMatch.quarterFinals.length > 0
                            ? career.cupMatch.quarterFinals
                            : (Array.from({ length: 4 }, (_, i) => ({
                                id: `qf_tbd_${i}`,
                                homeClubId: '',
                                awayClubId: '',
                              })) as CupBracketMatch[])
                          ).map((m) => {
                            const h = m.homeClubId ? getClub(m.homeClubId) : null;
                            const a = m.awayClubId ? getClub(m.awayClubId) : null;
                            const isUser =
                              m.homeClubId === career.clubId || m.awayClubId === career.clubId;
                            return (
                              <div
                                key={m.id}
                                className={`bracket-match ${isUser ? 'user-tie' : ''}`}
                              >
                                <div className={h && m.winnerClubId === h.id ? 'bracket-win' : ''}>
                                  <span>{h ? h.short : 'R16 W'}</span>
                                  <strong>{m.homeScore ?? '–'}</strong>
                                </div>
                                <div className={a && m.winnerClubId === a.id ? 'bracket-win' : ''}>
                                  <span>{a ? a.short : 'R16 W'}</span>
                                  <strong>{m.awayScore ?? '–'}</strong>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <div className="bracket-col">
                          <div className="bracket-col-title">SF (4)</div>
                          {(career.cupMatch.semiFinals && career.cupMatch.semiFinals.length > 0
                            ? career.cupMatch.semiFinals
                            : ([
                                { id: 'sf_tbd_0', homeClubId: '', awayClubId: '' },
                                { id: 'sf_tbd_1', homeClubId: '', awayClubId: '' },
                              ] as CupBracketMatch[])
                          ).map((m) => {
                            const h = m.homeClubId ? getClub(m.homeClubId) : null;
                            const a = m.awayClubId ? getClub(m.awayClubId) : null;
                            const isUser =
                              m.homeClubId === career.clubId || m.awayClubId === career.clubId;
                            return (
                              <div
                                key={m.id}
                                className={`bracket-match ${isUser ? 'user-tie' : ''}`}
                              >
                                <div className={h && m.winnerClubId === h.id ? 'bracket-win' : ''}>
                                  <span>{h ? h.short : 'QF W'}</span>
                                  <strong>{m.homeScore ?? '–'}</strong>
                                </div>
                                <div className={a && m.winnerClubId === a.id ? 'bracket-win' : ''}>
                                  <span>{a ? a.short : 'QF W'}</span>
                                  <strong>{m.awayScore ?? '–'}</strong>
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
                            const isUser =
                              fm?.homeClubId === career.clubId || fm?.awayClubId === career.clubId;
                            return (
                              <div className={`bracket-match final-tie ${isUser ? 'user-tie' : ''}`}>
                                <div
                                  className={fm && h && fm.winnerClubId === h.id ? 'bracket-win' : ''}
                                >
                                  <span>{h ? h.short : 'SF 1'}</span>
                                  <strong>{fm?.homeScore ?? '–'}</strong>
                                </div>
                                <div
                                  className={fm && a && fm.winnerClubId === a.id ? 'bracket-win' : ''}
                                >
                                  <span>{a ? a.short : 'SF 2'}</span>
                                  <strong>{fm?.awayScore ?? '–'}</strong>
                                </div>
                              </div>
                            );
                          })()}
                          {career.cupMatch.championClubId && (
                            <div className="cup-champ-tag">
                              🏆 {getClub(career.cupMatch.championClubId).short}
                            </div>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              ) : rightPanel === 'ucl' ? (
                <div className="cup-bracket-card ucl-bracket-card">
                  <div className="tourney-mini-banner ucl-banner-strip">
                    <img src={uclArtPath} alt="" className="tourney-mini-banner-img" loading="lazy" decoding="async" />
                    <div className="tourney-mini-banner-scrim" />
                    <div className="tourney-mini-banner-row">
                      <div>
                        <span className="tourney-mini-kicker">
                          {uclWonThisSeason
                            ? '⭐ UCL CHAMPIONS!!'
                            : uclInFinal
                              ? '⭐ FINAL NIGHT!!'
                              : 'ELITE 16 WORLD SUPER-CLUBS'}
                        </span>
                        <h3 style={{ color: '#93c5fd', margin: 0 }}>⭐ Champions League</h3>
                      </div>
                      <div className="league-toggle">
                        <button
                          type="button"
                          className={`mini-tab ${uclStageTab === 'r16' ? 'active' : ''}`}
                          onClick={() => setUclStageTab('r16')}
                        >
                          R16 (16)
                        </button>
                        <button
                          type="button"
                          className={`mini-tab ${uclStageTab === 'ko' ? 'active' : ''}`}
                          onClick={() => setUclStageTab('ko')}
                        >
                          QF→⭐
                        </button>
                      </div>
                    </div>
                  </div>

                  {career.championsLeague ? (
                    <>
                      <div
                        className={`ucl-status-strip ${career.championsLeague.userQualified ? 'qualified' : ''}`}
                      >
                        {career.championsLeague.userQualified ? (
                          <span>
                            ⭐ <strong>QUALIFIED!</strong> {career.championsLeague.roundName}
                          </span>
                        ) : (
                          <span>
                            🔒 Finish <strong>Top 2 in Div 1</strong> to qualify (Live World Bracket)
                          </span>
                        )}
                        {(career.championsLeagueTrophies ?? 0) > 0 && (
                          <strong style={{ color: '#fde047' }}>
                            ⭐×{career.championsLeagueTrophies}
                          </strong>
                        )}
                      </div>

                      {uclStageTab === 'r16' ? (
                        <div className="cup-mini-ties-grid cols-2">
                          {career.championsLeague.roundOf16.map((m) => {
                            const h = getClub(m.homeClubId);
                            const a = getClub(m.awayClubId);
                            const isUser = h.id === career.clubId || a.id === career.clubId;
                            return (
                              <div
                                key={m.id}
                                className={`bracket-match compact-tie ucl-tie ${isUser ? 'user-tie' : ''}`}
                              >
                                <div className={m.winnerClubId === h.id ? 'bracket-win' : ''}>
                                  <span>{h.short}</span>
                                  <strong>{m.homeScore ?? '–'}</strong>
                                </div>
                                <div className={m.winnerClubId === a.id ? 'bracket-win' : ''}>
                                  <span>{a.short}</span>
                                  <strong>{m.awayScore ?? '–'}</strong>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="cup-bracket-grid">
                          <div className="bracket-col">
                            <div className="bracket-col-title">QF (8)</div>
                            {(career.championsLeague.quarterFinals.length > 0
                              ? career.championsLeague.quarterFinals
                              : (Array.from({ length: 4 }, (_, i) => ({
                                  id: `cl_qf_tbd_${i}`,
                                  homeClubId: '',
                                  awayClubId: '',
                                })) as CupBracketMatch[])
                            ).map((m) => {
                              const h = m.homeClubId ? getClub(m.homeClubId) : null;
                              const a = m.awayClubId ? getClub(m.awayClubId) : null;
                              const isUser =
                                m.homeClubId === career.clubId || m.awayClubId === career.clubId;
                              return (
                                <div
                                  key={m.id}
                                  className={`bracket-match ucl-tie ${isUser ? 'user-tie' : ''}`}
                                >
                                  <div className={h && m.winnerClubId === h.id ? 'bracket-win' : ''}>
                                    <span>{h ? h.short : 'R16 W'}</span>
                                    <strong>{m.homeScore ?? '–'}</strong>
                                  </div>
                                  <div className={a && m.winnerClubId === a.id ? 'bracket-win' : ''}>
                                    <span>{a ? a.short : 'R16 W'}</span>
                                    <strong>{m.awayScore ?? '–'}</strong>
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          <div className="bracket-col">
                            <div className="bracket-col-title">SF (4)</div>
                            {(career.championsLeague.semiFinals.length > 0
                              ? career.championsLeague.semiFinals
                              : ([
                                  { id: 'cl_sf_tbd_0', homeClubId: '', awayClubId: '' },
                                  { id: 'cl_sf_tbd_1', homeClubId: '', awayClubId: '' },
                                ] as CupBracketMatch[])
                            ).map((m) => {
                              const h = m.homeClubId ? getClub(m.homeClubId) : null;
                              const a = m.awayClubId ? getClub(m.awayClubId) : null;
                              const isUser =
                                m.homeClubId === career.clubId || m.awayClubId === career.clubId;
                              return (
                                <div
                                  key={m.id}
                                  className={`bracket-match ucl-tie ${isUser ? 'user-tie' : ''}`}
                                >
                                  <div className={h && m.winnerClubId === h.id ? 'bracket-win' : ''}>
                                    <span>{h ? h.short : 'QF W'}</span>
                                    <strong>{m.homeScore ?? '–'}</strong>
                                  </div>
                                  <div className={a && m.winnerClubId === a.id ? 'bracket-win' : ''}>
                                    <span>{a ? a.short : 'QF W'}</span>
                                    <strong>{m.awayScore ?? '–'}</strong>
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          <div className="bracket-col">
                            <div className="bracket-col-title">⭐ FINAL</div>
                            {(() => {
                              const fm = career.championsLeague.finalMatch;
                              const h = fm?.homeClubId ? getClub(fm.homeClubId) : null;
                              const a = fm?.awayClubId ? getClub(fm.awayClubId) : null;
                              const isUser =
                                fm?.homeClubId === career.clubId || fm?.awayClubId === career.clubId;
                              return (
                                <div
                                  className={`bracket-match final-tie ucl-tie ${isUser ? 'user-tie' : ''}`}
                                >
                                  <div
                                    className={
                                      fm && h && fm.winnerClubId === h.id ? 'bracket-win' : ''
                                    }
                                  >
                                    <span>{h ? h.short : 'SF 1'}</span>
                                    <strong>{fm?.homeScore ?? '–'}</strong>
                                  </div>
                                  <div
                                    className={
                                      fm && a && fm.winnerClubId === a.id ? 'bracket-win' : ''
                                    }
                                  >
                                    <span>{a ? a.short : 'SF 2'}</span>
                                    <strong>{fm?.awayScore ?? '–'}</strong>
                                  </div>
                                </div>
                              );
                            })()}
                            {career.championsLeague.championClubId && (
                              <div className="cup-champ-tag ucl-champ">
                                ⭐ {getClub(career.championsLeague.championClubId).short}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </>
                  ) : null}
                </div>
              ) : (
                <>
                  <div className="standings-head">
                    <h3>🏆 {viewedLeague.name}</h3>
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
                  <table className="standings-table aaa-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Club</th>
                        <th>PWR</th>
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
                        const isUclZone = tableLeague === 'div1' && idx < 2;
                        const isReleg = tableLeague !== 'div4' && idx === sortedRows.length - 1;
                        return (
                          <tr
                            key={row.clubId}
                            className={`${isUserClub ? 'user-row' : ''} ${isPromo || isUclZone ? 'promo-row' : ''} ${isReleg ? 'releg-row' : ''}`}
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
                      ? '🟢 1st Promoted to Div 3 · PWR = 6-player squad rating'
                      : tableLeague === 'div1'
                        ? '⭐ Top 2 = Champions League · 🏆 1st = Champions · 🔴 Last Relegated'
                        : '🟢 1st Promoted · 🔴 Last Relegated'}
                  </div>
                </>
              )}
            </div>
            </div>
          </div>
        )}

        {tab === 'squad' && (
          <div className="squad-pages" data-view={squadPage}>
            <PanelTabs label="Squad" active={squadPage} onChange={setSquadPage}
              options={[['lineup', 'Lineup'], ['scorers', 'Top scorers']]} />
          <div className="career-grid">
            <div className="career-card">
              <div className="section-head">
                <div>
                  <span className="eyebrow">TACTICAL 6V6 LINEUP</span>
                  <h3>
                    {club.name} · Squad Power {club.teamBudget}
                  </h3>
                </div>
                <span className="style-tag">{club.styleLabel}</span>
              </div>

              <div className="aaa-squad-cards">
                {squad.map((p, idx) => (
                  <div key={idx} className={`aaa-squad-slot ${p.isUser ? 'is-user' : ''}`}>
                    <div
                      className="squad-num-badge"
                      style={{ backgroundColor: p.isUser ? '#facc15' : club.kit.primary }}
                    >
                      #{p.number}
                    </div>
                    <div className="squad-slot-info">
                      <div className="squad-slot-top">
                        <span className="squad-role-pill">{p.role}</span>
                        <strong>
                          {p.name} {p.isUser ? '★ YOU' : ''}
                        </strong>
                      </div>
                      <div className="squad-ovr-bar">
                        <div
                          className="squad-ovr-fill"
                          style={{ width: `${Math.min(100, (p.ovr / 200) * 100)}%` }}
                        />
                      </div>
                    </div>
                    <div className="squad-ovr-num">
                      <strong>{p.ovr}</strong>
                      <small>/200</small>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="career-card">
              <div className="standings-head">
                <div>
                  <span className="eyebrow">GOLDEN BOOT RACE</span>
                  <h3>⚽ {viewedLeague.name} Top Scorers</h3>
                </div>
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
                <div className="aaa-empty-callout">
                  <span>⚽</span>
                  <strong>Season Kickoff Awaits!</strong>
                  <p className="career-muted">Play Round 1 to take the lead in the Golden Boot race.</p>
                </div>
              ) : (
                <table className="standings-table aaa-table scorers-table">
                  <thead>
                    <tr>
                      <th>Rank</th>
                      <th>Striker</th>
                      <th>Club</th>
                      <th>Goals</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topScorers.map((s, idx) => (
                      <tr key={s.playerId} className={s.isUser ? 'user-row' : ''}>
                        <td>
                          {idx === 0 ? '🥇 1' : idx === 1 ? '🥈 2' : idx === 2 ? '🥉 3' : idx + 1}
                        </td>
                        <td>
                          <strong>{s.name}</strong>
                        </td>
                        <td>{getClub(s.clubId).short}</td>
                        <td>
                          <strong style={{ color: '#fde047', fontSize: '0.96rem' }}>
                            <span className="score-icon" aria-hidden="true">&#9917; </span>{s.goals}
                          </strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
          </div>
        )}

        {tab === 'training' && (
          <div className="career-card">
            <button className="dojo-link" onClick={onPractice}>
              <img src="./assets/academy-coach.webp" alt="" />
              <span><b>Trick Lab</b>Practice with your coach</span>
              <strong>{career.academy.medals.length}/5 ❯</strong>
            </button>
            <div className="tab-visual-banner">
              <img src="./assets/menu-training.jpg" alt="" className="tab-banner-img" />
              <div className="tab-banner-scrim" />
              <div className="tab-banner-content">
                <span className="eyebrow">⚡ SHONEN PERFORMANCE DOJO</span>
                <h3>Striker Evolution Lab ({userOvr} / 200 OVR)</h3>
                <p>
                  Age {career.profile.age} Stat Cap:{' '}
                  <strong>{getAgeAttributeCap(career.profile.age)} / 20</strong> per skill ·{' '}
                  <strong style={{ color: '#4ade80' }}>⚡ {career.trainingPoints} TP Ready</strong>
                </p>
              </div>
            </div>

            <div className="upgrade-grid aaa-upgrade-grid">
              {USER_ATTRIBUTE_KEYS.map((key) => {
                const meta = USER_ATTRIBUTE_META[key];
                const val = career.attributes[key];
                const ageCap = getAgeAttributeCap(career.profile.age);
                const isMax = val >= 20;
                const isAgeCapped = !isMax && val >= ageCap;
                const cost = getAttributeUpgradeCost(val);
                const canAfford = canTrainSkill(career, key);
                const barColor =
                  val >= 16 ? '#facc15' : val >= 12 ? '#4ade80' : val >= 7 ? '#38bdf8' : '#fb923c';
                const flashed = justUpgradedKey === key;

                return (
                  <div
                    key={key}
                    className={`upgrade-item aaa-attr-card ${canAfford ? 'can-upgrade' : ''} ${flashed ? 'attr-levelup-flash' : ''}`}
                  >
                    <div className="upgrade-top">
                      <div>
                        <span className="aaa-attr-short" style={{ borderColor: barColor, color: barColor }}>
                          {meta.short}
                        </span>
                        <strong className="aaa-attr-title">{meta.label}</strong>
                      </div>
                      <span className="aaa-attr-val" style={{ color: barColor }}>
                        {val}
                        <small>/{ageCap < 20 ? ageCap : 20}</small>
                      </span>
                    </div>

                    <p className="career-muted">{meta.description}</p>

                    {/* 20-Pip Neon Power Gauge */}
                    <div className="aaa-20-pips">
                      {Array.from({ length: 20 }, (_, i) => {
                        const pipNum = i + 1;
                        const filled = pipNum <= val;
                        const nextPip = pipNum === val + 1 && canAfford;
                        const locked = pipNum > ageCap;
                        return (
                          <span
                            key={i}
                            className={`aaa-pip ${filled ? 'filled' : ''} ${nextPip ? 'next-pulse' : ''} ${locked ? 'cap-locked' : ''}`}
                            style={filled ? { backgroundColor: barColor } : undefined}
                          />
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      data-sfx="upgrade"
                      className={
                        canAfford ? 'manga-cta-btn aaa-upgrade-btn' : 'secondary-btn compact-btn'
                      }
                      disabled={!canAfford}
                      onClick={() => handleTriggerUpgrade(key)}
                    >
                      {isMax
                        ? '★ MAXED (20)'
                        : isAgeCapped
                          ? `🔒 Age ${career.profile.age} Cap (${ageCap})`
                          : `⚡ +1 ${meta.short} (${cost} TP)`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'feed' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="tab-visual-banner social-banner social-impact-banner">
              <img src="./assets/menu-social.jpg" alt="" className="tab-banner-img" />
              <div className="tab-banner-scrim" />
              <div className="tab-banner-content social-impact-head">
                <div>
                  <span className="eyebrow" style={{ color: '#facc15' }}>
                    🌟 FAME RANK: {socialImpact.tierTitle.toUpperCase()} ·{' '}
                    {formatCompactCount(career.followers)} FANS
                  </span>
                  <h3>How Your Social Fame Boosts Your Career</h3>
                  {socialImpact.nextAt ? (
                    <div className="fame-progress-row">
                      <div className="fame-progress-track">
                        <div
                          className="fame-progress-fill"
                          style={{ width: `${socialImpact.progressPct}%` }}
                        />
                      </div>
                      <small>
                        {formatCompactCount(career.followers)} /{' '}
                        {formatCompactCount(socialImpact.nextAt)} →{' '}
                        <strong>{socialImpact.nextTierTitle}</strong>
                      </small>
                    </div>
                  ) : (
                    <small style={{ color: '#fde047', fontWeight: 900 }}>
                      ★ MAX GLOBAL BRAND TIER REACHED!!
                    </small>
                  )}
                </div>

                {/* 3 Concrete Live Gameplay Perks Powered By Followers */}
                <div className="social-perks-bar">
                  <div className="social-perk-box gold">
                    <span>💰 Contract Wages</span>
                    <strong>
                      ×{socialImpact.wageMultiplier.toFixed(2)} (+{socialImpact.contractPct}%)
                    </strong>
                    <small>Multiplies every club offer</small>
                  </div>
                  <div className="social-perk-box cyan">
                    <span>📺 Match Media Pay</span>
                    <strong>+{formatCompactCount(socialImpact.matchMediaCoins)} Coins/m</strong>
                    <small>Auto-paid every league game</small>
                  </div>
                  <div
                    className={`social-perk-box ${socialImpact.viralScoutUnlocked ? 'green' : 'locked'}`}
                  >
                    <span>📡 Fast-Track Scouts</span>
                    <strong>
                      {socialImpact.viralScoutUnlocked ? '✅ UNLOCKED' : '🔒 At 2.0K Fans'}
                    </strong>
                    <small>
                      {socialImpact.viralScoutUnlocked
                        ? 'Scouts spot you in 3g @ 6.8+'
                        : 'Normal: 4 games @ 7.2+ avg'}
                    </small>
                  </div>
                </div>
              </div>
            </div>

            <div className="social-networks-grid">
              <div className="social-net-card net-insta">
                <span className="social-net-icon">📸</span>
                <div>
                  <div className="social-net-name">InstaPitch</div>
                  <strong className="social-net-count">
                    {formatCompactCount(socials.instaPitch)}
                  </strong>
                  <small>Grow by: Scoring Goals &amp; Buying Crib/Cars</small>
                </div>
              </div>
              <div className="social-net-card net-kicktok">
                <span className="social-net-icon">🎵</span>
                <div>
                  <div className="social-net-name">KickTok</div>
                  <strong className="social-net-count">
                    {formatCompactCount(socials.kickTok)}
                  </strong>
                  <small>Grow by: Bicycles, Tricks &amp; Hat-Tricks</small>
                </div>
              </div>
              <div className="social-net-card net-chirpx">
                <span className="social-net-icon">🐦</span>
                <div>
                  <div className="social-net-name">ChirpX</div>
                  <strong className="social-net-count">
                    {formatCompactCount(socials.chirpX)}
                  </strong>
                  <small>Grow by: Replying to Posts Below &amp; Transfers</small>
                </div>
              </div>
              <div className="social-net-card net-tube">
                <span className="social-net-icon">▶</span>
                <div>
                  <div className="social-net-name">PitchTube</div>
                  <strong className="social-net-count">
                    {formatCompactCount(socials.pitchTube)}
                  </strong>
                  <small>Grow by: Winning MVPs &amp; 7.5+ Ratings</small>
                </div>
              </div>
            </div>

            {/* 🤝 Brand Sponsors & Endorsements Strip */}
            <div className="career-card sponsors-strip-card">
              <div className="standings-head" style={{ marginBottom: 6 }}>
                <h3>🤝 Brand Sponsors &amp; Endorsements</h3>
                {career.activeSponsor && (() => {
                  const activeBrand = getSponsorBrand(career.activeSponsor.brandId);
                  return activeBrand ? (
                    <span className="aaa-comic-tag hot">
                      {activeBrand.icon} ACTIVE · {career.activeSponsor.matchesRemaining} MATCHES LEFT
                    </span>
                  ) : null;
                })()}
              </div>

              {career.activeSponsor ? (() => {
                const b = getSponsorBrand(career.activeSponsor.brandId);
                if (!b) return null;
                return (
                  <div className="active-sponsor-banner">
                    <div className="active-sponsor-main">
                      <span className="sponsor-big-icon">{b.icon}</span>
                      <div>
                        <strong>{b.name}</strong>
                        <small>{b.tagline}</small>
                      </div>
                    </div>
                    <div className="active-sponsor-payouts">
                      <span>🪙 +{formatCompactCount(b.perMatchCoins)} / match</span>
                      <span>⚽ +{formatCompactCount(b.perGoalCoins)} / goal</span>
                      <span>★ +{formatCompactCount(b.mvpBonusCoins)} / MVP</span>
                      <strong style={{ color: '#4ade80' }}>
                        Earned: 🪙 {formatCompactCount(career.activeSponsor.totalEarned)}
                      </strong>
                    </div>
                  </div>
                );
              })() : !sponsorsAvailable(career) ? (
                <p className="sponsor-locked">🔒 {sponsorLock}</p>
              ) : (
                <div className="sponsors-offers-grid">
                  {SPONSOR_BRANDS.map((b) => {
                    const unlocked = canSignSponsor(career, b);
                    return (
                      <div
                        key={b.id}
                        className={`sponsor-offer-card ${unlocked ? 'unlocked' : 'locked'}`}
                      >
                        <div className="sponsor-offer-top">
                          <span>{b.icon}</span>
                          <div>
                            <strong>{b.name}</strong>
                            <small>{b.category} · {b.durationMatches} games</small>
                          </div>
                        </div>
                        <div className="sponsor-offer-rates">
                          <span>Sign +🪙{formatCompactCount(b.signingBonus)}</span>
                          <span>+{formatCompactCount(b.perMatchCoins)}/m</span>
                          <span>+{formatCompactCount(b.perGoalCoins)}/G</span>
                        </div>
                        <button
                          type="button"
                          data-sfx={unlocked ? 'cash' : undefined}
                          className={unlocked ? 'manga-cta-btn compact-btn' : 'secondary-btn compact-btn'}
                          disabled={!unlocked}
                          onClick={() => onSignSponsor(b.id)}
                        >
                          {unlocked
                            ? `✍ Sign Deal (+🪙${formatCompactCount(b.signingBonus)})`
                            : `🔒 ${formatCompactCount(b.minFollowers)} Fans · Div ${b.minLeagueTier}`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="career-grid">
              <div
                className={`career-card scout-card aaa-scout-radar ${career.scoutInterest.active ? 'radar-hot' : ''}`}
              >
                <div className="scout-radar-head">
                  <span className="radar-ping" />
                  <h3>📡 Higher-League Scout Radar</h3>
                </div>
                <div className={`scout-badge ${career.scoutInterest.active ? 'hot' : ''}`}>
                  {career.scoutInterest.active
                    ? '🔥 VIP SCOUTS IN THE STANDS!'
                    : 'SCANNING PERFORMANCE...'}
                </div>
                <p className="career-muted">{career.scoutInterest.note}</p>
                <div className="mini-stats-row">
                  <div>
                    <span>Apps</span>
                    <strong>{career.seasonStats.appearances}</strong>
                  </div>
                  <div>
                    <span>Goals</span>
                    <strong style={{ color: '#fde047' }}>{career.seasonStats.goals}</strong>
                  </div>
                  <div>
                    <span>Assists</span>
                    <strong style={{ color: '#38bdf8' }}>{career.seasonStats.assists}</strong>
                  </div>
                  <div>
                    <span>Avg RTG</span>
                    <strong style={{ color: '#4ade80' }}>{avgRating}</strong>
                  </div>
                </div>
              </div>

              <div className="career-card feed-card">
                <h3>💬 Live Arena Buzz</h3>
                <div className="feed-list">
                  {career.feed.filter(post => post.id !== firstInterview?.id).map(post => (
                    <FeedPostCard key={post.id} post={post} onReply={onReplyPost} />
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
              <div className="tab-banner-content shop-header-split">
                <div>
                  <span className="eyebrow" style={{ color: '#facc15' }}>
                    💎 LIFESTYLE EMPORIUM · NET WORTH 🪙 {formatCompactCount(totalNetWorth)}
                  </span>
                  <h3>
                    {shopView === 'crib'
                      ? `🏠 ${career.profile.name}'s Crib & Empire`
                      : 'Buy Gear, Upgrade Your Crib & Build Passive Income'}
                  </h3>
                  <p>
                    📈 Business Pay:{' '}
                    <strong style={{ color: '#4ade80' }}>
                      +{formatCompactCount(lifestylePerks.businessDividendPerMatch)} Coins/m
                    </strong>{' '}
                    · 🔥 Crib Clout:{' '}
                    <strong style={{ color: '#38bdf8' }}>
                      +{formatCompactCount(lifestylePerks.lifestyleFansPerMatch)} Fans/m
                    </strong>{' '}
                    · Owned:{' '}
                    <strong>
                      {career.ownedItemIds.length}/{SHOP_ITEMS.length}
                    </strong>
                  </p>
                </div>

                <div className="shop-view-toggle">
                  <button
                    type="button"
                    className={`tourney-switch-btn ${shopView === 'store' ? 'active' : ''}`}
                    onClick={() => setShopView('store')}
                  >
                    🛒 Store Catalog
                  </button>
                  <button
                    type="button"
                    className={`tourney-switch-btn ${shopView === 'crib' ? 'active' : 'pulse-gold'}`}
                    onClick={() => setShopView('crib')}
                  >
                    🏠 My Crib ({lifestylePerks.ownedLifestyleCount})
                  </button>
                </div>
              </div>
            </div>

            {shopView === 'crib' ? (
              <MyCribShowcase
                career={career}
                onEquipItem={onBuyOrEquip}
                onOpenStoreCategory={(gid) => {
                  setShopGroupId(gid);
                  setShopView('store');
                }}
              />
            ) : (
              <>
                <select className="shop-category-select" aria-label="Shop category" value={shopGroupId}
                  onChange={event => setShopGroupId(event.target.value)}>
                  {shopCategories.map(grp => (
                    <option key={grp.id} value={grp.id}>{grp.icon} {grp.label} ({grp.owned}/{grp.total})</option>
                  ))}
                </select>
                <div className="shop-category-bar">
                  {shopCategories.map((grp) => {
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
                          {grp.owned}/{grp.total}
                        </small>
                      </button>
                    );
                  })}
                </div>

                <div className="shop-grid aaa-shop-grid">
                  {SHOP_ITEMS.filter((item) => {
                    if (item.id === TRICK_BOOTS_ID && !career.ownedItemIds.includes(item.id)) return false;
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
                    const rarityCls = getShopRarityClass(item.price);
                    const benefit = getShopItemBenefit(item);

                    return (
                      <div
                        key={item.id}
                        className={`shop-item aaa-shop-card ${rarityCls} ${equipped ? 'equipped' : owned ? 'owned-asset' : ''}`}
                      >
                        {equipped && <span className="aaa-equip-ribbon">ACTIVE ★</span>}
                        <div className="shop-item-head">
                          {item.id === TRICK_BOOTS_ID ? (
                            <img src="./assets/trick-master.webp" className="shop-swatch" alt="" loading="lazy" decoding="async" />
                          ) : (
                            <span
                              aria-hidden="true"
                              className="shop-emoji-icon"
                              style={{ borderColor: item.previewColor }}
                            >{item.icon}</span>
                          )}
                          <div style={{ flex: 1 }}>
                            <strong>{item.name}</strong>
                            <div className="shop-cat-row">
                              <span className="shop-cat">{item.tierTag ?? item.category}</span>
                              {item.followerBonus && item.followerBonus > 0 && (
                                <span className="shop-fame-tag">
                                  +{formatCompactCount(item.followerBonus)} Instant Fans
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div
                          className={`shop-benefit-pill ${item.category === 'investment' ? 'benefit-gold' : ''}`}
                        >
                          {benefit.shortTag}
                        </div>
                        <p className="career-muted" style={{ flex: 1 }}>
                          {item.description}
                        </p>
                        <button
                          type="button"
                          data-sfx={!owned && canBuy ? 'cash' : undefined}
                          className={
                            equipped || (owned && !isEquipable)
                              ? 'ghost-btn compact-btn'
                              : canBuy
                                ? !owned
                                  ? 'manga-cta-btn aaa-buy-btn'
                                  : 'primary-btn compact-btn'
                                : 'secondary-btn compact-btn'
                          }
                          disabled={equipped || (!owned && !canBuy)}
                          onClick={() =>
                            owned && !isEquipable ? setShopView('crib') : handleShopItemClick(item)
                          }
                        >
                          {equipped
                            ? item.category === 'home'
                              ? '🏠 Living Here ✓'
                              : item.category === 'car'
                                ? '🚗 Driving ✓'
                                : '✓ Equipped'
                            : owned
                              ? isEquipable
                                ? item.category === 'home'
                                  ? '🏠 Move In'
                                  : item.category === 'car'
                                    ? '🚗 Drive This'
                                    : '⚡ Equip'
                                : '🏠 View In My Crib'
                              : `BUY · 🪙 ${formatCompactCount(item.price)}`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {tab === 'profile' && (
          <div className="aaa-dossier-layout">
            <div className="aaa-dossier-left">
              <div className="aaa-hub-portrait-box">
                <MangaPlayerPortrait
                  name={nameInput || career.profile.name}
                  number={numInput || career.profile.number}
                  nationality={career.profile.nationality}
                  skinTone={career.profile.skinTone}
                  hairStyle={career.profile.hairStyle}
                  hairColor={career.profile.hairColor}
                  bootColor={career.profile.bootColor}
                  jerseyColor={club.kit.primary}
                  badgeText={`${fame.title.toUpperCase()} · ${userOvr} OVR`}
                />
              </div>
              <BootsShowcaseCard bootColor={career.profile.bootColor} />
            </div>

            <div className="aaa-dossier-right">
              <div className="dossier-choices">
                <PanelTabs label="Dossier" active={profilePage} onChange={setProfilePage}
                  options={[['trophies', 'Trophies'], ['seasons', 'Seasons'], ['edit', 'Player'], ['save', 'Save code'], ['guide', 'Guide']]} />
                <button type="button" className="replays-link" onClick={onOpenReplayAlbum}>▶ Replays</button>
              </div>
              {profilePage === 'guide' && <CareerPlaybook career={career} navigate={showTab} />}
              {profilePage === 'trophies' && <div className="career-card dossier-trophies">
                <h3>🏆 {career.profile.name}</h3>
                <div className="aaa-trophy-grid">
                  <div className="aaa-trophy-box gold">
                    <span>Rating</span>
                    <strong>{userOvr}/200</strong>
                  </div>
                  <div className="aaa-trophy-box gold">
                    <span>Arena Cups</span>
                    <strong>🏆 {career.cupTrophies ?? 0}</strong>
                  </div>
                  <div className="aaa-trophy-box cyan">
                    <span>Champions League</span>
                    <strong>⭐ {career.championsLeagueTrophies ?? 0}</strong>
                  </div>
                  <div className="aaa-trophy-box gold">
                    <span>World / Intl</span>
                    <strong>
                      🌍 {career.internationalTrophies ?? 0}
                      {(career.worldCupTrophies ?? 0) > 0 ? ` (${career.worldCupTrophies} WC)` : ''}
                    </strong>
                  </div>
                  <div className="aaa-trophy-box gold">
                    <span>Ballon d&rsquo;Or</span>
                    <strong>🌕 {career.ballonDorAwards ?? 0}</strong>
                  </div>
                  <div className="aaa-trophy-box">
                    <span>Golden Boots</span>
                    <strong>👟 {career.goldenBootAwards ?? 0}</strong>
                  </div>
                  <div className="aaa-trophy-box">
                    <span>Coach Trust</span>
                    <strong>{trustPct}%</strong>
                  </div>
                  <div className="aaa-trophy-box gold">
                    <span>Net Worth</span>
                    <strong>🪙 {formatCompactCount(totalNetWorth)}</strong>
                  </div>
                </div>

              </div>}
              {profilePage === 'seasons' && <div className="career-card season-archive">
                {career.clubHistory.length === 0 ? (
                  <p>Finish your first season at <strong>{club.name}</strong> to see your stats here.</p>
                ) : (
                  <PagedList label="Season history" items={[...career.clubHistory].reverse()} count={6}>
                    {seasons => <ul className="history-list">
                      {seasons.map(h => (
                        <li key={h.season}>
                          <b>S{h.season}</b> {getClub(h.clubId).name} · {career.leagues[h.leagueId].shortName}
                          <strong>{h.goals} goals · ★ {h.avgRating}</strong>
                        </li>
                      ))}
                    </ul>}
                  </PagedList>
                )}
              </div>}
              {profilePage === 'save' && <CareerSaveExport career={career} onImport={onImportSave} />}
              {profilePage === 'edit' && <div className="career-card">
                <div className="profile-form aaa-profile-form">
                  <div className="creator-row-2">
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
                  </div>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 6 }}>
                    <button
                      type="button"
                      className="primary-btn compact-btn"
                      onClick={() => onUpdateProfile({ name: nameInput, number: numInput })}
                    >
                      ✓ Save changes
                    </button>
                    <button
                      type="button"
                      className="secondary-btn compact-btn"
                      onClick={onResetCareer}
                    >
                      Reset career
                    </button>
                    {career.profile.age >= 34 && (
                      <button
                        type="button"
                        className="manga-cta-btn compact-btn"
                        onClick={onRetireCareer}
                      >
                        Retire
                      </button>
                    )}
                  </div>
                </div>
              </div>}
            </div>
          </div>
        )}
        </Stage>
      </div>

      {revealedItem && (
        <PurchaseRevealModal
          career={career}
          item={revealedItem}
          onInspectCrib={() => {
            setRevealedItem(null);
            setTab('shop');
            setShopView('crib');
          }}
          onClose={() => setRevealedItem(null)}
        />
      )}
    </div>
  );
};
