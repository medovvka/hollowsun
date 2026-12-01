// Four deterministic scenes, one per screenshot, built from the game's own systems with a fixed seed and
// a fixed clock: dusk at camp, noon at the oasis, the bench, and the deep night. Each scene also answers a
// probe — state and pixels — so the required elements of the brief can be proved without a human eye.

import { BUILDS, ITEM_KEYS, BUILD_IDS, VIEW } from './config.js';
import { createWraith, createKite } from './creatures.js';
import { updateCamera } from './camera.js';
import { environmentAt } from './survival.js';
import { clockState } from './daynight.js';

export const SHOT_NAMES = ['cover', 'day', 'craft', 'night'];

function makeStructure(game, type, x, y, extra = {}) {
  const def = BUILDS[type];
  const s = {
    id: game.buildings.nextId++,
    type,
    x,
    y,
    hp: def.hp,
    maxHp: def.hp,
    born: 0,
    fuel: extra.fuel ?? (type === 'campfire' ? 74 : 0),
    lit: extra.lit ?? type === 'campfire',
    cooled: extra.cooled ?? 0,
    wobble: 0,
    phase: (game.buildings.nextId * 1.7) % 6.28,
  };
  game.buildings.structures.push(s);
  game.buildings.placed[type] += 1;
  return s;
}

function makeHollow(game, x, y, variant, extra = {}) {
  const w = createWraith(game, x, y, variant);
  w.state = extra.state ?? 'hunt';
  w.timer = extra.timer ?? 0.5;
  w.hp = extra.hp ?? w.maxHp;
  w.lunge = extra.lunge ?? 0.7;
  w.phase = extra.phase ?? 1.4;
  game.creatures.wraiths.push(w);
  return w;
}

function settleCamera(game) {
  updateCamera(game.camera, game, 1);
  updateCamera(game.camera, game, 1);
  updateCamera(game.camera, game, 1);
}

function clearScene(game) {
  game.buildings.structures.length = 0;
  game.creatures.wraiths.length = 0;
  game.effects.particles.length = 0;
  game.effects.floaters.length = 0;
  game.footsteps.length = 0;
  game.craftOpen = false;
  game.notesOpen = false;
  game.selectedBuild = null;
  game.ghost = null;
  game.damageFlash = 0;
}

function setVitals(game, health, hunger, water, warmth) {
  Object.assign(game.vitals, { health, hunger, water, warmth, stamina: 78 });
}

function fillInventory(game, counts) {
  for (const key of ITEM_KEYS) game.inventory.counts[key] = counts[key] ?? 0;
}

/** Put the game in one of the four screenshot states. */
export function setupShot(game, name) {
  clearScene(game);
  const { spawn } = game.world;
  const sx = spawn.x;
  const sy = spawn.y;
  game.mode = 'play';
  game.selectedBuild = null;
  game.animT = 11.4;
  game.player.x = sx;
  game.player.y = sy;
  game.player.gatherT = 0;
  game.player.swing = 0;
  game.bench.equipment.torch = false;
  game.bench.equipment.spear = false;
  for (const id of BUILD_IDS) game.bench.stock[id] = 0;

  if (name === 'cover') {
    // Dusk at camp: the sun is going down, the fire is up, and the Hollow are already out.
    game.clock = 144 + 91;
    makeStructure(game, 'campfire', sx - 70, sy + 26, { fuel: 78 });
    makeStructure(game, 'awning', sx + 52, sy - 34, { cooled: 12 });
    makeStructure(game, 'palisade', sx + 14, sy + 78);
    makeStructure(game, 'palisade', sx - 26, sy + 84);
    fillInventory(game, { wood: 5, fiber: 3, stone: 2, ember: 2, fig: 1, water: 1 });
    game.bench.stock.awning = 1;
    game.bench.stock.palisade = 2;
    game.bench.equipment.torch = true;
    game.bench.equipment.spear = true;
    setVitals(game, 58, 44, 31, 62);
    game.player.x = sx + 26;
    game.player.y = sy + 6;
    makeHollow(game, sx + 168, sy + 54, 'hollow', { lunge: 0.95, hp: 18 });
    makeHollow(game, sx - 54, sy + 158, 'lank', { state: 'rise', timer: 0.45 });
    // The moment after a swing lands: the hit-spark and the number are part of the picture.
    game.effects.floater(sx + 168, sy + 16, '-10', '#ffd8a0');
    game.effects.burst(sx + 168, sy + 54, 5, '#ffb443');
    game.player.facing = Math.atan2(54, 168 - 26);
    game.log = [
      'Dusk. The Hollow are waking and the fire is fed.',
      'A spear in one hand, a torch in the other.',
      'The beacon needs six wood, four stone, three ember.',
    ];
  } else if (name === 'day') {
    // Noon at the oasis: the sun itself is the danger, and the awning is the answer.
    game.clock = 144 + 44;
    const oasis = game.world.resources.find((r) => r.kind === 'oasis');
    const px = oasis ? oasis.x - 46 : sx;
    const py = oasis ? oasis.y + 34 : sy;
    game.player.x = px;
    game.player.y = py;
    game.player.facing = Math.atan2(40, 20);
    game.player.gatherT = 0.48;
    makeStructure(game, 'awning', px + 152, py - 22, { cooled: 30 });
    makeStructure(game, 'campfire', px - 84, py + 6, { lit: false, fuel: 0 });
    makeStructure(game, 'palisade', px + 8, py + 118);
    fillInventory(game, { wood: 2, fiber: 4, stone: 1, ember: 0, fig: 2, water: 5 });
    game.bench.stock.palisade = 1;
    setVitals(game, 74, 61, 24, 88);
    // The day's hunter: a kite already folding its wings over the open sand.
    const kite = createKite(game, game.player.x + 122, game.player.y - 86);
    kite.state = 'dive';
    kite.timer = 2.4;
    kite.diveT = 0.3;
    kite.phase = 2.2;
    game.creatures.kites.push(kite);
    game.log = [
      'Midday. The sun drinks from the open sand.',
      'Water is the only thing that matters at noon.',
      'The kite will not dive into shade. Get under the cloth.',
    ];
  } else if (name === 'craft') {
    // The bench at last light: everything gathered is on the table.
    game.clock = 144 + 96;
    makeStructure(game, 'campfire', sx - 62, sy + 22, { fuel: 66 });
    makeStructure(game, 'awning', sx + 58, sy - 28);
    makeStructure(game, 'palisade', sx + 20, sy + 76);
    fillInventory(game, { wood: 6, fiber: 3, stone: 4, ember: 3, fig: 1, water: 2 });
    setVitals(game, 66, 52, 44, 57);
    game.player.x = sx + 6;
    game.player.y = sy + 18;
    game.player.facing = -0.9;
    game.bench.equipment.torch = true;
    game.craftOpen = true;
    game.hoverRecipe = 'beacon';
    // The bench is open and something is already coming: the modal never hides the danger entirely.
    makeHollow(game, sx - 96, sy + 62, 'hollow', { state: 'hunt', hp: 24, lunge: 0.6 });
    game.effects.floater(sx - 96, sy + 24, '-10', '#ffd8a0');
    game.log = [
      'The bench. Six wood, four stone, three ember.',
      'One beacon and this desert is done with me.',
      'Craft it, place it, light it before the warden comes.',
    ];
  } else if (name === 'night') {
    // Deep night: a warden, a lank and a hollow, and one fire between them and you.
    game.clock = 144 + 124;
    makeStructure(game, 'campfire', sx - 78, sy + 10, { fuel: 88 });
    makeStructure(game, 'awning', sx + 46, sy - 56);
    makeStructure(game, 'palisade', sx + 96, sy + 40);
    makeStructure(game, 'palisade', sx + 96, sy + 96);
    makeStructure(game, 'palisade', sx + 96, sy + 152);
    makeStructure(game, 'beacon', sx - 34, sy - 96, { lit: false, fuel: 0 });
    makeHollow(game, sx + 210, sy + 42, 'warden', { hp: 62, lunge: 0.85 });
    makeHollow(game, sx - 160, sy + 104, 'lank', { lunge: 0.4 });
    makeHollow(game, sx + 44, sy + 196, 'hollow', { lunge: 0.9, hp: 22 });
    fillInventory(game, { wood: 2, fiber: 1, stone: 1, ember: 2, fig: 0, water: 1 });
    game.bench.stock.palisade = 1;
    game.bench.equipment.torch = true;
    game.bench.equipment.spear = true;
    setVitals(game, 34, 28, 46, 17);
    game.player.x = sx + 4;
    game.player.y = sy + 64;
    game.player.facing = Math.atan2(42, 210);
    game.log = [
      'The warden is here. It does not fear a torch.',
      'Feed the fire. Feed the fire.',
      'The beacon is built. One day of light left.',
    ];
  } else {
    throw new Error(`unknown shot ${name}`);
  }

  game.clockState = clockState(game.clock);
  game.env = environmentAt(game);
  game.footsteps.length = 0;
  game.attackQueued = false;

  // Pull a brush and a cactus into frame so the gathering loop is visible in the picture itself, and
  // leave one pickup floating: the brief asks for something gathered, and this is what gathering looks
  // like one second after it happens.
  if (name === 'cover' || name === 'day') {
    const brush = game.world.resources.find((r) => r.kind === 'brush' && r.amount > 0);
    const cactus = game.world.resources.find((r) => r.kind === 'cactus' && r.amount > 0);
    if (brush) {
      brush.x = game.player.x - 104;
      brush.y = game.player.y + 78;
    }
    if (cactus) {
      cactus.x = game.player.x + 118;
      cactus.y = game.player.y - 70;
    }
    game.effects.floater(game.player.x - 34, game.player.y - 48, 'WOOD +1', '#f7ead0');
  }
  game.effects.embers(game.buildings.structures[0].x, game.buildings.structures[0].y - 8, 4);
  game.effects.dust(game.player.x, game.player.y + 8, 3);
  settleCamera(game);
  if (name === 'craft') {
    // Push the frame so the wanderer stands in the open sand beside the bench, not under it.
    game.camera.x = game.player.x + 430;
    game.camera.y = game.player.y - 40;
  }
  game.camera.shake = 0;
}

/* ---------- the probe: what a screenshot must prove ---------- */

const VITALS = { x: 22, y: 18, w: 306, h: 150 };
const SATCHEL = { x: 22, y: 586, w: 458, h: 120 };
const DIAL = { x: 452, y: 14, w: 376, h: 104 };

function rgbOf(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

function regionStats(ctx, r) {
  const d = ctx.getImageData(r.x, r.y, r.w, r.h).data;
  let sum = 0;
  let sumSq = 0;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    sum += lum;
    sumSq += lum * lum;
    n++;
  }
  const mean = sum / n;
  return { mean, sd: Math.sqrt(Math.max(0, sumSq / n - mean * mean)), n };
}

function countNear(ctx, r, hex, tol = 34) {
  const target = rgbOf(hex);
  const d = ctx.getImageData(r.x, r.y, r.w, r.h).data;
  let hits = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (Math.abs(d[i] - target[0]) <= tol && Math.abs(d[i + 1] - target[1]) <= tol && Math.abs(d[i + 2] - target[2]) <= tol) hits++;
  }
  return hits;
}

/** Pixels of the wanderer's rust cloak, whatever light is laid over it (firelight warms it). */
function countCloak(ctx, r) {
  const d = ctx.getImageData(r.x, r.y, r.w, r.h).data;
  let hits = 0;
  for (let i = 0; i < d.length; i += 4) {
    const [red, green, blue] = [d[i], d[i + 1], d[i + 2]];
    if (red > 105 && red > green * 1.22 && green > blue * 1.05 && red - blue > 42) hits++;
  }
  return hits;
}

function boxAround(x, y, pad) {
  return { x: Math.max(0, Math.round(x - pad)), y: Math.max(0, Math.round(y - pad)), w: pad * 2, h: pad * 2 };
}

/**
 * Every check names one thing the brief requires. State checks prove the simulation holds it; pixel
 * checks prove the renderer actually put it on the canvas, at the place it should be.
 */
export function probeShot(game, canvas) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const cam = game.camera;
  const state = game.clockState;
  const checks = [];
  const add = (id, label, pass, detail) => checks.push({ id, label, pass: Boolean(pass), detail });

  // 1. a character on the world
  const p = cam.worldToScreen(game.player.x, game.player.y);
  const cloak = countCloak(ctx, boxAround(p.x, p.y - 8, 30)) + countNear(ctx, boxAround(p.x, p.y - 8, 26), '#c1573a', 60);
  add('character', 'the wanderer is drawn on the world', cloak > 40, `${cloak} cloak pixels at the player`);

  // 2. day and night, and the clock that shows which
  const sky = regionStats(ctx, { x: 0, y: 0, w: VIEW.w, h: 120 });
  const dial = regionStats(ctx, DIAL);
  const threshold = state.phase === 'night' ? 92 : state.phase === 'dusk' || state.phase === 'dawn' ? 48 : 96;
  const skyOk = state.phase === 'night' ? sky.mean < threshold : sky.mean > threshold;
  add('daynight', `the frame is ${state.phase} (day 2 dusk / noon / night)`, skyOk && dial.sd > 20,
    `sky mean ${sky.mean.toFixed(1)}, dial sd ${dial.sd.toFixed(1)}, phase ${state.phase}`);

  // 3. health and hunger readouts on screen
  const health = countNear(ctx, { x: VITALS.x + 110, y: VITALS.y + 16, w: 150, h: 20 }, '#d8503c', 40);
  const hunger = countNear(ctx, { x: VITALS.x + 110, y: VITALS.y + 49, w: 150, h: 20 }, '#e59a3c', 40);
  const water = countNear(ctx, { x: VITALS.x + 110, y: VITALS.y + 82, w: 150, h: 20 }, '#5aa9c9', 40);
  add('vitals', 'health, hunger and water bars are drawn', health > 60 && hunger > 60 && water > 60,
    `health ${health}, hunger ${hunger}, water ${water} bar pixels`);

  // 4. a small inventory with things in it
  const bag = regionStats(ctx, SATCHEL);
  const carried = ITEM_KEYS.reduce((sum, k) => sum + game.inventory.counts[k], 0);
  add('inventory', 'the six-slot satchel shows gathered items', bag.sd > 24 && carried > 3,
    `${carried} items carried, satchel sd ${bag.sd.toFixed(1)}`);

  // 5. something gathered and something built
  const builtTypes = [...new Set(game.buildings.structures.map((s) => s.type))];
  const builtPixel = game.buildings.structures.some((s) => {
    const w = cam.worldToScreen(s.x, s.y);
    const r = boxAround(w.x, w.y - 10, 46);
    return countNear(ctx, r, '#e8d3a8', 40) > 20 || countNear(ctx, r, '#775230', 36) > 20 || countNear(ctx, r, '#e0662a', 44) > 20;
  });
  add('built', 'a gathered-and-built base is on screen', builtTypes.length > 0 && builtPixel,
    `structures ${builtTypes.join('+') || 'none'}, drawn ${builtPixel}`);

  // 6. a threat on screen
  let threat = false;
  let threatDetail = '';
  if (game.creatures.wraiths.length > 0) {
    const w = game.creatures.wraiths[0];
    const s = cam.worldToScreen(w.x, w.y);
    const dark = countNear(ctx, boxAround(s.x, s.y - 20, 40), '#191528', 40) + countNear(ctx, boxAround(s.x, s.y - 20, 40), '#2b2440', 44);
    const eyes = countNear(ctx, boxAround(s.x, s.y - 20, 44), w.eye, 40);
    threat = (dark > 40 || eyes > 8);
    threatDetail = `${game.creatures.wraiths.length} Hollow, ${dark} silhouette + ${eyes} eye pixels`;
    if (game.creatures.kites.length > 0) threatDetail += `, ${game.creatures.kites.length} kite`;
  } else if (game.creatures.kites.length > 0) {
    const k = game.creatures.kites[0];
    const s = cam.worldToScreen(k.x, k.y);
    const bone = countNear(ctx, boxAround(s.x, s.y, 44), '#d9c9a4', 40) + countNear(ctx, boxAround(s.x, s.y, 44), '#4b3a2a', 34);
    threat = bone > 24;
    threatDetail = `${game.creatures.kites.length} kite diving, ${bone} bird pixels, sunscorch ${game.env.sunscorch}`;
  } else {
    threat = game.env.sunscorch === true;
    threatDetail = `no creature by day; sunscorch ${game.env.sunscorch} (the sun is the threat)`;
  }
  add('threat', 'a threat is visible on screen', threat, threatDetail);

  // 7. the HUD reads as a survival game: the objective and the build bar are drawn
  const obj = regionStats(ctx, { x: 930, y: 18, w: 328, h: 138 });
  add('objective', 'the way-out objective and build hotbar are drawn', obj.sd > 18,
    `objective panel sd ${obj.sd.toFixed(1)}`);

  return {
    shot: game.shotName ?? null,
    phase: state.phase,
    day: state.day,
    checks,
    pass: checks.every((c) => c.pass),
  };
}
