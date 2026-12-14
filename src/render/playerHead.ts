import type { Player } from '../engine/types';
import { ink } from './ink';
import { playerMaterial, type PlayerMaterial } from './playerMaterials';
import { INK } from './projection';

interface HairShape {
  outline: string;
  shadow: string;
  facets: string;
  edge: string;
}

const hairShapes: Record<Player['hairStyle'], HairShape> = {
  spiky: {
    outline: 'M-27 -19 Q-40 -26 -42 -47 L-50 -54 L-42 -54 L-53 -68 L-42 -66 L-49 -82 L-29 -75 L-33 -94 L-16 -86 L-4 -102 L3 -91 L19 -99 L16 -89 L41 -94 L33 -83 L47 -77 L32 -73 L42 -60 L31 -61 L29 -51 L20 -64 L13 -58 L7 -69 L-3 -59 L-6 -69 L-16 -51 L-23 -53 L-25 -42 L-31 -37Z',
    shadow: 'M-40 -66 L-28 -61 L-32 -75 L-15 -65 L-10 -79 L1 -70 L11 -79 L13 -69 L30 -80 L27 -67 L34 -62 L29 -53 L20 -66 L13 -59 L7 -70 L-3 -60 L-6 -70 L-16 -53 L-23 -55 L-33 -41Z',
    facets: 'M-44 -77 Q-34 -69 -22 -70 L-28 -81 L-16 -77 L-7 -88 L-8 -80 L-1 -86 L-2 -77 Q-18 -64 -37 -68Z M2 -88 L15 -96 L12 -87 L32 -90 Q22 -81 9 -80Z',
    edge: 'M-31 -91 L-18 -85 L-22 -84 L-29 -87Z M-3 -99 L3 -91 L-2 -90Z M20 -94 L37 -92 L32 -89 L25 -90Z',
  },
  swept: {
    outline: 'M-35 -26 Q-45 -36 -43 -55 L-47 -71 L-40 -69 L-49 -88 Q-37 -81 -29 -84 L-34 -92 Q-23 -86 -10 -88 Q20 -101 40 -83 L48 -85 Q46 -77 36 -71 L43 -73 Q37 -62 28 -59 L20 -67 Q8 -56 -8 -58 L-2 -66 Q-13 -59 -22 -60 L-29 -39Z',
    shadow: 'M-44 -73 Q-24 -64 -11 -71 Q11 -83 35 -80 L39 -74 Q20 -60 -8 -58 L-2 -66 L-22 -59 L-29 -39 L-36 -26 L-39 -47Z',
    facets: 'M-43 -85 Q-29 -77 -8 -84 Q12 -94 30 -88 Q8 -89 -3 -79 Q-17 -72 -34 -74Z M-12 -76 Q11 -86 31 -82 L23 -78 Q8 -79 -8 -72Z',
    edge: 'M-45 -86 Q-31 -79 -17 -83 Q-29 -76 -38 -79Z M0 -90 Q22 -96 33 -87 Q18 -91 7 -88Z',
  },
  band: {
    outline: 'M-35 -20 L-43 -38 L-42 -55 L-49 -69 L-42 -69 L-47 -83 L-35 -78 L-29 -91 L-17 -86 L-6 -98 L1 -90 L19 -95 L16 -88 L43 -87 L35 -77 L47 -76 L32 -65 L33 -55 L12 -61 L-14 -51 L-24 -43 L-26 -33Z',
    shadow: 'M-45 -69 L-35 -65 L-30 -77 L-15 -73 L-3 -79 L3 -74 L25 -79 L17 -70 L37 -74 L29 -64 L29 -56 L7 -62 L-13 -51 L-29 -39 L-34 -24 L-39 -46Z',
    facets: 'M-36 -80 L-29 -88 L-22 -83 L-26 -77 L-14 -81 L-6 -91 L-5 -83 L12 -91 L6 -82 L33 -85 L20 -78 Q-5 -69 -30 -69Z',
    edge: 'M-28 -89 L-23 -84 L-28 -82Z M-6 -95 L1 -90 L-4 -88Z M23 -85 L37 -85 L32 -82Z',
  },
  buzz: {
    outline: 'M-33 -25 Q-45 -40 -43 -61 Q-43 -81 -23 -86 Q2 -97 23 -84 Q33 -79 35 -65 L34 -56 L28 -64 Q14 -74 -6 -67 L-17 -59 L-20 -47 L-29 -43Z',
    shadow: 'M-41 -56 Q-38 -72 -30 -71 Q-15 -70 -7 -77 Q11 -81 31 -70 L34 -56 L28 -64 Q10 -73 -6 -67 L-17 -59 L-20 -47 L-29 -43 L-33 -25 Q-41 -37 -41 -56Z',
    facets: 'M-38 -66 Q-31 -84 -6 -87 Q16 -91 28 -77 Q12 -83 -5 -81 L-22 -75Z',
    edge: 'M-38 -63 Q-34 -78 -25 -80 Q-34 -73 -36 -62Z M0 -87 Q13 -88 23 -82 L13 -84Z',
  },
  floppy: {
    outline: 'M-28 -19 Q-43 -23 -47 -48 L-44 -44 Q-56 -64 -44 -81 Q-32 -97 -10 -94 Q12 -102 30 -91 Q47 -85 45 -68 L48 -57 L39 -59 L37 -48 Q32 -51 28 -63 L22 -53 L20 -66 Q13 -54 4 -54 L5 -66 Q-4 -53 -16 -50 L-15 -60 Q-19 -48 -26 -49 L-31 -41Z',
    shadow: 'M-44 -76 Q-37 -64 -26 -62 Q-12 -65 -6 -76 L-9 -65 Q10 -71 19 -82 L17 -69 L29 -78 L29 -67 Q39 -73 45 -68 L45 -57 L39 -59 L37 -49 L28 -65 L22 -54 L20 -67 Q9 -54 4 -54 L5 -67 L-16 -50 L-16 -62 L-25 -48 L-33 -36 L-29 -20 Q-41 -25 -46 -47Z',
    facets: 'M-43 -76 Q-31 -91 -15 -89 L-23 -85 Q-5 -96 9 -91 L5 -88 Q20 -96 33 -86 Q24 -86 19 -80 Q9 -85 -6 -78 Q-16 -77 -31 -69 L-28 -78Z',
    edge: 'M-34 -85 Q-23 -92 -15 -91 L-22 -87Z M-7 -91 Q5 -97 16 -93 L7 -91Z M27 -91 Q38 -86 41 -78 L34 -85Z',
  },
};

function drawEyes(ctx: CanvasRenderingContext2D, effort: number) {
  ink(ctx, 'M-13 -41 Q-2 -44 11 -39 Q8 -32 -1 -32 Q-10 -33 -13 -41Z M20 -41 Q26 -46 34 -44 Q33 -38 28 -35 Q22 -35 20 -41Z', '#f8f7ee', 2.3);
  ink(ctx, 'M-3 -42 L4 -40 L5 -35 L1 -32 L-3 -34Z M25 -44 L31 -45 L30 -40 L26 -37 L24 -40Z', '#263b51');
  ink(ctx, 'M2 -40 L4 -38 L2 -37 L0 -39Z M29 -43 L30 -41 L28 -41Z', '#c5eeff');
  ink(ctx, effort > 0.65
    ? 'M-16 -51 Q-5 -52 14 -42 L13 -38 Q0 -45 -14 -45Z M18 -44 Q26 -52 35 -52 L34 -47 Q25 -47 19 -41Z'
    : 'M-16 -49 Q0 -50 14 -42 L13 -39 Q0 -45 -14 -44Z M18 -44 Q27 -51 35 -49 L34 -45 Q26 -46 19 -41Z', INK);
}

export function drawPlayerHead(
  ctx: CanvasRenderingContext2D,
  player: Player,
  skin: PlayerMaterial,
  trim: PlayerMaterial,
  effort: number,
  rear: boolean,
  detailed: boolean,
) {
  const hair = playerMaterial(player.hairColor);
  const shape = hairShapes[player.hairStyle] ?? hairShapes.spiky;
  if (rear) {
    ink(ctx, 'M-32 -56 Q-29 -82 -3 -82 Q33 -84 37 -51 Q35 -23 26 -7 Q9 1 -12 -3 L-27 -15Z', skin.middle, 4);
    ink(ctx, 'M-30 -43 Q-39 -50 -41 -40 Q-42 -31 -31 -27Z M34 -46 Q43 -48 43 -39 Q42 -31 34 -30Z', skin.base, 3);
  } else {
    ink(ctx, 'M-28 -57 Q-24 -81 5 -79 Q33 -80 36 -59 L34 -41 L41 -31 L35 -26 Q34 -13 26 -7 L14 1 Q-2 -1 -15 -12 L-25 -28 Q-34 -40 -28 -57Z', skin.base, 4);
    ink(ctx, 'M-31 -56 L27 -67 L35 -53 L20 -56 L9 -47 L-5 -49 L-13 -38 L-10 -24 L0 -22 L5 -12 L19 -2 Q4 2 -15 -12 L-25 -28 Q-34 -40 -31 -56Z', skin.shade);
    ink(ctx, 'M12 -48 L22 -53 L31 -49 L25 -44 L18 -33 L28 -24 L23 -22 L12 -26 L8 -34Z M-2 -23 L13 -25 L17 -21 L2 -19Z', skin.light);
    ink(ctx, 'M29 -37 L40 -31 L35 -27 L27 -29Z M17 -13 L30 -15 L28 -11 L20 -9Z', skin.shade);
    drawEyes(ctx, effort);
    ink(ctx, effort > 0.72 ? 'M9 -18 Q18 -22 31 -21 L26 -15 L15 -14Z' : 'M8 -17 Q20 -17 30 -21 L27 -17 L17 -14Z', INK);
    if (detailed && effort > 0.72) ink(ctx, 'M14 -18 L27 -19 L24 -17 L17 -16Z', '#f8f7ee');
  }
  ink(ctx, shape.outline, hair.base, 4.5);
  ink(ctx, shape.shadow, hair.deep);
  ink(ctx, shape.facets, hair.light);
  if (detailed) ink(ctx, shape.edge, hair.rim);
  if (rear) {
    ink(ctx, 'M-37 -43 Q-22 -57 -4 -54 L29 -63 L37 -50 L32 -29 L25 -13 L15 -18 L9 -10 L1 -17 L-10 -12 L-22 -16 L-31 -27Z', hair.shade, 3);
    ink(ctx, 'M-31 -40 Q-12 -48 18 -51 L5 -40 L-14 -37 L-26 -30Z', hair.middle);
  } else {
    ink(ctx, 'M-26 -41 Q-37 -55 -43 -45 Q-46 -37 -37 -29 Q-31 -24 -24 -29Z', skin.base, 3);
    ink(ctx, 'M-39 -43 Q-33 -47 -28 -37 L-35 -38 L-33 -31 L-38 -35Z', skin.shade);
  }
  if (player.hairStyle === 'band') {
    ink(ctx, rear
      ? 'M-41 -45 Q-12 -37 35 -46 L33 -37 Q-9 -26 -40 -36Z'
      : 'M-43 -50 Q-11 -72 36 -68 L35 -60 Q-9 -62 -41 -41Z', trim.base, 2.5);
    if (!rear) ink(ctx, 'M-41 -50 Q-9 -70 35 -68 L35 -65 Q-10 -65 -42 -47Z', trim.rim);
  }
}
