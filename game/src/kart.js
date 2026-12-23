// kart.js — kart physics and the seven rival drivers.
//
// A kart is a point with a heading and a velocity vector. Steering rotates
// the heading; grip bleeds off the sideways part of the velocity so the
// kart mostly travels where it points. Holding drift loosens that grip,
// sharpens the turn and charges a boost — release to fire it. The AI
// drivers aim at a point up the road, brake for the bend they can see
// coming, and pick their own lane, so the pack strings out and bunches up
// like a real club race.

import { nearestSample, onShortcut, SAMPLES } from './track.js';

export const RACERS = [
  { name: 'YOU',   color: '#ffcf3f', trim: '#e4572e', skill: 1.0 },
  { name: 'Mira',  color: '#ef476f', trim: '#8e2a4a', skill: 0.985 },
  { name: 'Tomas', color: '#118ab2', trim: '#0a5a75', skill: 0.975 },
  { name: 'Pip',   color: '#06d6a0', trim: '#04805f', skill: 0.965 },
  { name: 'Sana',  color: '#9b5de5', trim: '#5f3791', skill: 0.955 },
  { name: 'Bram',  color: '#f15bb5', trim: '#9c3574', skill: 0.945 },
  { name: 'Yuki',  color: '#00bbf9', trim: '#0077a3', skill: 0.935 },
  { name: 'Otto',  color: '#ff8c42', trim: '#9c4a12', skill: 0.92 },
];

const TOP_SPEED = 560;        // world units per second on asphalt
const BOOST_SPEED = 800;
const ACCEL = 430;
const REVERSE_SPEED = 150;

export function makeKart(racer, isPlayer) {
  return {
    racer, isPlayer,
    x: 0, y: 0, vx: 0, vy: 0, angle: 0,
    sampleIdx: 0, side: 0, offRoad: false, onGravel: false,
    lap: 1, progress: 0, raceDist: 0, finished: false, finishTime: 0,
    lapStart: 0, lastLap: 0, bestLap: 0, passedHalf: false,
    drifting: false, driftDir: 0, driftCharge: 0, driftTime: 0,
    boostTime: 0, boostTier: 0, spinTime: 0, shieldTime: 0, cometTime: 0,
    item: null, itemRoulette: 0, itemTimer: 0,
    lane: 0, laneTarget: 0, laneTimer: 0, aiItemDelay: 0,
    wobble: Math.random() * Math.PI * 2,
    skid: [],               // recent tyre marks, drawn by render.js
  };
}

/** Place the field on the starting grid, two abreast behind the line. */
export function placeOnGrid(track, karts) {
  karts.forEach((kart, i) => {
    const row = Math.floor(i / 2);
    const lane = i % 2 === 0 ? -0.42 : 0.42;
    const back = 4 + row * 13;                       // samples behind the line
    const idx = ((SAMPLES - back) % SAMPLES + SAMPLES) % SAMPLES;
    const s = track.samples[idx];
    kart.x = s.x + s.nx * lane * track.half;
    kart.y = s.y + s.ny * lane * track.half;
    kart.angle = s.angle;
    kart.vx = kart.vy = 0;
    kart.sampleIdx = idx;
    kart.lap = 1; kart.progress = idx / SAMPLES; kart.raceDist = -back;
    kart.finished = false; kart.passedHalf = false;
    kart.item = null; kart.boostTime = 0; kart.spinTime = 0;
    kart.shieldTime = 0; kart.cometTime = 0; kart.driftCharge = 0;
    kart.skid.length = 0;
  });
}

function angleWrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function speedOf(kart) {
  return Math.hypot(kart.vx, kart.vy);
}

/**
 * Advance one kart by dt seconds. `input` is {throttle, brake, steer,
 * drift} with steer in -1..1. `events` collects strings the caller turns
 * into sound and messages ('drift-boost', 'offroad', ...).
 */
export function stepKart(track, kart, input, dt, events) {
  const near = nearestSample(track, kart.x, kart.y, kart.sampleIdx, 110);
  kart.sampleIdx = near.idx;
  kart.side = near.side;
  kart.onGravel = onShortcut(track, kart.x, kart.y);
  kart.offRoad = Math.abs(near.side) > track.half && !kart.onGravel;

  // --- lap and progress bookkeeping -------------------------------------
  const frac = near.idx / SAMPLES;
  if (frac > 0.4 && frac < 0.6) kart.passedHalf = true;
  if (kart.passedHalf && frac < 0.08 && kart.progress > 0.85) {
    kart.passedHalf = false;
    kart.lap += 1;
    events.push({ type: 'lap', kart });
  }
  kart.progress = frac;
  kart.raceDist = (kart.lap - 1) * SAMPLES + near.idx;

  // --- timers ------------------------------------------------------------
  kart.boostTime = Math.max(0, kart.boostTime - dt);
  kart.shieldTime = Math.max(0, kart.shieldTime - dt);
  kart.cometTime = Math.max(0, kart.cometTime - dt);
  if (kart.spinTime > 0) {
    kart.spinTime -= dt;
    kart.angle += dt * 11;                          // one full, readable spin
    kart.vx *= Math.pow(0.12, dt);
    kart.vy *= Math.pow(0.12, dt);
    kart.x += kart.vx * dt;
    kart.y += kart.vy * dt;
    return;
  }

  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  let fwd = kart.vx * fx + kart.vy * fy;
  let lat = kart.vx * -fy + kart.vy * fx;
  const speed = Math.abs(fwd);

  // --- drifting ----------------------------------------------------------
  const wantDrift = input.drift && speed > 230 && Math.abs(input.steer) > 0.15;
  if (wantDrift && !kart.drifting) {
    kart.drifting = true;
    kart.driftDir = Math.sign(input.steer);
    kart.driftTime = 0;
  }
  if (kart.drifting) {
    if (!input.drift || speed < 150) {
      if (kart.driftCharge >= 0.45) {
        kart.boostTime = Math.max(kart.boostTime, 0.55 + kart.driftCharge * 0.9);
        kart.boostTier = kart.driftCharge >= 1 ? 2 : 1;
        events.push({ type: 'drift-boost', kart, tier: kart.boostTier });
      }
      kart.drifting = false;
      kart.driftCharge = 0;
    } else {
      kart.driftTime += dt;
      kart.driftCharge = Math.min(1.25, kart.driftCharge + dt * 0.85);
    }
  }

  // --- steering ----------------------------------------------------------
  const steerAuthority = Math.min(1, speed / 190) * (fwd < 0 ? -1 : 1);
  const turnRate = kart.drifting ? 3.1 : 2.25;
  kart.angle += input.steer * turnRate * steerAuthority * dt;
  if (kart.drifting) kart.angle += kart.driftDir * 0.55 * dt;

  // --- throttle, brake, surfaces ----------------------------------------
  const boosting = kart.boostTime > 0 || kart.cometTime > 0;
  let top = boosting ? BOOST_SPEED : TOP_SPEED;
  if (kart.offRoad && !boosting) top = 235;
  if (kart.onGravel && !boosting) top = 330;
  if (input.throttle) fwd += ACCEL * (boosting ? 1.5 : 1) * dt;
  if (input.brake) fwd -= (fwd > 30 ? 620 : 300) * dt;
  fwd = Math.max(-REVERSE_SPEED, Math.min(top, fwd));
  if (!input.throttle && !input.brake) fwd *= Math.pow(0.45, dt);
  if (kart.offRoad) fwd *= Math.pow(0.55, dt);

  // Grip: sideways velocity decays fast on asphalt, slowly in a drift.
  const grip = kart.drifting ? 2.1 : kart.offRoad ? 4.5 : 9.5;
  lat *= Math.exp(-grip * dt);
  if (kart.drifting) lat += kart.driftDir * speed * 0.9 * dt;

  const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
  kart.vx = nfx * fwd + -nfy * lat;
  kart.vy = nfy * fwd + nfx * lat;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;

  // Soft barrier well beyond the kerb so nobody gets lost in the scenery.
  if (Math.abs(near.side) > track.half + 190) {
    const s = near.sample;
    const push = Math.sign(near.side) * (track.half + 190);
    kart.x = s.x + s.nx * push + s.tx * ((kart.x - s.x) * s.tx + (kart.y - s.y) * s.ty);
    kart.y = s.y + s.ny * push + s.ty * ((kart.x - s.x) * s.tx + (kart.y - s.y) * s.ty);
    fwd *= 0.6;
    events.push({ type: 'barrier', kart });
  }

  // Tyre marks while drifting or sliding hard.
  if ((kart.drifting && speed > 200) || Math.abs(lat) > 190) {
    kart.skid.push({ x: kart.x, y: kart.y, angle: kart.angle, life: 2.6 });
    if (kart.skid.length > 90) kart.skid.shift();
  }
  for (const mark of kart.skid) mark.life -= dt;
  kart.skid = kart.skid.filter((m) => m.life > 0);
}

/** Kart-to-kart bumps: circle push-apart, comet karts shove harder. */
export function collideKarts(karts, events) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 46) {
        const push = (46 - d) / 2;
        const ux = dx / d, uy = dy / d;
        const aHard = a.cometTime > 0 ? 2.2 : 1;
        const bHard = b.cometTime > 0 ? 2.2 : 1;
        a.x -= ux * push * bHard; a.y -= uy * push * bHard;
        b.x += ux * push * aHard; b.y += uy * push * aHard;
        if (a.cometTime > 0 && b.spinTime <= 0 && b.shieldTime <= 0) {
          b.spinTime = 1.15; events.push({ type: 'spin', kart: b, by: a });
        }
        if (b.cometTime > 0 && a.spinTime <= 0 && a.shieldTime <= 0) {
          a.spinTime = 1.15; events.push({ type: 'spin', kart: a, by: b });
        }
      }
    }
  }
}

/**
 * One AI driver's hands for this frame. `rank` (0 = leading) drives the
 * gentle rubber-banding that keeps the pack honest but beatable.
 */
export function aiInput(track, kart, rank, dt, raceTime) {
  kart.laneTimer -= dt;
  if (kart.laneTimer <= 0) {
    kart.laneTimer = 2.5 + Math.random() * 3.5;
    kart.laneTarget = (Math.random() * 2 - 1) * 0.55;
  }
  kart.lane += (kart.laneTarget - kart.lane) * Math.min(1, dt * 0.8);

  const speed = speedOf(kart);
  const lookAhead = Math.round(26 + speed * 0.055);
  const idx = (kart.sampleIdx + lookAhead) % SAMPLES;
  const s = track.samples[idx];
  const tx = s.x + s.nx * kart.lane * track.half;
  const ty = s.y + s.ny * kart.lane * track.half;
  const want = Math.atan2(ty - kart.y, tx - kart.x);
  const diff = angleWrap(want - kart.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.6));

  // Brake for the sharpest bend in the next stretch of road.
  let bend = 0;
  for (let k = 10; k < 95; k += 8) {
    bend = Math.max(bend, Math.abs(track.samples[(kart.sampleIdx + k) % SAMPLES].curve));
  }
  const catchUp = 1 + Math.max(0, rank - 2) * 0.008;      // backmarkers hurry
  const cruise = TOP_SPEED * kart.racer.skill * catchUp;
  const cornerSpeed = Math.max(250, cruise - bend * 620);
  const throttle = speed < cornerSpeed + 40;
  const brake = speed > cornerSpeed + 130 && Math.abs(diff) > 0.35;
  const drift = Math.abs(diff) > 0.62 && speed > 330 && raceTime > 2;
  return { throttle, brake, steer, drift };
}
