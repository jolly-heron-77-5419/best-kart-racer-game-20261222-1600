// main.js — Ember Coast Kart Cup: game state, input, the race loop.
//
// States: title → countdown → race → results, with pause over the race.
// The player drives kart 0; seven AI rivals fill the grid. Positions come
// from race distance (lap × samples + sample index), items from items.js,
// physics from kart.js, painting from render.js + hud.js, sound from
// audio.js. Screenshot scenes (?shot=cover|race|item|finish) preset a
// frozen, fully-dressed race state so the entry's screenshots are real
// renders of this exact code.

import { CIRCUITS, buildTrack, roadPoint, SAMPLES } from './track.js';
import { RACERS, makeKart, placeOnGrid, stepKart, collideKarts, aiInput, speedOf } from './kart.js';
import { makeWorldItems, useItem, stepItems, burst, floater, ITEM_INFO } from './items.js';
import { KartAudio } from './audio.js';
import { drawWorld, VIEW_W, VIEW_H } from './render.js';
import { drawHud, drawTitle, drawCountdown, drawPause, drawResults, TOTAL_LAPS, ordinal } from './hud.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const game = {
  state: 'title',               // title | countdown | race | results
  paused: false,
  shotMode: false,
  time: 0,
  raceTime: 0,
  countdown: 0,
  circuitIndex: 0,
  track: null,
  karts: [],
  world: makeWorldItems(),
  standings: [],
  ranks: new Map(),
  banner: null,
  cam: { x: 0, y: 0, zoom: 0.62, time: 0 },
  audio: new KartAudio(),
  circuitCards: CIRCUITS.map((def, i) => ({
    def, x: VIEW_W / 2 - 470 + i * 490, y: 268, w: 450, h: 132,
  })),
  finishOrder: [],
  wrongWayTimer: 0,
};

function loadCircuit(index) {
  game.circuitIndex = index;
  game.track = buildTrack(CIRCUITS[index]);
  game.karts = RACERS.map((racer, i) => makeKart(racer, i === 0));
  game.world = makeWorldItems();
  placeOnGrid(game.track, game.karts);
  updateStandings();
  snapCameraToPlayer();
}

function snapCameraToPlayer() {
  const p = game.karts[0];
  game.cam.x = p.x;
  game.cam.y = p.y;
}

function startRace() {
  loadCircuit(game.circuitIndex);
  game.state = 'countdown';
  game.paused = false;
  game.countdown = 3.2;
  game.raceTime = 0;
  game.finishOrder = [];
  game.banner = null;
  announce(`${game.track.def.name}: ${TOTAL_LAPS} laps against 7 rivals. Good luck!`);
}

function announce(message) {
  statusEl.textContent = message;
}

function showBanner(text, sub = '', seconds = 2.4, color = '#ffe45c') {
  game.banner = { text, sub, color, until: game.time + seconds };
}

function updateStandings() {
  game.standings = [...game.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.raceDist - a.raceDist;
  });
  game.ranks = new Map(game.standings.map((kart, i) => [kart, i]));
}

// --- input -----------------------------------------------------------------

const keys = new Set();
let pointerSteer = 0;           // -1 / 0 / 1 while the mouse is held down
let pointerThrottle = false;

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  if (event.repeat) return;
  keys.add(key);
  game.audio.ensure();

  if (key === 'm') {
    const muted = game.audio.toggleMute();
    showBanner(muted ? 'SOUND OFF' : 'SOUND ON', '', 1.1, '#cfd6ff');
    return;
  }
  if (game.state === 'title') {
    if (key === '1') loadCircuit(0);
    if (key === '2') loadCircuit(1);
    if (key === 'arrowleft' || key === 'a') loadCircuit(0);
    if (key === 'arrowright' || key === 'd') loadCircuit(1);
    if (key === 'enter' || key === ' ') startRace();
    return;
  }
  if (key === 'p' || key === 'escape') {
    if (game.state === 'race') game.paused = !game.paused;
    return;
  }
  if (key === 'r' && (game.state === 'race' || game.state === 'results')) { startRace(); return; }
  if (key === 't' && game.state !== 'title') {
    game.state = 'title';
    game.paused = false;
    loadCircuit(game.circuitIndex);
    return;
  }
  if (key === 'enter' && game.state === 'results') { startRace(); return; }
  if ((key === ' ' || key === 'e') && game.state === 'race' && !game.paused) {
    firePlayerItem();
  }
});
window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));

canvas.addEventListener('pointerdown', (event) => {
  game.audio.ensure();
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * VIEW_W;
  const y = ((event.clientY - rect.top) / rect.height) * VIEW_H;
  if (game.state === 'title') {
    const card = game.circuitCards.findIndex(
      (c) => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h);
    if (card >= 0) { loadCircuit(card); return; }
    startRace();
    return;
  }
  if (game.state === 'results') { startRace(); return; }
  if (game.state === 'race') {
    if (y > VIEW_H * 0.78) { firePlayerItem(); return; }   // tap low = item
    pointerSteer = x < VIEW_W / 2 ? -1 : 1;
    pointerThrottle = true;
  }
});
window.addEventListener('pointerup', () => {
  pointerSteer = 0;
  pointerThrottle = false;
});

function playerInput() {
  const steer =
    (keys.has('arrowleft') || keys.has('a') ? -1 : 0) +
    (keys.has('arrowright') || keys.has('d') ? 1 : 0) +
    pointerSteer;
  return {
    throttle: keys.has('arrowup') || keys.has('w') || pointerThrottle,
    brake: keys.has('arrowdown') || keys.has('s'),
    steer: Math.max(-1, Math.min(1, steer)),
    drift: keys.has('shift'),
  };
}

function firePlayerItem() {
  const player = game.karts[0];
  const event = useItem(game.world, player, game.karts);
  if (event) handleItemEvent(event);
}

function handleItemEvent(event) {
  const { kart, item } = event;
  if (item === 'rocket') game.audio.rocketLaunch();
  if (item === 'chili' || item === 'comet') game.audio.boost(2);
  if (kart.isPlayer) {
    floater(game.world, kart.x, kart.y - 56, ITEM_INFO[item].label + '!', ITEM_INFO[item].color);
    announce(`${ITEM_INFO[item].label} used.`);
  }
}

// --- race simulation --------------------------------------------------------

function handleEvents(events) {
  const player = game.karts[0];
  for (const event of events) {
    const kart = event.kart;
    switch (event.type) {
      case 'lap': {
        const lapTime = game.raceTime - kart.lapStart;
        if (kart.lap > 1 && lapTime > 5) {
          kart.lastLap = lapTime;
          if (!kart.bestLap || lapTime < kart.bestLap) kart.bestLap = lapTime;
        }
        kart.lapStart = game.raceTime;
        if (kart.lap > TOTAL_LAPS && !kart.finished) {
          kart.finished = true;
          kart.finishTime = game.raceTime;
          game.finishOrder.push(kart);
          if (kart.isPlayer) {
            game.state = 'results';
            game.audio.fanfare();
            confetti();
            announce(`Finished ${ordinal(game.standings.indexOf(player) + 1)}!`);
          } else if (game.state === 'race') {
            floater(game.world, kart.x, kart.y - 60, `${kart.racer.name} finished!`, '#ffd9a0');
          }
        } else if (kart.isPlayer && game.state === 'race') {
          if (kart.lap === TOTAL_LAPS) {
            showBanner('FINAL LAP!', 'One more time around — bring it home', 2.6, '#ff7a6b');
            game.audio.lap(true);
          } else if (kart.lap > 1) {
            showBanner(`LAP ${kart.lap}/${TOTAL_LAPS}`, '', 1.6);
            game.audio.lap(false);
          }
          announce(`Lap ${Math.min(kart.lap, TOTAL_LAPS)} of ${TOTAL_LAPS}.`);
        }
        break;
      }
      case 'drift-boost':
        if (kart.isPlayer) game.audio.boost(event.tier);
        break;
      case 'pad-boost':
        if (kart.isPlayer) game.audio.pad();
        break;
      case 'pickup':
        if (kart.isPlayer) game.audio.pickup();
        break;
      case 'item-ready':
        if (kart.isPlayer) {
          game.audio.itemReady();
          showBanner(ITEM_INFO[event.item].icon + ' ' + ITEM_INFO[event.item].label,
            'SPACE to use it', 1.5, ITEM_INFO[event.item].color);
        }
        break;
      case 'spin':
        if (kart.isPlayer) {
          game.audio.spin();
          showBanner('SPUN OUT!', event.by ? `${event.by.racer.name} got you` : '', 1.4, '#ff7a6b');
        } else if (event.by && event.by.isPlayer) {
          showBanner(`GOT ${kart.racer.name.toUpperCase()}!`, '', 1.4, '#5cff8a');
        }
        break;
      case 'shield-pop':
        if (kart.isPlayer) {
          game.audio.shieldPop();
          showBanner('BUBBLE SAVED YOU!', '', 1.4, '#6fd3ff');
        }
        break;
      case 'barrier':
        if (kart.isPlayer) game.audio.bump();
        break;
    }
  }
}

function confetti() {
  const player = game.karts[0];
  const colors = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#9b5de5', '#ffe45c'];
  for (let i = 0; i < 130; i++) {
    burst(game.world,
      player.x + (Math.random() - 0.5) * 1500,
      player.y + (Math.random() - 0.5) * 860,
      colors[i % colors.length], 1, 190);
  }
}

function stepRace(dt) {
  game.raceTime += dt;
  const events = [];
  const player = game.karts[0];

  game.karts.forEach((kart, i) => {
    if (kart.finished) {
      // Finished karts cruise the racing line on autopilot.
      stepKart(game.track, kart, aiInput(game.track, kart, 3, dt, game.raceTime), dt, events);
      return;
    }
    if (i === 0) {
      stepKart(game.track, kart, playerInput(), dt, events);
    } else {
      const rank = game.ranks.get(kart) ?? 4;
      stepKart(game.track, kart, aiInput(game.track, kart, rank, dt, game.raceTime), dt, events);
      // Rivals use what they pick up, after a human-ish pause.
      if (kart.item && kart.itemRoulette <= 0) {
        kart.aiItemDelay -= dt;
        if (kart.aiItemDelay <= 0) {
          kart.aiItemDelay = 1.2 + Math.random() * 2.6;
          const event = useItem(game.world, kart, game.karts);
          if (event) handleItemEvent(event);
        }
      } else if (kart.item) {
        kart.aiItemDelay = 1.2 + Math.random() * 2.6;
      }
    }
  });

  collideKarts(game.karts, events);
  stepItems(game.track, game.world, game.karts, game.ranks, dt, events);
  handleEvents(events);
  updateStandings();

  // Wrong-way nudge: heading against the tangent at speed.
  const tangent = game.track.samples[player.sampleIdx].angle;
  let diff = player.angle - tangent;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  if (Math.abs(diff) > 2.2 && speedOf(player) > 160 && !player.finished) {
    game.wrongWayTimer += dt;
    if (game.wrongWayTimer > 0.7) {
      showBanner('⚠ WRONG WAY!', 'Turn around — the finish is the other way', 1.2, '#ff7a6b');
      game.wrongWayTimer = 0;
    }
  } else {
    game.wrongWayTimer = 0;
  }

  // Camera: follow with look-ahead, ease the zoom out as speed climbs.
  const look = 0.32;
  const tx = player.x + player.vx * look;
  const ty = player.y + player.vy * look;
  const ease = Math.min(1, dt * 5);
  game.cam.x += (tx - game.cam.x) * ease;
  game.cam.y += (ty - game.cam.y) * ease;
  const targetZoom = speedOf(player) > 640 ? 0.55 : 0.62;
  game.cam.zoom += (targetZoom - game.cam.zoom) * Math.min(1, dt * 2.5);
}

function stepCountdown(dt) {
  const before = Math.ceil(game.countdown);
  game.countdown -= dt;
  const after = Math.ceil(game.countdown);
  if (after !== before && after >= 1) game.audio.countdown(false);
  if (game.countdown <= 0) {
    game.state = 'race';
    game.raceTime = 0;
    for (const kart of game.karts) kart.lapStart = 0;
    game.audio.countdown(true);
    showBanner('GO!', '', 1.0, '#5cff8a');
    announce('Go! Race started.');
  }
  // Rivals rev on the grid; the player can pre-hold the throttle.
  for (const kart of game.karts) {
    kart.wobble += dt * 30;
  }
  snapCameraToPlayer();
}

// --- frame ------------------------------------------------------------------

let lastTimestamp = 0;
function frame(timestamp) {
  const dt = Math.min(0.05, lastTimestamp ? (timestamp - lastTimestamp) / 1000 : 0.016);
  lastTimestamp = timestamp;
  if (!game.shotMode) {
    game.time += dt;
    game.cam.time = game.time;
    if (game.state === 'countdown') stepCountdown(dt);
    else if (game.state === 'race' && !game.paused) stepRace(dt);
    else if (game.state === 'title') {
      // Slow orbit over the circuit behind the title.
      const p = roadPoint(game.track, (game.time * 0.008) % 1);
      game.cam.x = p.x;
      game.cam.y = p.y;
      game.cam.zoom = 0.5;
    } else if (game.state === 'results') {
      stepRace(dt);              // the pack keeps circulating behind the table
    }
    const player = game.karts[0];
    game.audio.update(dt, Math.min(1, speedOf(player) / 800),
      player.drifting, game.state === 'race' || game.state === 'countdown');
  }
  draw();
  requestAnimationFrame(frame);
}

function draw() {
  drawWorld(ctx, game);
  if (game.state === 'title') drawTitle(ctx, game);
  else if (game.state === 'results') {
    drawResults(ctx, game);
  } else {
    drawHud(ctx, game);
    if (game.state === 'countdown') drawCountdown(ctx, game);
    if (game.paused) drawPause(ctx, game);
  }
}

// --- screenshot scenes -------------------------------------------------------
//
// ?shot=cover|race|item|finish freezes a dressed, mid-story race state:
// karts placed by hand on the road, items live, HUD telling the story.
// These are the exact states the entry's four screenshots render.

function poseKart(kart, fraction, lane, speed, lap) {
  const p = roadPoint(game.track, fraction, lane);
  kart.x = p.x;
  kart.y = p.y;
  kart.angle = p.angle;
  kart.vx = Math.cos(p.angle) * speed;
  kart.vy = Math.sin(p.angle) * speed;
  kart.sampleIdx = p.idx;
  kart.lap = lap;
  kart.progress = fraction;
  kart.raceDist = (lap - 1) * SAMPLES + p.idx;
  kart.passedHalf = fraction > 0.4;
}

function setupShotScene(shot) {
  if (!shot) return;
  game.shotMode = true;
  game.state = 'race';
  game.time = 42;
  game.cam.time = 42;
  game.cam.zoom = 0.62;
  const [player, mira, tomas, pip, sana, bram, yuki, otto] = game.karts;

  if (shot === 'cover') {
    // The grid under the gantry, lights about to drop, title banner up.
    game.state = 'race';
    game.raceTime = 0;
    player.item = 'chili';
    showBanner('EMBER COAST KART CUP', '8 karts · 3 laps · drift, boost, outrun the sunset', 99);
    game.banner.until = 999;
    snapCameraToPlayer();
    game.cam.y -= 120;
  } else if (shot === 'race') {
    // Lap 2, mid-pack drift through the lighthouse hairpin approach.
    game.raceTime = 38.4;
    player.bestLap = 18.7;
    poseKart(mira, 0.378, -0.3, 470, 2);
    poseKart(player, 0.36, 0.28, 512, 2);
    poseKart(tomas, 0.344, -0.5, 488, 2);
    poseKart(pip, 0.329, 0.5, 455, 2);
    poseKart(sana, 0.314, -0.15, 440, 2);
    poseKart(bram, 0.3, 0.35, 428, 2);
    poseKart(yuki, 0.287, -0.45, 415, 2);
    poseKart(otto, 0.274, 0.1, 402, 2);
    player.drifting = true;
    player.driftDir = 1;
    player.driftCharge = 0.82;
    player.angle += 0.42;
    player.item = 'rocket';
    mira.shieldTime = 6;
    for (let i = 0; i < 26; i++) {
      const back = i * 0.0016;
      const p = roadPoint(game.track, 0.36 - back, 0.28 + back * 6);
      player.skid.push({ x: p.x, y: p.y, angle: p.angle + 0.42, life: 2.6 - i * 0.07 });
    }
    showBanner('LAP 2/3', 'Drift charged — release for BOOST!', 99, '#8ce8ff');
    game.banner.until = 999;
    snapCameraToPlayer();
  } else if (shot === 'item') {
    // Final lap: chili boost lit, item boxes ahead, a rocket already away.
    game.raceTime = 52.6;
    player.bestLap = 17.9;
    poseKart(tomas, 0.628, -0.35, 520, 3);
    poseKart(player, 0.61, 0.18, 760, 3);
    poseKart(mira, 0.593, 0.55, 505, 3);
    poseKart(pip, 0.577, -0.5, 492, 3);
    poseKart(sana, 0.562, 0.05, 478, 3);
    poseKart(bram, 0.548, -0.3, 466, 3);
    poseKart(yuki, 0.535, 0.42, 452, 3);
    poseKart(otto, 0.522, -0.08, 438, 3);
    player.boostTime = 1.2;
    player.boostTier = 2;
    player.item = 'bubble';
    mira.shieldTime = 7;
    game.world.rockets.push({
      x: player.x + Math.cos(player.angle) * 190,
      y: player.y + Math.sin(player.angle) * 190,
      vx: 0, vy: 0, angle: player.angle, target: tomas, owner: player, life: 5,
    });
    const slickAt = roadPoint(game.track, 0.565, -0.2);
    game.world.slicks.push({ x: slickAt.x, y: slickAt.y, r: 30, age: 3, owner: mira });
    burst(game.world, player.x, player.y, '#ffb05c', 16, 240);
    floater(game.world, player.x, player.y - 64, 'Turbo Chili!', '#ff5a3c');
    showBanner('FINAL LAP!', 'Rocket away — chase Tomas down', 99, '#ff7a6b');
    game.banner.until = 999;
    snapCameraToPlayer();
    game.cam.x += Math.cos(player.angle) * 130;
    game.cam.y += Math.sin(player.angle) * 130;
  } else if (shot === 'finish') {
    // Across the line first: confetti, results table, cup headline.
    game.state = 'results';
    game.raceTime = 54.8;
    player.bestLap = 17.9;
    const order = [player, mira, tomas, pip, sana, bram, yuki, otto];
    const times = [54.8, 55.6, 56.4, 57.3, 58.2, 59.1, 60.3, 61.9];
    order.forEach((kart, i) => {
      poseKart(kart, 0.012 - i * 0.007, i % 2 ? 0.4 : -0.4, 430 - i * 18, 4);
      kart.finished = true;
      kart.finishTime = times[i];
      kart.lap = TOTAL_LAPS + 1;
    });
    player.boostTime = 0.8;
    player.boostTier = 2;
    confetti();
    snapCameraToPlayer();
  } else {
    game.shotMode = false;
    game.state = 'title';
    return;
  }
  updateStandings();
  draw();
}

// Boot: a screenshot scene if asked, otherwise the title screen.
loadCircuit(0);
setupShotScene(new URLSearchParams(location.search).get('shot'));
requestAnimationFrame(frame);
