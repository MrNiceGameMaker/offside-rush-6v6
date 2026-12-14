import { ink } from './ink';
import { volume, type PlayerMaterial } from './playerMaterials';
import { INK } from './projection';

export interface KitMaterials {
  shirt: PlayerMaterial;
  shorts: PlayerMaterial;
  socks: PlayerMaterial;
  trim: PlayerMaterial;
  boots: PlayerMaterial;
  skin: PlayerMaterial;
}

function projectedBone(angle: number, depth: number, lateral: number) {
  if (depth === 0) return { angle, length: 1 };
  const forward = Math.sin(angle);
  const x = forward * Math.sqrt(Math.max(0, 1 - depth * depth)) + lateral * Math.abs(depth);
  const y = Math.cos(angle) + forward * depth * 0.36;
  return { angle: Math.atan2(x, y), length: Math.max(0.36, Math.hypot(x, y)) };
}

function drawBoot(ctx: CanvasRenderingContext2D, boot: PlayerMaterial, far: boolean, detailed: boolean) {
  ink(ctx, 'M-16 10 Q-17 -3 -12 -10 Q-5 -6 6 -8 Q15 -4 25 0 C35 4 47 3 48 11 Q49 18 36 19 L-12 19 Q-17 17 -16 10Z',
    far ? boot.middle : volume(ctx, boot, 24), 4);
  ink(ctx, 'M-14 1 Q-2 12 15 10 L33 6 L14 14 L-14 13Z M-14 16 L22 14 L46 10 Q44 18 34 17 L-12 18Z', boot.deep);
  ink(ctx, 'M-11 5 L2 8 L24 3 L9 10 L-4 11Z M19 14 L42 10 L34 13Z', boot.rim);
  if (detailed) {
    ink(ctx, 'M-10 18 L-4 18 L-5 22 L-10 22Z M24 17 L29 17 L30 21 L25 21Z M37 16 L41 15 L42 19 L38 20Z', INK);
    ink(ctx, 'M4 -6 L10 -4 L5 0 L0 -1Z M11 -3 L17 -1 L12 2 L8 1Z M19 0 L24 1 L18 4 L15 3Z', '#f4fcffcd');
  }
}

// At the ends of the pitch the toe box or heel faces the camera. On the
// trailing leg, rotate the studs into view as the heel comes up.
function drawEndOnBoot(
  ctx: CanvasRenderingContext2D, boot: PlayerMaterial, rear: boolean, lift: number, side: number,
) {
  ctx.scale(side, 1);
  ctx.rotate(-0.13);
  if (rear) {
    ctx.scale(1, 1 + lift * 0.6);
    ink(ctx, 'M-13 -11 Q0 -6 12 -11 L16 5 L15 15 Q0 22 -15 15 L-16 4Z', volume(ctx, boot, 16), 4);
    ink(ctx, 'M-14 1 L1 7 L15 -1 L12 7 L-2 13 L-12 8Z', boot.shade);
    ink(ctx, 'M-12 -7 Q-3 0 11 -6 L9 -2 Q-4 3 -12 -4Z', boot.rim);
    if (lift > 0.25) {
      ink(ctx, 'M-13 5 Q0 0 13 5 L12 17 Q0 25 -12 17Z', boot.deep, 3);
      ink(ctx, 'M-10 9 L-6 8 L-5 13 L-9 13Z M5 8 L10 9 L9 13 L5 13Z M-3 14 L3 14 L2 18 L-3 18Z', boot.light);
    }
  } else {
    ink(ctx, 'M-11 -8 Q0 -5 12 -9 Q17 1 18 14 Q14 24 -12 20 Q-19 16 -14 6Z', volume(ctx, boot, 17), 4);
    ink(ctx, 'M-14 13 Q1 20 17 12 L15 18 Q5 24 -12 19Z M-10 -6 L9 -7 L6 5 L-6 6Z', boot.shade);
    ink(ctx, 'M-7 -4 L6 -5 L7 -2 L-7 -1Z M-6 2 L6 0 L7 3 L-5 4Z M-8 12 Q0 4 13 10 L2 10Z', boot.rim);
  }
}

export function drawLeg(
  ctx: CanvasRenderingContext2D, hip: number, bend: number, pitch: number,
  m: KitMaterials, far: boolean, depth: number, detailed: boolean,
) {
  const { shorts, socks, skin, trim } = m;
  const side = far ? 1 : -1;
  const thigh = projectedBone(hip, depth, side * 0.13);
  const shin = projectedBone(hip - bend, depth, side * 0.06);
  const endOn = Math.abs(depth) > 0.85;
  if (endOn) {
    // With the heel tucked behind the knee it is partly hidden by the calf.
    // Clamp the visible length before the projected shin flips upside down.
    const outward = Math.sqrt(Math.max(0, 1 - depth * depth));
    shin.angle = side * 0.09 + Math.sin(hip - bend) * outward;
    shin.length = Math.max(0.33, Math.cos(hip - bend) + depth * Math.sin(hip - bend) * 0.23);
  }
  ctx.save();
  ctx.translate(side * (12 + 10 * Math.abs(depth)), far ? -2 : 0);
  ctx.rotate(-thigh.angle);
  ctx.save();
  ctx.scale(far ? 0.92 : 1, thigh.length);

  // The kneecap extends under the sock cuff, with one lit plane down the quad.
  ink(ctx, 'M-21 26 Q7 17 24 32 C26 52 15 62 16 79 Q18 89 9 97 Q-3 102 -13 92 Q-16 84 -18 77 Q-24 53 -21 26Z',
    far ? skin.middle : volume(ctx, skin, 23), 4.3);
  ink(ctx, 'M-21 42 Q4 53 22 42 Q15 56 7 58 L13 55 Q-3 72 -6 85 L-2 95 Q-12 94 -13 78 L-18 64Z', skin.shade);
  ink(ctx, 'M-16 44 L22 41 L18 49 L-9 57 L-16 70Z', skin.deep);
  if (!far) {
    ink(ctx, 'M4 65 Q13 59 17 54 L11 72 L7 80 L3 77Z M8 82 L14 80 L13 88 L8 91 L4 89Z', skin.light);
    ink(ctx, 'M-18 62 L-11 84 L-14 78Z', skin.rim);
  }
  ink(ctx, 'M-26 -11 Q-36 10 -30 28 L-33 46 Q-20 45 -12 51 Q6 59 30 48 Q26 38 30 33 Q31 4 20 -9 Q1 -19 -26 -11Z',
    far ? shorts.middle : volume(ctx, shorts, 33), 4.6);
  ink(ctx, 'M-28 4 L-10 9 L-24 12 L-8 25 L14 24 L-15 32 L5 35 L-15 36 L-12 45 L11 52 L-12 48 L-30 43 L-28 23Z', shorts.deep);
  ink(ctx, 'M-28 3 L-24 7 L-24 19 L-26 12 L-25 37 L-13 36 L-5 49 L-20 41 L-29 41Z', trim.base);
  if (detailed) {
    ink(ctx, 'M-26 1 Q-11 13 17 11 L-4 17 L-18 11Z M2 42 L26 29 L20 40 L10 40Z', shorts.light);
    ink(ctx, 'M-27 4 L-29 27 L-26 19 L-27 41 L-32 44 L-30 18Z', shorts.rim);
  }
  ctx.restore();

  ctx.translate(0, 86 * thigh.length);
  ctx.rotate(thigh.angle - shin.angle);
  ctx.save();
  ctx.scale(far ? 0.91 : 1, shin.length);
  ink(ctx, 'M-15 3 Q1 8 16 4 L17 13 Q15 48 9 73 L10 84 L-12 84 L-10 71 C-8 57 -25 42 -18 22Z',
    far ? socks.middle : volume(ctx, socks, 18), 4);
  ink(ctx, 'M-16 13 L-1 20 L-6 38 Q-7 49 1 67 L-4 64 L-4 76 L-9 82 L-8 66 C-10 50 -19 42 -18 28Z', socks.shade);
  ink(ctx, 'M-15 8 Q0 14 16 9 L15 14 Q2 18 -16 13Z M-16 17 Q-4 22 15 18 L15 21 Q-3 25 -17 20Z', far ? trim.middle : trim.rim);
  if (detailed && !far) {
    ink(ctx, 'M-17 26 Q-20 34 -13 47 Q-20 41 -17 26Z M5 66 L10 56 L6 71 L10 69 L4 75Z', socks.rim);
    ink(ctx, 'M-8 73 L-1 75 L6 71 L1 78 L-7 78Z', socks.deep);
  }
  ctx.restore();
  ctx.translate(0, 81 * shin.length);
  if (endOn) {
    ctx.rotate(shin.angle);
    drawEndOnBoot(ctx, m.boots, depth < 0, Math.max(0, 1 - shin.length), side);
  } else {
    ctx.rotate(shin.angle * 0.4 + pitch + depth * 0.29);
    ctx.scale(1 - Math.abs(depth) * 0.34, 1);
    drawBoot(ctx, m.boots, far, detailed);
  }
  ctx.restore();
}

function drawHand(ctx: CanvasRenderingContext2D, m: KitMaterials, keeper: boolean, far: boolean, detailed: boolean) {
  if (keeper) {
    ink(ctx, 'M-13 -8 L10 -9 L13 1 L21 0 L24 6 L17 14 L15 22 Q4 32 -12 22 L-17 12Z', '#f0fbff', 4.3);
    ink(ctx, 'M-13 -5 L10 -6 L11 1 L-14 4Z M-11 9 L8 16 L11 10 L12 20 L-1 23 L-12 17Z', '#297bb9');
    ink(ctx, 'M-5 11 L-3 21 L-6 20Z M3 12 L5 22 L2 21Z', INK);
    return;
  }
  const { skin } = m;
  ink(ctx, 'M-9 -7 L8 -6 Q12 -1 13 6 L12 14 L8 16 L4 21 L-4 20 L-12 15 L-15 10 L-13 2Z',
    far ? skin.middle : volume(ctx, skin, 14), 3.2);
  ink(ctx, 'M-12 6 Q-8 14 2 12 L5 5 L3 2 Q6 1 8 5 L8 11 L11 10 L9 14 L4 18 L-4 18 L-12 13Z', skin.shade);
  if (detailed) {
    ink(ctx, 'M-7 16 L-5 10 L-4 14 L-4 18Z M-1 19 L2 12 L2 18Z M7 1 Q12 6 8 12 L5 13 L7 9Z', skin.deep);
    ink(ctx, 'M0 -1 L6 -2 L10 3 L6 3Z', skin.light);
  }
}

const upperArm = 'M-18 14 Q1 -3 18 17 L17 33 Q15 48 10 59 C7 72 -11 71 -14 62 Q-17 50 -18 41Z';
const forearm = 'M-13 -6 Q2 -17 11 -6 L13 1 Q15 15 10 26 L8 48 L-10 48 L-12 33 Q-20 6 -13 -6Z';

export function drawArm(
  ctx: CanvasRenderingContext2D, angle: number, bend: number,
  m: KitMaterials, keeper: boolean, far: boolean, depth: number, detailed: boolean,
) {
  const { shirt, skin, trim } = m;
  const side = far ? 1 : -1;
  const upper = projectedBone(angle, depth, side * 0.3);
  const lower = projectedBone(angle - bend, depth, -side * 0.18);
  // Seen head-on, the forward fist crosses the chest and the elbow stays
  // outside the ribcage. Keep a visible forearm as it passes under the chin.
  if (Math.abs(depth) > 0.72) {
    const amount = Math.min(1, (Math.abs(depth) - 0.72) * 4);
    const reach = Math.max(0, Math.min(1, (angle + 1.25) / 2));
    const drive = Math.min(1, Math.max(0, (-bend - 0.65) * 2.4));
    const across = (depth > 0 ? reach : 1 - reach) * drive;
    const turn = (from: number, to: number) => from + amount * Math.atan2(Math.sin(to - from), Math.cos(to - from));
    upper.angle = turn(upper.angle, side * (depth > 0 ? 0.36 - 0.21 * across : 0.26 + 0.63 * across));
    upper.length += amount * (0.99 - (depth > 0 ? 0.21 : 0.36) * across - upper.length);
    lower.angle = turn(lower.angle, -side * (depth > 0 ? 0.23 + across * 2.14 : 0.24 - across * 0.84));
    lower.length += amount * (0.89 + (depth > 0 ? 0.08 : -0.45) * across - lower.length);
  }
  const elbow = upper.angle - lower.angle;
  const width = far ? 0.94 : 1;
  const flesh = far ? skin.middle : volume(ctx, skin, 17);
  ctx.save();
  ctx.rotate(-upper.angle);

  // Ink both parts first, then blend the skin over the line inside the elbow.
  ctx.save();
  ctx.scale(width, upper.length);
  ink(ctx, upperArm, '', 4.5);
  ctx.restore();
  ctx.save();
  ctx.translate(0, 56 * upper.length);
  ctx.rotate(elbow);
  ctx.scale(width, lower.length);
  ink(ctx, forearm, '', 4.5);
  ctx.restore();
  ctx.save();
  ctx.scale(width, upper.length);
  ink(ctx, upperArm, flesh);
  ink(ctx, 'M-17 26 L15 30 L12 40 L3 39 Q-11 48 -8 62 L-13 60Z', skin.shade);
  if (detailed) ink(ctx, 'M-15 36 L-13 48 L-15 53Z M6 40 L15 37 Q15 46 8 51Z', skin.light);
  ctx.restore();

  ctx.save();
  ctx.translate(0, 56 * upper.length);
  ctx.rotate(elbow);
  ctx.save();
  ctx.scale(width, lower.length);
  ink(ctx, forearm, flesh);
  ink(ctx, 'M-13 -6 L-9 0 L-4 8 L-3 21 L6 4 L-1 24 L-3 39 L-9 45 L-11 32 Q-18 9 -13 -6Z', skin.shade);
  if (!far) ink(ctx, 'M-12 -3 Q-18 2 -12 22 L-9 27 L-12 12Z M3 28 L10 12 L6 36Z', skin.light);
  ctx.restore();
  ctx.translate(0, 49 * lower.length);
  ctx.rotate(0.12);
  drawHand(ctx, m, keeper, far, detailed);
  ctx.restore();

  // Rounded deltoid, with a fold that catches light above the sleeve trim.
  ctx.scale(width, 0.55 + 0.45 * upper.length);
  ink(ctx, 'M-24 30 L-25 21 L-23 18 C-30 -13 -16 -25 1 -25 Q23 -24 24 -3 L22 12 L25 27 Q10 22 -3 30 L-20 35Z',
    far ? shirt.middle : volume(ctx, shirt, 27), 4.2);
  ink(ctx, 'M-21 -6 L-16 -13 Q-23 5 -9 13 L-8 3 L11 19 Q-7 13 -14 24 L-21 31 L-23 23 L-19 20Z', shirt.shade);
  ink(ctx, 'M-23 24 Q-6 14 8 16 L22 20 L23 25 Q6 19 -5 26 L-20 32Z', far ? trim.middle : trim.base);
  ink(ctx, 'M-23 26 Q-11 18 5 18 L-10 22 L-21 29Z M-23 -4 C-19 -27 1 -25 9 -20 Q-13 -20 -23 7Z', far ? trim.base : shirt.rim);
  if (detailed) {
    ink(ctx, 'M-20 -10 Q-9 -25 8 -19 L11 -13 Q-4 -18 -20 -3Z', trim.light);
    ink(ctx, 'M-10 -6 Q6 -14 15 -5 L4 -5 L13 4 Q-1 -5 -10 -6Z', shirt.light);
    ink(ctx, 'M-14 16 L-6 14 L-12 17Z M-21 20 L-17 15 L-19 20Z', shirt.deep);
  }
  ctx.restore();
}

export function drawShirt(
  ctx: CanvasRenderingContext2D, number: number, m: KitMaterials,
  left: boolean, rear: boolean, front: boolean, twist: number, detailed: boolean,
) {
  const { shirt, trim, skin } = m;
  const square = front || rear;
  const collar = square ? 0 : 9;
  ctx.save();
  ctx.transform(1, 0, -twist / 128, 1, 0, 0);

  // Chest, rib cage, tapered waist, and a loose fabric hem over the shorts.
  ink(ctx, 'M-45 7 L-42 -9 L-45 -14 L-41 -24 Q-41 -46 -55 -70 L-55 -98 Q-54 -116 -40 -119 L-17 -129 Q-3 -135 25 -125 L45 -118 C59 -112 60 -88 55 -72 Q53 -59 44 -48 L42 -31 L39 -23 L42 -18 L40 -12 L42 1 Q26 12 -10 5 Q-31 -1 -45 7Z',
    volume(ctx, shirt, 56), 5);
  ink(ctx, 'M-50 -113 Q-28 -119 -17 -101 L-23 -94 Q-11 -81 -22 -73 Q-20 -47 -31 -45 L-20 -32 L-27 -32 Q-20 -13 6 -8 L18 5 L-9 3 Q-31 -3 -43 4 L-39 -9 L-43 -14 L-38 -23 Q-40 -48 -53 -70Z', shirt.shade);
  ink(ctx, 'M-47 -86 L-34 -80 L-41 -74 L-34 -51 L-45 -66Z M-34 -32 C-22 -17 -6 -18 6 -14 L-12 -14 L-4 -8Z M-43 3 L-38 -5 L-23 -6 Q-39 -10 -40 -17 L-16 -7 Q-7 -5 10 3 L-15 0Z', shirt.deep);
  ink(ctx, 'M50 -84 Q53 -68 37 -59 L52 -69 L43 -49 L28 -43 L37 -42 L25 -25 L39 -32 L42 -47 L51 -64Z M-18 -41 Q3 -24 38 -43 Q24 -30 7 -29 L20 -27 L4 -25Z M2 2 L32 -7 L18 -7 L40 -15 L38 -4 L27 4Z', shirt.shade);
  ink(ctx, 'M-42 -106 Q-37 -80 -30 -67 Q-34 -33 -22 -15 L-24 -5 L-31 -6 Q-29 -23 -36 -32 L-40 -64 L-47 -83Z', trim.middle);
  ink(ctx, 'M-35 -66 L-31 -54 L-29 -29 L-33 -36Z M-34 -25 L-28 -14 L-28 -8 L-33 -12Z', trim.light);
  ink(ctx, 'M-41 -117 L-21 -126 L-8 -121 L-16 -111 L-28 -112 L-43 -104Z M24 -123 L43 -117 L53 -109 L46 -104 L31 -112 L20 -111Z', trim.base);
  ink(ctx, 'M-51 -104 L-44 -116 L-21 -126 L-30 -118 L-40 -116Z M45 -114 Q53 -111 54 -87 L50 -101Z M-43 -18 L-40 -29 L-39 -19Z', shirt.rim);
  if (detailed) {
    ink(ctx, 'M-18 -89 Q14 -111 42 -96 L47 -83 L38 -86 L42 -80 L24 -88 L13 -86 L-4 -91Z M-1 -73 L18 -77 L42 -70 L12 -70Z M35 -23 L14 -14 L33 -17Z', '#ffffff21');
    ink(ctx, 'M-29 -77 L-20 -42 L-24 -48Z M-23 -57 L-21 -49 L-24 -54Z M-16 -37 L-2 -28 L-12 -32Z M38 -36 L22 -26 L30 -29Z M26 -30 L14 -25 L19 -28Z M17 0 L30 -4 L25 -1Z', shirt.deep);
    ink(ctx, 'M-27 -118 L-23 -118 L-18 -103 L-13 -97 L-21 -104Z M35 -115 L31 -112 L43 -96Z', trim.light);
  }
  ctx.save();
  ctx.translate(collar, 0);
  ink(ctx, 'M-21 -122 L-17 -146 L14 -149 L18 -124 L23 -120 Q20 -113 3 -104 Q-15 -109 -21 -122Z', volume(ctx, skin, 19), 3.4);
  ink(ctx, 'M-16 -140 Q2 -132 16 -139 L16 -127 L6 -119 L3 -107 L-8 -115 L-14 -116Z', skin.shade);
  ink(ctx, rear ? 'M-26 -123 Q-4 -115 22 -123 L26 -117 Q-2 -105 -27 -117Z'
    : 'M-24 -123 Q-10 -109 5 -108 L23 -123 L26 -117 L6 -101 Q-10 -103 -28 -117Z', trim.base, 3.2);
  ink(ctx, rear ? 'M-19 -119 L0 -116 L-12 -116Z' : 'M-22 -119 L6 -106 L-10 -111Z', trim.rim);
  ctx.restore();

  // Counter-mirror the shirt number and turn the chest as the arm swings.
  ctx.translate((square ? 0 : 12) + twist * 0.7, rear ? -63 : -66);
  ctx.rotate(rear ? 0 : 0.07 + twist * 0.007);
  if (left) ctx.scale(-1, 1);
  ctx.font = '900 ' + (rear ? '66' : '49') + 'px "Russo One", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6;
  ctx.strokeStyle = shirt.deep;
  ctx.fillStyle = '#f6fbff';
  const width = rear ? 69 : 53;
  ctx.strokeText(String(number), 0, 0, width);
  ctx.fillText(String(number), 0, 0, width);
  ctx.restore();
}
