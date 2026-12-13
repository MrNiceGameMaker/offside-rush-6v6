import { FitPanel, PanelTabs } from './PanelLayout';
import React from 'react';
import { getClub } from '../career/clubs';
import { CareerState, InternationalMatch } from '../career/types';
import { getUserOverallRating } from '../engine/attributes';
import { MangaPlayerPortrait } from './MangaPlayerPortrait';
import { MatchdayScout } from './MatchdayScout';

interface InternationalModalProps {
  career: CareerState;
  onPlayMatch: () => void;
  onDismiss: () => void;
}

const renderBracketMatch = (m: InternationalMatch, userTeamId: string) => {
  const isUserTie = m.home.id === userTeamId || m.away.id === userTeamId;
  return (
    <div
      key={m.id}
      className={`bracket-match intl-tie ${isUserTie && m.isUserMatch ? 'user-tie' : ''}`}
    >
      <div className={m.winnerId === m.home.id ? 'bracket-win' : ''}>
        <span>
          {m.home.flag} {m.home.short}
        </span>
        <strong>{m.homeScore ?? '–'}</strong>
      </div>
      <div className={m.winnerId === m.away.id ? 'bracket-win' : ''}>
        <span>
          {m.away.flag} {m.away.short}
        </span>
        <strong>{m.awayScore ?? '–'}</strong>
      </div>
    </div>
  );
};

export const InternationalModal: React.FC<InternationalModalProps> = ({
  career,
  onPlayMatch,
  onDismiss,
}) => {
  const [page, setPage] = React.useState<'team' | 'bracket'>('team');
  const intl = career.internationalTournament;
  if (!intl) return null;

  const userOvr = getUserOverallRating(career.attributes);
  const nextClub = getClub(career.clubId);
  const isInFinal = intl.calledUp && intl.active && intl.stageIndex === 2;

  const stageArtPath = intl.userWonTrophy
    ? './assets/intl-win.jpg'
    : isInFinal
      ? './assets/intl-final.jpg'
      : intl.calledUp
        ? './assets/intl-callup.jpg'
        : './assets/intl-snubbed.jpg';

  const cornerStampText = intl.userWonTrophy
    ? intl.isWorldCup
      ? '🌍 WORLD CHAMPS!!'
      : '🏆 CHAMPIONS!!'
    : isInFinal
      ? '🔥 FINAL STAGE!!'
      : intl.calledUp
        ? intl.active
          ? '⚡ CALLED UP!!'
          : '🏁 KNOCKED OUT'
        : '📺 NOT SELECTED';

  const cornerStampClass = intl.userWonTrophy
    ? 'stamp-gold'
    : isInFinal
      ? 'stamp-final'
      : intl.calledUp && intl.active
        ? 'stamp-green'
        : 'stamp-red';

  const sfList: InternationalMatch[] =
    intl.semiFinals.length > 0
      ? intl.semiFinals
      : [
          {
            id: 'intl_sf_tbd_0',
            home: { id: '', name: 'Winner QF 1', short: 'QF1', flag: '🏳️', primaryColor: '#64748b' },
            away: { id: '', name: 'Winner QF 2', short: 'QF2', flag: '🏳️', primaryColor: '#64748b' },
          },
          {
            id: 'intl_sf_tbd_1',
            home: { id: '', name: 'Winner QF 3', short: 'QF3', flag: '🏳️', primaryColor: '#64748b' },
            away: { id: '', name: 'Winner QF 4', short: 'QF4', flag: '🏳️', primaryColor: '#64748b' },
          },
        ];

  const finalMatch: InternationalMatch = intl.finalMatch ?? {
    id: 'intl_final_tbd',
    home: { id: '', name: 'Winner SF 1', short: 'SF1', flag: '🏳️', primaryColor: '#64748b' },
    away: { id: '', name: 'Winner SF 2', short: 'SF2', flag: '🏳️', primaryColor: '#64748b' },
  };

  return (
    <div className="overlay-backdrop manga-intro-backdrop intl-modal-backdrop">
      <img src={stageArtPath} alt="" className="manga-intro-bg" />
      <div className="manga-intro-vignette" />
      <div className="manga-halftone-layer" />
      <div className="manga-speedlines-layer" />

      <FitPanel><div
        className={`intl-manga-shell ${intl.calledUp ? 'is-called-up' : 'not-called-up'} ${intl.userWonTrophy ? 'is-champion' : isInFinal ? 'is-final' : ''}`}
      >
        {/* Left Hero Column */}
        <div className="intl-left-col">
          <div className="intl-portrait-box">
            <MangaPlayerPortrait
              name={career.profile.name}
              number={career.profile.number}
              nationality={career.profile.nationality}
              skinTone={career.profile.skinTone}
              hairStyle={career.profile.hairStyle}
              hairColor={career.profile.hairColor}
              bootColor={career.profile.bootColor}
              jerseyColor={intl.userTeam.primaryColor}
              badgeText={
                intl.userWonTrophy
                  ? `${intl.userTeam.flag} CHAMPIONS!! · ${userOvr} OVR`
                  : intl.calledUp
                    ? `${intl.userTeam.flag} CALLED UP · ${userOvr} OVR`
                    : `${intl.userTeam.flag} NOT SELECTED · ${userOvr} OVR`
              }
            />
          </div>
          <div className="intl-caps-strip">
            <span>
              {intl.userTeam.flag} <strong>{intl.userTeam.name}</strong>
            </span>
            <span>
              Caps: <strong>{career.internationalCaps ?? 0}</strong> · Goals:{' '}
              <strong>{career.internationalGoals ?? 0}</strong>
            </span>
          </div>
        </div>

        {/* Right Tournament Column */}
        <div className="intl-right-col" data-view={page}>
          <PanelTabs label="International tournament" active={page} onChange={setPage}
            options={[['team', 'National team'], ['bracket', 'Tournament']]} />
          <div className={`intl-corner-stamp ${cornerStampClass}`}>{cornerStampText}</div>

          {/* Dedicated Stage Manga Art Banner */}
          <div className="intl-art-banner">
            <img src={stageArtPath} alt={intl.title} className="intl-art-banner-img" />
            <div className="intl-art-banner-scrim" />
            <div className="intl-art-banner-content">
              <div className="intl-head-row">
                <span className={`aaa-comic-tag ${intl.calledUp ? 'hot' : 'cyan'}`}>
                  {intl.icon} OFF-SEASON · AFTER SEASON {intl.season}
                </span>
                <span className="intl-cycle-pill">
                  {intl.isWorldCup ? '🌍 WORLD CUP YEAR!!' : `${intl.icon} ${intl.shortTitle}`}
                </span>
              </div>
              <h2 className="intl-title">
                {intl.icon} {intl.title.toUpperCase()}
              </h2>
            </div>
          </div>

          {/* Call-Up Verdict Banner */}
          <div className={`intl-verdict-box ${intl.calledUp ? 'verdict-yes' : 'verdict-no'}`}>
            <div className="intl-verdict-badge">
              {intl.userWonTrophy
                ? `🏆 ${intl.userTeam.flag} ${intl.userTeam.name.toUpperCase()} LIFT THE TROPHY!!`
                : isInFinal
                  ? `🔥 GRAND FINAL SHOWDOWN — ONE MATCH FOR IMMORTALITY!!`
                  : intl.calledUp
                    ? intl.active
                      ? `⚡ NATIONAL TEAM CALL-UP!!`
                      : `🏁 TOURNAMENT COMPLETE`
                    : `📺 WATCHING FROM HOME — REACH DIVISION 1!`}
            </div>
            <p>{intl.callUpReason}</p>
          </div>

          {/* Compact 8-Nation Knockout Bracket (QF -> SF -> FINAL) */}
          <div className="cup-bracket-grid intl-bracket-grid">
            <div className="bracket-col">
              <div className="bracket-col-title">Quarter-finals</div>
              {intl.quarterFinals.map((m) => renderBracketMatch(m, intl.userTeam.id))}
            </div>
            <div className="bracket-col">
              <div className="bracket-col-title">Semi-finals</div>
              {sfList.map((m) => renderBracketMatch(m, intl.userTeam.id))}
            </div>
            <div className="bracket-col">
              <div className="bracket-col-title">{intl.icon} FINAL</div>
              <div className="bracket-match final-tie intl-final-tie">
                <div className={finalMatch.winnerId === finalMatch.home.id ? 'bracket-win' : ''}>
                  <span>
                    {finalMatch.home.flag} {finalMatch.home.short}
                  </span>
                  <strong>{finalMatch.homeScore ?? '–'}</strong>
                </div>
                <div className={finalMatch.winnerId === finalMatch.away.id ? 'bracket-win' : ''}>
                  <span>
                    {finalMatch.away.flag} {finalMatch.away.short}
                  </span>
                  <strong>{finalMatch.awayScore ?? '–'}</strong>
                </div>
              </div>
              {intl.champion && (
                <div className="intl-champion-pill">
                  🏆 CHAMPION: <strong>{intl.champion.flag} {intl.champion.name}</strong>
                </div>
              )}
            </div>
          </div>

          {/* Primary Action CTA */}
          {intl.calledUp && intl.active && intl.opponent &&
            <MatchdayScout career={career} opponent={getClub(intl.opponent.id)} competition="international" />}
          <div className="intl-cta-row">
            {intl.calledUp && intl.active && intl.opponent ? (
              <button
                type="button"
                className="manga-cta-btn play-next-btn"
                onClick={onPlayMatch}
              >
                {intl.icon} PLAY {intl.roundName.toUpperCase()} VS {intl.opponent.flag}{' '}
                {intl.opponent.name.toUpperCase()}! ⚡
              </button>
            ) : (
              <button
                type="button"
                className="manga-cta-btn play-next-btn"
                onClick={onDismiss}
              >
                ⚡ START SEASON {career.season} WITH {nextClub.name.toUpperCase()} →
              </button>
            )}
          </div>
        </div>
      </div></FitPanel>
    </div>
  );
};
