// What the desert takes from you: water under the sun, warmth in the dark, hunger all the time, and
// health when one of the three runs out. Fire and shade are the two answers, and both cost gathering.

import { DRAIN, ITEMS, PLAYER } from './config.js';
import { clockState } from './daynight.js';
import { clamp } from './rng.js';
import { addItem, countOf } from './inventory.js';
import { isInFirelight, isInShade, nearestFire } from './building.js';

export function createVitals() {
  return { health: 100, hunger: 82, water: 74, warmth: 68 };
}

/** The shade, firelight and weather at a point: the one environment the rules, the HUD and the renderer share. */
export function environmentAt(game, x = game.player.x, y = game.player.y) {
  const state = clockState(game.clock);
  const shade = isInShade(game, x, y);
  const fire = nearestFire(game, x, y);
  return {
    state,
    shade,
    fire,
    inFirelight: fire !== null,
    sunscorch: state.phase === 'day' && state.heat > 0.55 && !shade,
    deepNight: state.phase === 'night' && state.cold > 0.5,
  };
}

/** Apply one frame of survival: drain, gain, damage and the line that warns you before it is too late. */
export function updateSurvival(game, dt) {
  const v = game.vitals;
  const env = environmentAt(game);
  const s = env.state;
  const sprinting = game.player.sprinting;

  let waterDrain = DRAIN.waterNight;
  if (s.phase === 'day') {
    waterDrain = env.shade ? DRAIN.waterShade : env.sunscorch ? DRAIN.waterSun : DRAIN.waterDay;
  } else if (s.phase === 'dusk') waterDrain = DRAIN.waterDusk;
  else if (s.phase === 'dawn' && env.shade) waterDrain = DRAIN.waterShade;
  v.water = clamp(v.water - waterDrain * dt, 0, 100);

  v.hunger = clamp(v.hunger - (sprinting ? DRAIN.hungerSprint : DRAIN.hunger) * dt, 0, 100);

  let warmthRate = 0;
  if (s.phase === 'night') warmthRate = -DRAIN.warmthNight;
  else if (s.phase === 'dusk') warmthRate = -DRAIN.warmthDusk;
  else if (s.phase === 'day') warmthRate = DRAIN.warmthDayGain;
  else warmthRate = 0.55;
  if (env.inFirelight) warmthRate += DRAIN.warmthFireGain;
  if (env.shade) warmthRate += DRAIN.warmthAwning;
  v.warmth = clamp(v.warmth + warmthRate * dt, 0, 100);

  // The three ways the desert kills you, plus the sun when you are out of water in the open.
  let damage = 0;
  let cause = null;
  if (v.hunger <= 0) { damage += DRAIN.damageStarve * dt; cause = 'hunger'; }
  if (v.water <= 0) { damage += DRAIN.damageThirst * dt; cause = cause ?? 'thirst'; }
  if (v.warmth <= 0) { damage += DRAIN.damageFreeze * dt; cause = cause ?? 'cold'; }
  if (env.sunscorch && v.water <= 0) { damage += DRAIN.damageScorch * dt; cause = cause ?? 'sunscorch'; }
  if (damage > 0) hurt(game, damage, cause);

  // Rest: only when nothing is hunting you and the body has something to work with.
  const safe = v.hunger > 55 && v.water > 55 && v.warmth > 45 && !game.threatNear;
  if (safe && game.mode === 'play') v.health = clamp(v.health + DRAIN.healRest * dt, 0, 100);

  // Warnings, once each, so the HUD never nags.
  if (v.water < 22 && !game.flags.lowWater) { game.flags.lowWater = true; game.say('Your waterskin is nearly dry. Find the oasis.'); }
  if (v.warmth < 25 && s.phase === 'night' && !game.flags.lowWarmth) { game.flags.lowWarmth = true; game.say('The cold is in your bones. Build a fire.'); }
  if (v.hunger < 20 && !game.flags.lowHunger) { game.flags.lowHunger = true; game.say('Hunger gnaws. Eat a fig (Q).'); }
  if (v.water > 40) game.flags.lowWater = false;
  if (v.warmth > 45) game.flags.lowWarmth = false;
  if (v.hunger > 35) game.flags.lowHunger = false;
}

/** Every point of damage goes through here, so the flash, the shake and the death line stay in one place. */
export function hurt(game, amount, cause = 'hurt') {
  const v = game.vitals;
  if (game.mode !== 'play') return;
  v.health = clamp(v.health - amount, 0, 100);
  if (amount >= 1.2) {
    game.camera.shake = Math.min(14, game.camera.shake + amount * 0.9);
    game.damageFlash = Math.min(1, game.damageFlash + amount * 0.06);
    game.lastHurt = cause;
    // Flinch: the wanderer's cloak and head snap back for a moment, so a hit reads before the bar moves.
    game.player.hurtT = 1;
    game.hitStop = 0.06;
    game.floater(game.player.x, game.player.y - 46, `-${Math.round(amount)}`, '#ff7a63');
  }
  if (v.health <= 0) {
    game.mode = 'dead';
    game.deathCause = cause;
    game.say(deathLine(cause));
  }
}

function deathLine(cause) {
  if (cause === 'thirst') return 'The sun drinks the last of you.';
  if (cause === 'cold') return 'The night kept you.';
  if (cause === 'hunger') return 'You sat down in the sand and did not get up.';
  if (cause === 'sunscorch') return 'No shade, no water, no shade.';
  if (cause === 'hollow') return 'The Hollow took you before dawn.';
  if (cause === 'kite') return 'A kite came down out of the glare and took you with it.';
  return 'The desert keeps what it takes.';
}

/** Eat a fig: hunger and a little water. */
export function eatFig(game) {
  if (countOf(game.inventory, 'fig') <= 0) return false;
  addItem(game.inventory, 'fig', -1);
  game.vitals.hunger = clamp(game.vitals.hunger + DRAIN.figHunger, 0, 100);
  game.vitals.water = clamp(game.vitals.water + DRAIN.figWater, 0, 100);
  game.say('The fig is bitter and wet. Hunger eases.');
  return true;
}

/** Drink one pouch of gathered water. */
export function drinkWater(game) {
  if (countOf(game.inventory, 'water') <= 0) return false;
  addItem(game.inventory, 'water', -1);
  game.vitals.water = clamp(game.vitals.water + DRAIN.waterDrink, 0, 100);
  game.say('Warm water, but it is water.');
  return true;
}

/** Collector for the HUD: four bars with their colour, value and label. */
export function vitalsRows(game) {
  const v = game.vitals;
  return [
    { key: 'health', label: 'HEALTH', value: v.health, colour: '#d8503c', max: 100 },
    { key: 'hunger', label: 'HUNGER', value: v.hunger, colour: '#e59a3c', max: 100 },
    { key: 'water', label: 'WATER', value: v.water, colour: '#5aa9c9', max: 100 },
    { key: 'warmth', label: 'WARMTH', value: v.warmth, colour: '#c07a4a', max: 100 },
  ];
}
