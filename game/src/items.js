// items.js — item boxes, boost pads, and the five things a box can hold.
//
// The Ember Coast item table is position-aware, the way a good kart game
// should be: leaders draw defence, backmarkers draw comebacks.
//   chili  — a burst of boost flame
//   bubble — a shield that eats one hit
//   slick  — an ink puddle dropped behind you; drive over it, spin once
//   rocket — a homing firework that chases the kart ahead and spins it
//   comet  — brief invincibility, top speed, and a shove for anyone close

export const ITEM_INFO = {
  chili:  { label: 'Turbo Chili', icon: '🌶', color: '#ff5a3c' },
  bubble: { label: 'Bubble Shield', icon: '🫧', color: '#6fd3ff' },
  slick:  { label: 'Ink Slick', icon: '🖤', color: '#3a3f5c' },
  rocket: { label: 'Homing Rocket', icon: '🚀', color: '#ffb05c' },
  comet:  { label: 'Comet Star', icon: '☄', color: '#ffe45c' },
};

/** Roll an item for a kart at `rank` of `field` (0 = leading). */
export function rollItem(rank, field) {
  const back = field <= 1 ? 0 : rank / (field - 1);      // 0 front, 1 last
  const table = [
    ['chili', 30],
    ['bubble', 26 - back * 16],
    ['slick', 22 - back * 14],
    ['rocket', 8 + back * 26],
    ['comet', back > 0.55 ? (back - 0.5) * 36 : 0],
  ];
  let total = 0;
  for (const [, w] of table) total += Math.max(0, w);
  let pick = Math.random() * total;
  for (const [name, w] of table) {
    pick -= Math.max(0, w);
    if (pick <= 0) return name;
  }
  return 'chili';
}

export function makeWorldItems() {
  return { rockets: [], slicks: [], particles: [], floaters: [] };
}

/** Fire the held item. Returns an event for sound/messages, or null. */
export function useItem(world, kart, karts) {
  const item = kart.item;
  if (!item || kart.itemRoulette > 0) return null;
  kart.item = null;
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  switch (item) {
    case 'chili':
      kart.boostTime = Math.max(kart.boostTime, 1.5);
      kart.boostTier = 2;
      burst(world, kart.x - fx * 26, kart.y - fy * 26, '#ff7a3c', 22, 260);
      break;
    case 'bubble':
      kart.shieldTime = 9;
      burst(world, kart.x, kart.y, '#6fd3ff', 14, 130);
      break;
    case 'slick':
      world.slicks.push({ x: kart.x - fx * 44, y: kart.y - fy * 44, r: 30, age: 0, owner: kart });
      break;
    case 'rocket': {
      // Target: the nearest kart ahead in race order.
      const ahead = karts
        .filter((k) => k !== kart && !k.finished && k.raceDist > kart.raceDist)
        .sort((a, b) => a.raceDist - b.raceDist)[0];
      world.rockets.push({
        x: kart.x + fx * 34, y: kart.y + fy * 34,
        vx: fx * 620, vy: fy * 620, angle: kart.angle,
        target: ahead || null, owner: kart, life: 6,
      });
      break;
    }
    case 'comet':
      kart.cometTime = 6.5;
      kart.boostTime = Math.max(kart.boostTime, 6.5);
      kart.boostTier = 2;
      burst(world, kart.x, kart.y, '#ffe45c', 30, 320);
      break;
  }
  return { type: 'item-use', kart, item };
}

/** A hit lands unless a bubble or comet absorbs it. Spins exactly once. */
export function applyHit(world, kart, by, events) {
  if (kart.spinTime > 0 || kart.finished) return;
  if (kart.cometTime > 0) return;
  if (kart.shieldTime > 0) {
    kart.shieldTime = 0;
    burst(world, kart.x, kart.y, '#6fd3ff', 20, 240);
    events.push({ type: 'shield-pop', kart, by });
    return;
  }
  kart.spinTime = 1.2;
  kart.boostTime = 0;
  burst(world, kart.x, kart.y, '#ffffff', 18, 220);
  events.push({ type: 'spin', kart, by });
}

export function burst(world, x, y, color, count, power) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = power * (0.3 + Math.random() * 0.7);
    world.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: 0.45 + Math.random() * 0.5, maxLife: 0.95,
      r: 3 + Math.random() * 6, color,
    });
  }
}

export function floater(world, x, y, text, color = '#ffffff') {
  world.floaters.push({ x, y, text, color, life: 1.5 });
}

/**
 * Advance boxes, pads, rockets, slicks and particles; test them against
 * every kart. `ranks` maps kart -> current rank for the item table.
 */
export function stepItems(track, world, karts, ranks, dt, events) {
  for (const box of track.boxes) {
    if (!box.alive) {
      box.timer -= dt;
      if (box.timer <= 0) box.alive = true;
      continue;
    }
    for (const kart of karts) {
      if (kart.item || kart.itemRoulette > 0 || kart.finished) continue;
      if (Math.hypot(kart.x - box.x, kart.y - box.y) < 46) {
        box.alive = false;
        box.timer = 5;
        kart.itemRoulette = 0.85;                 // the slot-machine moment
        kart.pendingItem = rollItem(ranks.get(kart) ?? 4, karts.length);
        burst(world, box.x, box.y, '#ffd166', 12, 170);
        events.push({ type: 'pickup', kart });
        break;
      }
    }
  }

  for (const kart of karts) {
    if (kart.itemRoulette > 0) {
      kart.itemRoulette -= dt;
      if (kart.itemRoulette <= 0) {
        kart.item = kart.pendingItem;
        kart.pendingItem = null;
        events.push({ type: 'item-ready', kart, item: kart.item });
      }
    }
  }

  for (const pad of track.pads) {
    for (const kart of karts) {
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 58 && kart.boostTime < 0.5) {
        kart.boostTime = 1.05;
        kart.boostTier = Math.max(kart.boostTier, 1);
        events.push({ type: 'pad-boost', kart });
      }
    }
  }

  for (const rocket of world.rockets) {
    rocket.life -= dt;
    const t = rocket.target;
    if (t && t.spinTime <= 0) {
      const want = Math.atan2(t.y - rocket.y, t.x - rocket.x);
      let diff = want - rocket.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rocket.angle += Math.max(-3.4 * dt, Math.min(3.4 * dt, diff));
    }
    const speed = 780;
    rocket.vx = Math.cos(rocket.angle) * speed;
    rocket.vy = Math.sin(rocket.angle) * speed;
    rocket.x += rocket.vx * dt;
    rocket.y += rocket.vy * dt;
    world.particles.push({
      x: rocket.x, y: rocket.y, vx: -rocket.vx * 0.12, vy: -rocket.vy * 0.12,
      life: 0.4, maxLife: 0.4, r: 7, color: '#ffb05c',
    });
    for (const kart of karts) {
      if (kart === rocket.owner || kart.finished) continue;
      if (Math.hypot(kart.x - rocket.x, kart.y - rocket.y) < 40) {
        rocket.life = 0;
        burst(world, rocket.x, rocket.y, '#ff8a3c', 26, 330);
        applyHit(world, kart, rocket.owner, events);
        events.push({ type: 'rocket-hit', kart, by: rocket.owner });
        break;
      }
    }
  }
  world.rockets = world.rockets.filter((r) => r.life > 0);

  for (const slick of world.slicks) {
    slick.age += dt;
    for (const kart of karts) {
      if (slick.age < 0.8 && kart === slick.owner) continue;
      if (Math.hypot(kart.x - slick.x, kart.y - slick.y) < slick.r + 14) {
        slick.age = 999;
        applyHit(world, kart, slick.owner, events);
        events.push({ type: 'slick-hit', kart, by: slick.owner });
        break;
      }
    }
  }
  world.slicks = world.slicks.filter((s) => s.age < 26);

  for (const p of world.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.pow(0.08, dt);
    p.vy *= Math.pow(0.08, dt);
  }
  world.particles = world.particles.filter((p) => p.life > 0);

  for (const f of world.floaters) {
    f.life -= dt;
    f.y -= 46 * dt;
  }
  world.floaters = world.floaters.filter((f) => f.life > 0);
}
