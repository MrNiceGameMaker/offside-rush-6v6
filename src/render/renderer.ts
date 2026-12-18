import { drawUserHints } from './hints';
import { TRICK_BOOTS } from '../engine/constants';
import { getUserPlayer, isShotFocusActive, shotFocusRemaining } from '../engine/controls';
import type { GoalReplayFrame } from '../engine/goalReplay';
import { clamp } from '../engine/math';
import { MatchState, Particle, Player } from '../engine/types';
import { drawArticulatedAnimePlayer } from './animeRig';
import { drawCachedStride } from './strideCache';
import { drawArena, drawNearRail } from './arena';
import { createProjection, drawQuad, INK, project, Projection, Y_SQUASH } from './projection';
import { drawBall } from './ball';
import { ink, oval } from './ink';

function drawTrainingMarkers(ctx: CanvasRenderingContext2D, p: Projection, state: MatchState) {
  const coach = state.coach;
  if (!coach || state.phase !== 'playing') return;
  if (coach.mode === 'practice') {
    for (const x of [16, 21, 26, 31]) {
      for (const y of [-5, 5]) {
        const pt = project(p, x, y);
        const unit = p.ppm * pt.scale;
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.scale(unit, unit);
        ctx.fillStyle = '#08112661';
        ctx.beginPath();
        ctx.ellipse(-0.22, 0.06, 0.76, 0.22, -0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#24142a';
        ctx.fillRect(-0.53, -0.13, 1.06, 0.22);
        ctx.fillStyle = '#ff921a';
        ctx.fillRect(-0.48, -0.16, 0.96, 0.15);
        drawQuad(ctx, [{ x: -0.4, y: -0.1 }, { x: -0.1, y: -1 }, { x: 0.1, y: -1 },
          { x: 0.4, y: -0.1 }], '#ff6212', '#561b25', 0.06);
        drawQuad(ctx, [{ x: -0.26, y: -0.4 }, { x: -0.19, y: -0.61 }, { x: 0.19, y: -0.61 },
          { x: 0.26, y: -0.4 }], '#fff9b8');
        ctx.restore();
      }
    }
  }
  if (!coach.lesson || (coach.phase !== 'prompt' && !(coach.phase === 'trying' && coach.lesson === 'run'))) return;
  const user = getUserPlayer(state);
  const target = state.players.find(player => player.id === coach.targetId);
  const run = coach.lesson === 'run';
  if (!run && !target) return;
  const a = project(p, user.pos.x, user.pos.y);
  const b = run ? project(p, 17, 0) : project(p, target!.pos.x, target!.pos.y);
  const pulse = Math.sin(state.simTimeMs * 0.009);
  const radius = p.ppm * b.scale * (1.7 + pulse * 0.16);
  const color = coach.lesson === 'tackle' ? '#ff805b' : '#fff43c';
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.setLineDash([7, 7]);
  ctx.lineDashOffset = -state.simTimeMs * 0.04;
  ctx.lineWidth = 4;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.ellipse(b.x, b.y, radius, radius * Y_SQUASH, 0, 0, Math.PI * 2);
  ctx.lineWidth = 6;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = color;
  ctx.stroke();
  if (run) {
    ctx.translate(b.x + pulse * 4, b.y);
    for (const x of [-9, 1]) {
      drawQuad(ctx, [{ x, y: -8 }, { x: x + 11, y: 0 }, { x, y: 8 }, { x: x + 3, y: 0 }],
        color, INK, 2);
    }
  }
  ctx.restore();
}

function drawPassTargetIndicators(
  ctx: CanvasRenderingContext2D,
  p: Projection,
  state: MatchState,
): void {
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
      ctx.lineWidth = 4.1;
      ctx.beginPath();
      ctx.ellipse(tPos.x, tPos.y, r, r * Y_SQUASH, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }
  }
}

function playerSize(p: Projection, pl: Player, scale: number) {
  return Math.max(9, pl.radius * p.ppm * scale * (pl.isUser ? 1.28 : 1.18));
}

function drawGround(
  ctx: CanvasRenderingContext2D,
  p: Projection,
  pl: Player,
  state: MatchState,
  replay: boolean,
) {
  const { x, y, scale } = project(p, pl.pos.x, pl.pos.y);
  const u = playerSize(p, pl, scale);
  if (x < -4 * u || x > p.width + 4 * u || y < -3 * u || y > p.height + 3 * u) return;
  const airborne = pl.aerialMove !== 'none' && pl.aerialTimer > 0;
  const owner = state.ball.ownerId === pl.id;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(u, u);
  ctx.save();
  ctx.rotate(-0.26);
  oval(ctx, -0.72, 0, 1.64, 0.47, '#00233839');
  oval(ctx, -1.91, 0, 0.59, 0.42, '#00233820');
  ctx.restore();
  oval(ctx, 0, 0, airborne ? 0.8 : 0.99, 0.38, airborne ? '#0014274d' : '#00153183');
  if (!replay && pl.isUser) {
    const charging = state.controls.shotMeter.active;
    const color = charging ? '#ff9130' : '#ffe130';
    const pulse = Math.sin(state.simTimeMs * 0.007) * 0.045;
    ctx.scale(1 + pulse, (1 + pulse) * Y_SQUASH);
    if (owner || charging) {
      const glow = ctx.createRadialGradient(0, 0, 0.25, 0, 0, 2.48);
      glow.addColorStop(0, '#fffd8880');
      glow.addColorStop(1, '#ffda1000');
      ctx.fillStyle = glow;
      ctx.fillRect(-2.5, -2.5, 5, 5);
    }
    ctx.beginPath();
    ctx.arc(0, 0, 1.36, 0, Math.PI * 2);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.28;
    ctx.stroke();
    ctx.lineWidth = 0.165;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.rotate(Math.atan2(pl.facing.y, pl.facing.x));
    drawQuad(
      ctx,
      [
        { x: 1.56, y: -0.42 },
        { x: 2.2, y: 0 },
        { x: 1.56, y: 0.42 },
        { x: 1.7, y: 0 },
      ],
      color,
      INK,
      0.1,
    );
  } else if (!replay && (owner || pl.isRival)) {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 0.11;
    if (pl.isRival) {
      ctx.strokeStyle = '#ff5b5b';
      ctx.lineWidth = 0.16;
    }
    ctx.beginPath();
    ctx.ellipse(0, 0, 1.08, 0.65, 0, 0.16, Math.PI - 0.16);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPlayerEntity(
  ctx: CanvasRenderingContext2D,
  p: Projection,
  player: Player,
  state: MatchState,
  replay: boolean,
  lite: boolean,
) {
  const base = project(p, player.pos.x, player.pos.y);
  const u = playerSize(p, player, base.scale);
  if (base.x < -5 * u || base.x > p.width + 5 * u || base.y < -u || base.y > p.height + 6 * u) return;
  const isChargingShot = !replay && player.isUser && state.controls.shotMeter.active;
  const r = player.radius * base.scale * p.ppm;
  const isAerial = player.aerialMove !== 'none' && player.aerialTimer > 0;
  const aerialProgress = isAerial ? 1 - player.aerialTimer / Math.max(0.01, player.aerialDuration) : 0;
  const aerialSin = isAerial ? Math.sin(aerialProgress * Math.PI) : 0;
  const { homeClub, awayClub, opponentTier } = state.config;

  if (player.isUser && player.bootColor === TRICK_BOOTS && player.trick.timer > 0) {
    ctx.save();
    ctx.translate(base.x, base.y - u * 0.28);
    ctx.rotate(Math.atan2(player.trick.dir.y * Y_SQUASH, player.trick.dir.x));
    ctx.scale(u, u);
    ctx.globalAlpha = Math.min(1, player.trick.timer * 8);
    ctx.lineJoin = 'bevel';
    for (const sign of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, sign * 0.48);
      for (let i = 1; i <= 8; i++) {
        ctx.lineTo(-i * 0.72, sign * (0.5 + i * 0.1 + Math.sin(i * 12.3 + state.simTimeMs * 0.04 * sign) * 0.4));
      }
      ctx.strokeStyle = '#13fff5';
      ctx.lineWidth = 0.4;
      ctx.stroke();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 0.13;
      ctx.stroke();
    }
    ctx.restore();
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

  if (player.trick.active === 'burst' && player.trick.timer > 0) {
    ctx.save();
    ctx.translate(base.x, base.y - u * 1.3);
    ctx.rotate(Math.atan2(player.vel.y * Y_SQUASH, player.vel.x));
    ctx.scale(u, u);
    ctx.globalAlpha = Math.min(1, player.trick.timer * 7);
    for (let i = 0; i < 5; i++) {
      const y = (i - 2) * 0.56;
      const tail = 2.5 + (i % 3) + Math.sin(state.simTimeMs * 0.035 + i) * 0.35;
      drawQuad(
        ctx,
        [
          { x: -0.2, y: y - 0.12 },
          { x: -tail, y: y + 0.18 },
          { x: -0.6, y: y + 0.08 },
        ],
        i % 2 ? '#fffb91' : '#69fff4',
      );
    }
    ctx.restore();
  }

  if (isChargingShot) drawCharge(ctx, base.x, base.y, u, state);
  if (!lite || !drawCachedStride(ctx, base.x, base.y, u, player, state.config, state.simTimeMs)) {
    drawArticulatedAnimePlayer(
      ctx, base.x, base.y, u, player, opponentTier, isChargingShot,
      state.controls.shotMeter.power, state.simTimeMs, homeClub, awayClub, lite,
    );
  }

  const facingDir = player.facing.x < -0.06 ? -1 : 1;
  const bicycle = isAerial && player.aerialMove === 'bicycle';
  if (bicycle || player.kickAnimTimer > 0.08) {
    const fade = bicycle ? aerialSin : clamp((player.kickAnimTimer - 0.08) / 0.23, 0, 1);
    const size = (u * (bicycle ? 1.75 : 1.25)) / 100;
    ctx.save();
    ctx.translate(
      base.x + (bicycle ? 0 : facingDir * u * 0.34),
      base.y - u * (bicycle ? 1.9 + aerialSin * 1.45 : 0.98),
    );
    ctx.scale(facingDir * size, size);
    ctx.rotate(bicycle ? (aerialProgress - 0.5) * -2.5 - 0.6 : -0.22 * (1 - fade));
    ctx.globalAlpha = fade;
    ink(ctx, 'M-21 98 Q163 76 36 -113 Q203 49 -21 98Z', player.isUser ? '#ffb30a' : '#25eaff');
    ink(ctx, 'M11 91 Q153 56 51 -93 Q192 53 11 91Z M101 -51 Q139 -9 99 50 Q123 0 101 -51Z', '#ffffef');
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
      ctx.ellipse(
        base.x,
        base.y - u * 0.35,
        r * 2.1,
        r * 2.1 * Y_SQUASH,
        0,
        startA,
        startA + Math.PI * 1.4,
      );
      ctx.stroke();
    } else if (player.trick.active === 'burst') {
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.85)';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.ellipse(
        base.x,
        base.y,
        r * (1.8 + tProg * 0.8),
        r * (1.8 + tProg * 0.8) * Y_SQUASH,
        0,
        0,
        Math.PI * 2,
      );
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
      ctx.ellipse(
        base.x,
        base.y,
        r * (1.6 + tProg * 1.0),
        r * (1.6 + tProg * 1.0) * Y_SQUASH,
        0,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawMarkers(ctx: CanvasRenderingContext2D, p: Projection, state: MatchState) {
  const user = getUserPlayer(state);
  const owner = state.players.find((pl) => pl.id === state.ball.ownerId);
  if (owner && !owner.isUser) {
    const pos = project(p, owner.pos.x, owner.pos.y);
    const u = playerSize(p, owner, pos.scale);
    const y = pos.y + u * 1.6;
    // Keep the carrier's name when there is space below their boots.
    const crowded = state.players.some((pl) => {
      if (pl === owner) return false;
      const pt = project(p, pl.pos.x, pl.pos.y);
      return Math.abs(pt.x - pos.x) < 3.6 * u && pt.y > y - 2.3 * u && pt.y < y + 5 * u;
    });
    if (!crowded) {
      ctx.save();
      ctx.font = 'italic 900 11px system-ui,sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const text = '#' + owner.number + ' ' + owner.name.toUpperCase();
      const width = Math.min(104, ctx.measureText(text).width + 14);
      ctx.fillStyle = '#081126d9';
      ctx.beginPath();
      ctx.roundRect(pos.x - width / 2, y - 8, width, 16, 4);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(text, pos.x, y, width - 8);
      ctx.restore();
    }
  }
  for (const pl of state.players) {
    if (pl.team !== 'home') continue;
    const { x, y, scale } = project(p, pl.pos.x, pl.pos.y);
    const u = playerSize(p, pl, scale);
    const power = pl.isUser && (state.controls.shotMeter.active || state.controls.aerialQte.active);
    const offset = pl.aerialTimer > 0 ? 6.1 : pl.tackleTimer > 0 ? 3.5 : 5.05;
    const bottom = y - u * offset;
    const size = Math.max(5, u * (pl.isUser ? 0.46 : 0.33));
    if (!power) {
      drawQuad(
        ctx,
        [
          { x: x - size, y: bottom - size },
          { x, y: bottom - size * 0.8 },
          { x: x + size, y: bottom - size },
          { x, y: bottom + size * 0.35 },
        ],
        pl.isUser ? '#ffe333' : '#44e6ff',
        INK,
        1.8,
      );
    }
    if (!pl.isUser) continue;
    const label = '★ ' + user.name.toUpperCase();
    ctx.save();
    ctx.font = `italic 900 ${clamp(u * 0.62, 10, 16)}px Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = Math.min(u * 5.5, ctx.measureText(label).width + 14);
    const h = clamp(u * 0.97, 15, 22);
    const tag = y + u * 1.04;
    ctx.translate(x, tag);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.roundRect(-w / 2, 0, w, h + 3, 4);
    ctx.fill();
    ctx.fillStyle = '#ffdf28';
    ctx.fillText(label, 0, h / 2, w - 7);
    ctx.fillStyle = user.stamina < 30 ? '#ff525a' : user.stamina < 60 ? '#ffcf31' : '#5dfcb2';
    ctx.fillRect(3 - w / 2, h - 1, (w - 6) * clamp(user.stamina / 100, 0, 1), 2.3);
    ctx.restore();
  }
}

function drawParticles(ctx: CanvasRenderingContext2D, p: Projection, particles: Particle[]): void {
  for (const pt of particles) {
    const pos = project(p, pt.x, pt.y, pt.z);
    const alpha = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    const size = pt.size * (0.5 + alpha * 0.85);
    ctx.translate(pos.x, pos.y);
    if (pt.maxLife >= 0.8) {
      ctx.rotate(pt.vx + alpha * Math.PI * 2);
      ctx.fillStyle = pt.color;
      ctx.fillRect(-size, -size * 0.46, size * 2, size * 0.92);
      ctx.fillStyle = '#fff9';
      ctx.fillRect(-size, -size * 0.46, size * 2, size * 0.24);
    } else {
      ctx.rotate(Math.atan2(pt.vy * Y_SQUASH - pt.vz, pt.vx));
      ctx.scale(size / 10, size / 10);
      ink(ctx, 'M16 0 L-8 6 L-27 0 L-8 -6Z', pt.color, 1.4, '#fffacd');
    }
    ctx.restore();
  }
}

// Taper strokes towards the action and leave the centre of play open.
function drawMangaSpeedLines(ctx: CanvasRenderingContext2D, p: Projection, state: MatchState, lite: boolean) {
  const { height: h, width: w } = p;
  const power = clamp(state.speedLinesTimer * 2.35, 0, 1);
  const ball = project(p, state.ball.pos.x, state.ball.pos.y, state.ball.z);
  const cx = 0.28 * ball.x + 0.36 * w,
    cy = 0.28 * ball.y + 0.36 * h;
  ctx.save();
  for (let i = 0; i < (lite ? 28 : 104); i++) {
    const edge = i % 4;
    const t = (i * 0.1287) % 1;
    const x = edge === 0 ? 0 : edge === 2 ? w : t * w;
    const y = edge === 1 ? 0 : edge === 3 ? h : t * h;
    const length =
      power * (0.12 + ((i * 0.093) % 0.36) + Math.sin(i * 9 + state.simTimeMs * 0.018) * 0.04);
    const weight = (i % 5 === 0 ? 0.011 : 0.003) * h;
    ctx.globalAlpha = power * (i % 3 === 0 ? 0.68 : 0.4);
    const color = i % 7 === 0 ? '#ffec5c' : i % 3 === 1 ? '#071439' : '#ffffff';
    drawQuad(
      ctx,
      [
        { x, y },
        { x: x + (cx - x) * length, y: y + (cy - y) * length },
        { x: x + (edge % 2 ? weight : 0), y: y + (edge % 2 ? 0 : weight) },
      ],
      color,
    );
  }
  ctx.restore();
}

function drawCharge(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, state: MatchState) {
  const meter = state.controls.shotMeter;
  const energy = 0.42 + meter.power * 0.58;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(u, u);
  const glow = ctx.createRadialGradient(0, -1.4, 0, 0, -1.4, 3.1);
  glow.addColorStop(0, '#fff6aa');
  glow.addColorStop(0.45, '#ffcd2e8c');
  glow.addColorStop(1, '#ff8d3000');
  ctx.fillStyle = glow;
  ctx.fillRect(-3.2, -4.6, 6.4, 6.4);
  for (let i = 0; i < 14; i++) {
    const t = (state.simTimeMs * 0.002 + i * 0.239) % 1;
    const side = i % 2 ? 1 : -1;
    const sx = side * (0.86 + (i % 4) * 0.25);
    const sy = 0.27 - t * energy * 4.35;
    ctx.globalAlpha = Math.sin(t * Math.PI) * energy;
    drawQuad(
      ctx,
      [
        { x: sx - 0.12, y: sy },
        { x: sx + side * (0.52 - 0.32 * t), y: sy - 1.31 },
        { x: sx + 0.12, y: sy },
        { x: sx, y: sy + 0.26 },
      ],
      i % 3 ? '#fff6a4' : '#ff972b',
    );
  }
  ctx.restore();
}

function drawComicPopups(ctx: CanvasRenderingContext2D, p: Projection, state: MatchState) {
  if (!state.popups.length) return;
  // Leave space around faces and recent calls, especially on chained tricks.
  const occupied = state.players.map((pl) => {
    const feet = project(p, pl.pos.x, pl.pos.y);
    const u = playerSize(p, pl, feet.scale);
    return { x: feet.x, y: feet.y - 3.2 * u, rx: u, ry: u * 1.25 };
  });
  const ball = project(p, state.ball.pos.x, state.ball.pos.y, state.ball.z);
  occupied.push({ x: ball.x, y: ball.y, rx: p.ppm, ry: p.ppm });
  // The most recent event (for example, a save after a shot) has priority.
  for (let index = state.popups.length - 1; index >= 0; index--) {
    const pop = state.popups[index];
    const pos = project(p, pop.x, pop.y, pop.z);
    const t = 1 - pop.life / pop.maxLife;
    const scale = pop.scale * (t < 0.18 ? 0.64 + t * 3 : 1.18 - (t - 0.18) * 0.28);
    const fontSize = clamp(p.ppm * 1.09, 15, 29);
    ctx.save();
    ctx.font = `italic 900 ${fontSize}px Impact,'Arial Black',system-ui,sans-serif`;
    const half = Math.min(0.42 * p.width, (ctx.measureText(pop.text).width * scale) / 2 + 10);
    const ry = fontSize * scale * 0.65;
    const safeY = p.width < 1000 ? 72 : 97;
    const anchorX = clamp(pos.x, half, p.width - half);
    const anchorY = Math.max(safeY + ry, pos.y - p.ppm * (3.25 + t * 0.65));
    const slots = [
      { x: anchorX, y: anchorY },
      { x: anchorX, y: anchorY - 2.25 * ry },
      { x: anchorX - 2.1 * half, y: anchorY },
      { x: anchorX + 2.1 * half, y: anchorY },
      { x: anchorX, y: anchorY - 4.5 * ry },
    ];
    const place = slots.find(
      ({ x, y }) =>
        x >= half &&
        x <= p.width - half &&
        y >= safeY + ry &&
        !occupied.some(
          (box) => Math.abs(box.x - x) < half + box.rx && Math.abs(box.y - y) < ry + box.ry,
        ),
    );
    if (!place) {
      ctx.restore();
      continue;
    }
    const { x, y } = place;
    occupied.push({ x, y, rx: half, ry });
    ctx.globalAlpha = clamp((1 - t) / 0.27, 0, 1);
    ctx.translate(x, y);
    ctx.rotate(-0.105);
    ctx.scale(scale, scale);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = fontSize * 0.34;
    ctx.strokeStyle = INK;
    ctx.strokeText(pop.text, 0, 1);
    ctx.fillStyle = '#fff';
    ctx.fillText(pop.text, 0, 2);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, 0, 0);
    ctx.restore();
  }
}

function drawCinemaVignette(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  goalFlashTimer: number,
  lite: boolean,
): void {
  if (!lite) {
    const vig = ctx.createRadialGradient(
      width * 0.5, height * 0.5, Math.min(width, height) * 0.44,
      width * 0.5, height * 0.5, Math.max(width, height) * 0.78,
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(4, 7, 16, 0.38)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  if (goalFlashTimer > 0) {
    const a = clamp((goalFlashTimer / 0.48) * 0.42, 0, 0.42);
    ctx.fillStyle = `rgba(254, 249, 195, ${a})`;
    ctx.fillRect(0, 0, width, height);
  }
}

function focusGradient(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, span: number) {
  const wash = ctx.createRadialGradient(x, y, radius * 0.12, x, y, span * 0.57);
  wash.addColorStop(0, '#10245100');
  wash.addColorStop(0.55, '#10245182');
  wash.addColorStop(1, '#090d25ec');
  return wash;
}

// A soft overlay needs very few pixels. Move the light with the ball instead
// of evaluating a new radial gradient for the entire display on each tick.
let focusLight: HTMLCanvasElement | undefined;
function focusTexture() {
  if (focusLight || typeof document === 'undefined') return focusLight;
  const tile = document.createElement('canvas');
  tile.width = tile.height = 256;
  const brush = tile.getContext('2d');
  if (!brush) return;
  brush.fillStyle = focusGradient(brush, 128, 128, 62, 128);
  brush.fillRect(0, 0, 256, 256);
  tile.addEventListener('contextlost', () => { focusLight = undefined; });
  focusLight = tile;
  return tile;
}

function drawShotFocus(ctx: CanvasRenderingContext2D, p: Projection, state: MatchState, lite: boolean): void {
  const { width, height } = p;
  const { pos, z } = state.ball;
  const ball = project(p, pos.x, pos.y, z);
  const radius = Math.min(width, height);
  const span = Math.hypot(width, height);
  const underPressure = shotFocusRemaining(state) < 0.24;
  const light = lite && focusTexture();
  if (light) {
    ctx.drawImage(light, ball.x - span, ball.y - span, span * 2, span * 2);
  } else {
    ctx.fillStyle = focusGradient(ctx, ball.x, ball.y, radius, span);
    ctx.fillRect(0, 0, width, height);
  }

  ctx.save();
  ctx.translate(ball.x, ball.y);
  const rays = lite ? 22 : 44;
  const drift = state.simTimeMs * 0.00022;
  for (let i = 0; i < rays; i++) {
    const angle = i * Math.PI * 2 / rays + Math.sin(i * 71) * 0.06 + drift;
    const inner = radius * (0.36 + (i % 5) * 0.08);
    const outer = span * (0.36 + (i % 3) * 0.15);
    const x = Math.cos(angle);
    const y = Math.sin(angle);
    ctx.beginPath();
    ctx.moveTo(inner * x, inner * y);
    ctx.lineTo(outer * x - y * 2.3, outer * y + x * 2.3);
    ctx.lineTo(outer * x + y * 2.3, outer * y - x * 2.3);
    ctx.fillStyle = i % 4 ? '#69b9ff27' : '#d9fbff95';
    ctx.fill();
  }

  const ring = clamp(p.ppm * 0.78, 9, 23);
  ctx.lineWidth = 2;
  ctx.strokeStyle = underPressure ? '#ff8665' : '#adf8ff';
  for (let i = 0; i < 4; i++) {
    const angle = drift * -3 + i * Math.PI / 2;
    ctx.beginPath();
    ctx.arc(0, 0, ring, angle, angle + 0.75);
    ctx.stroke();
  }
  ctx.restore();
}

export function renderMatch(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  liveState: MatchState,
  replayFrame?: GoalReplayFrame,
  crowdSize?: number,
  lite = false,
): void {
  if (width <= 0 || height <= 0) return;
  const state = replayFrame ? { ...liveState, ...replayFrame } : liveState;
  const replay = !!replayFrame;
  const focusing = !replay && isShotFocusActive(state);
  const proj = createProjection(width, height, state, replay, lite);
  drawArena(ctx, proj, state, crowdSize, lite);
  if (state.speedLinesTimer > 0) drawMangaSpeedLines(ctx, proj, state, lite);
  if (!replay) {
    drawTrainingMarkers(ctx, proj, state);
    if (!focusing && !state.coach?.lesson) drawPassTargetIndicators(ctx, proj, state);
  }

  const players = state.players.slice().sort((a, b) => a.pos.y - b.pos.y);
  for (const pl of players) drawGround(ctx, proj, pl, state, replay);
  for (const pl of players) drawPlayerEntity(ctx, proj, pl, state, replay, lite);
  drawParticles(ctx, proj, lite ? state.particles.slice(0, 12) : state.particles);
  drawNearRail(ctx, proj);
  if (focusing) drawShotFocus(ctx, proj, state, lite);
  if (!replay) drawMarkers(ctx, proj, state);
  drawComicPopups(ctx, proj, state);
  if (!replay) drawUserHints(ctx, proj, state);
  drawBall(ctx, proj, state.ball);
  drawCinemaVignette(ctx, width, height, state.goalFlashTimer, lite);
}
