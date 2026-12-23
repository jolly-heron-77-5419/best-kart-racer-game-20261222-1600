// hud.js — everything drawn over the race: position, lap counter, clock,
// speedometer, item slot, standings tower, minimap, and the title /
// countdown / pause / results screens. Big, high-contrast type throughout
// so the state of the race reads at a glance — even shrunk to a thumbnail.

import { VIEW_W, VIEW_H, roundRect } from './render.js';
import { ITEM_INFO } from './items.js';
import { speedOf } from './kart.js';

export const TOTAL_LAPS = 3;

export function formatTime(seconds) {
  if (seconds === undefined || seconds === null || seconds < 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || `${n}th`;
}

function panel(ctx, x, y, w, h, alpha = 0.72) {
  ctx.save();
  ctx.fillStyle = `rgba(18,16,38,${alpha})`;
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,150,0.55)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();
}

function text(ctx, str, x, y, size, color = '#ffffff', align = 'left', weight = 900) {
  ctx.save();
  ctx.font = `${weight} ${size}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 7);
  ctx.strokeStyle = 'rgba(14,12,32,0.85)';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.restore();
}

/** The in-race overlay: position, laps, clock, item, speed, standings, map. */
export function drawHud(ctx, game) {
  const player = game.karts[0];
  const rank = game.ranks.get(player) + 1;

  // Top-left: giant position + lap counter (the two numbers that matter).
  panel(ctx, 18, 16, 252, 118);
  text(ctx, ordinal(rank), 38, 58, 62, rank === 1 ? '#ffe45c' : '#ffffff');
  text(ctx, `of ${game.karts.length}`, 150, 66, 26, '#cfd6ff');
  text(ctx, `LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 38, 112, 34, '#ffb05c');
  if (player.lap === TOTAL_LAPS && !player.finished) {
    text(ctx, 'FINAL LAP!', 168, 112, 24, '#ff7a6b');
  }

  // Top-centre: race clock and best lap.
  panel(ctx, VIEW_W / 2 - 130, 16, 260, 76);
  text(ctx, formatTime(game.raceTime), VIEW_W / 2, 42, 38, '#ffffff', 'center');
  text(ctx, `BEST LAP  ${formatTime(player.bestLap)}`, VIEW_W / 2, 74, 20, '#cfd6ff', 'center', 700);

  // Top-right: standings tower.
  panel(ctx, VIEW_W - 218, 16, 200, 40 + game.karts.length * 30);
  text(ctx, 'STANDINGS', VIEW_W - 118, 38, 20, '#ffb05c', 'center');
  game.standings.forEach((kart, i) => {
    const y = 70 + i * 30;
    ctx.fillStyle = kart.racer.color;
    roundRect(ctx, VIEW_W - 202, y - 10, 20, 20, 5);
    ctx.fill();
    text(ctx, `${i + 1}  ${kart.racer.name}`, VIEW_W - 174, y, 21,
      kart.isPlayer ? '#ffe45c' : '#ffffff');
    if (kart.finished) text(ctx, '🏁', VIEW_W - 34, y, 19, '#ffffff', 'right');
  });

  // Bottom-left: item slot.
  panel(ctx, 18, VIEW_H - 138, 122, 122);
  text(ctx, 'ITEM', 79, VIEW_H - 118, 19, '#ffb05c', 'center');
  if (player.itemRoulette > 0) {
    const icons = Object.values(ITEM_INFO).map((i) => i.icon);
    const icon = icons[Math.floor(game.time * 14) % icons.length];
    text(ctx, icon, 79, VIEW_H - 72, 56, '#ffffff', 'center');
  } else if (player.item) {
    const info = ITEM_INFO[player.item];
    text(ctx, info.icon, 79, VIEW_H - 80, 56, '#ffffff', 'center');
    text(ctx, info.label, 79, VIEW_H - 34, info.label.length > 12 ? 14 : 16, info.color, 'center', 700);
  } else {
    text(ctx, '—', 79, VIEW_H - 76, 44, '#8a90b8', 'center');
    text(ctx, 'grab a ? box', 79, VIEW_H - 34, 15, '#8a90b8', 'center', 700);
  }
  // Bottom-right: speedometer + drift charge.
  const kmh = Math.round(speedOf(player) * 0.24);
  panel(ctx, VIEW_W - 252, VIEW_H - 138, 234, 122);
  text(ctx, `${kmh}`, VIEW_W - 150, VIEW_H - 92, 58, kmh > 150 ? '#ffe45c' : '#ffffff', 'center');
  text(ctx, 'km/h', VIEW_W - 62, VIEW_H - 76, 24, '#cfd6ff', 'center', 700);
  // Drift meter.
  const charge = Math.min(1, player.driftCharge);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, VIEW_W - 232, VIEW_H - 58, 194, 16, 8); ctx.fill();
  if (charge > 0) {
    ctx.fillStyle = player.driftCharge >= 1 ? '#ffe45c' : player.driftCharge >= 0.45 ? '#8ce8ff' : '#ffffff';
    roundRect(ctx, VIEW_W - 232, VIEW_H - 58, 194 * charge, 16, 8); ctx.fill();
  }
  text(ctx, player.drifting ? 'DRIFT — release for BOOST!' : 'SHIFT drift · SPACE item',
    VIEW_W - 135, VIEW_H - 28, 15, '#cfd6ff', 'center', 700);

  drawMinimap(ctx, game);

  // Centre announcements (Final Lap, Wrong Way, item callouts...).
  if (game.banner && game.banner.until > game.time) {
    const remain = game.banner.until - game.time;
    ctx.save();
    ctx.globalAlpha = Math.min(1, remain * 2);
    text(ctx, game.banner.text, VIEW_W / 2, 168, 54, game.banner.color || '#ffe45c', 'center');
    if (game.banner.sub) text(ctx, game.banner.sub, VIEW_W / 2, 212, 26, '#ffffff', 'center', 700);
    ctx.restore();
  }
}

function drawMinimap(ctx, game) {
  const { track, karts } = game;
  const w = 216, h = 216, x = VIEW_W - w - 18, y = VIEW_H - h - 156;
  panel(ctx, x, y, w, h, 0.6);
  // Fit the circuit's bounding box into the panel.
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const s of track.samples) {
    minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
  }
  const scale = Math.min((w - 28) / (maxX - minX), (h - 28) / (maxY - minY));
  const ox = x + w / 2 - ((minX + maxX) / 2) * scale;
  const oy = y + h / 2 - ((minY + maxY) / 2) * scale;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  track.samples.forEach((s, i) => {
    const px = ox + s.x * scale, py = oy + s.y * scale;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  // Start line tick.
  const s0 = track.samples[0];
  ctx.fillStyle = '#ffe45c';
  ctx.fillRect(ox + s0.x * scale - 5, oy + s0.y * scale - 5, 10, 10);
  for (const kart of karts) {
    ctx.fillStyle = kart.racer.color;
    ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = kart.isPlayer ? 3 : 1.5;
    ctx.beginPath();
    ctx.arc(ox + kart.x * scale, oy + kart.y * scale, kart.isPlayer ? 8 : 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** Title screen: name, circuit cards, controls, start prompt. */
export function drawTitle(ctx, game) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, 'rgba(24,14,48,0.42)');
  grad.addColorStop(1, 'rgba(24,14,48,0.78)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  text(ctx, '🏁 EMBER COAST', VIEW_W / 2, 96, 84, '#ffe45c', 'center');
  text(ctx, 'KART CUP', VIEW_W / 2, 172, 84, '#ffffff', 'center');
  text(ctx, '8 karts · 3 laps · drift-boosts, rockets and one gravel shortcut',
    VIEW_W / 2, 228, 27, '#ffd9a0', 'center', 700);

  // Circuit cards (clickable; main.js owns the hit test).
  game.circuitCards.forEach((card, i) => {
    const selected = game.circuitIndex === i;
    ctx.save();
    ctx.fillStyle = selected ? 'rgba(255,176,92,0.92)' : 'rgba(18,16,38,0.8)';
    roundRect(ctx, card.x, card.y, card.w, card.h, 18);
    ctx.fill();
    ctx.strokeStyle = selected ? '#fff3d6' : 'rgba(255,214,150,0.5)';
    ctx.lineWidth = selected ? 4 : 2.5;
    ctx.stroke();
    ctx.restore();
    text(ctx, `${i + 1}. ${card.def.name}`, card.x + card.w / 2, card.y + 36, 34,
      selected ? '#4a1f08' : '#ffffff', 'center');
    text(ctx, card.def.tagline, card.x + card.w / 2, card.y + 76, 19,
      selected ? '#6b3410' : '#cfd6ff', 'center', 700);
    if (selected) text(ctx, '● SELECTED', card.x + card.w / 2, card.y + 108, 18, '#4a1f08', 'center');
  });

  const pulse = 0.75 + Math.sin(game.time * 4) * 0.25;
  ctx.save();
  ctx.globalAlpha = pulse;
  text(ctx, 'PRESS ENTER OR CLICK TO RACE', VIEW_W / 2, 520, 40, '#8ce8ff', 'center');
  ctx.restore();

  panel(ctx, VIEW_W / 2 - 430, 556, 860, 132, 0.66);
  text(ctx, '↑ / W accelerate    ↓ / S brake & reverse    ← → / A D steer', VIEW_W / 2, 588, 25, '#ffffff', 'center', 700);
  text(ctx, 'SHIFT drift (hold through the corner, release for boost)    SPACE use item', VIEW_W / 2, 626, 25, '#ffffff', 'center', 700);
  text(ctx, 'P pause · R restart · M mute · mouse: hold left/right half to steer', VIEW_W / 2, 662, 22, '#cfd6ff', 'center', 700);
}

/** Big centre countdown number with the starting lights. */
export function drawCountdown(ctx, game) {
  const n = Math.ceil(game.countdown);
  const label = game.countdown > 0.15 ? String(Math.max(1, n)) : 'GO!';
  const frac = game.countdown - Math.floor(game.countdown);
  const scale = game.countdown > 0.15 ? 1 + frac * 0.35 : 1.25;
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2 - 60);
  ctx.scale(scale, scale);
  text(ctx, label, 0, 0, label === 'GO!' ? 130 : 170,
    label === 'GO!' ? '#5cff8a' : '#ffe45c', 'center');
  ctx.restore();
  // Starting lights.
  const lit = game.countdown > 2.15 ? 1 : game.countdown > 1.15 ? 2 : 3;
  panel(ctx, VIEW_W / 2 - 110, 96, 220, 64);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = game.countdown <= 0.15 ? '#5cff8a' : i < lit ? '#ff5a4e' : '#4a3a3a';
    ctx.beginPath();
    ctx.arc(VIEW_W / 2 - 62 + i * 62, 128, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  text(ctx, `${game.track.def.name} — ${TOTAL_LAPS} laps`, VIEW_W / 2, VIEW_H - 52, 30, '#ffffff', 'center');
}

export function drawPause(ctx, game) {
  ctx.fillStyle = 'rgba(14,12,32,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 280, VIEW_H / 2 - 170, 560, 340, 0.9);
  text(ctx, '⏸ PAUSED', VIEW_W / 2, VIEW_H / 2 - 108, 56, '#ffe45c', 'center');
  text(ctx, 'P / Esc — resume', VIEW_W / 2, VIEW_H / 2 - 28, 28, '#ffffff', 'center', 700);
  text(ctx, 'R — restart race', VIEW_W / 2, VIEW_H / 2 + 22, 28, '#ffffff', 'center', 700);
  text(ctx, 'T — back to title', VIEW_W / 2, VIEW_H / 2 + 72, 28, '#ffffff', 'center', 700);
  text(ctx, game.audio.muted ? 'M — sound: OFF' : 'M — sound: ON', VIEW_W / 2, VIEW_H / 2 + 122, 28, '#cfd6ff', 'center', 700);
}

/** Finish screen: podium table, your time, best lap, race again. */
export function drawResults(ctx, game) {
  ctx.fillStyle = 'rgba(14,12,32,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const player = game.karts[0];
  const rank = game.standings.indexOf(player) + 1;
  const headline = rank === 1 ? '🏆 YOU WIN THE CUP!' : `${ordinal(rank)} PLACE`;
  text(ctx, headline, VIEW_W / 2, 74, 64, rank === 1 ? '#ffe45c' : '#ffffff', 'center');
  text(ctx, `${game.track.def.name} · your time ${formatTime(player.finishTime || game.raceTime)} · best lap ${formatTime(player.bestLap)}`,
    VIEW_W / 2, 126, 26, '#ffd9a0', 'center', 700);

  panel(ctx, VIEW_W / 2 - 330, 156, 660, 64 + game.standings.length * 44, 0.88);
  text(ctx, 'FINAL STANDINGS', VIEW_W / 2, 190, 28, '#ffb05c', 'center');
  game.standings.forEach((kart, i) => {
    const y = 236 + i * 44;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,228,92,0.22)';
      roundRect(ctx, VIEW_W / 2 - 306, y - 20, 612, 40, 10);
      ctx.fill();
    }
    text(ctx, i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`,
      VIEW_W / 2 - 262, y, 28, '#ffffff', 'center');
    ctx.fillStyle = kart.racer.color;
    roundRect(ctx, VIEW_W / 2 - 222, y - 13, 26, 26, 7);
    ctx.fill();
    text(ctx, kart.racer.name, VIEW_W / 2 - 182, y, 28,
      kart.isPlayer ? '#ffe45c' : '#ffffff');
    text(ctx, kart.finished ? formatTime(kart.finishTime) : 'still racing…',
      VIEW_W / 2 + 282, y, 26, '#cfd6ff', 'right', 700);
  });

  const pulse = 0.75 + Math.sin(game.time * 4) * 0.25;
  ctx.save();
  ctx.globalAlpha = pulse;
  text(ctx, 'ENTER — race again      T — title screen', VIEW_W / 2, VIEW_H - 44, 30, '#8ce8ff', 'center');
  ctx.restore();
}
