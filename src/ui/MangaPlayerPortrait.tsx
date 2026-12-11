import React from 'react';
import { Player } from '../engine/types';

interface MangaPlayerPortraitProps {
  name: string;
  number: number;
  nationality: string;
  skinTone: string;
  hairStyle: Player['hairStyle'];
  hairColor: string;
  bootColor: string;
  jerseyPrimary?: string;
  jerseyAccent?: string;
  badgeText?: string;
}

function shadeHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function liftHex(hex: string, mixWhite: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#ffffff';
  const r = Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) + (255 - parseInt(clean.slice(0, 2), 16)) * mixWhite));
  const g = Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) + (255 - parseInt(clean.slice(2, 4), 16)) * mixWhite));
  const b = Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) + (255 - parseInt(clean.slice(4, 6), 16)) * mixWhite));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

/**
 * High-detail Blue Lock / Captain Tsubasa-inspired anime striker portrait
 * rendered in razor-sharp cel-shaded SVG, reacting live to every customization choice!
 */
export const MangaPlayerPortrait: React.FC<MangaPlayerPortraitProps> = ({
  name,
  number,
  nationality,
  skinTone,
  hairStyle,
  hairColor,
  bootColor,
  jerseyPrimary = '#1d4ed8',
  jerseyAccent = '#38bdf8',
  badgeText = 'AGE 16 · WONDERKID',
}) => {
  const ink = '#070b16';
  const skinShadow = shadeHex(skinTone, 0.8);
  const skinDeep = shadeHex(skinTone, 0.68);
  const hairShadow = shadeHex(hairColor, 0.64);
  const hairHighlight = liftHex(hairColor, hairColor.toLowerCase() === '#0f172a' ? 0.34 : 0.48);
  const jerseyShadow = shadeHex(jerseyPrimary, 0.65);
  const jerseyHi = liftHex(jerseyPrimary, 0.28);
  const bootShadow = shadeHex(bootColor, 0.68);
  const displayName = (name.trim() || 'YOUR NAME').toUpperCase();
  const displayNum = Math.max(1, Math.min(99, number || 9));

  return (
    <div className="manga-portrait-stage">
      <svg
        viewBox="0 0 360 445"
        className="manga-portrait-svg"
        role="img"
        aria-label={`Manga portrait of ${displayName}`}
      >
        <defs>
          <radialGradient id="mpAura" cx="50%" cy="44%" r="54%">
            <stop offset="0%" stopColor={bootColor} stopOpacity="0.46" />
            <stop offset="48%" stopColor={jerseyAccent} stopOpacity="0.2" />
            <stop offset="100%" stopColor="#060a16" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="mpBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0c1a38" />
            <stop offset="55%" stopColor="#081024" />
            <stop offset="100%" stopColor="#050814" />
          </linearGradient>
          <linearGradient id="mpJersey" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={jerseyHi} />
            <stop offset="52%" stopColor={jerseyPrimary} />
            <stop offset="100%" stopColor={jerseyShadow} />
          </linearGradient>
          <linearGradient id="mpEyeGlow" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0f172a" />
            <stop offset="52%" stopColor="#0284c7" />
            <stop offset="100%" stopColor="#fde047" />
          </linearGradient>
          <linearGradient id="mpFlame" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={bootColor} stopOpacity="0.95" />
            <stop offset="60%" stopColor="#38bdf8" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.9" />
          </linearGradient>
          <pattern id="mpHalftone" width="10" height="10" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.25" fill="rgba(56,189,248,0.14)" />
          </pattern>
        </defs>

        {/* Backdrop card */}
        <rect x="0" y="0" width="360" height="445" fill="url(#mpBg)" />
        <rect x="0" y="0" width="360" height="445" fill="url(#mpHalftone)" />
        <circle cx="180" cy="195" r="185" fill="url(#mpAura)" />

        {/* Dynamic Manga Speed Lines */}
        <g stroke={jerseyAccent} strokeOpacity="0.22" strokeWidth="2.2">
          <line x1="0" y1="35" x2="115" y2="145" />
          <line x1="0" y1="115" x2="95" y2="170" />
          <line x1="0" y1="225" x2="88" y2="215" />
          <line x1="360" y1="25" x2="245" y2="140" />
          <line x1="360" y1="120" x2="262" y2="175" />
          <line x1="360" y1="240" x2="270" y2="225" />
          <line x1="75" y1="0" x2="145" y2="110" />
          <line x1="285" y1="0" x2="215" y2="110" />
        </g>

        {/* Electric Aura Lightning Wisps behind striker */}
        <path
          d="M52 290 L82 225 L68 220 L102 152 L88 188 L104 195 Z"
          fill={bootColor}
          opacity="0.72"
        />
        <path
          d="M312 275 L278 212 L294 206 L258 136 L274 176 L256 184 Z"
          fill="#38bdf8"
          opacity="0.7"
        />

        {/* Back hair layer (for long/spiky/headband volume) */}
        {hairStyle === 'floppy' && (
          <path
            d="M114 115 C96 155 96 205 112 242 L134 228 L128 248 L156 232 L208 234 L236 248 L230 228 L250 242 C266 204 264 152 246 114 Z"
            fill={hairShadow}
            stroke={ink}
            strokeWidth="4.5"
            strokeLinejoin="round"
          />
        )}
        {hairStyle === 'spiky' && (
          <path
            d="M112 130 L84 118 L106 96 L88 68 L124 72 L132 34 L164 60 L192 28 L210 62 L248 44 L244 82 L276 80 L254 114 L268 142 L238 148 L122 148 Z"
            fill={hairShadow}
            stroke={ink}
            strokeWidth="4.5"
            strokeLinejoin="round"
          />
        )}
        {hairStyle === 'band' && (
          <g>
            {/* Flowing headband ribbons */}
            <path
              d="M236 104 C266 94 294 102 318 118 C295 124 272 122 244 120 Z"
              fill={bootColor}
              stroke={ink}
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <path
              d="M238 112 C264 118 286 134 304 154 C282 150 260 138 238 124 Z"
              fill={bootShadow}
              stroke={ink}
              strokeWidth="4"
              strokeLinejoin="round"
            />
          </g>
        )}

        {/* Athletic Torso & Manga Football Jersey */}
        <g>
          {/* Left & Right Shoulders / Sleeves */}
          <path
            d="M138 238 L78 262 C58 272 48 308 52 356 L104 358 L114 316 L116 392 L244 392 L246 316 L262 352 L310 340 C312 296 300 268 278 258 L222 238 Z"
            fill="url(#mpJersey)"
            stroke={ink}
            strokeWidth="5"
            strokeLinejoin="round"
          />
          {/* Dynamic Shoulder Stripes */}
          <path
            d="M134 242 L76 266 L72 282 L126 260 Z"
            fill={jerseyAccent}
            stroke={ink}
            strokeWidth="3"
          />
          <path
            d="M226 242 L284 266 L288 282 L234 260 Z"
            fill={jerseyAccent}
            stroke={ink}
            strokeWidth="3"
          />
          {/* Cel-Shading Folds on Jersey */}
          <path
            d="M116 316 L138 300 L132 390 L116 390 Z"
            fill={jerseyShadow}
            opacity="0.72"
          />
          <path
            d="M244 316 L218 296 L226 390 L244 390 Z"
            fill={jerseyShadow}
            opacity="0.78"
          />
          <path
            d="M150 328 L172 344 L166 368"
            fill="none"
            stroke={ink}
            strokeWidth="3"
            strokeLinecap="round"
            opacity="0.55"
          />
          {/* Collar V-neck */}
          <path
            d="M144 236 L180 278 L216 236 L204 228 L180 256 L156 228 Z"
            fill="#f8fafc"
            stroke={ink}
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <path
            d="M156 230 L180 256 L204 230"
            fill="none"
            stroke={bootColor}
            strokeWidth="4"
            strokeLinejoin="round"
          />
          {/* Club Star Crest on Chest */}
          <polygon
            points="218,274 221,283 231,283 223,289 226,298 218,292 210,298 213,289 205,283 215,283"
            fill="#facc15"
            stroke={ink}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          {/* Big Jersey Number */}
          <text
            x="176"
            y="344"
            textAnchor="middle"
            fill="#ffffff"
            stroke={ink}
            strokeWidth="6"
            paintOrder="stroke"
            fontFamily="'Russo One', 'Impact', sans-serif"
            fontStyle="italic"
            fontSize="50"
          >
            {displayNum}
          </text>
        </g>

        {/* Left & Right Muscular Arms */}
        <path
          d="M54 352 C48 378 54 402 68 418 L104 418 L102 356 Z"
          fill={skinTone}
          stroke={ink}
          strokeWidth="4.5"
          strokeLinejoin="round"
        />
        <path
          d="M60 356 L78 358 L76 416 L66 416 Z"
          fill={skinShadow}
          opacity="0.7"
        />
        {/* Right Arm cradling glowing manga football */}
        <path
          d="M262 346 L278 390 L316 378 L308 338 Z"
          fill={skinTone}
          stroke={ink}
          strokeWidth="4.5"
          strokeLinejoin="round"
        />

        {/* Neck & Collarbone Shading */}
        <path
          d="M158 202 L158 242 L180 264 L202 242 L202 202 Z"
          fill={skinTone}
          stroke={ink}
          strokeWidth="4.5"
          strokeLinejoin="round"
        />
        <path
          d="M159 204 L201 204 L201 225 C188 232 172 232 159 222 Z"
          fill={skinDeep}
          opacity="0.72"
        />

        {/* Ears */}
        <path
          d="M126 150 C114 150 113 176 126 182 Z"
          fill={skinTone}
          stroke={ink}
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path
          d="M234 150 C246 150 247 176 234 182 Z"
          fill={skinShadow}
          stroke={ink}
          strokeWidth="4"
          strokeLinejoin="round"
        />

        {/* Sharp Anime Face / Jawline */}
        <path
          d="M126 118 C126 84 234 84 234 118 L232 168 C229 190 206 212 180 218 C154 212 131 190 128 168 Z"
          fill={skinTone}
          stroke={ink}
          strokeWidth="4.8"
          strokeLinejoin="round"
        />
        {/* Cheek / Side Cel-Shadow */}
        <path
          d="M208 118 L232 118 L230 168 C227 188 206 210 180 216 C198 204 212 182 214 162 Z"
          fill={skinShadow}
          opacity="0.52"
        />

        {/* Intense Blue Lock-Style Eyes */}
        <g>
          {/* Left Eye */}
          <path
            d="M140 150 L169 154 L167 166 C158 168 147 167 141 163 Z"
            fill="#ffffff"
            stroke={ink}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <ellipse cx="156" cy="158.5" rx="7.5" ry="7.2" fill="url(#mpEyeGlow)" stroke={ink} strokeWidth="2.2" />
          <circle cx="156.5" cy="159" r="3.2" fill={ink} />
          <circle cx="153" cy="155.5" r="2.3" fill="#ffffff" />
          <circle cx="159.5" cy="161.5" r="1.2" fill="#ffffff" />
          {/* Bold Top Lash */}
          <path d="M137 149 L172 153 L169 156 L139 153 Z" fill={ink} />

          {/* Right Eye */}
          <path
            d="M220 150 L191 154 L193 166 C202 168 213 167 219 163 Z"
            fill="#ffffff"
            stroke={ink}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <ellipse cx="204" cy="158.5" rx="7.5" ry="7.2" fill="url(#mpEyeGlow)" stroke={ink} strokeWidth="2.2" />
          <circle cx="203.5" cy="159" r="3.2" fill={ink} />
          <circle cx="201" cy="155.5" r="2.3" fill="#ffffff" />
          <circle cx="207.5" cy="161.5" r="1.2" fill="#ffffff" />
          {/* Bold Top Lash */}
          <path d="M223 149 L188 153 L191 156 L221 153 Z" fill={ink} />

          {/* Determined Manga Eyebrows */}
          <path d="M136 138 L171 146 L170 150 L135 143 Z" fill={ink} />
          <path d="M224 138 L189 146 L190 150 L225 143 Z" fill={ink} />
        </g>

        {/* Sharp Anime Nose & Confident Smirk */}
        <path d="M180 163 L177 177 L183 179" fill="none" stroke={ink} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        <path
          d="M164 191 C174 197 190 197 198 188 C194 198 175 201 164 191 Z"
          fill="#ffffff"
          stroke={ink}
          strokeWidth="3"
          strokeLinejoin="round"
        />

        {/* Hairstyles (Front & Crown Layers) */}
        {hairStyle === 'spiky' && (
          <g>
            <path
              d="M118 144 C112 104 126 66 154 58 L166 30 L184 54 L208 32 L218 62 C244 74 252 108 242 146 L232 126 L222 148 L210 118 L194 146 L180 114 L164 148 L152 118 L136 146 Z"
              fill={hairColor}
              stroke={ink}
              strokeWidth="4.6"
              strokeLinejoin="round"
            />
            {/* Manga zigzag hair shine */}
            <path
              d="M140 94 L158 84 L172 95 L190 80 L206 94 L222 86"
              fill="none"
              stroke={hairHighlight}
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.72"
            />
          </g>
        )}

        {hairStyle === 'band' && (
          <g>
            {/* Wild hair erupting above headband */}
            <path
              d="M118 112 L100 84 L128 76 L132 42 L162 62 L186 30 L206 60 L238 44 L238 78 L264 88 L242 114 Z"
              fill={hairColor}
              stroke={ink}
              strokeWidth="4.6"
              strokeLinejoin="round"
            />
            <path
              d="M142 82 L164 70 L184 82 L206 68 L224 80"
              fill="none"
              stroke={hairHighlight}
              strokeWidth="4.5"
              strokeLinecap="round"
              opacity="0.7"
            />
            {/* Heroic Forehead Headband */}
            <path
              d="M120 106 C152 94 208 94 240 106 L238 126 C206 114 154 114 122 126 Z"
              fill={bootColor}
              stroke={ink}
              strokeWidth="4.5"
              strokeLinejoin="round"
            />
            <path
              d="M132 114 C162 106 198 106 228 114"
              fill="none"
              stroke="#ffffff"
              strokeWidth="3"
              strokeLinecap="round"
              opacity="0.75"
            />
            {/* Side hair locks under headband */}
            <path d="M122 124 L118 154 L132 142 Z" fill={hairColor} stroke={ink} strokeWidth="3.5" />
            <path d="M238 124 L242 154 L228 142 Z" fill={hairColor} stroke={ink} strokeWidth="3.5" />
          </g>
        )}

        {hairStyle === 'swept' && (
          <g>
            <path
              d="M118 146 C112 96 138 56 184 54 C228 52 252 88 244 146 L232 126 C214 114 186 116 154 146 L160 120 L132 146 Z"
              fill={hairColor}
              stroke={ink}
              strokeWidth="4.6"
              strokeLinejoin="round"
            />
            {/* Sleek diagonal sweeping fringe */}
            <path
              d="M138 96 C168 74 208 76 232 102 C206 90 172 90 144 110 Z"
              fill={hairHighlight}
              opacity="0.58"
            />
          </g>
        )}

        {hairStyle === 'floppy' && (
          <g>
            <path
              d="M116 158 C108 102 132 56 180 54 C228 56 252 102 244 158 L230 132 L214 152 L198 118 L180 148 L162 118 L144 152 L130 132 Z"
              fill={hairColor}
              stroke={ink}
              strokeWidth="4.6"
              strokeLinejoin="round"
            />
            <path
              d="M138 94 C162 78 198 78 222 94"
              fill="none"
              stroke={hairHighlight}
              strokeWidth="5"
              strokeLinecap="round"
              opacity="0.65"
            />
          </g>
        )}

        {hairStyle === 'buzz' && (
          <g>
            <path
              d="M124 134 C122 90 144 68 180 68 C216 68 238 90 236 134 L226 114 C202 106 158 106 134 114 Z"
              fill={hairColor}
              stroke={ink}
              strokeWidth="4.6"
              strokeLinejoin="round"
            />
            <path
              d="M144 86 C164 78 196 78 216 86"
              fill="none"
              stroke={hairHighlight}
              strokeWidth="4"
              strokeLinecap="round"
              opacity="0.52"
            />
          </g>
        )}

        {/* Blazing Football & Custom Boot Badge Showcase */}
        <g transform="translate(274, 342)">
          <circle cx="0" cy="0" r="42" fill="url(#mpFlame)" opacity="0.34" />
          <circle cx="0" cy="0" r="31" fill="#f8fafc" stroke={ink} strokeWidth="4.5" />
          <polygon points="0,-11 11,-3 7,10 -7,10 -11,-3" fill={ink} />
          <path d="M0,-11 L0,-31 M11,-3 L29,-9 M7,10 L19,25 M-7,10 L-19,25 M-11,-3 L-29,-9" stroke={ink} strokeWidth="3.2" />
          <circle cx="-11" cy="-14" r="6" fill="#ffffff" opacity="0.7" />
        </g>

        {/* Custom Boot Preview Pill (Top-Left Corner) */}
        <g transform="translate(14, 14)">
          <rect x="0" y="0" width="92" height="34" rx="8" fill="rgba(7,11,22,0.86)" stroke={bootColor} strokeWidth="2.5" />
          <path
            d="M12 22 L28 22 C35 22 40 20 42 16 L33 14 L25 10 L14 12 Z"
            fill={bootColor}
            stroke={ink}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <text x="50" y="21" fill="#f8fafc" fontSize="9.5" fontWeight="900" fontFamily="'Chakra Petch', sans-serif">
            BOOTS
          </text>
        </g>

        {/* Bottom Manga Nameplate */}
        <g transform="translate(14, 376)">
          <rect x="0" y="0" width="332" height="56" rx="10" fill="rgba(7,11,22,0.92)" stroke="#facc15" strokeWidth="3" />
          <text
            x="16"
            y="22"
            fill="#38bdf8"
            fontSize="10.5"
            fontWeight="800"
            letterSpacing="1.6"
            fontFamily="'Chakra Petch', sans-serif"
          >
            {badgeText}
          </text>
          <text
            x="16"
            y="45"
            fill="#ffffff"
            fontSize="21"
            fontWeight="900"
            fontStyle="italic"
            fontFamily="'Russo One', 'Chakra Petch', sans-serif"
          >
            #{displayNum} {displayName}
          </text>
          <text
            x="318"
            y="43"
            textAnchor="end"
            fill="#fde047"
            fontSize="12"
            fontWeight="800"
            fontFamily="'Chakra Petch', sans-serif"
          >
            {nationality}
          </text>
        </g>
      </svg>
    </div>
  );
};
