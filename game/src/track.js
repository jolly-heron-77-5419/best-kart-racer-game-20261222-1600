// track.js — the two circuits of the Ember Coast Kart Cup.
//
// A circuit is a closed loop of control points smoothed with a Catmull-Rom
// spline and baked into evenly-spaced samples. Every sample knows its
// position, heading, sideways normal and how sharply the road bends there,
// which is everything the physics, the AI drivers, the minimap and the
// painter need. Item boxes and boost pads hang off sample indices so they
// always sit squarely on the racing surface.

export const SAMPLES = 900;          // baked points around one lap
export const ROAD_HALF = 118;        // half the asphalt width, world units

// Control points are hand-placed so each circuit has a character:
// Ember Coast is a fast seaside sweep with one tight lighthouse hairpin
// (and a gravel shortcut across it); Pinewood Loop is a twisty forest
// ribbon where drifting earns its keep.
export const CIRCUITS = [
  {
    id: 'ember',
    name: 'Ember Coast',
    tagline: 'Sunset sweepers, a lighthouse hairpin, one gravel shortcut.',
    sky: ['#ffd9a0', '#ff9e7d'],
    ground: '#3e7d4e',
    groundDark: '#356b43',
    accent: '#ffb05c',
    points: [
      [0, -980], [620, -900], [1050, -560], [980, -60], [560, 180],
      [640, 620], [240, 920], [-320, 880], [-700, 520], [-560, 60],
      [-980, -220], [-900, -700], [-420, -940],
    ],
    shortcut: { from: 0.315, to: 0.405 },   // gravel chord across the hairpin
  },
  {
    id: 'pinewood',
    name: 'Pinewood Loop',
    tagline: 'Forest switchbacks. Drift early, boost out, mind the pines.',
    sky: ['#bfe8ff', '#7fc7a5'],
    ground: '#2e6b3e',
    groundDark: '#265a34',
    accent: '#8fe3b0',
    points: [
      [0, -900], [520, -820], [420, -380], [880, -180], [760, 320],
      [260, 260], [180, 760], [-300, 940], [-720, 620], [-420, 180],
      [-860, -140], [-760, -640], [-360, -860],
    ],
    shortcut: null,
  },
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Bake a circuit definition into samples with tangents, normals, curvature. */
export function buildTrack(def) {
  const pts = def.points;
  const raw = [];
  const per = Math.ceil(SAMPLES / pts.length);
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[(i - 1 + pts.length) % pts.length];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    const p3 = pts[(i + 2) % pts.length];
    for (let j = 0; j < per; j++) raw.push(catmullRom(p0, p1, p2, p3, j / per));
  }
  // Resample to exactly SAMPLES points spaced by arc length.
  const lengths = [0];
  for (let i = 1; i <= raw.length; i++) {
    const a = raw[i - 1], b = raw[i % raw.length];
    lengths.push(lengths[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = lengths[lengths.length - 1];
  const samples = [];
  let cursor = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const want = (i / SAMPLES) * total;
    while (cursor < raw.length - 1 && lengths[cursor + 1] < want) cursor++;
    const seg = lengths[cursor + 1] - lengths[cursor] || 1;
    const f = (want - lengths[cursor]) / seg;
    const a = raw[cursor % raw.length], b = raw[(cursor + 1) % raw.length];
    samples.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f });
  }
  for (let i = 0; i < SAMPLES; i++) {
    const prev = samples[(i - 1 + SAMPLES) % SAMPLES];
    const next = samples[(i + 1) % SAMPLES];
    const s = samples[i];
    const dx = next.x - prev.x, dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    s.tx = dx / len; s.ty = dy / len;          // tangent (direction of travel)
    s.nx = -s.ty; s.ny = s.tx;                 // left-hand normal
    s.angle = Math.atan2(s.ty, s.tx);
    s.dist = (i / SAMPLES) * total;
  }
  for (let i = 0; i < SAMPLES; i++) {
    const a = samples[(i - 6 + SAMPLES) % SAMPLES].angle;
    const b = samples[(i + 6) % SAMPLES].angle;
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    samples[i].curve = d;                       // signed bend over ~12 samples
  }
  const track = { def, samples, length: total, half: ROAD_HALF };
  track.boxes = placeOnRoad(track, [0.06, 0.19, 0.34, 0.47, 0.58, 0.71, 0.83, 0.90], [-0.45, 0, 0.45]);
  track.pads = placeOnRoad(track, [0.12, 0.28, 0.52, 0.66, 0.88], [0]);
  track.decor = scatterDecor(track);
  return track;
}

function placeOnRoad(track, fractions, lanes) {
  const out = [];
  for (const f of fractions) {
    const idx = Math.floor(f * SAMPLES) % SAMPLES;
    const s = track.samples[idx];
    for (const lane of lanes) {
      out.push({
        x: s.x + s.nx * lane * ROAD_HALF,
        y: s.y + s.ny * lane * ROAD_HALF,
        angle: s.angle, idx, alive: true, timer: 0,
      });
    }
  }
  return out;
}

// Deterministic pseudo-random scatter (seeded, so screenshots and every
// player's circuit match): trees, lamps and rocks kept clear of the road.
function scatterDecor(track) {
  let seed = track.def.id === 'ember' ? 1234567 : 7654321;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const items = [];
  for (let i = 0; i < 340 && items.length < 210; i++) {
    const s = track.samples[Math.floor(rnd() * SAMPLES)];
    const side = rnd() < 0.5 ? -1 : 1;
    const off = ROAD_HALF + 55 + rnd() * 620;
    const x = s.x + s.nx * side * off + (rnd() - 0.5) * 160;
    const y = s.y + s.ny * side * off + (rnd() - 0.5) * 160;
    if (nearestSample(track, x, y, 0, SAMPLES).dist < ROAD_HALF + 42) continue;
    const kind = rnd();
    items.push({
      x, y, r: 16 + rnd() * 26,
      kind: kind < 0.62 ? 'tree' : kind < 0.8 ? 'pine' : kind < 0.92 ? 'lamp' : 'rock',
      hue: rnd(),
    });
  }
  return items;
}

/**
 * Nearest baked sample to (x, y). With a hint index the search only walks a
 * window around it (karts move a few samples per frame); without one it
 * scans the whole lap. Returns the index, the signed sideways offset from
 * the centreline and the true distance.
 */
export function nearestSample(track, x, y, hint = -1, window = 90) {
  const n = SAMPLES;
  let best = 0, bestD = Infinity;
  const from = hint < 0 ? 0 : hint - window;
  const to = hint < 0 ? n : hint + window;
  for (let k = from; k < to; k++) {
    const i = ((k % n) + n) % n;
    const s = track.samples[i];
    const dx = x - s.x, dy = y - s.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  const s = track.samples[best];
  const side = (x - s.x) * s.nx + (y - s.y) * s.ny;
  return { idx: best, side, dist: Math.sqrt(bestD), sample: s };
}

/** Point at a lap fraction and lane offset (-1..1 of the half-width). */
export function roadPoint(track, fraction, lane = 0) {
  const idx = ((Math.floor(fraction * SAMPLES) % SAMPLES) + SAMPLES) % SAMPLES;
  const s = track.samples[idx];
  return { x: s.x + s.nx * lane * ROAD_HALF, y: s.y + s.ny * lane * ROAD_HALF, angle: s.angle, idx };
}

/** Is (x, y) on the gravel shortcut chord (Ember Coast only)? */
export function onShortcut(track, x, y) {
  const cut = track.def.shortcut;
  if (!cut) return false;
  const a = roadPoint(track, cut.from), b = roadPoint(track, cut.to);
  const abx = b.x - a.x, aby = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (y - a.y) * aby) / (abx * abx + aby * aby)));
  const px = a.x + abx * t, py = a.y + aby * t;
  return Math.hypot(x - px, y - py) < 52;
}
