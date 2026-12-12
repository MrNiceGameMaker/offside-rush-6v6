import type { Player } from '../engine/types';
import { INK } from './projection';
import { ink, oval } from './ink';

// Each style has its own outer contour, fringe and reflected light. The
// anchor is the chin, in portrait coordinates facing screen right.
const styles: Record<Player['hairStyle'], [string, string, string]> = {
  spiky: [
    'M-48 -25 L-82 -43 L-68 -49 L-99 -79 L-78 -77 L-105 -120 L-67 -109 L-84 -157 L-37 -136 L-41 -178 L-13 -156 L11 -189 L19 -153 L66 -170 L52 -139 L95 -139 L73 -107 L89 -84 L63 -89 L68 -63 L45 -78 L33 -95 L19 -63 L8 -91 L-27 -62 L-24 -88 L-46 -66Z',
    'M-83 -109 L-50 -102 L-64 -135 L-23 -117 L-29 -150 L-5 -134 L9 -170 L10 -123 L31 -141 L18 -106 L-12 -115 L-9 -106 L-46 -108 L-41 -100Z',
    'M-54 -134 L-31 -121 L-40 -121Z M-21 -148 L-9 -134 L-18 -138Z M33 -137 L56 -154 L43 -135Z M49 -119 L78 -132 L70 -121Z',
  ],
  swept: [
    'M-52 -22 Q-84 -41 -90 -80 L-74 -74 L-98 -109 L-66 -107 Q-89 -132 -85 -161 Q-56 -133 -22 -148 Q34 -175 63 -133 L84 -141 L75 -116 L94 -118 L68 -81 Q53 -84 47 -104 Q14 -75 -23 -75 L-10 -91 L-41 -76 L-40 -50Z',
    'M-79 -144 Q-42 -116 -15 -134 Q34 -158 56 -130 L27 -135 L44 -128 Q-9 -99 -61 -117 L-46 -119Z',
    'M-60 -135 Q-31 -123 -1 -139 L-10 -130 L17 -138 Q0 -121 -34 -126Z M53 -121 L73 -131 L65 -117Z',
  ],
  buzz: [
    'M-58 -33 Q-85 -82 -63 -125 Q-39 -157 21 -147 Q67 -144 75 -105 L71 -81 L51 -99 L43 -94 L23 -100 L8 -95 L-16 -99 L-28 -83 L-44 -80Z',
    'M-70 -90 Q-68 -146 -3 -140 L-16 -128 L22 -139 L9 -126 L40 -131 L32 -118 Q-25 -130 -70 -90Z',
    'M-68 -88 L-43 -104 L-48 -95Z M-65 -77 L-46 -87 L-51 -78Z',
  ],
  floppy: [
    'M-40 -17 Q-81 -22 -88 -71 L-79 -64 Q-102 -116 -53 -137 Q-22 -168 23 -148 Q52 -156 73 -123 Q93 -94 69 -69 Q65 -86 54 -90 L42 -67 L32 -94 Q23 -66 -10 -56 L-2 -83 Q-23 -68 -38 -73 L-43 -42Z',
    'M-77 -98 Q-67 -130 -39 -130 L-47 -112 Q-18 -154 23 -137 Q-6 -132 -8 -114 L17 -126 L5 -105 Q-11 -117 -46 -104 L-37 -117Z',
    'M-45 -116 L-26 -133 L-36 -116Z M-26 -120 L-2 -137 L-15 -118Z M38 -135 Q61 -135 68 -106 L55 -117 L58 -106Z',
  ],
  band: [
    'M-62 -24 L-91 -49 L-72 -52 Q-108 -88 -71 -124 L-84 -150 L-41 -139 L-26 -170 L-6 -144 Q46 -173 75 -118 L85 -123 L71 -81 Q22 -95 -37 -87 L-41 -52Z',
    'M-75 -109 L-54 -127 L-50 -119 L-27 -151 L-31 -128 L-12 -140 L-17 -123 Q27 -161 53 -126 Q3 -137 -20 -113Z',
    'M-49 -128 L-30 -144 L-37 -128Z M-16 -124 Q14 -152 40 -134 Q10 -137 -16 -124Z',
  ],
};

function eye(ctx: CanvasRenderingContext2D, x: number, width: number, effort: boolean) {
  ctx.save();
  ctx.translate(x, -49);
  ctx.scale(width, effort ? 0.86 : 1);
  ink(ctx, 'M-22 -15 Q0 -11 20 -3 Q18 18 -2 16 Q-21 14 -22 -15Z', '#fff', 4);
  oval(ctx, 4, 2, 10.5, 13.5, INK);
  oval(ctx, 5, 8, 6.5, 4.5, '#217bad');
  oval(ctx, 0, -3, 4, 4, '#fff');
  ink(ctx, 'M-27 -22 L21 -6 L17 0 Q-4 -8 -23 -10Z', INK);
  ink(ctx, 'M-28 -32 Q-6 -29 25 -11 L24 -6 L-23 -24Z', INK);
  ctx.restore();
}

export type Face = Pick<Player, 'skinTone' | 'hairColor' | 'hairStyle'>;

export function drawPortrait(ctx: CanvasRenderingContext2D, pl: Face, effort: number, kit: string) {
  const [hair, light, gleam] = styles[pl.hairStyle];
  const skin = pl.skinTone;
  if (pl.hairStyle === 'band') {
    ink(
      ctx,
      'M-51 -78 Q-98 -104 -114 -81 L-134 -99 Q-118 -59 -80 -67 L-119 -48 Q-83 -33 -51 -78Z',
      kit,
      6,
    );
  }
  ink(
    ctx,
    'M-53 -99 Q-22 -148 48 -108 Q72 -92 68 -57 L73 -43 L68 -38 Q65 -13 23 1 Q-21 -2 -46 -27 Q-66 -48 -53 -99Z',
    skin,
    8,
  );
  ink(
    ctx,
    'M-52 -90 L49 -103 L68 -69 L43 -80 L12 -67 L4 -74 L-30 -55 Q-29 -21 24 -3 Q-68 -13 -52 -90Z',
    '#8e342852',
  );
  ink(ctx, 'M-28 -32 L-11 -27 L-17 -23 L-31 -27Z M58 -27 L65 -30 L59 -22Z', '#ec623a7d');
  eye(ctx, 0, 1, effort >= 0.8);
  eye(ctx, 51, -0.65, effort >= 0.8);
  ink(ctx, 'M33 -39 L38 -33 L30 -31Z', '#7c3028a1');
  if (effort >= 0.8) {
    ink(ctx, 'M7 -19 Q24 -26 44 -18 L35 -9 L15 -10Z', '#fff', 4);
  } else {
    ink(ctx, 'M12 -18 Q29 -16 42 -22 L33 -15 L18 -14Z', INK);
  }
  ink(ctx, hair, pl.hairColor, 8);
  ink(ctx, light, '#9ccaff44');
  ink(ctx, gleam, '#dbf3ff99');
  if (pl.hairStyle === 'band') {
    ink(ctx, 'M-72 -86 Q-5 -125 73 -107 L71 -88 Q-2 -102 -68 -65Z', kit, 5);
    ink(ctx, 'M-65 -85 Q0 -115 71 -102 L70 -98 Q-6 -107 -65 -80Z', '#fff');
  }
  ink(ctx, 'M-39 -53 C-72 -80 -80 -22 -35 -28', skin, 6);
  ink(ctx, 'M-58 -48 Q-51 -57 -42 -41 L-51 -39Z', '#86362288');
}
