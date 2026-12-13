import React from 'react';
import { formatCompactCount, getShopItemBenefit } from '../career/careerEngine';
import { getClub } from '../career/clubs';
import { CareerState, ShopItem } from '../career/types';
import { BootsShowcaseCard, MangaPlayerPortrait } from './MangaPlayerPortrait';

interface PurchaseRevealModalProps {
  career: CareerState;
  item: ShopItem;
  onInspectCrib: () => void;
  onClose: () => void;
}

function getRevealStamp(item: ShopItem): string {
  switch (item.category) {
    case 'home':
      return '🔑 NEW RESIDENCE!!';
    case 'car':
      return '🏎 NEW RIDE DELIVERED!!';
    case 'investment':
      return '📈 INCOME UNLOCKED!!';
    case 'aviation':
      return '✈ VIP FLEET UNLOCKED!!';
    case 'pet':
      return '🐾 NEW COMPANION!!';
    case 'boot':
    case 'hairStyle':
    case 'hairColor':
      return '⚡ STYLE EQUIPPED!!';
    default:
      return '✨ PURCHASE DELIVERED!!';
  }
}

export const PurchaseRevealModal: React.FC<PurchaseRevealModalProps> = ({
  career,
  item,
  onInspectCrib,
  onClose,
}) => {
  const benefit = getShopItemBenefit(item);
  const isAppearance =
    item.category === 'boot' || item.category === 'hairStyle' || item.category === 'hairColor';
  const rarityCls =
    item.price >= 250_000
      ? 'rarity-goat'
      : item.price >= 15_000
        ? 'rarity-epic'
        : item.price >= 1_200
          ? 'rarity-pro'
          : 'rarity-street';

  return (
    <div className="overlay-backdrop manga-intro-backdrop purchase-reveal-backdrop" onClick={onClose}>
      <img src="./assets/menu-shop-lifestyle.jpg" alt="" className="manga-intro-bg" />
      <div className="manga-intro-vignette" />
      <div className="manga-halftone-layer" />
      <div className="manga-speedlines-layer" />

      <div
        className={`purchase-reveal-card ${rarityCls}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="purchase-reveal-stamp">{getRevealStamp(item)}</div>

        <div className="purchase-reveal-layout">
          {/* Left Visual Showcase Pedestal */}
          <div className="purchase-reveal-visual">
            {item.category === 'boot' ? (
              <div className="reveal-boot-wrap">
                <BootsShowcaseCard bootColor={item.value} />
              </div>
            ) : item.category === 'hairStyle' || item.category === 'hairColor' ? (
              <div className="reveal-portrait-wrap">
                <MangaPlayerPortrait
                  name={career.profile.name}
                  number={career.profile.number}
                  nationality={career.profile.nationality}
                  skinTone={career.profile.skinTone}
                  hairStyle={career.profile.hairStyle}
                  hairColor={career.profile.hairColor}
                  bootColor={career.profile.bootColor}
                  jerseyColor={getClub(career.clubId).kit.primary}
                  badgeText="NEW STYLE EQUIPPED!"
                />
              </div>
            ) : (
              <div className={`reveal-pedestal ${rarityCls}`}>
                <div className="reveal-pedestal-glow" />
                <span className="reveal-pedestal-emoji" aria-hidden="true">{item.icon}</span>
                <span className="reveal-pedestal-tier">{item.tierTag ?? item.category}</span>
              </div>
            )}
          </div>

          {/* Right Delivery Details & Exact Unlocked Perks */}
          <div className="purchase-reveal-body">
            <span className="eyebrow" style={{ color: '#fde047' }}>
              ★ SPECIAL DELIVERY · {item.tierTag?.toUpperCase() ?? item.category.toUpperCase()}
            </span>
            <h2 className="purchase-reveal-title">{item.name}</h2>
            <p className="purchase-reveal-desc">{item.description}</p>

            <div className="purchase-perks-title">WHAT THIS UNLOCKS RIGHT NOW:</div>
            <div className="purchase-perks-grid">
              {item.followerBonus && item.followerBonus > 0 ? (
                <div className="purchase-perk-pill perk-cyan">
                  <span>📣</span>
                  <div>
                    <strong>+{formatCompactCount(item.followerBonus)} Instant Fans</strong>
                    <small>Posted live to InstaPitch &amp; KickTok!</small>
                  </div>
                </div>
              ) : null}

              {benefit.passiveCoinsPerMatch > 0 ? (
                <div className="purchase-perk-pill perk-gold">
                  <span>📈</span>
                  <div>
                    <strong>
                      +{formatCompactCount(benefit.passiveCoinsPerMatch)} Coins / Match
                    </strong>
                    <small>Passive business payout every game!</small>
                  </div>
                </div>
              ) : null}

              {benefit.passiveFansPerMatch > 0 ? (
                <div className="purchase-perk-pill perk-green">
                  <span>🔥</span>
                  <div>
                    <strong>+{formatCompactCount(benefit.passiveFansPerMatch)} Fans / Match</strong>
                    <small>Ongoing organic Lifestyle Clout!</small>
                  </div>
                </div>
              ) : null}

              <div className="purchase-perk-pill perk-violet">
                <span>{isAppearance ? '🎨' : '🏠'}</span>
                <div>
                  <strong>
                    {isAppearance
                      ? 'Equipped On Striker'
                      : item.category === 'home'
                        ? 'Moved Into New Crib!'
                        : item.category === 'car'
                          ? 'Parked In Your Garage!'
                          : 'Installed In My Crib!'}
                  </strong>
                  <small>{benefit.detailLine}</small>
                </div>
              </div>
            </div>

            <div className="purchase-reveal-actions">
              {!isAppearance && (
                <button
                  type="button"
                  className="manga-cta-btn"
                  onClick={onInspectCrib}
                >
                  🏠 SEE IT IN MY CRIB →
                </button>
              )}
              <button
                type="button"
                className={isAppearance ? 'manga-cta-btn' : 'secondary-btn'}
                onClick={onClose}
              >
                ✓ Awesome! Keep Exploring
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
