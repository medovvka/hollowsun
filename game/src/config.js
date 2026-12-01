// Every number HOLLOWSUN is tuned by, and the tables the rest of the game reads: the desert palette,
// the six carried resources, the seven recipes, the four things you can build, and the survival
// drain rates that make day dangerous for the water you carry and night dangerous for the warmth.

export const VIEW = { w: 1280, h: 720 };
export const TILE = 32;
export const WORLD = { cols: 80, rows: 60 };
export const SEED_DEFAULT = 20261201;

// One full day-night cycle, in seconds: you see noon, dusk, the long night and dawn twice in a session.
export const CYCLE = { day: 70, dusk: 18, night: 44, dawn: 12 };
export const CYCLE_LEN = CYCLE.day + CYCLE.dusk + CYCLE.night + CYCLE.dawn;

export const COLORS = {
  // the world
  sand: '#e3cfa2',
  sandDark: '#d6bf8f',
  dune: '#efdfb8',
  salt: '#f5efdd',
  bone: '#efe6cf',
  rock: '#8b7c64',
  rockDark: '#6d604c',
  rockLight: '#a99a7e',
  oasis: '#2d6d84',
  oasisDeep: '#1f5064',
  cactus: '#7e9a63',
  cactusDark: '#5f7a4a',
  fig: '#c44a63',
  brush: '#a67c46',
  emberRock: '#4a3a30',
  emberGlow: '#ff8a3c',
  // the character
  cloak: '#c1573a',
  cloakDark: '#8e3d28',
  scarf: '#f6e7c8',
  hood: '#3a2a22',
  skin: '#e8c9a0',
  // the Hollow
  hollow: '#191528',
  hollowCloth: '#2b2440',
  hollowEye: '#ff7a45',
  hollowMist: '#5b4a7a',
  // light
  fire: '#ffb443',
  fireCore: '#ffe9a8',
  fireDeep: '#e0662a',
  moonlight: '#8fd6ff',
  duskSky: '#f2a05e',
  // interface (same ochre and rust as the world)
  panel: 'rgba(32,24,17,0.84)',
  panelSoft: 'rgba(32,24,17,0.62)',
  frame: '#c8a469',
  frameDim: '#8a7048',
  ink: '#f7ead0',
  inkDim: '#c6b28c',
  health: '#d8503c',
  hunger: '#e59a3c',
  water: '#5aa9c9',
  warmth: '#c07a4a',
  good: '#8fbf6a',
  danger: '#ea5a41',
  shadow: 'rgba(74,50,24,0.20)',
};

// The six things you can carry. A small inventory is the point: every slot is a trade-off.
export const ITEMS = {
  wood: { name: 'WOOD', colour: '#a8793f', glyph: 'wood' },
  fiber: { name: 'FIBER', colour: '#93a566', glyph: 'fiber' },
  stone: { name: 'STONE', colour: '#9a9285', glyph: 'stone' },
  ember: { name: 'EMBER', colour: '#e2703a', glyph: 'ember' },
  fig: { name: 'FIG', colour: '#c44a63', glyph: 'fig' },
  water: { name: 'WATER', colour: '#5aa9c9', glyph: 'water' },
};
export const ITEM_KEYS = ['wood', 'fiber', 'stone', 'ember', 'fig', 'water'];
export const INV_SLOTS = 6;

// Seven recipes: four things to build, two things to carry, and the way out of the desert.
export const RECIPES = [
  { id: 'campfire', name: 'CAMPFIRE', kind: 'build', cost: { wood: 3, stone: 2, ember: 1 }, hint: 'Warmth and light; the Hollow will not cross it.' },
  { id: 'awning', name: 'AWNING', kind: 'build', cost: { fiber: 3, wood: 2 }, hint: 'Shade at midday; pour water on it to cool it.' },
  { id: 'palisade', name: 'PALISADE', kind: 'build', cost: { wood: 4 }, hint: 'A wall the Hollow must claw through.' },
  { id: 'beacon', name: 'SIGNAL BEACON', kind: 'build', cost: { wood: 6, stone: 4, ember: 3 }, hint: 'Light it and the rescue sees you.' },
  { id: 'torch', name: 'TORCH', kind: 'torch', cost: { wood: 1, fiber: 2, ember: 1 }, hint: 'Carries firelight with you; throws the dark back.' },
  { id: 'spear', name: 'SPEAR', kind: 'spear', cost: { wood: 2, stone: 2 }, hint: 'Harder hits. The Hollow keeps its distance.' },
];
export const BUILD_IDS = ['campfire', 'awning', 'palisade', 'beacon'];
export const BUILDS = {
  campfire: { name: 'CAMPFIRE', radius: 24, light: 190, warmth: 165, fuelBurn: 0.55, fuelMax: 100, hp: 60 },
  awning: { name: 'AWNING', radius: 48, light: 0, warmth: 0, shade: 108, hp: 70 },
  palisade: { name: 'PALISADE', radius: 34, light: 0, warmth: 0, block: 30, hp: 120 },
  beacon: { name: 'BEACON', radius: 30, light: 130, warmth: 0, hp: 200 },
};

export const PHASES = ['day', 'dusk', 'night', 'dawn'];

export const PLAYER = {
  speed: 138,
  sprint: 214,
  radius: 12,
  staminaMax: 100,
  sprintDrain: 26,
  staminaRegen: 17,
  attackRange: 56,
  attackArc: 1.6,
  attackCooldown: 0.34,
  clubDamage: 10,
  spearDamage: 19,
  headRadius: 7,
};

export const GATHER = { range: 52, hold: 0.55, reachTile: 44 };

export const WRATH = {
  hp: 30,
  speed: 74,
  rageSpeed: 116,
  damage: 9,
  cooldown: 1.25,
  fireFear: 158,
  sight: 460,
  spawnBase: 2,
  spawnPerDay: 1,
  maxAlive: 7,
  emberDrop: 1,
};

// The day's own hunter: a kite that rides the heat, circles over the open sand and dives at anything
// walking in the sun. It will not dive into shade, so the awning answers it as the fire answers the Hollow.
export const KITE = {
  hp: 18,
  circle: 205,
  speed: 122,
  dive: 330,
  damage: 8,
  cooldown: 3.6,
  maxAlive: 2,
  spawnDelay: 26,
  diveWindow: 2.8,
};

// Vitals drain: by day the open sun drinks your water; by night the cold drinks your warmth. Fire and
// shade are the two answers, and both cost gathered resources. Tuned so a first day is survivable on
// foot from the spawn oasis, and a second day in the open without a waterskin is not.
export const DRAIN = {
  hunger: 0.30,
  hungerSprint: 0.58,
  waterDay: 0.44,
  waterSun: 0.92,
  waterShade: 0.18,
  waterNight: 0.12,
  waterDusk: 0.26,
  warmthDayGain: 1.4,
  warmthNight: 0.70,
  warmthDusk: 0.24,
  warmthFireGain: 3.2,
  warmthAwning: 0.25,
  damageStarve: 1.5,
  damageThirst: 2.1,
  damageFreeze: 1.9,
  damageScorch: 1.6,
  healRest: 1.1,
  figHunger: 26,
  figWater: 9,
  waterDrink: 22,
  fireFuelPerWood: 34,
};

export const MESSAGES = {
  start: 'The sun is a monster here. The night is worse.',
  firstNight: 'The Hollow wake. Keep a fire between you and them.',
  lowWater: 'Your waterskin is dry. Find the oasis before noon.',
  lowWarmth: 'The cold is in your bones. Build a fire.',
  beaconReady: 'The beacon is built. Light it with E.',
};
