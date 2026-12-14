import { GOAL_IMPACT_SECONDS, goalImpactElapsed } from '../engine/goalMoments';
import {
  CORNER_RADIUS,
  getOpponentTierProfile,
  getTeamAttackDir,
  GOAL_DEPTH,
  GOAL_HEIGHT,
  HALF_GOAL_WIDTH,
  HALF_LENGTH,
  HALF_WIDTH,
  HOME_CLUB,
  PENALTY_AREA_LENGTH,
  PENALTY_AREA_WIDTH,
} from '../engine/constants';
import type { MatchState, Vec2 } from '../engine/types';
import { drawQuad, INK, project, Projection, Y_SQUASH } from './projection';
import { getGrandstand, paintGrass } from './textures';
import { drawWorldCupTrophy } from './worldCupDecor';

/** Builds world-space points along the MISL curved hockey-rink perimeter */
function buildRinkWorldPerimeter(radiusOffset = 0, arcSteps = 8): Vec2[] {
  const L = HALF_LENGTH + radiusOffset;
  const W = HALF_WIDTH + radiusOffset;
  const R = CORNER_RADIUS + radiusOffset;
  const ix = L - R;
  const iy = W - R;
  const pts: Vec2[] = [];

  // Top-left corner (-ix, -iy), angles PI -> 1.5*PI
  for (let i = 0; i <= arcSteps; i++) {
    const a = Math.PI + (i / arcSteps) * (Math.PI * 0.5);
    pts.push({ x: -ix + Math.cos(a) * R, y: -iy + Math.sin(a) * R });
  }
  // Top-right corner (+ix, -iy), angles 1.5*PI -> 2*PI
  for (let i = 0; i <= arcSteps; i++) {
    const a = Math.PI * 1.5 + (i / arcSteps) * (Math.PI * 0.5);
    pts.push({ x: ix + Math.cos(a) * R, y: -iy + Math.sin(a) * R });
  }
  // Bottom-right corner (+ix, +iy), angles 0 -> 0.5*PI
  for (let i = 0; i <= arcSteps; i++) {
    const a = (i / arcSteps) * (Math.PI * 0.5);
    pts.push({ x: ix + Math.cos(a) * R, y: iy + Math.sin(a) * R });
  }
  // Bottom-left corner (-ix, +iy), angles 0.5*PI -> PI
  for (let i = 0; i <= arcSteps; i++) {
    const a = Math.PI * 0.5 + (i / arcSteps) * (Math.PI * 0.5);
    pts.push({ x: -ix + Math.cos(a) * R, y: iy + Math.sin(a) * R });
  }

  return pts;
}

function traceProjectedPolygon(
  ctx: CanvasRenderingContext2D,
  p: Projection,
  worldPts: Vec2[],
  z = 0,
): void {
  ctx.beginPath();
  for (let i = 0; i < worldPts.length; i++) {
    const sp = project(p, worldPts[i].x, worldPts[i].y, z);
    if (i === 0) ctx.moveTo(sp.x, sp.y);
    else ctx.lineTo(sp.x, sp.y);
  }
  ctx.closePath();
}

function venueFor(state: MatchState, crowdSize?: number) {
  const { homeClub: home, awayClub: away, opponentTier } = state.config;
  const tier =
    crowdSize === undefined
      ? { div4: 0, div3: 1, div2: 2, div1: 3 }[home?.leagueId ?? 'div3']
      : crowdSize >= 0.64
        ? 3
        : crowdSize >= 0.43
          ? 2
          : crowdSize >= 0.2
            ? 1
            : 0;
  const seed = Math.abs(home?.venueSeed ?? 0);
  const worldFinal = home?.arenaTheme === 'world-cup-final';
  return {
    tier,
    worldFinal,
    pattern: worldFinal ? 0 : seed % 3,
    grass: worldFinal ? '#171922' : ['#119159', '#109c66', '#189a51', '#088966'][seed % 4],
    home: home?.primary ?? HOME_CLUB.primary,
    away: away?.primary ?? getOpponentTierProfile(opponentTier).primary,
    club: (home?.short ?? HOME_CLUB.short).toUpperCase(),
    name: (home?.venueName ?? '6V6 ARENA').toUpperCase(),
  };
}
type Venue = ReturnType<typeof venueFor>;

const rim = buildRinkWorldPerimeter(0, 16);
const apron = buildRinkWorldPerimeter(3.35, 16);
const rail = buildRinkWorldPerimeter(3.7, 16);
const ambient = buildRinkWorldPerimeter(4.3, 16);
const TWO_PI = Math.PI * 2;

const worldFinalNeon = {
  cyan: '#4cfaff',
  violet: '#d077ff',
  ice: '#e7faff',
};

function flag(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  u: number,
  color: string,
  phase: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(u, u);
  ctx.rotate(-0.24 + Math.sin(phase) * 0.15);
  ctx.fillStyle = '#dceafa';
  ctx.fillRect(-0.045, -2.7, 0.09, 2.7);
  const wave = Math.cos(phase) * 0.27;
  const path = new Path2D();
  path.moveTo(0, -2.67);
  path.bezierCurveTo(0.94, -3.2 + wave, 1.24, -1.9 - wave, 2.25, -2.52 + wave);
  path.lineTo(2.14, -1.15 + wave);
  path.bezierCurveTo(1.3, -0.48 - wave, 0.8, -1.72 + wave, 0, -1.32);
  path.closePath();
  ctx.fillStyle = color;
  ctx.fill(path);
  ctx.strokeStyle = '#091733';
  ctx.lineWidth = 0.075;
  ctx.stroke(path);
  ctx.clip(path);
  ctx.fillStyle = '#f7fdff';
  ctx.beginPath();
  ctx.moveTo(0, -2.13);
  ctx.bezierCurveTo(0.9, -2.63 + wave, 1.35, -1.42 - wave, 2.3, -2.06 + wave);
  ctx.lineTo(2.3, -1.72 + wave);
  ctx.bezierCurveTo(1.15, -1.03 - wave, 0.85, -2.27 + wave, 0, -1.82);
  ctx.fill();
  const shade = ctx.createLinearGradient(0, 0, 2.25, 0);
  shade.addColorStop(0, '#09122e42');
  shade.addColorStop(0.35, '#e8ffff42');
  shade.addColorStop(0.66, '#0b173967');
  shade.addColorStop(1, '#ffffff28');
  ctx.fillStyle = shade;
  ctx.fillRect(0, -3, 2.5, 3);
  ctx.restore();
}

function drawStands(ctx: CanvasRenderingContext2D, p: Projection, state: MatchState, venue: Venue, lite: boolean) {
  const { ppm: u, width, height } = p;
  const time = state.simTimeMs * 0.003;
  const far = project(p, 0, -HALF_WIDTH);
  const goal = state.phase === 'goal_scored';
  ctx.fillStyle = venue.worldFinal ? '#080913' : '#0a1532';
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  traceProjectedPolygon(ctx, p, apron);
  ctx.rect(0, 0, width, height);
  ctx.clip('evenodd');

  // The far stand and end sections share one illustrated terrace. Mirror
  // adjacent blocks so their aisles meet without a hard vertical seam.
  const crowd = lite ? undefined : getGrandstand();
  const blockW = u * (venue.tier === 0 ? 59 : 50);
  const blockH = blockW / 3;
  const offset = p.cx - p.camX * u * 0.77 - blockW * 0.5;
  const edge = far.y - u * 1.56;
  const lift = (goal ? 0.23 : 0.035) * u * Math.sin(time * (goal ? 4 : 1.4));
  if (crowd) {
    ctx.globalAlpha = 0.69 + venue.tier * 0.075;
    for (let col = Math.floor(-offset / blockW); col < (width - offset) / blockW; col++) {
      ctx.save();
      ctx.translate(offset + col * blockW, edge + lift);
      if (col % 2) {
        ctx.translate(blockW, 0);
        ctx.scale(-1, 1);
      }
      for (
        let row = Math.floor((-edge - lift) / blockH);
        row < (height - edge - lift) / blockH;
        row++
      ) {
        ctx.drawImage(crowd, 0, row * blockH, blockW + 1, blockH + 1);
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  const shadow = ctx.createLinearGradient(0, edge - u * (5 + venue.tier * 1.8), 0, edge);
  shadow.addColorStop(0, venue.worldFinal ? '#130825f4' : '#06132fe8');
  shadow.addColorStop(0.7, venue.worldFinal ? '#32216043' : '#12245340');
  shadow.addColorStop(1, '#0a133473');
  ctx.fillStyle = shadow;
  ctx.fillRect(0, 0, width, height);
  // Structure above the last row, with fewer open sections in small venues.
  const roofY = edge - u * (3.2 + venue.tier * 2.5);
  if (roofY > 0) {
    ctx.fillStyle = '#090f24';
    ctx.fillRect(0, 0, width, roofY);
    ctx.fillStyle = '#263867';
    ctx.fillRect(0, roofY - 0.25 * u, width, 0.25 * u);
    ctx.fillStyle = '#85e3ff';
    ctx.fillRect(0, roofY, width, 0.06 * u);
    for (let i = -7; i < 8; i++) {
      const x = far.x + i * 8 * u;
      ctx.fillStyle = '#1a2c50';
      ctx.fillRect(x - u * 3.9, 0, u * 0.44, roofY);
      ctx.fillStyle = '#daffff';
      ctx.fillRect(x - u * 2.7, roofY - 0.6 * u, u * 5.4, 0.12 * u);
    }
  }
  const interval = lite ? 26 : venue.tier === 0 ? 14 : 9;
  for (let i = -35; i < 37; i += interval) {
    const x = far.x + i * u * far.scale;
    if (x < -3 * u || x > width + 3 * u) continue;
    flag(ctx, x, edge - 0.35 * u, u, i < 4 ? venue.home : venue.away, i + time);
  }
  for (const sign of [-1, 1]) {
    for (let i = -16; i < 23; i += interval) {
      const pt = project(p, sign * (HALF_LENGTH + 6 + 1.9 * Math.sin(i * 0.73)), i);
      if (pt.x > -3 * u && pt.x < width + 3 * u) {
        flag(
          ctx,
          pt.x - 0.9 * u,
          pt.y,
          u * (1 + 0.2 * Math.cos(i)),
          sign < 0 ? venue.home : venue.away,
          time + i,
        );
      }
    }
  }
  // Small camera glints punctuate the darker stands, never on the turf.
  for (let i = 0; i < (lite ? 0 : 24 + venue.tier * 12); i++) {
    const light = Math.max(0, Math.sin(time * 0.77 + i * 17.11)) ** 18;
    if (light < 0.1) continue;
    const x = far.x + Math.sin(91.2 * i) * 45 * u;
    const y = edge - (0.45 + ((i * 3.69) % 4.5)) * u;
    ctx.fillStyle = `rgba(192,243,255,${light})`;
    ctx.fillRect(x - u * 0.24, y - 0.7, u * 0.48, 1.4);
    ctx.fillRect(x - 0.7, y - u * 0.24, 1.4, u * 0.48);
  }
  ctx.restore();

  for (const [points, color, weight] of [
    [ambient, '#060d25', 0.7],
    [rail, '#374a77', 0.27],
    [apron, '#8deaff', 0.065],
  ] as const) {
    traceProjectedPolygon(ctx, p, points);
    ctx.strokeStyle = color;
    ctx.lineWidth = weight * u;
    ctx.stroke();
  }
  traceProjectedPolygon(ctx, p, apron);
  ctx.fillStyle = venue.worldFinal ? '#0c1120' : '#111e3c';
  ctx.fill();
  if (venue.worldFinal) {
    const light = ctx.createLinearGradient(0, 0, p.width, 0);
    light.addColorStop(0, worldFinalNeon.cyan);
    light.addColorStop(0.49, '#488bff');
    light.addColorStop(1, worldFinalNeon.violet);
    ctx.save();
    traceProjectedPolygon(ctx, p, apron);
    ctx.strokeStyle = light;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 0.68 * u;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 0.12 * u;
    ctx.stroke();
    ctx.restore();
    return;
  }
  for (const dir of [-1, 1]) {
    const color = dir === getTeamAttackDir('home', state.half) ? venue.away : venue.home;
    for (const side of [-1, 1]) {
      const a = project(p, dir * 36.3, side * 4.2);
      const b = project(p, dir * 39, side * 4.2);
      const c = project(p, dir * 39, side * 15);
      const d = project(p, dir * 36.3, side * 15);
      drawQuad(ctx, [a, b, c, d], color);
      drawQuad(ctx, [a, b, c, d], '#0f193946');
      for (let j = 5; j <= 14; j += 2) {
        drawQuad(
          ctx,
          [
            project(p, dir * 36.3, side * j),
            project(p, dir * 39, side * (j + 0.85)),
            project(p, dir * 39, side * (j + 1.36)),
            project(p, dir * 36.3, side * (j + 0.51)),
          ],
          '#ffffff33',
        );
      }
    }
  }
}

// A winged lightning bolt stencilled into the grass under the centre spot.
function midfield(ctx: CanvasRenderingContext2D, p: Projection, worldFinal: boolean) {
  const c = project(p, 0, 0);
  const u = p.ppm;
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.scale(u * c.scale, u * Y_SQUASH);
  ctx.fillStyle = worldFinal ? '#382d6740' : '#04473d2e';
  ctx.beginPath();
  ctx.arc(0, 0, 6.18, 0, TWO_PI);
  ctx.fill();
  ctx.fillStyle = '#ecffbd33';
  ctx.strokeStyle = worldFinal ? '#a2e6ff66' : '#efffcc44';
  ctx.lineWidth = 0.09;
  ctx.beginPath();
  ctx.arc(0, 0, 5.65, 0, TWO_PI);
  ctx.stroke();
  drawQuad(
    ctx,
    [
      { x: 0.55, y: -4.6 },
      { x: 3.4, y: -4.6 },
      { x: 0.68, y: -0.92 },
      { x: 2.84, y: -0.92 },
      { x: -2.5, y: 4.7 },
      { x: -0.72, y: 0.85 },
      { x: -3.15, y: 0.85 },
    ],
    worldFinal ? '#f9d89342' : '#f1ffb33d',
  );
  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.scale(dir, 1);
    ctx.fillStyle = worldFinal ? '#5bcfff24' : '#eaffc42a';
    for (let i = 0; i < 3; i++) {
      const x = 6.92 - i * 0.14;
      const y = -1.4 + i * 1.46;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(12.9 - i * 1.9, y - 1.6 + i * 0.33);
      ctx.lineTo(10.7 - i * 1.5, y);
      ctx.lineTo(x, y + 0.85);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

function paintPitch(ctx: CanvasRenderingContext2D, p: Projection, venue: Venue) {
  const { ppm: u } = p;
  const { grass, pattern, worldFinal } = venue;
  const far = project(p, 0, -HALF_WIDTH);
  const near = project(p, 0, HALF_WIDTH);
  ctx.save();
  traceProjectedPolygon(ctx, p, rim);
  ctx.clip();
  ctx.fillStyle = grass;
  ctx.fillRect(0, 0, p.width, p.height);
  // Alternate mowing directions. Use translucent swaths over a continuous
  // backing colour to avoid hairline seams between projected quads.
  for (let i = -36; i < 36; i += 12) {
    if (pattern !== 2) {
      drawQuad(
        ctx,
        [project(p, i, -22), project(p, i + 6, -22), project(p, i + 6, 22), project(p, i, 22)],
        worldFinal ? '#afc5ff12' : '#b5ff8631',
      );
    }
    drawQuad(
      ctx,
      [project(p, i, -22), project(p, i + 0.18, -22), project(p, i + 0.18, 22), project(p, i, 22)],
      '#003c380d',
    );
  }
  for (let i = -22; i < 22; i += 11) {
    drawQuad(
      ctx,
      [project(p, -36, i), project(p, 36, i), project(p, 36, i + 5.5), project(p, -36, i + 5.5)],
      pattern === 2 ? '#b5ff8631' : pattern === 1 ? '#b5ff8620' : '#002c4710',
    );
  }
  const wash = ctx.createLinearGradient(0, far.y, 0, near.y);
  wash.addColorStop(0, worldFinal ? '#2a234f63' : '#002f53a6');
  wash.addColorStop(0.14, worldFinal ? '#28354838' : '#00645730');
  wash.addColorStop(0.48, worldFinal ? '#9b9fae0a' : '#c6ff652e');
  wash.addColorStop(0.76, worldFinal ? '#48344f21' : '#37c06907');
  wash.addColorStop(1, worldFinal ? '#1932536b' : '#00355399');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, p.width, p.height);
  // Wide shafts from the roof lights. Vary the width and brightness by venue.
  ctx.save();
  ctx.translate(far.x, far.y);
  ctx.scale(u, u);
  ctx.transform(1, 0, -0.57, 1, 0, 0);
  for (const x of [-29, -8, 18, 42]) {
    const beam = ctx.createLinearGradient(x, 0, x + 14, 0);
    beam.addColorStop(0, '#faff9a00');
    beam.addColorStop(0.4, worldFinal ? '#a9bfff13' : '#fcff9f2f');
    beam.addColorStop(0.9, worldFinal ? '#ccafff0c' : '#ddffd610');
    beam.addColorStop(1, '#ffffff00');
    ctx.fillStyle = beam;
    ctx.fillRect(x, 0, 14, 30);
    ctx.fillStyle = worldFinal ? '#dbe6ff08' : '#e1ffcc0e';
    ctx.fillRect(x + 1.3, 0, 4.5, 30);
    ctx.fillRect(x + 6.1, 0, 0.38, 30);
  }
  ctx.restore();
  paintGrass(ctx, p, worldFinal);
  midfield(ctx, p, worldFinal);

  // Inset shadow along all the boards, with a heavier edge on the far side.
  traceProjectedPolygon(ctx, p, rim);
  ctx.strokeStyle = '#06293a30';
  ctx.lineWidth = 2.4 * u;
  ctx.stroke();
  ctx.lineWidth = 0.7 * u;
  ctx.strokeStyle = '#02224150';
  ctx.stroke();
  ctx.fillStyle = '#041c3b32';
  ctx.fillRect(0, far.y, p.width, u * 1.35);

  const white = worldFinal ? worldFinalNeon.ice : 'rgba(244,255,246,.92)';
  const line = Math.max(1.8, u * 0.13);
  ctx.lineWidth = line;
  ctx.strokeStyle = worldFinal ? '#a580bc8e' : '#ff947caa';
  for (const x of [-14, 14]) {
    const from = project(p, x, -HALF_WIDTH);
    const to = project(p, x, HALF_WIDTH);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  }
  const center = project(p, 0, 0);
  ctx.strokeStyle = white;
  ctx.beginPath();
  ctx.moveTo(far.x, far.y);
  ctx.lineTo(near.x, near.y);
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i <= 80; i++) {
    const a = (i / 80) * TWO_PI;
    const point = project(p, 6.2 * Math.cos(a), 6.2 * Math.sin(a));
    ctx.lineTo(point.x, point.y);
  }
  ctx.stroke();
  ctx.fillStyle = white;
  ctx.beginPath();
  ctx.arc(center.x, center.y, u * 0.21, 0, TWO_PI);
  ctx.fill();
  const halfPen = PENALTY_AREA_WIDTH / 2;
  for (const dir of [-1, 1]) {
    const gx = dir * HALF_LENGTH;
    const front = gx - dir * PENALTY_AREA_LENGTH;
    drawQuad(
      ctx,
      [
        project(p, gx, -halfPen),
        project(p, front, -halfPen),
        project(p, front, halfPen),
        project(p, gx, halfPen),
      ],
      worldFinal ? '#1e3a7020' : '#044c4d1c',
      white,
      line,
    );
    for (const crease of [false, true]) {
      ctx.beginPath();
      const r = crease ? 4.2 : 5;
      const start = crease ? Math.PI / 2 : Math.acos((PENALTY_AREA_LENGTH - 8.5) / r);
      for (let i = 0; i <= 28; i++) {
        const a = (i / 14 - 1) * start;
        const pt = project(p, gx - dir * ((crease ? 0 : 8.5) + r * Math.cos(a)), r * Math.sin(a));
        ctx.lineTo(pt.x, pt.y);
      }
      if (crease) {
        ctx.fillStyle = '#06385652';
        ctx.fill();
      }
      ctx.strokeStyle = crease ? '#fff295d0' : white;
      ctx.stroke();
    }
    const spot = project(p, gx - dir * 8.5, 0);
    ctx.fillStyle = white;
    ctx.beginPath();
    ctx.arc(spot.x, spot.y, u * 0.18, 0, TWO_PI);
    ctx.fill();
  }
  ctx.restore();
  traceProjectedPolygon(ctx, p, rim);
  ctx.lineWidth = line;
  ctx.strokeStyle = white;
  ctx.stroke();
}

function drawBoards(ctx: CanvasRenderingContext2D, p: Projection, venue: Venue, time: number) {
  const { ppm: u } = p;
  const span = HALF_LENGTH - CORNER_RADIUS;
  const y = -HALF_WIDTH;
  const top = project(p, 0, y, 1.26);
  const base = project(p, 0, y);
  const light = venue.tier > 1 ? '#66faff' : '#94cfff';
  const worldFinal = venue.worldFinal;
  ctx.lineJoin = 'round';
  for (let i = 0; i < rim.length; i++) {
    const a = rim[i];
    const b = rim[(i + 1) % rim.length];
    if (a.y >= 0 && b.y >= 0) continue;
    const segments =
      a.y < 0 && b.y > 0
        ? [
            [a, { x: a.x, y: -HALF_GOAL_WIDTH }],
            [{ x: b.x, y: HALF_GOAL_WIDTH }, b],
          ]
        : b.y < 0 && a.y > 0
          ? [
              [a, { x: a.x, y: HALF_GOAL_WIDTH }],
              [{ x: b.x, y: -HALF_GOAL_WIDTH }, b],
            ]
          : [[a, b]];
    for (const [from, to] of segments) {
      const tl = project(p, from.x, from.y, 1.26);
      const tr = project(p, to.x, to.y, 1.26);
      const bl = project(p, from.x, from.y);
      const br = project(p, to.x, to.y);
      drawQuad(ctx, [bl, br, tr, tl], worldFinal ? '#050a17' : '#101e40', INK, 1);
      const led = worldFinal && from.x >= 0 ? worldFinalNeon.violet : light;
      ctx.strokeStyle = led;
      if (worldFinal) {
        ctx.globalAlpha = 0.22;
        ctx.lineWidth = u * 0.55;
        ctx.beginPath();
        ctx.moveTo(tl.x, tl.y);
        ctx.lineTo(tr.x, tr.y);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.lineWidth = u * 0.085;
      ctx.beginPath();
      ctx.moveTo(tl.x, tl.y);
      ctx.lineTo(tr.x, tr.y);
      ctx.stroke();
      if (Math.abs(from.x - to.x) < 5) {
        ctx.strokeStyle = worldFinal ? led + '48' : '#287ef4';
        ctx.lineWidth = u * 0.27;
        ctx.beginPath();
        ctx.moveTo(tl.x, tl.y + u * 0.65);
        ctx.lineTo(tr.x, tr.y + u * 0.65);
        ctx.stroke();
      }
    }
  }
  const panel = (span * u * top.scale) / 3;
  const labels = worldFinal
    ? ['WORLD CUP', venue.club, 'WORLD CUP FINAL', 'WORLD CUP FINAL', 'WORLD RIVALS', 'WORLD CUP']
    : [venue.club, venue.name, 'GOAL GIANT', '6V6', venue.club, 'GOAL GIANT'];
  ctx.save();
  ctx.translate(top.x, top.y);
  ctx.beginPath();
  ctx.rect(-3 * panel, 0, 6 * panel, base.y - top.y);
  ctx.clip();
  ctx.transform(1, 0, -0.32, 1, 0, 0);
  const h = base.y - top.y;
  for (let i = 0; i < labels.length; i++) {
    const x = (i - 3) * panel + 0.26 * u;
    if (i % 2 === 0) {
      ctx.fillStyle = worldFinal ? '#191530' : i === 2 ? '#ffd226' : venue.home;
      ctx.fillRect(x, u * 0.08, panel, h - u * 0.18);
      if (i !== 2) {
        ctx.fillStyle = '#06194852';
        ctx.fillRect(x, u * 0.08, panel, h - u * 0.18);
      }
    }
    for (let j = 0; j < 3; j++) {
      ctx.fillStyle = i === 2 ? '#101e4080' : '#ffffff75';
      ctx.fillRect(x + u * (0.15 + 0.26 * j), 0.12 * u, u * 0.14, h - 0.24 * u);
    }
    ctx.font = `900 ${u * 0.78}px Impact, 'Arial Black', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = worldFinal
      ? i === 2 || i === 3 ? '#ffdb88' : '#bfdcf4'
      : i === 2 ? INK : i === 3 ? '#6cffff' : '#fff';
    ctx.fillText(labels[i], x + panel * 0.53, h * 0.53, panel * 0.72);
  }
  ctx.fillStyle = '#fff3';
  ctx.fillRect((((time * 0.00034) % 8) - 4) * panel, 0, 0.35 * panel, h);
  ctx.restore();

  // Banks of lights at the lip of the stand.
  for (const n of [-2, -1, 0, 1, 2]) {
    const x = top.x + n * panel;
    const y = top.y - 0.23 * u;
    if (x < -5 * u || x > p.width + 5 * u || y < -4 * u) continue;
    ctx.save();
    ctx.translate(x, y);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, u * (3 + 0.55 * venue.tier));
    glow.addColorStop(0, '#d5ffff95');
    glow.addColorStop(0.25, worldFinal && n > 0 ? '#ad50ff54' : '#63caff42');
    glow.addColorStop(1, '#447fff00');
    ctx.fillStyle = glow;
    ctx.fillRect(-5 * u, -5 * u, 10 * u, 10 * u);
    ctx.fillStyle = '#ddffff';
    for (let k = -3; k <= 3; k++) ctx.fillRect(k * 0.3 * u, 0, 0.22 * u, u * 0.14);
    ctx.restore();
  }
}

function goalNet(ctx: CanvasRenderingContext2D, p: Projection, dir: number, ripple: number, worldFinal: boolean) {
  const u = p.ppm;
  const front = dir * HALF_LENGTH;
  const back = front + dir * (GOAL_DEPTH + ripple * 1.25);
  const bottom = (side: number) => project(p, front, side * HALF_GOAL_WIDTH);
  const top = (side: number) =>
    project(p, front + dir * ripple * 0.12, side * HALF_GOAL_WIDTH + ripple * 0.15, GOAL_HEIGHT);
  const rear = (side: number) => project(p, back, side * HALF_GOAL_WIDTH);
  const roof = (side: number) =>
    project(p, back - dir * 0.78, side * HALF_GOAL_WIDTH, GOAL_HEIGHT * 0.98);
  const a = bottom(-1);
  const b = bottom(1);
  if (Math.max(a.x, b.x) < -4 * u || Math.min(a.x, b.x) > p.width + 4 * u) return;
  const c = top(-1);
  const d = top(1);
  const mix = (x: Vec2, y: Vec2, t: number) => ({ x: x.x + (y.x - x.x) * t, y: x.y + (y.y - x.y) * t });
  function mesh(a: Vec2, b: Vec2, c: Vec2, d: Vec2, across: number, high: number, fill: string) {
    drawQuad(ctx, [a, b, c, d], fill, '#ccf8ff9c', u * 0.065);
    ctx.beginPath();
    for (let i = 1; i < across; i++) {
      const s = mix(a, b, i / across),
        e = mix(d, c, i / across);
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(e.x, e.y);
    }
    for (let i = 1; i < high; i++) {
      const s = mix(a, d, i / high),
        e = mix(b, c, i / high);
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(e.x, e.y);
    }
    ctx.strokeStyle = Math.abs(ripple) > 0.14 ? '#fff5aebb' : '#defaff77';
    ctx.lineWidth = Math.max(0.7, u * 0.041);
    ctx.stroke();
  }
  drawQuad(ctx, [a, b, rear(1), rear(-1)], worldFinal ? '#202a43' : '#085e51');
  mesh(rear(-1), rear(1), roof(1), roof(-1), 16, 7, '#07193985');
  mesh(c, d, roof(1), roof(-1), 16, 5, '#cbedff42');
  mesh(b, rear(1), roof(1), d, 6, 7, '#aae3ff25');
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(c.x, c.y);
  ctx.lineTo(d.x, d.y);
  ctx.lineTo(b.x, b.y);
  for (const [weight, color] of [
    [0.41, INK],
    [0.295, '#93bbd3'],
    [0.19, '#fff'],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = u * weight;
    ctx.stroke();
  }
}

export function drawArena(
  ctx: CanvasRenderingContext2D,
  p: Projection,
  state: MatchState,
  crowdSize?: number,
  lite = false,
) {
  const venue = venueFor(state, crowdSize);
  ctx.save();
  drawStands(ctx, p, state, venue, lite);
  paintPitch(ctx, p, venue);
  drawBoards(ctx, p, venue, state.simTimeMs);
  if (venue.worldFinal) drawWorldCupTrophy(ctx, p);
  const scored =
    state.phase === 'goal_scored' && state.lastScorerTeam
      ? getTeamAttackDir(state.lastScorerTeam, state.half)
      : 0;
  const elapsed = goalImpactElapsed(state);
  const decay = Math.max(0, 1 - elapsed / GOAL_IMPACT_SECONDS);
  const ripple = scored ? Math.cos(elapsed * 32) * decay : 0;
  goalNet(ctx, p, -1, scored < 0 ? ripple : 0, venue.worldFinal);
  goalNet(ctx, p, 1, scored > 0 ? ripple : 0, venue.worldFinal);
  ctx.restore();
}

export function drawNearRail(ctx: CanvasRenderingContext2D, p: Projection) {
  const u = p.ppm;
  // Leave the near glass transparent over a dribbler's feet.
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const point of rim) {
    if (point.y < 0) continue;
    const pt = project(p, point.x, point.y);
    ctx.lineTo(pt.x, pt.y - 0.85 * u);
  }
  ctx.strokeStyle = '#c0f5ff82';
  ctx.lineWidth = Math.max(1, u * 0.08);
  ctx.stroke();
  ctx.restore();
}
