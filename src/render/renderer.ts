import {
  CORNER_RADIUS,
  getOpponentTierProfile,
  getTeamAttackDir,
  GOAL_DEPTH,
  GOAL_HEIGHT,
  HALF_GOAL_WIDTH,
  HALF_LENGTH,
  HALF_WIDTH,
  PENALTY_AREA_LENGTH,
  PENALTY_AREA_WIDTH,
} from '../engine/constants';
import { getUserPlayer } from '../engine/controls';
import { clamp, normalize, rotate } from '../engine/math';
import { Ball, ComicPopup, MatchState, Particle, Player, Vec2 } from '../engine/types';
import { drawArticulatedAnimePlayer } from './animeRig';
import { AnimeSpriteBank, getAnimeSpriteBank } from './sprites';

interface Projection {
  cx: number;
  cy: number;
  ppm: number;
  camX: number;
  camY: number;
}

const Y_SQUASH = 0.72;
const PERSPECTIVE_STRENGTH = 0.088;
const INK = '#080c16';

function createProjection(width: number, height: number, state: MatchState): Projection {
  const ppmX = width / 61;
  const ppmY = height / (42.5 * Y_SQUASH);
  // On phones / compact screens, zoom in (~1.55x) so ~40-50% of the pitch fills the screen clearly!
  const mobileZoom = width < 960 || height < 520 ? 1.55 : 1.0;
  const zoomBoost = state.speedLinesTimer > 0 ? 1 + Math.min(0.04, state.speedLinesTimer * 0.045) : 1;
  const ppm = Math.min(ppmX, ppmY) * state.camera.zoom * mobileZoom * zoomBoost;

  const shakeAmt = state.cameraShake * 9.5;
  const shakeX = shakeAmt > 0.1 ? Math.sin(state.simTimeMs * 0.095) * shakeAmt : 0;
  const shakeY = shakeAmt > 0.1 ? Math.cos(state.simTimeMs * 0.115) * shakeAmt : 0;

  return {
    cx: width * 0.5 + shakeX,
    cy: height * 0.57 + shakeY,
    ppm,
    camX: state.camera.x,
    camY: state.camera.y,
  };
}

function project(p: Projection, wx: number, wy: number, wz = 0): Vec2 & { scale: number } {
  const dx = wx - p.camX;
  const dy = wy - p.camY;
  const depthScale = 1 + (dy / HALF_WIDTH) * PERSPECTIVE_STRENGTH;
  const x = p.cx + dx * p.ppm * depthScale;
  const y = p.cy + dy * p.ppm * Y_SQUASH - wz * p.ppm * 1.12;
  return { x, y, scale: depthScale };
}

function drawQuad(
  ctx: CanvasRenderingContext2D,
  pts: Vec2[],
  fill?: string | CanvasGradient,
  stroke?: string,
  lineWidth = 1.8,
): void {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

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

function traceProjectedPolygon(ctx: CanvasRenderingContext2D, p: Projection, worldPts: Vec2[], z = 0): void {
  ctx.beginPath();
  for (let i = 0; i < worldPts.length; i++) {
    const sp = project(p, worldPts[i].x, worldPts[i].y, z);
    if (i === 0) ctx.moveTo(sp.x, sp.y);
    else ctx.lineTo(sp.x, sp.y);
  }
  ctx.closePath();
}

interface VenueTheme {
  backdropTint: string;
  backdropOpacity: number;
  surroundColor: string;
  turfA: string;
  turfB: string;
  pattern: 'stripes' | 'horizontal' | 'checker';
  accentColor: string;
  spotAlpha: number;
  centerRingGlow: boolean;
  neonPerimeter: boolean;
}

function resolveVenueTheme(state: MatchState): VenueTheme {
  const host = state.config.homeClub;
  const leagueId = host?.leagueId ?? 'div3';
  const seed = host?.venueSeed ?? 0;
  const accent = host?.primary ?? '#38bdf8';

  if (leagueId === 'div4') {
    // Intimate local community / street / dockside indoor courts with distinct turf hues!
    const palettes = [
      { turfA: '#1d6f42', turfB: '#227d4b', surround: '#1e293b', tint: 'rgba(15, 23, 42, 0.72)', pattern: 'stripes' as const },
      { turfA: '#26694a', turfB: '#2d7856', surround: '#27272a', tint: 'rgba(30, 27, 24, 0.74)', pattern: 'horizontal' as const },
      { turfA: '#155e75', turfB: '#196f8a', surround: '#0f172a', tint: 'rgba(8, 28, 44, 0.72)', pattern: 'stripes' as const },
      { turfA: '#2b6b3b', turfB: '#337a45', surround: '#1c1917', tint: 'rgba(28, 25, 23, 0.72)', pattern: 'horizontal' as const },
    ];
    const p = palettes[Math.abs(seed) % palettes.length];
    return {
      backdropTint: p.tint,
      backdropOpacity: 0.35,
      surroundColor: p.surround,
      turfA: p.turfA,
      turfB: p.turfB,
      pattern: p.pattern,
      accentColor: accent,
      spotAlpha: 0.11,
      centerRingGlow: false,
      neonPerimeter: false,
    };
  }

  if (leagueId === 'div3') {
    const palettes = [
      { turfA: '#178243', turfB: '#1d964f', surround: '#0e172a', pattern: 'stripes' as const },
      { turfA: '#147a52', turfB: '#1a8f62', surround: '#111827', pattern: 'checker' as const },
      { turfA: '#1d823b', turfB: '#249946', surround: '#172033', pattern: 'stripes' as const },
    ];
    const p = palettes[Math.abs(seed) % palettes.length];
    return {
      backdropTint: 'rgba(10, 18, 36, 0.56)',
      backdropOpacity: 0.62,
      surroundColor: p.surround,
      turfA: p.turfA,
      turfB: p.turfB,
      pattern: p.pattern,
      accentColor: accent,
      spotAlpha: 0.16,
      centerRingGlow: false,
      neonPerimeter: false,
    };
  }

  if (leagueId === 'div2') {
    const palettes = [
      { turfA: '#15803d', turfB: '#1ca04e', surround: '#0b1224', pattern: 'checker' as const },
      { turfA: '#117a5c', turfB: '#179470', surround: '#0a1626', pattern: 'stripes' as const },
      { turfA: '#168542', turfB: '#20a354', surround: '#11162a', pattern: 'checker' as const },
    ];
    const p = palettes[Math.abs(seed) % palettes.length];
    return {
      backdropTint: 'rgba(7, 13, 28, 0.42)',
      backdropOpacity: 0.84,
      surroundColor: p.surround,
      turfA: p.turfA,
      turfB: p.turfB,
      pattern: p.pattern,
      accentColor: accent,
      spotAlpha: 0.2,
      centerRingGlow: true,
      neonPerimeter: false,
    };
  }

  // Division 1 Mega-Arenas & Cup Finals: pristine vibrant turf, club-colored center glow & neon perimeter!
  const palettes = [
    { turfA: '#148a44', turfB: '#1ca854', pattern: 'checker' as const },
    { turfA: '#108456', turfB: '#16a36c', pattern: 'stripes' as const },
    { turfA: '#168e3c', turfB: '#1fab4b', pattern: 'checker' as const },
  ];
  const p = palettes[Math.abs(seed) % palettes.length];
  return {
    backdropTint: 'rgba(6, 10, 24, 0.24)',
    backdropOpacity: 1.0,
    surroundColor: '#070c1b',
    turfA: p.turfA,
    turfB: p.turfB,
    pattern: p.pattern,
    accentColor: accent,
    spotAlpha: 0.25,
    centerRingGlow: true,
    neonPerimeter: true,
  };
}

function drawStadiumBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  p: Projection,
  sprites: AnimeSpriteBank,
  venue: VenueTheme,
): void {
  ctx.fillStyle = '#070b18';
  ctx.fillRect(0, 0, width, height);

  if (sprites.stadiumBg) {
    const img = sprites.stadiumBg;
    const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
    const drawW = Math.max(width * 1.18, height * imgAspect);
    const drawH = drawW / imgAspect;
    const parallaxX = -p.camX * 2.4;
    const drawX = (width - drawW) * 0.5 + parallaxX;
    const drawY = Math.min(0, height * 0.44 - drawH * 0.72);

    ctx.save();
    ctx.globalAlpha = venue.backdropOpacity;
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
    ctx.restore();

    ctx.fillStyle = venue.backdropTint;
    ctx.fillRect(0, 0, width, height);

    if (venue.neonPerimeter) {
      // Division 1 mega-arena club-colored floodlight wash in the upper rafters
      const wash = ctx.createRadialGradient(width * 0.5, 0, 20, width * 0.5, 0, width * 0.65);
      wash.addColorStop(0, `${venue.accentColor}44`);
      wash.addColorStop(1, 'rgba(6, 10, 20, 0)');
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, width, height * 0.55);
    }

    const fadeY = drawY + drawH * 0.74;
    const grad = ctx.createLinearGradient(0, fadeY, 0, height);
    grad.addColorStop(0, 'rgba(7, 11, 24, 0)');
    grad.addColorStop(0.45, 'rgba(7, 11, 24, 0.82)');
    grad.addColorStop(1, '#060a14');
    ctx.fillStyle = grad;
    ctx.fillRect(0, fadeY, width, height - fadeY);
  }
}

function drawWallBandSegment(
  ctx: CanvasRenderingContext2D,
  p: Projection,
  w0: Vec2,
  w1: Vec2,
  zBot: number,
  zTop: number,
  fill: string,
  stroke?: string,
  lw = 1.4,
): void {
  drawQuad(
    ctx,
    [
      project(p, w0.x, w0.y, zTop),
      project(p, w1.x, w1.y, zTop),
      project(p, w1.x, w1.y, zBot),
      project(p, w0.x, w0.y, zBot),
    ],
    fill,
    stroke,
    lw,
  );
}

function drawMislIndoorRink(
  ctx: CanvasRenderingContext2D,
  p: Projection,
  simTimeMs: number,
  venue: VenueTheme,
): void {
  const wallH = 1.45;
  const glassH = 2.65;
  const R = CORNER_RADIUS;
  const ix = HALF_LENGTH - R;
  const iy = HALF_WIDTH - R;

  // Outer arena surround tailored to league/club
  const outerPts = buildRinkWorldPerimeter(3.2, 8);
  traceProjectedPolygon(ctx, p, outerPts, 0);
  ctx.fillStyle = venue.surroundColor;
  ctx.fill();
  ctx.strokeStyle = venue.neonPerimeter ? venue.accentColor : INK;
  ctx.lineWidth = venue.neonPerimeter ? 3.4 : 2.8;
  ctx.stroke();

  // Clip turf & field markings cleanly inside the curved MISL hockey-rink perimeter!
  const rinkPts = buildRinkWorldPerimeter(0, 10);
  ctx.save();
  traceProjectedPolygon(ctx, p, rinkPts, 0);
  ctx.clip();

  // Venue-specific turf pattern: vertical stripes, horizontal bands, or pro checkerboard!
  if (venue.pattern === 'checker') {
    const cols = 12;
    const rows = 6;
    const cw = (HALF_LENGTH * 2) / cols;
    const ch = (HALF_WIDTH * 2) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x0 = -HALF_LENGTH + c * cw;
        const y0 = -HALF_WIDTH + r * ch;
        drawQuad(
          ctx,
          [
            project(p, x0, y0),
            project(p, x0 + cw, y0),
            project(p, x0 + cw, y0 + ch),
            project(p, x0, y0 + ch),
          ],
          (r + c) % 2 === 0 ? venue.turfA : venue.turfB,
        );
      }
    }
  } else if (venue.pattern === 'horizontal') {
    const bandCount = 8;
    const bandH = (HALF_WIDTH * 2) / bandCount;
    for (let i = 0; i < bandCount; i++) {
      const y0 = -HALF_WIDTH + i * bandH;
      drawQuad(
        ctx,
        [
          project(p, -HALF_LENGTH, y0),
          project(p, HALF_LENGTH, y0),
          project(p, HALF_LENGTH, y0 + bandH),
          project(p, -HALF_LENGTH, y0 + bandH),
        ],
        i % 2 === 0 ? venue.turfA : venue.turfB,
      );
    }
  } else {
    const stripeCount = 12;
    const stripeW = (HALF_LENGTH * 2) / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
      const x0 = -HALF_LENGTH + i * stripeW;
      const x1 = x0 + stripeW;
      drawQuad(
        ctx,
        [
          project(p, x0, -HALF_WIDTH),
          project(p, x1, -HALF_WIDTH),
          project(p, x1, HALF_WIDTH),
          project(p, x0, HALF_WIDTH),
        ],
        i % 2 === 0 ? venue.turfA : venue.turfB,
      );
    }
  }

  // Stadium spotlight pool across center court
  const centerPt = project(p, 0, 0);
  const spotGrad = ctx.createRadialGradient(
    centerPt.x,
    centerPt.y,
    p.ppm * 5,
    centerPt.x,
    centerPt.y,
    p.ppm * 44,
  );
  spotGrad.addColorStop(0, `rgba(220, 252, 231, ${venue.spotAlpha})`);
  spotGrad.addColorStop(0.55, 'rgba(34, 197, 94, 0.03)');
  spotGrad.addColorStop(1, 'rgba(6, 10, 22, 0.28)');
  traceProjectedPolygon(ctx, p, rinkPts, 0);
  ctx.fillStyle = spotGrad;
  ctx.fill();

  if (venue.centerRingGlow) {
    ctx.save();
    ctx.globalAlpha = 0.24;
    ctx.fillStyle = venue.accentColor;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const pt = project(p, Math.cos(a) * 6.2, Math.sin(a) * 6.2);
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Cel shadow cast by far dasher boards onto the turf
  drawQuad(
    ctx,
    [
      project(p, -HALF_LENGTH, -HALF_WIDTH),
      project(p, HALF_LENGTH, -HALF_WIDTH),
      project(p, HALF_LENGTH, -HALF_WIDTH + 2.0),
      project(p, -HALF_LENGTH, -HALF_WIDTH + 2.0),
    ],
    'rgba(8, 12, 22, 0.28)',
  );

  // Classic MISL (1989) Red Three-Line Attack Lines (x = ±14)
  ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
  ctx.lineWidth = Math.max(2.2, p.ppm * 0.13);
  for (const rx of [-14, 14]) {
    const rt = project(p, rx, -HALF_WIDTH);
    const rb = project(p, rx, HALF_WIDTH);
    ctx.beginPath();
    ctx.moveTo(rt.x, rt.y);
    ctx.lineTo(rb.x, rb.y);
    ctx.stroke();
  }

  // White Center Line & Center Circle
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.lineWidth = Math.max(2.1, p.ppm * 0.11);
  const midTop = project(p, 0, -HALF_WIDTH);
  const midBot = project(p, 0, HALF_WIDTH);
  ctx.beginPath();
  ctx.moveTo(midTop.x, midTop.y);
  ctx.lineTo(midBot.x, midBot.y);
  ctx.stroke();

  ctx.beginPath();
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const pt = project(p, Math.cos(a) * 6.2, Math.sin(a) * 6.2);
    if (i === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  }
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(centerPt.x, centerPt.y, Math.max(2.8, p.ppm * 0.2), 0, Math.PI * 2);
  ctx.fill();

  // Penalty Boxes & MISL Curved Goal Creases
  const halfPenW = PENALTY_AREA_WIDTH / 2;
  for (const dir of [-1, 1]) {
    const gx = dir * HALF_LENGTH;
    const pxIn = gx - dir * PENALTY_AREA_LENGTH;
    drawQuad(
      ctx,
      [
        project(p, gx, -halfPenW),
        project(p, pxIn, -halfPenW),
        project(p, pxIn, halfPenW),
        project(p, gx, halfPenW),
      ],
      'rgba(255, 255, 255, 0.03)',
      'rgba(255, 255, 255, 0.9)',
      Math.max(1.9, p.ppm * 0.1),
    );

    // Semicircular goalkeeper crease arc
    ctx.beginPath();
    const creaseR = 4.2;
    for (let i = 0; i <= 20; i++) {
      const a = -Math.PI * 0.5 + (i / 20) * Math.PI;
      const wx = gx - dir * Math.cos(a) * creaseR;
      const wy = Math.sin(a) * creaseR;
      const pt = project(p, wx, wy);
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.65)';
    ctx.lineWidth = Math.max(1.6, p.ppm * 0.09);
    ctx.stroke();

    // Shootout / Penalty spot
    const sp = project(p, gx - dir * 8.5, 0);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, Math.max(2.2, p.ppm * 0.15), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  // Crisp white rink boundary line
  traceProjectedPolygon(ctx, p, rinkPts, 0);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = Math.max(2.0, p.ppm * 0.11);
  ctx.stroke();

  // 3D MISL Curved Dasher Boards + LED Strips + Plexiglass (Back & Sides)
  // Top-left curved corner
  const arcSteps = 7;
  for (let i = 0; i < arcSteps; i++) {
    const a0 = Math.PI + (i / arcSteps) * (Math.PI * 0.5);
    const a1 = Math.PI + ((i + 1) / arcSteps) * (Math.PI * 0.5);
    const w0 = { x: -ix + Math.cos(a0) * R, y: -iy + Math.sin(a0) * R };
    const w1 = { x: -ix + Math.cos(a1) * R, y: -iy + Math.sin(a1) * R };
    drawWallBandSegment(ctx, p, w0, w1, wallH, glassH, 'rgba(186, 230, 253, 0.1)', 'rgba(224,242,254,0.26)', 1);
    drawWallBandSegment(ctx, p, w0, w1, 0, wallH, '#111827', INK, 1.8);
    drawWallBandSegment(ctx, p, w0, w1, wallH * 0.25, wallH * 0.78, '#0ea5e9');
  }

  // Far straight boards (-ix .. +ix at y = -HALF_WIDTH)
  const panelCount = 6;
  const panelW = (ix * 2) / panelCount;
  const labels = ['OFFSIDE RUSH', 'MISL 6V6', 'FLOW STATE', 'ARENA BOARDS', 'OFFSIDE RUSH', 'MISL 6V6'];
  const boardAccents = ['#0ea5e9', '#22c55e', '#facc15', '#ef4444', '#0ea5e9', '#22c55e'];
  const pulse = 0.88 + Math.sin(simTimeMs * 0.004) * 0.12;

  for (let i = 0; i < panelCount; i++) {
    const x0 = -ix + i * panelW;
    const x1 = x0 + panelW;
    const w0 = { x: x0, y: -HALF_WIDTH };
    const w1 = { x: x1, y: -HALF_WIDTH };
    drawWallBandSegment(ctx, p, w0, w1, wallH, glassH, 'rgba(186, 230, 253, 0.1)', 'rgba(224,242,254,0.3)', 1.1);
    drawWallBandSegment(ctx, p, w0, w1, 0, wallH, '#0b1120', INK, 2.0);

    ctx.save();
    ctx.globalAlpha = pulse;
    drawWallBandSegment(
      ctx,
      p,
      { x: x0 + 0.25, y: -HALF_WIDTH },
      { x: x1 - 0.25, y: -HALF_WIDTH },
      wallH * 0.2,
      wallH * 0.86,
      boardAccents[i % boardAccents.length],
    );
    ctx.restore();

    const midBoard = project(p, (x0 + x1) * 0.5, -HALF_WIDTH, wallH * 0.52);
    ctx.fillStyle = '#080c16';
    ctx.font = `italic 900 ${Math.max(8, Math.round(p.ppm * 0.44))}px Impact, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labels[i % labels.length], midBoard.x, midBoard.y);
  }

  // Top-right curved corner
  for (let i = 0; i < arcSteps; i++) {
    const a0 = Math.PI * 1.5 + (i / arcSteps) * (Math.PI * 0.5);
    const a1 = Math.PI * 1.5 + ((i + 1) / arcSteps) * (Math.PI * 0.5);
    const w0 = { x: ix + Math.cos(a0) * R, y: -iy + Math.sin(a0) * R };
    const w1 = { x: ix + Math.cos(a1) * R, y: -iy + Math.sin(a1) * R };
    drawWallBandSegment(ctx, p, w0, w1, wallH, glassH, 'rgba(186, 230, 253, 0.1)', 'rgba(224,242,254,0.26)', 1);
    drawWallBandSegment(ctx, p, w0, w1, 0, wallH, '#111827', INK, 1.8);
    drawWallBandSegment(ctx, p, w0, w1, wallH * 0.25, wallH * 0.78, '#0ea5e9');
  }

  // Straight end-wall segments between corner arcs and goal mouths (-iy..-HALF_GOAL_WIDTH and +HALF_GOAL_WIDTH..+iy)
  const endSegments: Array<[Vec2, Vec2]> = [
    [{ x: -HALF_LENGTH, y: -iy }, { x: -HALF_LENGTH, y: -HALF_GOAL_WIDTH }],
    [{ x: -HALF_LENGTH, y: HALF_GOAL_WIDTH }, { x: -HALF_LENGTH, y: iy }],
    [{ x: HALF_LENGTH, y: -iy }, { x: HALF_LENGTH, y: -HALF_GOAL_WIDTH }],
    [{ x: HALF_LENGTH, y: HALF_GOAL_WIDTH }, { x: HALF_LENGTH, y: iy }],
  ];
  for (const [w0, w1] of endSegments) {
    drawWallBandSegment(ctx, p, w0, w1, wallH, glassH, 'rgba(186, 230, 253, 0.08)', 'rgba(224,242,254,0.24)', 1);
    drawWallBandSegment(ctx, p, w0, w1, 0, wallH, '#0b1120', INK, 2.0);
    drawWallBandSegment(ctx, p, w0, w1, wallH * 0.26, wallH * 0.78, '#eab308');
  }
}

function drawNearCurvedBoards(ctx: CanvasRenderingContext2D, p: Projection): void {
  const R = CORNER_RADIUS;
  const ix = HALF_LENGTH - R;
  const iy = HALF_WIDTH - R;
  const nearH = 0.78;
  const arcSteps = 6;

  // Bottom-left curved near glass
  for (let i = 0; i < arcSteps; i++) {
    const a0 = Math.PI * 0.5 + (i / arcSteps) * (Math.PI * 0.5);
    const a1 = Math.PI * 0.5 + ((i + 1) / arcSteps) * (Math.PI * 0.5);
    drawWallBandSegment(
      ctx,
      p,
      { x: -ix + Math.cos(a0) * R, y: iy + Math.sin(a0) * R },
      { x: -ix + Math.cos(a1) * R, y: iy + Math.sin(a1) * R },
      0,
      nearH,
      'rgba(186, 230, 253, 0.11)',
      'rgba(224, 242, 254, 0.42)',
      1.2,
    );
  }
  // Bottom straight near glass
  drawWallBandSegment(
    ctx,
    p,
    { x: -ix, y: HALF_WIDTH },
    { x: ix, y: HALF_WIDTH },
    0,
    nearH,
    'rgba(186, 230, 253, 0.1)',
    'rgba(224, 242, 254, 0.48)',
    1.5,
  );
  // Bottom-right curved near glass
  for (let i = 0; i < arcSteps; i++) {
    const a0 = (i / arcSteps) * (Math.PI * 0.5);
    const a1 = ((i + 1) / arcSteps) * (Math.PI * 0.5);
    drawWallBandSegment(
      ctx,
      p,
      { x: ix + Math.cos(a0) * R, y: iy + Math.sin(a0) * R },
      { x: ix + Math.cos(a1) * R, y: iy + Math.sin(a1) * R },
      0,
      nearH,
      'rgba(186, 230, 253, 0.11)',
      'rgba(224, 242, 254, 0.42)',
      1.2,
    );
  }
}

function drawGoal(
  ctx: CanvasRenderingContext2D,
  p: Projection,
  side: 'left' | 'right',
  ripple: number,
): void {
  const xLine = side === 'left' ? -HALF_LENGTH : HALF_LENGTH;
  const bulge = ripple * (side === 'left' ? -0.85 : 0.85);
  const xBack = (side === 'left' ? -HALF_LENGTH - GOAL_DEPTH : HALF_LENGTH + GOAL_DEPTH) + bulge;

  const flb = project(p, xLine, -HALF_GOAL_WIDTH, 0);
  const frb = project(p, xLine, HALF_GOAL_WIDTH, 0);
  const flt = project(p, xLine, -HALF_GOAL_WIDTH, GOAL_HEIGHT);
  const frt = project(p, xLine, HALF_GOAL_WIDTH, GOAL_HEIGHT);

  const blb = project(p, xBack, -HALF_GOAL_WIDTH, 0);
  const brb = project(p, xBack, HALF_GOAL_WIDTH, 0);
  const blt = project(p, xBack, -HALF_GOAL_WIDTH, GOAL_HEIGHT * 0.92);
  const brt = project(p, xBack, HALF_GOAL_WIDTH, GOAL_HEIGHT * 0.92);

  drawQuad(ctx, [blb, brb, brt, blt], 'rgba(15, 23, 42, 0.42)', 'rgba(255,255,255,0.45)', 1.2);
  drawQuad(ctx, [flt, frt, brt, blt], 'rgba(248, 250, 252, 0.1)', 'rgba(255,255,255,0.38)', 1.1);
  drawQuad(ctx, [flb, blb, blt, flt], 'rgba(248, 250, 252, 0.1)', 'rgba(255,255,255,0.38)', 1.1);
  drawQuad(ctx, [frb, brb, brt, frt], 'rgba(248, 250, 252, 0.1)', 'rgba(255,255,255,0.38)', 1.1);

  ctx.strokeStyle = ripple > 0.1 ? 'rgba(250, 204, 21, 0.55)' : 'rgba(255, 255, 255, 0.3)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (let i = 1; i <= 7; i++) {
    const t = i / 8;
    const topP = project(p, xBack, -HALF_GOAL_WIDTH + t * HALF_GOAL_WIDTH * 2, GOAL_HEIGHT * 0.92);
    const botP = project(p, xBack, -HALF_GOAL_WIDTH + t * HALF_GOAL_WIDTH * 2, 0);
    ctx.moveTo(topP.x, topP.y);
    ctx.lineTo(botP.x, botP.y);
  }
  for (let i = 1; i <= 4; i++) {
    const h = (i / 5) * GOAL_HEIGHT * 0.92;
    const leftP = project(p, xBack, -HALF_GOAL_WIDTH, h);
    const rightP = project(p, xBack, HALF_GOAL_WIDTH, h);
    ctx.moveTo(leftP.x, leftP.y);
    ctx.lineTo(rightP.x, rightP.y);
  }
  ctx.stroke();

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(6.2, p.ppm * 0.34);
  ctx.beginPath();
  ctx.moveTo(flb.x, flb.y);
  ctx.lineTo(flt.x, flt.y);
  ctx.lineTo(frt.x, frt.y);
  ctx.lineTo(frb.x, frb.y);
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(3.5, p.ppm * 0.2);
  ctx.stroke();
}

function drawPassTargetIndicators(ctx: CanvasRenderingContext2D, p: Projection, state: MatchState): void {
  const user = getUserPlayer(state);
  const ctrl = state.controls;
  if (state.ball.ownerId !== user.id) return;

  const userPos = project(p, user.pos.x, user.pos.y, 0.05);

  if (ctrl.passPreview.targetId && !ctrl.shotMeter.active) {
    const target = state.players.find((pl) => pl.id === ctrl.passPreview.targetId);
    if (target) {
      const tPos = project(p, target.pos.x, target.pos.y, 0.05);
      const r = target.radius * p.ppm * tPos.scale * 1.85;

      ctx.save();
      ctx.setLineDash([10, 6]);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(userPos.x, userPos.y);
      ctx.lineTo(tPos.x, tPos.y);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = INK;
      ctx.lineWidth = 5.0;
      ctx.beginPath();
      ctx.ellipse(tPos.x, tPos.y, r, r * Y_SQUASH, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }
  }
}

function drawPlayerEntity(
  ctx: CanvasRenderingContext2D,
  p: Projection,
  player: Player,
  opponentTier: MatchState['config']['opponentTier'],
  isBallOwner: boolean,
  isChargingShot: boolean,
  chargePower: number,
  simTimeMs: number,
  homeClub?: MatchState['config']['homeClub'],
  awayClub?: MatchState['config']['awayClub'],
): void {
  const base = project(p, player.pos.x, player.pos.y, 0);
  const r = player.radius * p.ppm * base.scale;
  const u = r * 1.04; // Articulated character unit scale (~3.15r upright height)

  const isAerial = player.aerialMove !== 'none' && player.aerialTimer > 0;
  const aerialProgress = isAerial ? 1 - player.aerialTimer / Math.max(0.01, player.aerialDuration) : 0;
  const aerialSin = isAerial ? Math.sin(aerialProgress * Math.PI) : 0;
  const shadowShrink = isAerial ? Math.max(0.55, 1 - aerialSin * 0.35) : 1;

  // Ground shadow directly beneath cleats
  ctx.fillStyle = `rgba(6, 10, 20, ${0.46 * shadowShrink})`;
  ctx.beginPath();
  ctx.ellipse(
    base.x,
    base.y + r * 0.08,
    r * 1.25 * shadowShrink,
    r * 0.62 * shadowShrink,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  // Clear team-color ground ring under EVERY player (including user!) matching their jersey color!
  const teamColor =
    player.team === 'home'
      ? (homeClub?.primary ?? '#2563eb')
      : (awayClub?.primary ?? getOpponentTierProfile(opponentTier).primary);

  if (!player.isUser) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.0;
    ctx.beginPath();
    ctx.ellipse(base.x, base.y + r * 0.06, r * 1.48, r * 1.48 * Y_SQUASH, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = teamColor;
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }

  // Protagonist Flow Aura & persistent ground ring in YOUR TEAM's jersey color (plus crisp white inner ring)
  if (player.isUser) {
    const auraPulse = 1 + Math.sin(simTimeMs * 0.016) * 0.08;
    const auraR = r * (isChargingShot ? 2.3 : isBallOwner ? 2.0 : 1.72) * auraPulse;

    if (isBallOwner || isChargingShot) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const auraGrad = ctx.createRadialGradient(base.x, base.y, r * 0.3, base.x, base.y, auraR);
      auraGrad.addColorStop(0, isChargingShot ? 'rgba(255, 255, 255, 0.5)' : 'rgba(56, 189, 248, 0.4)');
      auraGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.ellipse(base.x, base.y, auraR, auraR * Y_SQUASH, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Outer dark ink outline
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5.6;
    ctx.beginPath();
    ctx.ellipse(base.x, base.y + r * 0.06, r * 1.72, r * 1.72 * Y_SQUASH, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Main team-jersey color ring (matches all your teammates!)
    ctx.strokeStyle = teamColor;
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // Subtle crisp white inner highlight so you still stand out as the controlled player
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(base.x, base.y + r * 0.06, r * 1.44, r * 1.44 * Y_SQUASH, 0, 0, Math.PI * 2);
    ctx.stroke();

    const arrowX = base.x + player.facing.x * r * 2.15;
    const arrowY = base.y + player.facing.y * Y_SQUASH * r * 2.15;
    ctx.fillStyle = teamColor;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(arrowX, arrowY, Math.max(3.6, r * 0.26), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Call-for-pass expanding ring
  if (player.callForPassTimer > 0) {
    const t = 1 - player.callForPassTimer / 1.15;
    const ringR = r * (1.6 + t * 2.3);
    ctx.strokeStyle = `rgba(56, 189, 248, ${Math.max(0, 1 - t)})`;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.ellipse(base.x, base.y, ringR, ringR * Y_SQUASH, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 60fps 15-joint articulated cel-shaded anime character rig!
  drawArticulatedAnimePlayer(
    ctx,
    base.x,
    base.y,
    u,
    player,
    opponentTier,
    isChargingShot,
    chargePower,
    simTimeMs,
    homeClub,
    awayClub,
  );

  // Action VFX slashes (Kick arc, Slide dust, Overhead Bicycle Scissor Slash!)
  const facingDir = player.facing.x < -0.06 ? -1 : 1;
  if (isAerial && player.aerialMove === 'bicycle') {
    ctx.save();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(
      base.x,
      base.y - u * (1.8 + aerialSin * 1.4),
      u * 1.45,
      facingDir > 0 ? -1.8 : -1.3,
      facingDir > 0 ? 0.3 : 1.8,
    );
    ctx.stroke();
    ctx.restore();
  } else if (player.kickAnimTimer > 0.08) {
    const slashAlpha = clamp((player.kickAnimTimer - 0.08) / 0.24, 0, 1);
    ctx.save();
    ctx.globalAlpha = slashAlpha;
    ctx.strokeStyle = player.isUser ? '#facc15' : '#38bdf8';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(
      base.x + facingDir * u * 0.35,
      base.y - u * 0.95,
      u * 1.15,
      facingDir > 0 ? -0.9 : Math.PI - 0.9,
      facingDir > 0 ? 0.85 : Math.PI + 0.85,
    );
    ctx.stroke();
    ctx.restore();
  }

  if (player.tackleTimer > 0) {
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.85)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(base.x - facingDir * u * 1.8, base.y - u * 0.18);
    ctx.lineTo(base.x - facingDir * u * 0.4, base.y - u * 0.18);
    ctx.moveTo(base.x - facingDir * u * 1.4, base.y - u * 0.45);
    ctx.lineTo(base.x - facingDir * u * 0.3, base.y - u * 0.45);
    ctx.stroke();
  }

  // Trick aura rings (Zidane Roulette golden swirl / Feint cyan flash / Burst speed ring)
  if (player.trick.active !== 'none' && player.trick.timer > 0) {
    const tProg = 1 - player.trick.timer / Math.max(0.01, player.trick.duration);
    ctx.save();
    if (player.trick.active === 'roulette') {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3.6;
      const startA = tProg * Math.PI * 4;
      ctx.beginPath();
      ctx.ellipse(base.x, base.y - u * 0.35, r * 2.1, r * 2.1 * Y_SQUASH, 0, startA, startA + Math.PI * 1.4);
      ctx.stroke();
    } else if (player.trick.active === 'burst') {
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.85)';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.ellipse(base.x, base.y, r * (1.8 + tProg * 0.8), r * (1.8 + tProg * 0.8) * Y_SQUASH, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (
      player.trick.active === 'feint' ||
      player.trick.active === 'croqueta' ||
      player.trick.active === 'fake_shot'
    ) {
      ctx.strokeStyle =
        player.trick.active === 'fake_shot'
          ? '#f472b6'
          : player.trick.active === 'feint'
            ? '#38bdf8'
            : '#a78bfa';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(base.x, base.y, r * (1.6 + tProg * 1.0), r * (1.6 + tProg * 1.0) * Y_SQUASH, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Protagonist overhead golden diamond
  if (player.isUser) {
    const markerY = base.y - u * (3.55 + aerialSin * 1.4);
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(base.x, markerY + r * 0.48);
    ctx.lineTo(base.x - r * 0.42, markerY - r * 0.06);
    ctx.lineTo(base.x, markerY - r * 0.32);
    ctx.lineTo(base.x + r * 0.42, markerY - r * 0.06);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Crisp jersey number + name badge for user or ball carrier
  if (player.isUser || isBallOwner) {
    ctx.font = '800 10px system-ui, sans-serif';
    const label = `#${player.number} ${player.name.toUpperCase()}`;
    const w = ctx.measureText(label).width + 14;
    const tagY = base.y + r * 0.58;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.roundRect(base.x - w / 2, tagY, w, 16, 4);
    ctx.fill();
    ctx.fillStyle = player.isUser ? '#facc15' : '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, base.x, tagY + 8);
  }
}

function drawBallSprite(
  ctx: CanvasRenderingContext2D,
  p: Projection,
  ball: Ball,
  sprites: AnimeSpriteBank,
): void {
  const ground = project(p, ball.pos.x, ball.pos.y, 0);
  const air = project(p, ball.pos.x, ball.pos.y, ball.z);

  const heightScale = 1 + Math.min(ball.z, 4.0) * 0.2;
  const r = Math.max(6.2, ball.radius * p.ppm * air.scale * 1.52 * heightScale);

  // Clear 3D altitude landing indicator ring + drop line whenever ball is airborne!
  if (ball.z > 0.42) {
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(air.x, air.y + r);
    ctx.lineTo(ground.x, ground.y);
    ctx.stroke();
    ctx.setLineDash([]);

    const ringR = Math.max(8, p.ppm * (0.75 + Math.min(1.2, ball.z * 0.25)));
    ctx.strokeStyle = ball.z >= 0.9 ? 'rgba(250, 204, 21, 0.55)' : 'rgba(56, 189, 248, 0.5)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(ground.x, ground.y, ringR, ringR * Y_SQUASH, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Additive anime energy comet trail
  if (ball.trail.length > 1) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 1; i < ball.trail.length; i++) {
      const prev = project(p, ball.trail[i - 1].x, ball.trail[i - 1].y, ball.trail[i - 1].z);
      const curr = project(p, ball.trail[i].x, ball.trail[i].y, ball.trail[i].z);
      const t = i / ball.trail.length;

      ctx.strokeStyle = ball.isPowerShot
        ? `rgba(250, 204, 21, ${t * 0.85})`
        : `rgba(56, 189, 248, ${t * 0.58})`;
      ctx.lineWidth = r * (0.5 + t * 1.45);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(curr.x, curr.y);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 255, 255, ${t * 0.78})`;
      ctx.lineWidth = r * (0.22 + t * 0.55);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Ground shadow directly beneath ball
  const shadowScale = Math.max(0.38, 1 - ball.z * 0.16);
  ctx.fillStyle = `rgba(6, 10, 20, ${Math.max(0.22, 0.52 - ball.z * 0.08)})`;
  ctx.beginPath();
  ctx.ellipse(
    ground.x,
    ground.y + 1,
    r * 1.05 * shadowScale,
    r * 0.6 * shadowScale,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  if (ball.isPowerShot && ball.ownerId === null) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(air.x, air.y, r * 0.4, air.x, air.y, r * 2.5);
    glow.addColorStop(0, 'rgba(250, 204, 21, 0.7)');
    glow.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(air.x, air.y, r * 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(air.x, air.y);
  ctx.rotate(ball.spinAngle);

  if (sprites.ball) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sprites.ball, -r, -r, r * 2, r * 2);
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, p: Projection, particles: Particle[]): void {
  for (const pt of particles) {
    const pos = project(p, pt.x, pt.y, pt.z);
    const alpha = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    const sz = pt.size * (0.5 + alpha * 0.85);
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, sz, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawComicPopups(ctx: CanvasRenderingContext2D, p: Projection, popups: ComicPopup[]): void {
  for (const pop of popups) {
    const pos = project(p, pop.x, pop.y, pop.z);
    const t = 1 - pop.life / pop.maxLife;
    const popScale = pop.scale * (t < 0.2 ? 0.6 + t * 3.2 : 1.24 - (t - 0.2) * 0.25);
    const alpha = t > 0.7 ? (1 - t) / 0.3 : 1;

    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.translate(pos.x, pos.y);
    ctx.rotate(-0.12);
    ctx.scale(popScale, popScale);

    ctx.font = 'italic 900 24px Impact, "Arial Black", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6.5;
    ctx.strokeStyle = INK;
    ctx.strokeText(pop.text, 0, 0);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, 0, 0);
    ctx.restore();
  }
}

function drawMangaSpeedLines(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  intensity: number,
  simTimeMs: number,
): void {
  const cx = width * 0.5;
  const cy = height * 0.5;
  const outerR = Math.hypot(cx, cy) * 1.05;
  const innerR = Math.min(width, height) * 0.36;

  ctx.save();
  ctx.globalAlpha = clamp(intensity * 0.75, 0, 0.75);
  ctx.strokeStyle = '#ffffff';
  const count = 48;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.sin(simTimeMs * 0.02 + i) * 0.02;
    const jitter = (i % 3 === 0 ? 0.84 : 1.0) * innerR;
    ctx.lineWidth = i % 4 === 0 ? 3.5 : 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * jitter, cy + Math.sin(angle) * jitter);
    ctx.lineTo(cx + Math.cos(angle) * outerR, cy + Math.sin(angle) * outerR);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCinemaVignette(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  goalFlashTimer: number,
): void {
  const vig = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    Math.min(width, height) * 0.44,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.78,
  );
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(4, 7, 16, 0.38)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);

  if (goalFlashTimer > 0) {
    const a = clamp((goalFlashTimer / 0.48) * 0.42, 0, 0.42);
    ctx.fillStyle = `rgba(254, 249, 195, ${a})`;
    ctx.fillRect(0, 0, width, height);
  }
}

function drawAttackDirectionFloorHint(
  ctx: CanvasRenderingContext2D,
  p: Projection,
  state: MatchState,
): void {
  const dir = getTeamAttackDir('home', state.half);
  const center = project(p, dir * 4.5, 0, 0.02);
  ctx.save();
  ctx.globalAlpha = state.phase === 'countdown' ? 0.85 : 0.34;
  ctx.font = `italic 900 ${Math.max(13, Math.round(p.ppm * 1.15))}px Impact, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = dir === 1 ? 'ATTACK  ▶▶' : '◀◀  ATTACK';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(8, 12, 22, 0.65)';
  ctx.strokeText(label, center.x, center.y);
  ctx.fillStyle = state.phase === 'countdown' ? '#facc15' : '#e0f2fe';
  ctx.fillText(label, center.x, center.y);
  ctx.restore();
}

function drawUserWorldOverlays(ctx: CanvasRenderingContext2D, p: Projection, state: MatchState): void {
  const user = getUserPlayer(state);
  const ctrl = state.controls;
  const userHead = project(p, user.pos.x, user.pos.y, 3.35);
  const userFeet = project(p, user.pos.x, user.pos.y, 0);

  // Teammate overhead markers (ONLY on your team's players so you instantly tell friend from foe!)
  for (const pl of state.players) {
    if (pl.team !== 'home') continue;
    const head = project(p, pl.pos.x, pl.pos.y, 3.15);
    ctx.save();
    ctx.fillStyle = pl.isUser ? '#facc15' : '#38bdf8';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    const sz = pl.isUser ? 7.5 : 5.5;
    ctx.beginPath();
    ctx.moveTo(head.x, head.y);
    ctx.lineTo(head.x - sz, head.y - sz * 1.45);
    ctx.lineTo(head.x + sz, head.y - sz * 1.45);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Compact Stamina bar directly below user's feet
  {
    const sW = 36;
    const sH = 5;
    const sx = userFeet.x - sW / 2;
    const sy = userFeet.y + Math.max(12, p.ppm * 0.95);
    const pct = clamp(user.stamina / 100, 0, 1);
    ctx.fillStyle = 'rgba(8, 12, 22, 0.8)';
    ctx.fillRect(sx - 1, sy - 1, sW + 2, sH + 2);
    ctx.fillStyle = pct < 0.3 ? '#ef4444' : pct < 0.6 ? '#facc15' : '#4ade80';
    ctx.fillRect(sx, sy, sW * pct, sH);
  }

  // Dramatic Slow-Motion Aerial QTE Overlay (Aim Arrow toward opponent goal + Timing Bar!)
  if (ctrl.aerialQte.active) {
    const qte = ctrl.aerialQte;
    const attackSign = getTeamAttackDir(user.team, state.half);
    const toGoal = normalize({ x: attackSign * HALF_LENGTH - user.pos.x, y: -user.pos.y });
    const aimedDir = normalize(rotate(toGoal, qte.aimAngleOffset));

    // Glowing aim arrow on the pitch toward the chosen corner of opponent's goal
    const p0 = project(p, user.pos.x, user.pos.y, 0.8);
    const p1 = project(p, user.pos.x + aimedDir.x * 11, user.pos.y + aimedDir.y * 11, 0.8);
    ctx.save();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(p1.x, p1.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Wide timing bar above the player
    const barW = 124;
    const barH = 16;
    const bx = userHead.x - barW / 2;
    const by = userHead.y - 34;

    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.roundRect(bx - 4, by - 4, barW + 8, barH + 8, 5);
    ctx.fill();

    ctx.fillStyle = '#dc2626';
    ctx.fillRect(bx, by, barW, barH);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(bx + barW * 0.22, by, barW * 0.56, barH);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(bx + barW * 0.36, by, barW * 0.28, barH);

    const cx = bx + qte.cursor * barW;
    ctx.fillStyle = INK;
    ctx.fillRect(cx - 4, by - 4, 8, barH + 8);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 2.5, by - 3, 5, barH + 6);

    const title = qte.kind === 'bicycle' ? 'SLOW-MO BICYCLE! TAP!' : 'SLOW-MO HEADER! TAP!';
    ctx.font = 'italic 900 13px Impact, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = INK;
    ctx.strokeText(title, userHead.x, by - 10);
    ctx.fillStyle = '#facc15';
    ctx.fillText(title, userHead.x, by - 10);
    return;
  }

  if (ctrl.shotMeter.active) {
    const barW = 96;
    const barH = 13;
    const bx = userHead.x - barW / 2;
    const by = userHead.y - 24;

    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.roundRect(bx - 3, by - 3, barW + 6, barH + 6, 4);
    ctx.fill();

    ctx.fillStyle = '#dc2626';
    ctx.fillRect(bx, by, barW, barH);

    const goodW = Math.min(barW, ctrl.shotMeter.sweetSpotWidth * barW * 1.9);
    const gx = bx + ctrl.shotMeter.sweetSpotCenter * barW - goodW / 2;
    ctx.fillStyle = '#facc15';
    ctx.fillRect(gx, by, goodW, barH);

    const sw = ctrl.shotMeter.sweetSpotWidth * barW;
    const sx = bx + ctrl.shotMeter.sweetSpotCenter * barW - sw / 2;
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(sx, by, sw, barH);

    const cx = bx + ctrl.shotMeter.cursor * barW;
    ctx.fillStyle = INK;
    ctx.fillRect(cx - 3.5, by - 4, 7, barH + 8);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 2, by - 3, 4, barH + 6);

    ctx.font = 'italic 900 12px Impact, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = INK;
    ctx.strokeText('SHOOT!', userHead.x, by - 8);
    ctx.fillStyle = '#facc15';
    ctx.fillText('SHOOT!', userHead.x, by - 8);
    return;
  }

  if (state.ball.ownerId === user.id && ctrl.actionLabel === 'Quick Shot') {
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.roundRect(userHead.x - 40, userHead.y - 22, 80, 19, 5);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.font = '800 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('QUICK SHOT', userHead.x, userHead.y - 12.5);
  }

  if (ctrl.actionLabel === 'Header' || ctrl.actionLabel === 'Bicycle') {
    const isBike = ctrl.actionLabel === 'Bicycle';
    const ballGround = project(p, state.ball.pos.x, state.ball.pos.y, 0.05);
    ctx.strokeStyle = isBike ? '#facc15' : '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(ballGround.x, ballGround.y, p.ppm * 1.3, p.ppm * 1.3 * Y_SQUASH, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = isBike ? '#facc15' : '#38bdf8';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    const label = isBike ? 'SPACE: BICYCLE!' : 'SPACE: HEADER!';
    ctx.font = '900 11px system-ui, sans-serif';
    const w = ctx.measureText(label).width + 16;
    ctx.beginPath();
    ctx.roundRect(userHead.x - w / 2, userHead.y - 24, w, 20, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, userHead.x, userHead.y - 14);
  }

  if (user.callForPassTimer > 0.35) {
    ctx.fillStyle = '#0284c7';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(userHead.x - 28, userHead.y - 22, 56, 19, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PASS!!', userHead.x, userHead.y - 12.5);
  }

  if (state.trialPrompt.visible && state.phase === 'playing') {
    const text = state.trialPrompt.text;
    ctx.font = '700 12px system-ui, sans-serif';
    const textW = ctx.measureText(text).width;
    const pillW = textW + 22;
    const pillX = Math.max(12, Math.min(p.cx * 2 - pillW - 12, userHead.x - pillW / 2));
    const pillY = Math.max(60, userHead.y - 44);

    ctx.fillStyle = INK;
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, 26, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, pillX + pillW / 2, pillY + 13);
  }
}

export function renderMatch(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: MatchState,
): void {
  ctx.clearRect(0, 0, width, height);

  const sprites = getAnimeSpriteBank();
  const proj = createProjection(width, height, state);
  const goalHype = state.phase === 'goal_scored';
  const scoredIntoLeft =
    goalHype &&
    ((state.half === 1 && state.lastScorerTeam === 'away') ||
      (state.half === 2 && state.lastScorerTeam === 'home'));
  const scoredIntoRight =
    goalHype &&
    ((state.half === 1 && state.lastScorerTeam === 'home') ||
      (state.half === 2 && state.lastScorerTeam === 'away'));
  const leftRipple = scoredIntoLeft ? Math.sin(state.phaseTimer * 16) * 0.5 + 0.5 : 0;
  const rightRipple = scoredIntoRight ? Math.sin(state.phaseTimer * 16) * 0.5 + 0.5 : 0;

  const venue = resolveVenueTheme(state);
  drawStadiumBackdrop(ctx, width, height, proj, sprites, venue);
  drawMislIndoorRink(ctx, proj, state.simTimeMs, venue);
  drawAttackDirectionFloorHint(ctx, proj, state);
  drawGoal(ctx, proj, 'left', leftRipple);
  drawGoal(ctx, proj, 'right', rightRipple);
  drawPassTargetIndicators(ctx, proj, state);

  type RenderEntity =
    | { kind: 'player'; y: number; player: Player }
    | { kind: 'ball'; y: number };

  const entities: RenderEntity[] = state.players.map((player) => ({
    kind: 'player',
    y: player.pos.y,
    player,
  }));
  entities.push({ kind: 'ball', y: state.ball.pos.y + 0.05 });
  entities.sort((a, b) => a.y - b.y);

  for (const ent of entities) {
    if (ent.kind === 'player') {
      const isCharging = ent.player.isUser && state.controls.shotMeter.active;
      drawPlayerEntity(
        ctx,
        proj,
        ent.player,
        state.config.opponentTier,
        state.ball.ownerId === ent.player.id,
        isCharging,
        isCharging ? state.controls.shotMeter.power : 0,
        state.simTimeMs,
        state.config.homeClub,
        state.config.awayClub,
      );
    } else {
      drawBallSprite(ctx, proj, state.ball, sprites);
    }
  }

  drawParticles(ctx, proj, state.particles);
  drawNearCurvedBoards(ctx, proj);
  drawComicPopups(ctx, proj, state.popups);
  drawUserWorldOverlays(ctx, proj, state);

  if (state.speedLinesTimer > 0) {
    drawMangaSpeedLines(ctx, width, height, Math.min(1, state.speedLinesTimer * 2.2), state.simTimeMs);
  }
  drawCinemaVignette(ctx, width, height, state.goalFlashTimer);
}
