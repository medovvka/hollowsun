// What you build and what it does back: a campfire that throws warmth and keeps the Hollow out, an
// awning that makes shade at midday, a palisade that stops them, and the beacon that ends the game.
// Every effect the survival rules read (shade, firelight, a wall in the way) is answered from here.

import { BUILDS, BUILD_IDS, DRAIN } from './config.js';
import { isSandLike, terrainBlocks } from './world.js';

export function createBuildingState() {
  return {
    structures: [],
    nextId: 1,
    placed: { campfire: 0, awning: 0, palisade: 0, beacon: 0 },
  };
}

export function structureById(game, id) {
  return game.buildings.structures.find((s) => s.id === id) ?? null;
}

/** Whether a structure of `type` may stand at (x, y): on sand, clear of the others, near enough to reach. */
export function canPlace(game, type, x, y) {
  if (!BUILD_IDS.includes(type)) return { ok: false, reason: 'unknown' };
  if (game.bench.stock[type] <= 0) return { ok: false, reason: `no ${BUILDS[type].name.toLowerCase()} made` };
  if (Math.hypot(x - game.player.x, y - game.player.y) > 150) return { ok: false, reason: 'too far away' };
  // Never wall yourself in: a solid build needs a body's width of sand between it and the boots.
  if ((type === 'palisade' || type === 'beacon') && Math.hypot(x - game.player.x, y - game.player.y) < 46) {
    return { ok: false, reason: 'step back from the spot' };
  }
  if (terrainBlocks(game.world, x, y, BUILDS[type].radius * 0.6)) return { ok: false, reason: 'not on open sand' };
  for (const other of game.buildings.structures) {
    if (Math.hypot(other.x - x, other.y - y) < (BUILDS[other.type].radius + BUILDS[type].radius) * 0.75) {
      return { ok: false, reason: 'too close to the other build' };
    }
  }
  return { ok: true };
}

export function placeBuilding(game, type, x, y) {
  const check = canPlace(game, type, x, y);
  if (!check.ok) return check;
  game.bench.stock[type] -= 1;
  const def = BUILDS[type];
  const structure = {
    id: game.buildings.nextId++,
    type,
    x,
    y,
    hp: def.hp,
    maxHp: def.hp,
    born: game.animT,
    fuel: type === 'campfire' ? 62 : 0,
    lit: type === 'campfire',
    cooled: 0,
    wobble: 0,
    phase: (game.buildings.nextId * 1.7) % 6.28,
  };
  game.buildings.structures.push(structure);
  game.buildings.placed[type] += 1;
  if (type === 'beacon') game.say('The beacon stands. Light it with E.');
  return { ok: true, structure };
}

export function updateBuildings(game, dt) {
  for (const s of game.buildings.structures) {
    if (s.type === 'campfire' && s.lit) {
      s.fuel = Math.max(0, s.fuel - BUILDS.campfire.fuelBurn * dt);
      if (s.fuel <= 0) {
        s.lit = false;
        game.say('The fire is out. Add wood before the dark comes.');
      }
    }
    if (s.type === 'awning' && s.cooled > 0) s.cooled = Math.max(0, s.cooled - dt);
    if (s.wobble > 0) s.wobble = Math.max(0, s.wobble - dt * 3);
  }
  // A ruined palisade is rubble.
  game.buildings.structures = game.buildings.structures.filter((s) => s.hp > 0);
}

export function nearestStructure(game, x, y, type, range = 64) {
  let best = null;
  let bestD = range;
  for (const s of game.buildings.structures) {
    if (type && s.type !== type) continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

export function nearestFire(game, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const s of game.buildings.structures) {
    if (s.type !== 'campfire' || !s.lit || s.fuel <= 0) continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < BUILDS.campfire.light + 20 && d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

/** Firelight at a point: true inside a burning fire's light, or the beacon once it is lit. */
export function isInFirelight(game, x, y) {
  if (nearestFire(game, x, y)) return true;
  for (const s of game.buildings.structures) {
    if (s.type === 'beacon' && s.lit && s.fuel > 0) {
      if (Math.hypot(s.x - x, s.y - y) < BUILDS.beacon.light) return true;
    }
  }
  return false;
}

/** Shade from an awning, which is the only thing that keeps the midday sun off you. */
export function isInShade(game, x, y) {
  for (const s of game.buildings.structures) {
    if (s.type !== 'awning' || s.hp <= 0) continue;
    if (Math.hypot(s.x - x, s.y - y) < BUILDS.awning.shade) return true;
  }
  return false;
}

/** Whether the shade you are in has been cooled by pouring water on it. */
export function isCooledShade(game, x, y) {
  for (const s of game.buildings.structures) {
    if (s.type !== 'awning' || s.cooled <= 0) continue;
    if (Math.hypot(s.x - x, s.y - y) < BUILDS.awning.shade) return true;
  }
  return false;
}

/** Whether a body of radius r at (x, y) is blocked by a standing palisade or a beacon's stones. */
export function structureBlocks(game, x, y, r) {
  for (const s of game.buildings.structures) {
    if (s.hp <= 0) continue;
    const solid = s.type === 'palisade' || s.type === 'beacon';
    if (!solid) continue;
    const reach = (s.type === 'palisade' ? 26 : 22) + r;
    if (Math.hypot(s.x - x, s.y - y) < reach) return s;
  }
  return null;
}

/** Feed the fire a piece of wood: the resource trade that keeps the night off you. */
export function addWoodToFire(game, fire) {
  if ((game.inventory.counts.wood ?? 0) <= 0) return { ok: false, reason: 'no wood' };
  if (fire.fuel > 88) return { ok: false, reason: 'the fire is already fed' };
  game.inventory.counts.wood -= 1;
  fire.fuel = Math.min(100, fire.fuel + DRAIN.fireFuelPerWood);
  if (!fire.lit) fire.lit = true;
  fire.wobble = 1;
  return { ok: true };
}

/** Pour a pouch of water on the awning: the trade that spends water to save water. */
export function pourWaterOnAwning(game, awning) {
  if ((game.inventory.counts.water ?? 0) <= 0) return { ok: false, reason: 'no water' };
  if (awning.cooled > 8) return { ok: false, reason: 'the cloth is already wet' };
  game.inventory.counts.water -= 1;
  awning.cooled = 45;
  awning.wobble = 1;
  return { ok: true };
}

/** Light the beacon: the game's win condition, reachable only after six wood, four stone, three ember. */
export function lightBeacon(game, beacon) {
  if (beacon.lit) return { ok: false, reason: 'already burning' };
  beacon.lit = true;
  beacon.fuel = 60;
  game.mode = 'win';
  game.winAt = game.animT;
  game.say('The beacon catches. Somewhere out past the dunes, someone sees it.');
  return { ok: true };
}

export function isOpenSand(game, x, y) {
  return isSandLike(game.world, x, y) && !terrainBlocks(game.world, x, y, 10);
}
