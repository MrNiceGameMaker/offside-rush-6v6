import { aerialTiming, chargedTiming, getShotFocusAim, getUserPlayer, isGuidedShot, isShotFocusActive, shotFocusRemaining } from '../engine/controls';
import { clamp } from '../engine/math';
import type { MatchState } from '../engine/types';
import { drawQuad, INK, project, Projection, Y_SQUASH } from './projection';

function timingMeter(
  ctx: CanvasRenderingContext2D,
  p: Projection,
  state: MatchState,
  x: number,
  y: number,
) {
  const { shotMeter: meter, aerialQte: qte } = state.controls;
  const user = getUserPlayer(state);
  const timing = qte.active
    ? aerialTiming(user, state.config.difficulty)
    : chargedTiming(user, state.players, meter.sweetSpotWidth, meter.power);
  const center = qte.active ? 0.5 : meter.sweetSpotCenter;
  const cursor = qte.active ? qte.cursor : meter.cursor;
  const length = clamp(p.ppm * 6.4, 104, 166);
  const h = clamp(p.ppm * 0.75, 13, 18);
  const guided = isGuidedShot(state.coach);
  const label = guided ? state.coach?.phase === 'trying' ? 'HOLD' : 'RELEASE' : 'RELEASE ON GREEN';
  const remaining = shotFocusRemaining(state);
  const top = Math.max(p.width < 1000 ? 92 : 120, y - h - 2);
  // At the far board there may only be room beside the player.
  const offset = top + h > y + 5 ? (x < p.width / 2 ? 1 : -1) * (length / 2 + p.ppm * 1.6) : 0;
  const left = clamp(x + offset - length / 2, 10, p.width - length - 10);
  const cx = left + cursor * length;
  ctx.save();
  ctx.translate(left, top);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.roundRect(-4, -4, length + 8, h + (guided ? 9 : 15), 6);
  ctx.fill();
  ctx.fillStyle = '#f3425e';
  ctx.fillRect(0, 0, length, h);
  for (const [range, color] of [
    [timing.good, '#ffbb21'],
    [timing.perfect, '#16e794'],
  ] as const) {
    ctx.fillStyle = color;
    ctx.fillRect((center - range) * length, 0, range * 2 * length, h);
  }
  if (!guided) {
    ctx.fillStyle = '#263957';
    ctx.fillRect(0, h + 5, length, 3);
    ctx.fillStyle = remaining < 0.25 ? '#ff6259' : '#79edff';
    ctx.fillRect(0, h + 5, length * remaining, 3);
  }
  ctx.fillStyle = '#ffffff40';
  ctx.fillRect(0, 0, length, h * 0.35);
  // Double outline remains readable even when the cursor sits on green.
  ctx.fillStyle = INK;
  ctx.fillRect(cx - left - 2.5, -3, 5, h + 6);
  ctx.fillStyle = '#fff';
  ctx.fillRect(cx - left - 1.4, -3, 2.8, h + 6);
  drawQuad(
    ctx,
    [
      { x: cx - left - 6, y: -8 },
      { x: cx - left + 6, y: -8 },
      { x: cx - left, y: 0 },
    ],
    'white',
    INK,
    2,
  );
  ctx.font = `italic 1000 ${Math.round(h)}px 'Arial Black',system-ui,sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 5;
  ctx.strokeStyle = INK;
  ctx.strokeText(label, length / 2, -19, length + 5);
  ctx.fillStyle = '#ffea47';
  ctx.fillText(label, length / 2, -19, length + 5);
  ctx.restore();
}

export function drawUserHints(ctx: CanvasRenderingContext2D, p: Projection, state: MatchState) {
  if (state.phase !== 'playing' || state.stats.userSubbedOff) return;
  const user = getUserPlayer(state);
  const ctrl = state.controls;
  const feet = project(p, user.pos.x, user.pos.y);
  const u = Math.max(9, user.radius * p.ppm * feet.scale * 1.28);
  const head = feet.y - u * 5.15;
  if (isShotFocusActive(state)) {
    const dir = getShotFocusAim(state, user);
    const { pos, z } = state.ball;
    const start = project(p, pos.x, pos.y, z);
    const target = project(p, pos.x + dir.x * 10, pos.y + dir.y * 10, z);
    const dx = target.x - start.x;
    const dy = target.y - start.y;
    const maxX = dx > 0 ? p.width - 16 - start.x : start.x - 16;
    const maxY = dy > 0 ? p.height - 16 - start.y : start.y - 16;
    const fit = clamp(Math.min(maxX / Math.max(1, Math.abs(dx)), maxY / Math.max(1, Math.abs(dy))), 0, 1);
    const length = Math.hypot(dx, dy) * fit;
    if (length > 24) {
      ctx.save();
      ctx.translate(start.x, start.y);
      ctx.rotate(Math.atan2(dy, dx));
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(Math.min(15, length * 0.2), 0);
      ctx.lineTo(length - 9, 0);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.setLineDash([8, 4]);
      ctx.strokeStyle = '#7af5ff';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.setLineDash([]);
      drawQuad(ctx, [
        { x: length - 17, y: -9 },
        { x: length, y: 0 },
        { x: length - 17, y: 9 },
        { x: length - 12, y: 0 },
      ], '#edfdff', INK, 2);
      ctx.restore();
    }
    timingMeter(ctx, p, state, feet.x, head);
    return;
  }
  if (state.coach?.lesson) return;
  if (ctrl.actionLabel === 'Header' || ctrl.actionLabel === 'Bicycle') {
    const ground = project(p, state.ball.pos.x, state.ball.pos.y);
    ctx.beginPath();
    ctx.ellipse(ground.x, ground.y, 1.35 * u, 1.35 * u * Y_SQUASH, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffed50';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  const aerial = ctrl.actionLabel === 'Header' || ctrl.actionLabel === 'Bicycle';
  const quick = state.ball.ownerId === user.id && ctrl.actionLabel === 'Quick Shot';
  const label = aerial
    ? ctrl.actionLabel.toUpperCase() + '!'
    : quick
      ? 'QUICK SHOT'
      : user.callForPassTimer > 0.35
        ? 'PASS!'
        : '';
  const tutorial = !label && state.trialPrompt.visible;
  if (!label && !tutorial) return;

  ctx.save();
  const msg = tutorial ? state.trialPrompt.text : label;
  ctx.font = '900 12px system-ui,sans-serif';
  const w = Math.min(p.width - 30, ctx.measureText(msg).width + 20);
  const h = tutorial ? 26 : 20;
  const x = tutorial ? p.width / 2 : clamp(feet.x, w / 2 + 5, p.width - w / 2 - 5);
  const y = tutorial
    ? feet.y > p.height * 0.75
      ? 84
      : p.height - 28
    : Math.max(p.width < 1000 ? 77 : 108, head - 21);
  ctx.fillStyle = INK;
  ctx.strokeStyle = tutorial || quick || aerial ? '#ffdc29' : '#47deff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h / 2, w, h, 5);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.fillText(msg, x, y, w - 12);
  ctx.restore();
}
