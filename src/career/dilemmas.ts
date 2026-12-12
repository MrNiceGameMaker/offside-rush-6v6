export interface DilemmaChoice {
  id: string;
  label: string;
  detail: string;
  coinsDelta?: number;
  tpDelta?: number;
  followersDelta?: number;
  coachTrustDelta?: number;
  outcomeHeadline: string;
}

export interface MangaDilemma {
  id: string;
  kicker: string;
  icon: string;
  title: string;
  story: string;
  choices: DilemmaChoice[];
}

export const MANGA_DILEMMAS: MangaDilemma[] = [
  {
    id: 'dil_rival_trashtalk',
    kicker: '🔥 PRESS CONFERENCE DRAMA',
    icon: '🎙',
    title: 'Rival Keeper Calls You "All Hype"',
    story:
      'Before matchday, the opposition goalkeeper tells ChirpX journalists that you only score tap-ins. Microphones are shoved in your face!',
    choices: [
      {
        id: 'clapback',
        label: '🔥 "Watch me put one top-bins past him!"',
        detail: '+Fans (Viral Clip) · -4% Coach Trust',
        followersDelta: 320,
        coachTrustDelta: -4,
        outcomeHeadline: 'Your fiery clapback trends #1 on ChirpX & KickTok!',
      },
      {
        id: 'humble',
        label: '🧊 "I do my talking on the pitch."',
        detail: '+8% Coach Trust · +1 TP Focus',
        coachTrustDelta: 8,
        tpDelta: 1,
        followersDelta: 65,
        outcomeHeadline: 'The manager praises your ice-cold professionalism!',
      },
    ],
  },
  {
    id: 'dil_midnight_party',
    kicker: '🌙 NIGHTLIFE VS GRIND',
    icon: '🎉',
    title: 'VIP Rooftop Party vs Midnight Shooting Drill',
    story:
      'Influencers invited you to the hottest rooftop launch party in the city — but the training cage is open late tonight.',
    choices: [
      {
        id: 'party',
        label: '📸 Hit the VIP Party & Flex',
        detail: '+480 Fans · +180 Coins Appearance · -6% Coach Trust',
        followersDelta: 480,
        coinsDelta: 180,
        coachTrustDelta: -6,
        outcomeHeadline: 'Your InstaPitch stories blew up overnight — though the gaffer raised an eyebrow!',
      },
      {
        id: 'train',
        label: '⚡ Stay in the Cage — 200 Extra Shots',
        detail: '+2 TP · +10% Coach Trust',
        tpDelta: 2,
        coachTrustDelta: 10,
        outcomeHeadline: 'Sweat & sparks! Coaches saw you grinding past midnight and loved it!',
      },
    ],
  },
  {
    id: 'dil_crossbar_collab',
    kicker: '🎵 KICKTOK VIRAL CHALLENGE',
    icon: '⚽',
    title: 'Mega-Creator Wants a Crossbar Collab',
    story:
      'A famous football YouTuber drops by training asking to film a 1v1 skill & crossbar shootout right now.',
    choices: [
      {
        id: 'collab',
        label: '🎬 Film the Viral Collab!',
        detail: '+420 Fans · +240 Coins',
        followersDelta: 420,
        coinsDelta: 240,
        outcomeHeadline: 'Your rainbow flick + crossbar rocket hit 1M views in 4 hours!',
      },
      {
        id: 'tactics',
        label: '📋 Skip It — Study Opponent Film',
        detail: '+2 TP · +6% Coach Trust',
        tpDelta: 2,
        coachTrustDelta: 6,
        outcomeHeadline: 'You spotted a massive weakness in the rival defense!',
      },
    ],
  },
  {
    id: 'dil_youth_clinic',
    kicker: '💛 COMMUNITY HERO',
    icon: '👦',
    title: 'Local Youth Cage Needs a Mentor',
    story:
      'Kids from your old neighborhood cage ask if you can run a free Sunday clinic — the same day a brand offers a quick photo shoot.',
    choices: [
      {
        id: 'kids',
        label: '💛 Coach the Neighborhood Kids',
        detail: '+360 Fans · +9% Coach Trust · +1 TP',
        followersDelta: 360,
        coachTrustDelta: 9,
        tpDelta: 1,
        outcomeHeadline: 'Heartwarming viral clip — the whole city chants your name!',
      },
      {
        id: 'shoot',
        label: '💰 Take the Paid Magazine Shoot',
        detail: '+450 Coins · +140 Fans',
        coinsDelta: 450,
        followersDelta: 140,
        outcomeHeadline: 'Slick cover photos and a fat paycheck straight to your account!',
      },
    ],
  },
  {
    id: 'dil_teammate_pass',
    kicker: '🤝 LOCKER ROOM TENSION',
    icon: '💬',
    title: 'Midfielder Feels Ignored on the Pitch',
    story:
      'Your starting CM pulls you aside after training: "Bro, you always want the ball — share the spotlight a bit!"',
    choices: [
      {
        id: 'bond',
        label: '🤝 Buy Him Dinner & Drill 1-2 Wall Passes',
        detail: '-120 Coins · +12% Coach Trust · +2 TP',
        coinsDelta: -120,
        coachTrustDelta: 12,
        tpDelta: 2,
        outcomeHeadline: 'Chemistry skyrocketed! Your wall-pass linkup is telepathic now!',
      },
      {
        id: 'ego',
        label: '🔥 "Feed the striker and we win titles."',
        detail: '+260 Fans (Alpha Quote) · -4% Coach Trust',
        followersDelta: 260,
        coachTrustDelta: -4,
        outcomeHeadline: 'Bold Blue-Lock striker mentality — fans debate it all week!',
      },
    ],
  },
  {
    id: 'dil_physio_tech',
    kicker: '🧪 SPORTS SCIENCE LAB',
    icon: '🧬',
    title: 'Private Cryotherapy & Sprint Coach Offer',
    story:
      'An elite private performance coach offers you a cutting-edge recovery & sprint mechanics session before the next round.',
    choices: [
      {
        id: 'invest_self',
        label: '⚡ Invest in Private Lab Session',
        detail: '-220 Coins · +3 TP!!',
        coinsDelta: -220,
        tpDelta: 3,
        outcomeHeadline: 'Explosive gains! Your sprint form and stamina feel next-level!',
      },
      {
        id: 'save_cash',
        label: '🪙 Save Coins — Use Club Gym Instead',
        detail: '+1 TP · +5% Coach Trust',
        tpDelta: 1,
        coachTrustDelta: 5,
        outcomeHeadline: 'Smart budget discipline and solid work with the club staff.',
      },
    ],
  },
  {
    id: 'dil_mural_unveil',
    kicker: '🎨 STREET LEGEND',
    icon: '🖌',
    title: 'Giant Manga Mural Painted of You!',
    story:
      'A street artist painted a massive anime-style mural of your signature bicycle kick near the arena! Hundreds of fans gathered.',
    choices: [
      {
        id: 'sign_jerseys',
        label: '✍ Sign Jerseys & Selfie With Everyone',
        detail: '+550 Fans · +6% Coach Trust',
        followersDelta: 550,
        coachTrustDelta: 6,
        outcomeHeadline: 'Unbelievable scenes! Kids are copying your haircut all over town!',
      },
      {
        id: 'auction',
        label: '💎 Sign Limited-Edition Prints (Split Revenue)',
        detail: '+520 Coins · +220 Fans',
        coinsDelta: 520,
        followersDelta: 220,
        outcomeHeadline: 'Sold out in 9 minutes! Huge payday for you and the street artist!',
      },
    ],
  },
  {
    id: 'dil_rival_ultra',
    kicker: '⚡ DERBY HEAT',
    icon: '🥁',
    title: 'Rival Fans Banner Mocking Your Age',
    story:
      'Photos leak of rival supporters painting a giant banner mocking you before the upcoming clash. Reporters ask for your reaction.',
    choices: [
      {
        id: 'fuel',
        label: '🔥 Print It & Tape It Inside Your Locker',
        detail: '+2 TP · +8% Coach Trust · +180 Fans',
        tpDelta: 2,
        coachTrustDelta: 8,
        followersDelta: 180,
        outcomeHeadline: 'Pure shonen protagonist energy — the whole squad is fired up!',
      },
      {
        id: 'troll',
        label: '😂 Repost It With a Crown Emoji 👑',
        detail: '+460 Fans · -2% Coach Trust',
        followersDelta: 460,
        coachTrustDelta: -2,
        outcomeHeadline: 'Ratio of the century on ChirpX — rival fans are fuming!',
      },
    ],
  },
];

export function pickDilemmaForRound(season: number, appearances: number): MangaDilemma {
  const idx = (season * 5 + appearances * 3) % MANGA_DILEMMAS.length;
  return MANGA_DILEMMAS[idx];
}
