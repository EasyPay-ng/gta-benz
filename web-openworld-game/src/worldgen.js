// NOVA HIGH — pure city generation.
// Produces a deterministic street grid, blocks, buildings, walkable rooftops,
// alley "cover" spots for quick changes, park trees, lamps and street points.
// The renderer turns this data into Three.js geometry; the simulation uses the
// same data for collision, navigation and map drawing.

import { WORLD, ROAD_LINES, LANDMARKS, DISTRICTS, PLACES } from './data.js';
import { mulberry32, randRange, randInt, pick, chance, clamp } from './util.js';

export const BLOCK_CENTERS = [-180, -108, -36, 36, 108, 180];
const CELLS = [[-12.5, -12.5], [12.5, -12.5], [-12.5, 12.5], [12.5, 12.5]];

export function blockCenter(bx, bz) {
  return { x: BLOCK_CENTERS[bx], z: BLOCK_CENTERS[bz] };
}

export function districtFor(bx, bz) {
  if ((bx === 2 || bx === 3) && (bz === 2 || bz === 3)) return 'downtown';
  if (bx <= 2 && bz <= 1) return 'residential';
  if (bx === 5 || bz === 5) return 'industrial';
  if ((bx + bz) % 4 === 1) return 'residential';
  return 'commercial';
}

const landmarkAt = (bx, bz) => LANDMARKS.find((l) => l.bx === bx && l.bz === bz) || null;

/** Name of the place/district containing a point — used by the HUD. */
export function zoneName(city, x, z) {
  for (const b of city.buildings) {
    if (b.label && x >= b.minX - 6 && x <= b.maxX + 6 && z >= b.minZ - 6 && z <= b.maxZ + 6) return b.label;
  }
  for (const b of city.blocks) {
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) return DISTRICTS[b.district].name;
  }
  return 'Meridian City';
}

const B = {
  box(id, x, z, w, d, h, district, color, roof, extra = {}) {
    return {
      id, x, z, w, d, h, district, color, roof,
      minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      minY: 0, maxY: h, solid: true, roofWalk: true, ...extra,
    };
  },
};

function addLamp(lamps, x, z, dir) {
  lamps.push({ x, z, dir });
}

function addTree(trees, x, z, rng, scale = 1) {
  trees.push({ x, z, s: randRange(rng, 0.8, 1.35) * scale });
}

export function generateCity(seed = 20251230) {
  const rng = mulberry32(seed);
  const city = {
    seed,
    half: WORLD.half,
    roadWidth: WORLD.roadWidth,
    roads: { xs: ROAD_LINES.slice(), zs: ROAD_LINES.slice(), width: WORLD.roadWidth },
    blocks: [],
    buildings: [],
    covers: [],
    streetPoints: [],
    parking: [],
    lamps: [],
    trees: [],
    npcRoutes: [],
    landmarks: {},
    interiors: {},
    towerTop: 0,
  };

  // --- blocks ---------------------------------------------------------------
  for (let bz = 0; bz < 6; bz++) {
    for (let bx = 0; bx < 6; bx++) {
      const c = blockCenter(bx, bz);
      const landmark = landmarkAt(bx, bz);
      const district = landmark && landmark.kind === 'park' ? 'park'
        : landmark && landmark.kind === 'industrial' ? 'industrial'
          : districtFor(bx, bz);
      const block = {
        bx, bz, x: c.x, z: c.z, district,
        minX: c.x - WORLD.blockHalf, maxX: c.x + WORLD.blockHalf,
        minZ: c.z - WORLD.blockHalf, maxZ: c.z + WORLD.blockHalf,
        landmark: landmark ? landmark.id : null,
      };
      city.blocks.push(block);
      if (district !== 'park') buildBlock(city, block, landmark, rng);
      else buildPark(city, block, rng);
    }
  }

  // --- school / home / tower interior anchors ------------------------------
  designSchool(city, rng);
  designHome(city, rng);
  designTower(city);
  designHideout(city);

  // --- street furniture ----------------------------------------------------
  for (const roadX of city.roads.xs) {
    for (let z = -city.half + 24; z < city.half; z += 48) {
      if (city.roads.zs.some((rz) => Math.abs(rz - z) < 16)) continue;
      addLamp(city.lamps, roadX - city.roads.width / 2 - 1.6, z, 1);
      addLamp(city.lamps, roadX + city.roads.width / 2 + 1.6, z + 24, -1);
    }
  }
  for (const roadZ of city.roads.zs) {
    for (let x = -city.half + 24; x < city.half; x += 48) {
      if (city.roads.xs.some((rx) => Math.abs(rx - x) < 16)) continue;
      addLamp(city.lamps, x, roadZ - city.roads.width / 2 - 1.6, 1);
    }
  }

  // parking bays beside the home, school, mall and downtown
  const bay = (x, z, angle) => city.parking.push({ x, z, angle });
  bay(-36, -190, Math.PI / 2);
  bay(-28, -190, Math.PI / 2);
  bay(-186, -214, 0);
  bay(-180, -214, 0);
  bay(108, -134, Math.PI / 2);
  bay(36, 12, 0);
  bay(108, 84, 0);
  bay(-140, -108, Math.PI / 2);

  // --- populated street points for alerts ---------------------------------
  for (const block of city.blocks) {
    if (block.district === 'park') continue;
    const inset = 24;
    const pts = [
      { x: block.x - inset, z: block.z - inset },
      { x: block.x + inset, z: block.z - inset },
      { x: block.x - inset, z: block.z + inset },
      { x: block.x + inset, z: block.z + inset },
    ];
    for (const p of pts) city.streetPoints.push({ x: p.x, z: p.z, bx: block.bx, bz: block.bz, district: block.district });
  }

  // --- civilian walking routes (block pavements) ---------------------------
  for (const block of city.blocks) {
    if (block.district === 'park') continue;
    const r = 26.5;
    city.npcRoutes.push({
      points: [
        { x: block.x - r, z: block.z - r },
        { x: block.x + r, z: block.z - r },
        { x: block.x + r, z: block.z + r },
        { x: block.x - r, z: block.z + r },
      ],
    });
  }

  return city;
}

function buildBlock(city, block, landmark, rng) {
  const c = { x: block.x, z: block.z };
  const district = DISTRICTS[block.district] || DISTRICTS.commercial;
  const add = (x, z, w, d, h, color, extra) =>
    city.buildings.push(B.box(
      `b-${block.bx}-${block.bz}-${city.buildings.length}`,
      x, z, w, d, h, block.district, color, district.roof, extra,
    ));

  if (landmark && landmark.kind === 'mall') {
    add(c.x, c.z - 2, 46, 38, 26, '#4a5266', { kind: 'mall', label: PLACES.mall.name, roofWalk: true });
    city.landmarks.mall = { x: c.x, z: c.z - 2, y: 0 };
    city.covers.push({ id: 'cover-mall', x: c.x + 27, z: c.z + 22, name: 'Mall service alley', kind: 'alley' });
    return;
  }
  if (landmark && landmark.kind === 'hospital') {
    add(c.x, c.z - 2, 42, 30, 30, '#d9e4ee', { kind: 'hospital', label: PLACES.hospital.name });
    city.landmarks.hospital = { x: c.x, z: c.z - 2, y: 0 };
    city.covers.push({ id: 'cover-hospital', x: c.x - 27, z: c.z + 22, name: 'Ambulance bay', kind: 'alley' });
    return;
  }
  if (landmark && landmark.kind === 'police') {
    add(c.x, c.z, 38, 30, 24, '#2f3c55', { kind: 'police', label: PLACES.police.name });
    city.landmarks.police = { x: c.x, z: c.z, y: 0 };
    city.covers.push({ id: 'cover-police', x: c.x + 27, z: c.z - 22, name: 'Evidence lockup', kind: 'alley' });
    return;
  }
  if (landmark && landmark.kind === 'industrial') {
    for (let i = 0; i < 3; i++) {
      add(c.x - 14 + i * 14, c.z + (i % 2 ? 6 : -8), 13, 30, randRange(rng, 8, 15), pick(rng, ['#55624f', '#4c5a58', '#66705d']), { kind: 'warehouse' });
    }
    city.landmarks.industrial = { x: c.x, z: c.z, y: 0 };
    city.covers.push({ id: 'cover-docks', x: c.x, z: c.z + 24, name: 'Container stack', kind: 'alley' });
    return;
  }

  if (block.district === 'downtown') {
    const count = randInt(rng, 1, 2);
    if (count === 1) {
      const h = randRange(rng, 62, district.maxH);
      add(c.x, c.z, 40, 38, h, pick(rng, district.colors), { kind: 'tower' });
    } else {
      add(c.x - 11, c.z - 9, 22, 24, randRange(rng, 46, 96), pick(rng, district.colors), { kind: 'tower' });
      add(c.x + 12, c.z + 10, 24, 22, randRange(rng, 40, 78), pick(rng, district.colors), { kind: 'tower' });
    }
    city.covers.push({
      id: `cover-${block.bx}-${block.bz}`,
      x: c.x + 26.4, z: c.z - 26.4, name: 'Service alley', kind: 'alley',
    });
    return;
  }

  // generic blocks: 2–4 buildings on a 2×2 cell grid
  const count = randInt(rng, 2, 4);
  const cells = [0, 1, 2, 3].sort(() => rng() - 0.5).slice(0, count);
  for (const ci of cells) {
    const [ox, oz] = CELLS[ci];
    const w = randRange(rng, 17, 22);
    const d = randRange(rng, 15, 22);
    const h = randRange(rng, district.minH, district.maxH);
    const kind = block.district === 'residential' ? 'house' : block.district === 'industrial' ? 'warehouse' : 'shop';
    add(c.x + ox, c.z + oz, w, d, h, pick(rng, district.colors), { kind });
  }
  // an alley cover spot in the block's back corner
  city.covers.push({
    id: `cover-${block.bx}-${block.bz}`,
    x: c.x + 26.4, z: c.z + 26.4, name: 'Alleyway', kind: 'alley',
  });
  if (chance(rng, 0.35)) {
    city.covers.push({
      id: `cover2-${block.bx}-${block.bz}`,
      x: c.x - 26.4, z: c.z + 26.4, name: 'Back street', kind: 'alley',
    });
  }
}

function buildPark(city, block, rng) {
  city.buildings.push(B.box(
    `park-${block.bx}-${block.bz}`, block.x, block.z, 40, 40, 0.2,
    'park', '#3f6b3a', '#3f6b3a', { kind: 'park', solid: false, roofWalk: true, label: DISTRICTS.park.name },
  ));
  for (let i = 0; i < 14; i++) {
    addTree(city.trees, block.x + randRange(rng, -24, 24), block.z + randRange(rng, -24, 24), rng);
  }
  city.covers.push({ id: `cover-park-${block.bx}-${block.bz}`, x: block.x + 24, z: block.z + 24, name: 'Park treeline', kind: 'alley' });
}

// ---------------------------------------------------------------------------
// Landmark design
// ---------------------------------------------------------------------------
function designSchool(city, rng) {
  const c = blockCenter(0, 0); // -180, -180
  const b = B.box('school', c.x, c.z - 7, 46, 24, 10, 'residential', '#c9b79b', '#4a4038', {
    kind: 'school', label: 'Northgate High', roofWalk: true, solid: false,
    interior: { minX: c.x - 22, maxX: c.x + 22, minZ: c.z - 18, maxZ: c.z + 4, floorY: 0, ceilY: 8 },
  });
  city.buildings.push(b);
  city.landmarks.school = { x: c.x, z: c.z - 7, y: 0, door: { x: c.x, z: c.z + 4 } };
  city.interiors.school = {
    minX: c.x - 22, maxX: c.x + 22, minZ: c.z - 18, maxZ: c.z + 4,
    floorY: 0, ceilY: 8,
    door: { x: c.x, z: c.z + 4, width: 5 },
    seat: { x: c.x - 6, z: c.z - 6 },
    board: { x: c.x, z: c.z - 17 },
    spawn: { x: c.x, z: c.z + 12 },
  };
  // sports court in the yard
  city.buildings.push(B.box('school-court', c.x - 15, c.z + 17, 20, 14, 0.15, 'residential', '#b8543f', '#b8543f', {
    kind: 'court', solid: false, roofWalk: true, label: 'Sports Court',
  }));
  city.landmarks.court = { x: c.x - 15, z: c.z + 17, y: 0 };
  // gate
  city.buildings.push(B.box('school-gate', c.x, c.z + 27.5, 20, 1, 2.6, 'residential', '#4a4038', '#4a4038', {
    kind: 'gate', solid: true, label: 'Northgate Gate',
  }));
  city.landmarks.gate = { x: c.x, z: c.z + 27.5 };
  for (let i = 0; i < 4; i++) {
    addTree(city.trees, c.x + randRange(rng, -24, 24), c.z + randRange(rng, 10, 26), rng, 0.8);
  }
  city.covers.push({ id: 'cover-school', x: c.x + 25, z: c.z - 22, name: 'Behind the gym', kind: 'alley' });
  city.covers.push({ id: 'cover-restroom', x: c.x - 18, z: c.z + 2, name: 'School restroom', kind: 'restroom' });
  // sports court NPC route
  city.npcRoutes.push({
    points: [
      { x: c.x - 23, z: c.z + 12 },
      { x: c.x - 7, z: c.z + 12 },
      { x: c.x - 7, z: c.z + 22 },
      { x: c.x - 23, z: c.z + 22 },
    ],
  });
}

function designHome(city, rng) {
  const c = blockCenter(2, 0); // -36, -180
  const b = B.box('home', c.x, c.z - 7, 26, 20, 17, 'residential', '#8c6b55', '#3b2f28', {
    kind: 'home', label: 'Apartment 4B', roofWalk: true, solid: false,
    interior: { minX: c.x - 11, maxX: c.x + 11, minZ: c.z - 15, maxZ: c.z + 1, floorY: 0, ceilY: 3.4 },
  });
  city.buildings.push(b);
  city.landmarks.home = { x: c.x, z: c.z - 7, y: 0, door: { x: c.x, z: c.z + 1 } };
  city.interiors.home = {
    minX: c.x - 11, maxX: c.x + 11, minZ: c.z - 15, maxZ: c.z + 1,
    floorY: 0, ceilY: 3.4,
    door: { x: c.x, z: c.z + 1, width: 3 },
    bed: { x: c.x - 7.5, z: c.z - 11 },
    desk: { x: c.x + 7, z: c.z - 12 },
    spawn: { x: c.x, z: c.z + 6 },
  };
  city.covers.push({ id: 'cover-home', x: c.x + 15, z: c.z - 14, name: 'Apartment fire escape', kind: 'alley' });
  // neighbours
  city.buildings.push(B.box('home-n1', c.x + 21, c.z + 14, 14, 16, 12, 'residential', '#7a5c4c', '#3b2f28', { kind: 'house' }));
  city.buildings.push(B.box('home-n2', c.x - 21, c.z + 12, 14, 18, 14, 'residential', '#9c7a5d', '#3b2f28', { kind: 'house' }));
  city.buildings.push(B.box('home-n3', c.x + 20, c.z - 18, 16, 18, 10, 'residential', '#6d5346', '#3b2f28', { kind: 'house' }));
  for (let i = 0; i < 3; i++) addTree(city.trees, c.x - 24 + i * 24, c.z + 24, rng, 0.7);
}

function designTower(city) {
  const c = blockCenter(3, 3); // 36, 36
  const b = B.box('tower', c.x, c.z, 42, 42, 118, 'downtown', '#3c4a63', '#2a3242', {
    kind: 'tower', label: 'Meridian Tower', roofWalk: true,
  });
  city.buildings.push(b);
  city.landmarks.tower = { x: c.x, z: c.z, y: 118 };
  city.towerTop = 118;
  city.covers.push({ id: 'cover-tower', x: c.x + 28, z: c.z + 28, name: 'Tower service shaft', kind: 'alley' });
}

function designHideout(city) {
  const c = blockCenter(2, 1); // -36, -108
  city.buildings.push(B.box('hideout', c.x, c.z + 4, 18, 16, 8, 'commercial', '#4d4340', '#332c2a', {
    kind: 'hideout', label: 'The Nest', roofWalk: true,
  }));
  city.landmarks.hideout = { x: c.x, z: c.z + 4, y: 0, door: { x: c.x, z: c.z + 12 } };
  city.buildings.push(B.box('hideout-n1', c.x - 18, c.z - 12, 14, 14, 11, 'commercial', '#5a4a45', '#332c2a', { kind: 'shop' }));
  city.buildings.push(B.box('hideout-n2', c.x + 18, c.z - 10, 14, 18, 14, 'commercial', '#6b5750', '#332c2a', { kind: 'shop' }));
  city.covers.push({ id: 'cover-nest', x: c.x, z: c.z + 17, name: 'The Nest (safe change)', kind: 'safe' });
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------
export const isOnRoad = (x, z, width = WORLD.roadWidth) =>
  ROAD_LINES.some((r) => Math.abs(x - r) < width / 2) || ROAD_LINES.some((r) => Math.abs(z - r) < width / 2);

export function nearestCover(city, x, z) {
  let best = null;
  let bestD = Infinity;
  for (const c of city.covers) {
    const d = Math.hypot(c.x - x, c.z - z);
    if (d < bestD) { bestD = d; best = c; }
  }
  return { cover: best, distance: bestD };
}

export function buildingAt(city, x, z) {
  for (const b of city.buildings) {
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) return b;
  }
  return null;
}

export function landmarkBuilding(city, id) {
  return city.buildings.find((b) => b.id === id) || null;
}

/** Highest walkable surface directly under a point (0 = street). */
export function roofHeightAt(city, x, z) {
  let y = 0;
  for (const b of city.buildings) {
    if (b.solid === false) continue;
    if (!b.roofWalk) continue;
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && b.h > y) y = b.h;
  }
  return y;
}

/** A street point far enough from the player to feel like another part of town. */
export function pickAlertSpot(city, rng, px, pz, minDist = 55, maxDist = 300) {
  const options = city.streetPoints.filter((p) => {
    const d = Math.hypot(p.x - px, p.z - pz);
    return d >= minDist && d <= maxDist;
  });
  const pool = options.length ? options : city.streetPoints;
  const p = pool[Math.floor(rng() * pool.length) % pool.length];
  return { x: p.x, z: p.z, district: p.district };
}
