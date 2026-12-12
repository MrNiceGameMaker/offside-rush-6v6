import React from 'react';
import {
  formatCompactCount,
  getLifestylePerks,
  getShopItemBenefit,
} from '../career/careerEngine';
import { SHOP_ITEMS } from '../career/clubs';
import { CareerState, ShopItem } from '../career/types';

interface MyCribShowcaseProps {
  career: CareerState;
  onEquipItem: (itemId: string) => void;
  onOpenStoreCategory: (groupId: string) => void;
}

const HOME_SCENE_META: Record<
  string,
  { artwork: string; subtitle: string; badge: string }
> = {
  home_parents: {
    artwork: 'parents',
    subtitle: 'Starter Bedroom · Posters on the wall & big dreams!',
    badge: 'STARTER CRIB',
  },
  home_studio: {
    artwork: 'studio',
    subtitle: 'City Studio · Your first keys & solo living!',
    badge: 'DIV 4 STUDIO',
  },
  home_loft: {
    artwork: 'loft',
    subtitle: 'Arena Brick Loft · Skyline terrace & trophy wall!',
    badge: 'DIV 3 LOFT',
  },
  home_suburban: {
    artwork: 'pool-house',
    subtitle: 'Suburban Pool House · Private backyard & BBQ patio!',
    badge: 'DIV 2 HOUSE',
  },
  home_penthouse: {
    artwork: 'penthouse',
    subtitle: 'Skyline Penthouse · Floor-to-ceiling city views!',
    badge: 'DIV 1 PENTHOUSE',
  },
  home_villa: {
    artwork: 'beach-villa',
    subtitle: 'Beachfront Glass Villa · Ocean sunset infinity pool!',
    badge: 'STAR VILLA',
  },
  home_mansion: {
    artwork: 'mega-mansion',
    subtitle: 'Hilltop Mega-Mansion · 14-bedroom VIP compound!',
    badge: 'ICON COMPOUND',
  },
  home_island: {
    artwork: 'private-island',
    subtitle: 'Private Tropical Island · Your own stadium & marina!',
    badge: 'GOAT ISLAND',
  },
};

export const MyCribShowcase: React.FC<MyCribShowcaseProps> = ({
  career,
  onEquipItem,
  onOpenStoreCategory,
}) => {
  const perks = getLifestylePerks(career);
  const activeHomeId = career.activeHomeId ?? 'home_parents';
  const activeRideId = career.activeRideId ?? 'car_bicycle';
  const activeHome = SHOP_ITEMS.find((i) => i.id === activeHomeId && i.category === 'home');
  const activeRide = SHOP_ITEMS.find((i) => i.id === activeRideId);
  const scene = HOME_SCENE_META[activeHomeId] ?? HOME_SCENE_META.home_parents;

  const ownedItems = career.ownedItemIds
    .map((id) => SHOP_ITEMS.find((i) => i.id === id))
    .filter((i): i is ShopItem => Boolean(i));

  const ownedHomes = ownedItems.filter((i) => i.category === 'home');
  const ownedRides = ownedItems.filter((i) => i.category === 'car' || i.category === 'aviation');
  const ownedRoomGear = ownedItems.filter(
    (i) => i.category === 'furniture' || i.category === 'electronics' || i.category === 'hobby',
  );
  const ownedVip = ownedItems.filter(
    (i) => i.category === 'pet' || i.category === 'luxury' || i.category === 'fashion',
  );
  const ownedBusinesses = ownedItems.filter((i) => i.category === 'investment');

  return (
    <div className="crib-stage-shell">
      {/* Top Estate Banner: Your Live Active Home + Active Ride + Passive Perks */}
      <div className="crib-estate-hero">
        <img
          className="crib-estate-artwork"
          src={`./assets/crib/${scene.artwork}.webp`}
          alt=""
          decoding="async"
        />
        <div className="crib-estate-left">
          <span className="crib-estate-badge">{scene.badge}</span>
          <div className="crib-estate-title-row">
            <span className="crib-estate-emoji">{activeHome?.icon ?? '🏡'}</span>
            <div>
              <h4>{activeHome?.name ?? "Parents' House"}</h4>
              <small>{scene.subtitle}</small>
            </div>
          </div>
          {ownedHomes.length > 1 && (
            <div className="crib-switcher-row">
              {ownedHomes.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  className={`mini-tab ${activeHomeId === h.id ? 'active' : ''}`}
                  onClick={() => onEquipItem(h.id)}
                >
                  {h.icon} {h.name.split(' ')[0]}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="crib-estate-kpis">
          <div className="crib-kpi">
            <span>🚗 Active Ride</span>
            <strong>
              {activeRide?.icon ?? '🚲'} {activeRide?.name ?? 'Old Bicycle'}
            </strong>
          </div>
          <div className="crib-kpi gold">
            <span>📈 Business Pay</span>
            <strong>+{formatCompactCount(perks.businessDividendPerMatch)} Coins / match</strong>
          </div>
          <div className="crib-kpi cyan">
            <span>🔥 Crib Fame</span>
            <strong>+{formatCompactCount(perks.lifestyleFansPerMatch)} Fans / match</strong>
          </div>
        </div>
      </div>

      {/* 4 Tangible Visual Zones showing EVERY bought item physically placed in your Estate */}
      <div className="crib-zones-grid">
        {/* Zone 1: Living Room, Tech & Hobbies */}
        <div className="crib-zone-card">
          <div className="crib-zone-head">
            <strong>🛋 Room, Tech &amp; Hobbies ({ownedRoomGear.length})</strong>
            <button
              type="button"
              className="mini-tab"
              onClick={() => onOpenStoreCategory('electronics')}
            >
              + Buy
            </button>
          </div>
          {ownedRoomGear.length === 0 ? (
            <div className="crib-empty-slot" onClick={() => onOpenStoreCategory('electronics')}>
              <span>📺 🛋 🎸</span>
              <small>Empty room! Buy TVs, Consoles, Sofas or Guitars to decorate your crib &amp; gain Fans/match.</small>
            </div>
          ) : (
            <div className="crib-items-wrap">
              {ownedRoomGear.map((it) => {
                const b = getShopItemBenefit(it);
                return (
                  <div key={it.id} className="crib-item-chip" title={it.description}>
                    <span className="crib-chip-icon">{it.icon ?? '✨'}</span>
                    <div>
                      <strong>{it.name}</strong>
                      <small>+{formatCompactCount(b.passiveFansPerMatch)} Fans/m</small>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Zone 2: Garage, Yachts & Jets */}
        <div className="crib-zone-card">
          <div className="crib-zone-head">
            <strong>🚗 Garage &amp; Sky Fleet ({ownedRides.length})</strong>
            <button type="button" className="mini-tab" onClick={() => onOpenStoreCategory('car')}>
              + Buy
            </button>
          </div>
          <div className="crib-items-wrap">
            {ownedRides.map((it) => {
              const isDriving = it.id === activeRideId;
              const canDrive = it.category === 'car';
              return (
                <button
                  key={it.id}
                  type="button"
                  className={`crib-item-chip clickable ${isDriving ? 'active-chip' : ''}`}
                  onClick={() => (canDrive ? onEquipItem(it.id) : undefined)}
                  title={canDrive ? 'Click to drive this ride!' : it.description}
                >
                  <span className="crib-chip-icon">{it.icon ?? '🚗'}</span>
                  <div>
                    <strong>{it.name}</strong>
                    <small>{isDriving ? '✓ Driving Now' : canDrive ? 'Tap to Drive' : 'VIP Fleet ★'}</small>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Zone 3: Pets, Watches & Designer Vault */}
        <div className="crib-zone-card">
          <div className="crib-zone-head">
            <strong>🐾 Pets, Bling &amp; Fashion ({ownedVip.length})</strong>
            <button type="button" className="mini-tab" onClick={() => onOpenStoreCategory('pet')}>
              + Buy
            </button>
          </div>
          {ownedVip.length === 0 ? (
            <div className="crib-empty-slot" onClick={() => onOpenStoreCategory('pet')}>
              <span>🐕 ⌚ 👔</span>
              <small>Adopt a pet or flex luxury watches &amp; fashion to explode your InstaPitch!</small>
            </div>
          ) : (
            <div className="crib-items-wrap">
              {ownedVip.map((it) => {
                const b = getShopItemBenefit(it);
                return (
                  <div key={it.id} className="crib-item-chip" title={it.description}>
                    <span className="crib-chip-icon">{it.icon ?? '💎'}</span>
                    <div>
                      <strong>{it.name}</strong>
                      <small>+{formatCompactCount(b.passiveFansPerMatch)} Fans/m</small>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Zone 4: Passive Business Empire */}
        <div className="crib-zone-card gold-zone">
          <div className="crib-zone-head">
            <strong>📈 Business Empire ({ownedBusinesses.length})</strong>
            <button
              type="button"
              className="mini-tab"
              onClick={() => onOpenStoreCategory('investment')}
            >
              + Invest
            </button>
          </div>
          {ownedBusinesses.length === 0 ? (
            <div className="crib-empty-slot" onClick={() => onOpenStoreCategory('investment')}>
              <span>📈 💼 🏟</span>
              <small>Buy Businesses to earn passive Coins automatically after EVERY league match!</small>
            </div>
          ) : (
            <div className="crib-items-wrap">
              {ownedBusinesses.map((it) => {
                const b = getShopItemBenefit(it);
                return (
                  <div key={it.id} className="crib-item-chip gold-chip" title={it.description}>
                    <span className="crib-chip-icon">{it.icon ?? '📈'}</span>
                    <div>
                      <strong>{it.name}</strong>
                      <small>+{formatCompactCount(b.passiveCoinsPerMatch)} Coins/m</small>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
