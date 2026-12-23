// render.js — painting the Ember Coast: ground, asphalt, kerbs, scenery,
// item boxes, boost pads, karts and effects. Pure canvas 2D, no images:
// every tree, grandstand flag and exhaust flame is drawn from shapes, so
// the game ships as code alone and renders identically everywhere.

import { SAMPLES, roadPoint } from './track.js';
import { speedOf } from './kart.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

function roadPath(ctx, track) {
  ctx.beginPath();
  track.samples.forEach((s, i) => {
    if (i === 0) ctx.moveTo(s.x, s.y);
    else ctx.lineTo(s.x, s.y);
  });
  ctx.closePath();
}

function strokeRoad(ctx, track, width, style, dash = null, dashOffset = 0) {
  ctx.save();
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (dash) {
    ctx.setLineDash(dash);
    ctx.lineDashOffset = dashOffset;
  }
  roadPath(ctx, track);
  ctx.stroke();
  ctx.restore();
}

function drawGround(ctx, track, cam) {
  const def = track.def;
  ctx.fillStyle = def.ground;
  ctx.fillRect(cam.x - VIEW_W, cam.y - VIEW_H, VIEW_W * 2, VIEW_H * 2);
  // Mown stripes: broad diagonal bands clipped to the view.
  ctx.save();
  ctx.translate(cam.x, cam.y);
  ctx.rotate(-0.5);
  ctx.fillStyle = def.groundDark;
  const span = VIEW_W * 1.6;
  for (let x = -span; x < span; x += 260) ctx.fillRect(x, -span, 130, span * 2);
  ctx.restore();
  if (def.id === 'ember') drawSea(ctx, cam);
}

function drawSea(ctx, cam) {
  // The coast runs along the west edge of the circuit: a band of sunset
  // water with a sandy lip, fixed in world space so it scrolls past.
  const shoreX = -1420;
  if (cam.x - VIEW_W / cam.zoom > shoreX + 60) return;
  const grad = ctx.createLinearGradient(shoreX - 900, 0, shoreX, 0);
  grad.addColorStop(0, '#2a6f9e');
  grad.addColorStop(0.7, '#3d9db8');
  grad.addColorStop(1, '#7fd4c9');
  ctx.fillStyle = grad;
  ctx.fillRect(shoreX - 1600, cam.y - VIEW_H * 1.6, 1600, VIEW_H * 3.2);
  ctx.fillStyle = '#f2d492';
  ctx.beginPath();
  ctx.ellipse(shoreX + 26, cam.y, 60, VIEW_H * 1.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 5;
  for (let i = 0; i < 7; i++) {
    const y = cam.y - 620 + i * 205 + Math.sin(cam.time * 1.3 + i * 1.7) * 14;
    ctx.beginPath();
    ctx.moveTo(shoreX - 130 - (i % 3) * 90, y);
    ctx.quadraticCurveTo(shoreX - 60 - (i % 3) * 90, y - 16, shoreX + 6, y);
    ctx.stroke();
  }
}

function drawShortcut(ctx, track) {
  const cut = track.def.shortcut;
  if (!cut) return;
  const a = roadPoint(track, cut.from);
  const b = roadPoint(track, cut.to);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = 104;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.strokeStyle = '#b28e52';
  ctx.lineWidth = 104;
  ctx.setLineDash([26, 34]);
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.setLineDash([]);
  // A hand-painted sign so drivers learn the shortcut exists.
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  ctx.translate(mx, my - 86);
  ctx.fillStyle = '#6b4a2a';
  ctx.fillRect(-4, 0, 8, 44);
  ctx.fillStyle = '#fff3d6';
  roundRect(ctx, -86, -34, 172, 38, 8); ctx.fill();
  ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#6b4a2a';
  ctx.font = 'bold 21px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('GRAVEL SHORTCUT', 0, -14);
  ctx.restore();
}

function drawStartLine(ctx, track) {
  const s = track.samples[0];
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.angle);
  const rows = 2, cols = 12, cell = (track.half * 2) / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#f8f8f8' : '#22252e';
      ctx.fillRect(-cell / 1.4 + r * (cell / 1.4), -track.half + c * cell, cell / 1.4, cell);
    }
  }
  // Grid slots behind the line.
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 8; i++) {
    const row = Math.floor(i / 2), lane = i % 2 === 0 ? -0.42 : 0.42;
    const back = 46 + row * 92;
    ctx.strokeRect(-back - 34, lane * track.half - 30, 68, 60);
  }
  ctx.restore();
  drawGantry(ctx, track);
}

function drawGantry(ctx, track) {
  const s = track.samples[6];
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.angle + Math.PI / 2);
  const span = track.half + 46;
  ctx.fillStyle = '#39415e';
  ctx.fillRect(-span - 10, -14, 20, 92);
  ctx.fillRect(span - 10, -14, 20, 92);
  const grad = ctx.createLinearGradient(-span, 0, span, 0);
  grad.addColorStop(0, '#e4572e');
  grad.addColorStop(0.5, '#ffb05c');
  grad.addColorStop(1, '#e4572e');
  ctx.fillStyle = grad;
  roundRect(ctx, -span - 14, -58, (span + 14) * 2, 52, 12); ctx.fill();
  ctx.fillStyle = '#fff8ec';
  ctx.font = '900 34px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(track.def.id === 'ember' ? 'EMBER COAST KART CUP' : 'PINEWOOD LOOP', 0, -31);
  // Bunting under the banner.
  const cols = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#9b5de5'];
  for (let i = 0; i < 16; i++) {
    const x = -span + (i + 0.5) * ((span * 2) / 16);
    ctx.fillStyle = cols[i % cols.length];
    ctx.beginPath();
    ctx.moveTo(x - 13, -6); ctx.lineTo(x + 13, -6); ctx.lineTo(x, 20);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawDecor(ctx, track, cam) {
  const viewR = VIEW_W / cam.zoom;
  for (const d of track.decor) {
    if (Math.abs(d.x - cam.x) > viewR || Math.abs(d.y - cam.y) > viewR * 0.75) continue;
    ctx.save();
    ctx.translate(d.x, d.y);
    if (d.kind === 'tree') {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath(); ctx.ellipse(8, 12, d.r, d.r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = d.hue > 0.5 ? '#2f7d46' : '#37945a';
      for (const [ox, oy, r] of [[0, 0, d.r], [-d.r * 0.55, d.r * 0.3, d.r * 0.7], [d.r * 0.55, d.r * 0.3, d.r * 0.7], [0, -d.r * 0.5, d.r * 0.72]]) {
        ctx.beginPath(); ctx.arc(ox, oy, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath(); ctx.arc(-d.r * 0.3, -d.r * 0.35, d.r * 0.45, 0, Math.PI * 2); ctx.fill();
    } else if (d.kind === 'pine') {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath(); ctx.ellipse(7, 10, d.r * 0.9, d.r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1e5c38';
      for (let i = 0; i < 3; i++) {
        const w = d.r * (1.15 - i * 0.28), y = d.r * 0.7 - i * d.r * 0.62;
        ctx.beginPath();
        ctx.moveTo(-w, y); ctx.lineTo(w, y); ctx.lineTo(0, y - d.r * 1.05);
        ctx.closePath(); ctx.fill();
      }
    } else if (d.kind === 'lamp') {
      ctx.strokeStyle = '#39415e'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(0, 26); ctx.lineTo(0, -30); ctx.stroke();
      const glow = ctx.createRadialGradient(0, -38, 2, 0, -38, 46);
      glow.addColorStop(0, 'rgba(255,214,140,0.95)');
      glow.addColorStop(1, 'rgba(255,214,140,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(0, -38, 46, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe9b8';
      ctx.beginPath(); ctx.arc(0, -38, 10, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#8d93a5';
      ctx.beginPath();
      ctx.moveTo(-d.r, d.r * 0.5); ctx.lineTo(-d.r * 0.4, -d.r * 0.7);
      ctx.lineTo(d.r * 0.5, -d.r * 0.55); ctx.lineTo(d.r, d.r * 0.5);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.moveTo(-d.r * 0.4, -d.r * 0.7); ctx.lineTo(d.r * 0.5, -d.r * 0.55);
      ctx.lineTo(d.r * 0.1, 0); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  if (track.def.id === 'ember') drawLighthouse(ctx, track);
}

function drawLighthouse(ctx, track) {
  const p = roadPoint(track, 0.36, 2.6);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath(); ctx.ellipse(16, 54, 62, 20, 0, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? '#e4572e' : '#fff8ec';
    const w = 40 - i * 3.4;
    ctx.fillRect(-w / 2, 48 - (i + 1) * 30, w, 30);
  }
  ctx.fillStyle = '#39415e';
  ctx.fillRect(-24, -112, 48, 12);
  ctx.beginPath();
  ctx.moveTo(-26, -112); ctx.lineTo(26, -112); ctx.lineTo(0, -146);
  ctx.closePath(); ctx.fill();
  const glow = ctx.createRadialGradient(0, -124, 2, 0, -124, 54);
  glow.addColorStop(0, 'rgba(255,230,160,0.95)');
  glow.addColorStop(1, 'rgba(255,230,160,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, -124, 54, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawBoxesAndPads(ctx, track, time) {
  for (const pad of track.pads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    const pulse = 0.72 + Math.sin(time * 6 + pad.idx) * 0.28;
    ctx.fillStyle = `rgba(64,224,255,${0.24 * pulse})`;
    roundRect(ctx, -52, -86, 104, 172, 14); ctx.fill();
    ctx.strokeStyle = `rgba(140,240,255,${pulse})`;
    ctx.lineWidth = 5;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 34 - 16, -44);
      ctx.lineTo(i * 34 + 20, 0);
      ctx.lineTo(i * 34 - 16, 44);
      ctx.stroke();
    }
    ctx.restore();
  }
  for (const box of track.boxes) {
    if (!box.alive) continue;
    const bob = Math.sin(time * 3.2 + box.idx * 0.7) * 5;
    ctx.save();
    ctx.translate(box.x, box.y + bob);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(0, 30 - bob, 26, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(Math.sin(time * 2.4 + box.idx) * 0.22);
    const grad = ctx.createLinearGradient(-26, -26, 26, 26);
    grad.addColorStop(0, '#ffe45c');
    grad.addColorStop(0.55, '#ffb05c');
    grad.addColorStop(1, '#ff7a3c');
    ctx.fillStyle = grad;
    roundRect(ctx, -27, -27, 54, 54, 12); ctx.fill();
    ctx.strokeStyle = '#fff3d6';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#7a2d12';
    ctx.font = '900 40px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 2);
    ctx.restore();
  }
}

function drawSlicksAndRockets(ctx, world, time) {
  for (const slick of world.slicks) {
    ctx.save();
    ctx.translate(slick.x, slick.y);
    ctx.fillStyle = 'rgba(24,26,44,0.88)';
    ctx.beginPath(); ctx.ellipse(0, 0, slick.r + 8, slick.r * 0.78, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(120,90,220,0.5)';
    ctx.beginPath(); ctx.ellipse(-8, -6, slick.r * 0.5, slick.r * 0.3, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.ellipse(10, 4, 9, 4, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  for (const rocket of world.rockets) {
    ctx.save();
    ctx.translate(rocket.x, rocket.y);
    ctx.rotate(rocket.angle);
    const flame = 22 + Math.sin(time * 40) * 8;
    ctx.fillStyle = '#ff8a3c';
    ctx.beginPath();
    ctx.moveTo(-16, -8); ctx.lineTo(-16 - flame, 0); ctx.lineTo(-16, 8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e4572e';
    ctx.beginPath();
    ctx.moveTo(-18, -10); ctx.lineTo(-4, -16); ctx.lineTo(-2, -7);
    ctx.moveTo(-18, 10); ctx.lineTo(-4, 16); ctx.lineTo(-2, 7);
    ctx.fill();
    ctx.fillStyle = '#f4f6fb';
    roundRect(ctx, -18, -10, 40, 20, 10); ctx.fill();
    ctx.fillStyle = '#e4572e';
    ctx.beginPath();
    ctx.moveTo(14, -10); ctx.lineTo(32, 0); ctx.lineTo(14, 10);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#39415e';
    ctx.beginPath(); ctx.arc(4, 0, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawSkids(ctx, karts) {
  ctx.save();
  ctx.strokeStyle = 'rgba(20,20,28,0.4)';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  for (const kart of karts) {
    for (let i = 1; i < kart.skid.length; i++) {
      const a = kart.skid[i - 1], b = kart.skid[i];
      if (Math.hypot(b.x - a.x, b.y - a.y) > 60) continue;
      for (const side of [-15, 15]) {
        const ax = a.x + Math.cos(a.angle + Math.PI / 2) * side;
        const ay = a.y + Math.sin(a.angle + Math.PI / 2) * side;
        const bx = b.x + Math.cos(b.angle + Math.PI / 2) * side;
        const by = b.y + Math.sin(b.angle + Math.PI / 2) * side;
        ctx.globalAlpha = Math.min(0.5, b.life / 2.6);
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      }
    }
  }
  ctx.restore();
}

export function drawKart(ctx, kart, time) {
  const { color, trim } = kart.racer;
  ctx.save();
  ctx.translate(kart.x, kart.y);

  // Name tag (screen-upright, above the kart).
  ctx.font = 'bold 17px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(16,14,34,0.75)';
  ctx.strokeText(kart.racer.name, 0, -44);
  ctx.fillStyle = kart.isPlayer ? '#ffe45c' : '#ffffff';
  ctx.fillText(kart.racer.name, 0, -44);
  if (kart.isPlayer) {
    const bob = Math.sin(time * 5) * 3;
    ctx.fillStyle = '#ffe45c';
    ctx.beginPath();
    ctx.moveTo(-10, -66 + bob); ctx.lineTo(10, -66 + bob); ctx.lineTo(0, -52 + bob);
    ctx.closePath(); ctx.fill();
  }

  ctx.rotate(kart.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(3, 7, 34, 24, 0, 0, Math.PI * 2); ctx.fill();

  // Boost flames.
  if (kart.boostTime > 0 || kart.cometTime > 0) {
    const tier = kart.cometTime > 0 ? 2 : kart.boostTier;
    for (const side of [-11, 11]) {
      const len = (tier >= 2 ? 74 : 50) + Math.sin(time * 34 + side) * 12;
      const grad = ctx.createLinearGradient(-30, 0, -30 - len, 0);
      grad.addColorStop(0, tier >= 2 ? '#ffe45c' : '#8ce8ff');
      grad.addColorStop(0.5, tier >= 2 ? '#ff8a3c' : '#3d9bff');
      grad.addColorStop(1, 'rgba(255,90,60,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-28, side - 8); ctx.lineTo(-30 - len, side); ctx.lineTo(-28, side + 8);
      ctx.closePath(); ctx.fill();
    }
  }

  // Wheels.
  ctx.fillStyle = '#191c26';
  for (const [wx, wy] of [[20, -24], [20, 24], [-20, -25], [-20, 25]]) {
    roundRect(ctx, wx - 11, wy - 8, 22, 16, 6); ctx.fill();
    ctx.fillStyle = '#4a5064';
    ctx.beginPath(); ctx.arc(wx, wy, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#191c26';
  }

  // Body: nose cone, side pods, rear wing.
  ctx.fillStyle = trim;
  roundRect(ctx, -38, -27, 14, 54, 5); ctx.fill();                    // rear wing
  ctx.fillStyle = color;
  ctx.beginPath();                                                    // nose
  ctx.moveTo(40, 0); ctx.lineTo(12, -17); ctx.lineTo(12, 17);
  ctx.closePath(); ctx.fill();
  roundRect(ctx, -30, -23, 52, 46, 14); ctx.fill();                   // chassis
  ctx.fillStyle = trim;
  roundRect(ctx, -26, -23, 16, 46, 8); ctx.fill();                    // rear deck
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  roundRect(ctx, 2, -5, 26, 10, 5); ctx.fill();                       // racing stripe

  // Cockpit and driver helmet.
  ctx.fillStyle = '#23263a';
  ctx.beginPath(); ctx.ellipse(-4, 0, 17, 14, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(-4, 0, 11.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#23263a';
  ctx.beginPath(); ctx.ellipse(2, 0, 6.5, 8.5, 0, 0, Math.PI * 2); ctx.fill();  // visor
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.arc(-8, -5, 3.6, 0, Math.PI * 2); ctx.fill();

  // Drift sparks at the rear wheels, colour = charge tier.
  if (kart.drifting) {
    const spark = kart.driftCharge >= 1 ? '#ffe45c' : kart.driftCharge >= 0.45 ? '#8ce8ff' : '#ffffff';
    ctx.fillStyle = spark;
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + (Math.random() - 0.5) * 1.1;
      const d = 30 + Math.random() * 30;
      ctx.beginPath();
      ctx.arc(-22 + Math.cos(a) * d, (Math.random() < 0.5 ? -24 : 24) + Math.sin(a) * d * 0.5,
        2.4 + Math.random() * 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Bubble shield / comet aura / spin stars (upright overlays).
  ctx.save();
  ctx.translate(kart.x, kart.y);
  if (kart.shieldTime > 0) {
    const grad = ctx.createRadialGradient(-12, -14, 6, 0, 0, 52);
    grad.addColorStop(0, 'rgba(190,240,255,0.12)');
    grad.addColorStop(0.8, 'rgba(111,211,255,0.28)');
    grad.addColorStop(1, 'rgba(111,211,255,0.55)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(0, 0, 52, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(220,248,255,0.9)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.ellipse(-20, -24, 13, 7, -0.7, 0, Math.PI * 2); ctx.fill();
  }
  if (kart.cometTime > 0) {
    ctx.fillStyle = '#ffe45c';
    for (let i = 0; i < 5; i++) {
      const a = time * 6 + (i / 5) * Math.PI * 2;
      star(ctx, Math.cos(a) * 50, Math.sin(a) * 50, 9, a);
    }
  }
  if (kart.spinTime > 0) {
    ctx.fillStyle = '#ffd166';
    for (let i = 0; i < 3; i++) {
      const a = time * 9 + (i / 3) * Math.PI * 2;
      star(ctx, Math.cos(a) * 30, -34 + Math.sin(a) * 8, 8, a);
    }
  }
  ctx.restore();
}

function star(ctx, x, y, r, rot) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? r * 0.45 : r;
    const a = (i / 10) * Math.PI * 2;
    if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** Paint the whole world from the camera's point of view. */
export function drawWorld(ctx, game) {
  const { track, karts, world, cam } = game;
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  drawGround(ctx, track, cam);
  drawShortcut(ctx, track);
  // Kerbs first (red/white), then asphalt, then paint.
  strokeRoad(ctx, track, track.half * 2 + 34, '#f4f1ea');
  strokeRoad(ctx, track, track.half * 2 + 34, '#d64541', [64, 64]);
  strokeRoad(ctx, track, track.half * 2, '#3c4152');
  strokeRoad(ctx, track, track.half * 2 - 26, '#454b5e');
  // Edge lines sit just inside the kerbs, painted as thin sample polylines.
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    track.samples.forEach((s, i) => {
      const x = s.x + s.nx * side * (track.half - 12);
      const y = s.y + s.ny * side * (track.half - 12);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
  // Centre dashes.
  strokeRoad(ctx, track, 8, 'rgba(255,225,150,0.75)', [46, 58]);

  drawStartLine(ctx, track);
  drawDecor(ctx, track, cam);
  drawSlicksAndRockets(ctx, world, cam.time);
  drawBoxesAndPads(ctx, track, cam.time);
  drawSkids(ctx, karts);

  const sorted = [...karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, cam.time);

  // Particles and floating labels.
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.font = '900 26px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  for (const f of world.floaters) {
    ctx.globalAlpha = Math.min(1, f.life);
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(16,14,34,0.8)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // Speed lines at boost pace, in screen space.
  const player = karts[0];
  if (player && speedOf(player) > 640 && game.state === 'race') {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 14; i++) {
      const y = ((i * 173 + cam.time * 900) % VIEW_H);
      const left = i % 2 === 0;
      const x = left ? 0 : VIEW_W;
      const len = 60 + (i % 4) * 34;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (left ? len : -len), y);
      ctx.stroke();
    }
    ctx.restore();
  }
}
