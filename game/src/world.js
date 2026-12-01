// The desert: a seeded tile map of sand, dunes, salt flats, rock outcrops and three oases, plus the
// resource nodes you gather from and the burrows the Hollow climb out of at night. Generated once per
// seed, so a screenshot seed is reproducible.

import { TILE, WORLD } from './config.js';
import { makeRng, fbm2, cellHash, clamp } from './rng.js';

export const T = { SAND: 0, DUNE: 1, SALT: 2, ROCK: 3, OASIS: 4, BONE: 5 };

export const BLOCKING = new Set([T.ROCK, T.OASIS]);

export const RESOURCE_KINDS = {
  brush: { item: 'wood', amount: 4, radius: 15, label: 'DRY BRUSH' },
  cactus: { item: 'fiber', amount: 3, radius: 14, label: 'CACTUS' },
  figbush: { item: 'fig', amount: 2, radius: 13, label: 'FIG CACTUS' },
  rock: { item: 'stone', amount: 4, radius: 16, label: 'STONE' },
  emberrock: { item: 'ember', amount: 2, radius: 15, label: 'EMBER SEAM' },
  oasis: { item: 'water', amount: Infinity, radius: 40, label: 'OASIS' },
};

export function generateWorld(seed) {
  const rng = makeRng(seed);
  const { cols, rows } = WORLD;
  const tiles = new Uint8Array(cols * rows);
  const decor = new Uint8Array(cols * rows);

  // Dunes: broad noise bands. Salt: a second, sharper noise. Rock: clustered seeds.
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const n = fbm2(cx * 0.11, cy * 0.11, seed);
      const saltN = fbm2(cx * 0.19 + 40, cy * 0.19 - 22, seed + 313);
      let tile = T.SAND;
      if (n > 0.63) tile = T.DUNE;
      if (saltN > 0.72 && n < 0.6) tile = T.SALT;
      if (cellHash(cx, cy, seed + 77) > 0.982) tile = T.BONE;
      tiles[cy * cols + cx] = tile;
      decor[cy * cols + cx] = Math.floor(cellHash(cx, cy, seed + 5) * 255);
    }
  }

  // Three oases, spread around the middle of the map, never on the player's clearing.
  const spawn = { x: (cols / 2 + 5.5) * TILE, y: (rows / 2 - 2.5) * TILE };
  const oases = [];
  const wanted = [
    { x: cols / 2 - 17, y: rows / 2 + 6 },
    { x: cols / 2 + 19, y: rows / 2 + 11 },
    { x: cols / 2 - 4, y: rows / 2 - 15 },
  ];
  for (const w of wanted) {
    const cx = clamp(Math.round(w.x + rng.range(-3, 3)), 4, cols - 5);
    const cy = clamp(Math.round(w.y + rng.range(-3, 3)), 4, rows - 5);
    const rad = rng.range(2.4, 3.6);
    for (let y = Math.floor(cy - rad - 2); y <= cy + rad + 2; y++) {
      for (let x = Math.floor(cx - rad - 2); x <= cx + rad + 2; x++) {
        if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
        const d = Math.hypot(x - cx, y - cy);
        if (d <= rad) tiles[y * cols + x] = T.OASIS;
        else if (d <= rad + 1.35 && tiles[y * cols + x] !== T.OASIS) tiles[y * cols + x] = T.SAND;
      }
    }
    oases.push({ cx, cy, rad });
  }

  // Rock outcrops in loose clusters, leaving the spawn clearing open.
  for (let i = 0; i < 46; i++) {
    const cx = rng.int(2, cols - 3);
    const cy = rng.int(2, rows - 3);
    if (Math.hypot((cx + 0.5) * TILE - spawn.x, (cy + 0.5) * TILE - spawn.y) < 210) continue;
    const count = rng.int(2, 7);
    for (let k = 0; k < count; k++) {
      const x = clamp(cx + rng.int(-2, 2), 0, cols - 1);
      const y = clamp(cy + rng.int(-2, 2), 0, rows - 1);
      if (tiles[y * cols + x] !== T.OASIS) tiles[y * cols + x] = T.ROCK;
    }
  }
  // A clean clearing for the first camp.
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (Math.hypot((x + 0.5) * TILE - spawn.x, (y + 0.5) * TILE - spawn.y) < 96) {
        if (tiles[y * cols + x] === T.ROCK) tiles[y * cols + x] = T.SAND;
      }
    }
  }

  const resources = [];
  const taken = new Set();
  const farFromSpawn = (x, y, d) => Math.hypot(x - spawn.x, y - spawn.y) > d;
  const tryPlace = (kind, wantedCount, minSpawnDist, tileOk) => {
    let placed = 0;
    let guard = 0;
    while (placed < wantedCount && guard++ < wantedCount * 90) {
      const cx = rng.int(1, cols - 2);
      const cy = rng.int(1, rows - 2);
      const key = cy * cols + cx;
      if (taken.has(key)) continue;
      const tile = tiles[key];
      if (!tileOk(tile)) continue;
      const x = (cx + 0.5) * TILE + rng.range(-8, 8);
      const y = (cy + 0.5) * TILE + rng.range(-8, 8);
      if (!farFromSpawn(x, y, minSpawnDist)) continue;
      const def = RESOURCE_KINDS[kind];
      resources.push({
        id: `${kind}:${placed}:${cx},${cy}`,
        kind,
        item: def.item,
        x,
        y,
        amount: def.amount,
        max: def.amount,
        radius: def.radius,
        phase: rng.range(0, Math.PI * 2),
        scale: rng.range(0.85, 1.2),
      });
      taken.add(key);
      placed++;
    }
  };
  tryPlace('brush', 62, 110, (t) => t === T.SAND || t === T.DUNE);
  tryPlace('cactus', 34, 120, (t) => t === T.SAND || t === T.DUNE);
  tryPlace('figbush', 18, 150, (t) => t === T.SAND || t === T.DUNE);
  tryPlace('rock', 30, 130, (t) => t === T.SAND || t === T.SALT || t === T.ROCK);
  tryPlace('emberrock', 14, 170, (t) => t === T.SAND || t === T.ROCK || t === T.BONE);

  // A few water holes to drink from, one per oasis, plus dew on the salt flats.
  oases.forEach((o, i) => {
    const angle = (i / oases.length) * Math.PI * 2 + 0.7;
    const wcx = Math.round(o.cx + Math.cos(angle) * (o.rad + 0.7));
    const wcy = Math.round(o.cy + Math.sin(angle) * (o.rad + 0.7));
    resources.push({
      id: `oasis:${i}`,
      kind: 'oasis',
      item: 'water',
      x: (wcx + 0.5) * TILE,
      y: (wcy + 0.5) * TILE,
      amount: Infinity,
      max: Infinity,
      radius: RESOURCE_KINDS.oasis.radius,
      phase: i * 1.7,
      scale: 1,
    });
  });

  // Hollow burrows: they are only mounds by day.
  const burrows = [];
  const placeBurrow = (x, y) => burrows.push({ x, y, phase: rng.range(0, 6.28), r: rng.range(13, 19), wake: 0 });
  for (let i = 0; i < 26; i++) {
    const cx = rng.int(2, cols - 3);
    const cy = rng.int(2, rows - 3);
    if (tiles[cy * cols + cx] === T.OASIS) continue;
    const x = (cx + 0.5) * TILE;
    const y = (cy + 0.5) * TILE;
    if (Math.hypot(x - spawn.x, y - spawn.y) < 130) continue;
    placeBurrow(x, y);
  }

  return {
    seed,
    cols,
    rows,
    tiles,
    decor,
    resources,
    burrows,
    oases,
    spawn,
    width: cols * TILE,
    height: rows * TILE,
  };
}

export function tileAt(world, x, y) {
  const cx = Math.floor(x / TILE);
  const cy = Math.floor(y / TILE);
  if (cx < 0 || cy < 0 || cx >= world.cols || cy >= world.rows) return T.ROCK;
  return world.tiles[cy * world.cols + cx];
}

export function isBlocked(world, x, y) {
  return BLOCKING.has(tileAt(world, x, y));
}

export function isSandLike(world, x, y) {
  const t = tileAt(world, x, y);
  return t === T.SAND || t === T.DUNE || t === T.SALT || t === T.BONE;
}

/** The nearest gatherable node within reach of a point, or null. */
export function nearestResource(world, x, y, reach, kindFilter) {
  let best = null;
  let bestD = reach;
  for (const node of world.resources) {
    if (node.amount <= 0) continue;
    if (kindFilter && !kindFilter(node)) continue;
    const d = Math.hypot(node.x - x, node.y - y) - node.radius * 0.5;
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  return best;
}

/** Whether a walkable circle at (x, y) of `r` overlaps blocking terrain. */
export function terrainBlocks(world, x, y, r) {
  const steps = 4;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    if (isBlocked(world, x + Math.cos(a) * r, y + Math.sin(a) * r)) return true;
  }
  return isBlocked(world, x, y);
}
