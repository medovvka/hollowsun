// HOLLOWSUN's boot and frame loop: build the game state, wire the keyboard and mouse to the systems,
// step the desert one frame at a time and draw it. It also owns the deterministic screenshot entry
// (?shot=cover|day|craft|night), which builds a scene from the same systems and answers the probe.

import { VIEW, SEED_DEFAULT, BUILD_IDS } from './config.js';
import { generateWorld } from './world.js';
import { createInput } from './input.js';
import { makeRng } from './rng.js';
import { createCamera, updateCamera } from './camera.js';
import { createPlayer, updatePlayer } from './player.js';
import { createVitals, updateSurvival, hurt, environmentAt, eatFig, drinkWater } from './survival.js';
import { createInventory } from './inventory.js';
import { createWorkbench, craft } from './crafting.js';
import { createBuildingState, updateBuildings, placeBuilding, canPlace } from './building.js';
import { createCreatureState, updateCreatures, updateKites } from './creatures.js';
import { createEffects, updateEffects } from './effects.js';
import { createAudio } from './audio.js';
import { clockState } from './daynight.js';
import { drawScene } from './renderer.js';
import { drawHud, craftCardAt } from './hud.js';
import { setupShot, probeShot, SHOT_NAMES } from './shots.js';

function createGame(seed) {
  const world = generateWorld(seed);
  const player = createPlayer(world.spawn.x, world.spawn.y);
  const game = {
    seed,
    rng: makeRng(seed ^ 0x9e3779b9),
    world,
    player,
    input: null,
    camera: createCamera(world, player),
    inventory: createInventory(),
    vitals: createVitals(),
    bench: createWorkbench(),
    buildings: createBuildingState(),
    creatures: createCreatureState(),
    effects: createEffects(),
    audio: createAudio(),
    clock: 8,
    animT: 0,
    clockState: null,
    env: null,
    mode: 'title',
    flags: {},
    log: [],
    stats: { gathered: 0, built: 0 },
    interaction: null,
    ghost: null,
    selectedBuild: null,
    craftOpen: false,
    notesOpen: false,
    hoverRecipe: null,
    damageFlash: 0,
    lastHurt: null,
    hitStop: 0,
    threatNear: false,
    attackQueued: false,
    footsteps: [],
    footTimer: 0,
    deathCause: null,
    winAt: 0,
    frozen: false,
    shotName: null,
    say(text) {
      this.log.push(text);
      if (this.log.length > 40) this.log.shift();
    },
    floater(x, y, text, colour) {
      this.effects.floater(x, y, text, colour);
    },
    hurtPlayer(amount, cause) {
      hurt(this, amount, cause);
    },
    eat() {
      return eatFig(this);
    },
    drink() {
      return drinkWater(this);
    },
  };
  game.clockState = clockState(game.clock);
  game.env = environmentAt(game);
  game.say('The sun is a monster here. The night is worse.');
  return game;
}

function resetRun(game) {
  game.inventory = createInventory();
  game.vitals = createVitals();
  game.bench = createWorkbench();
  game.buildings = createBuildingState();
  game.creatures = createCreatureState();
  game.effects = createEffects();
  game.player = createPlayer(game.world.spawn.x, game.world.spawn.y);
  for (const node of game.world.resources) if (node.max !== Infinity) node.amount = node.max;
  game.clock = 4;
  game.animT = 0;
  game.log = [];
  game.stats = { gathered: 0, built: 0 };
  game.flags = {};
  game.interaction = null;
  game.ghost = null;
  game.selectedBuild = null;
  game.craftOpen = false;
  game.notesOpen = false;
  game.hoverRecipe = null;
  game.damageFlash = 0;
  game.lastHurt = null;
  game.hitStop = 0;
  game.threatNear = false;
  game.attackQueued = false;
  game.footsteps = [];
  game.footTimer = 0;
  game.deathCause = null;
  game.winAt = 0;
  game.camera.x = game.player.x;
  game.camera.y = game.player.y;
  game.camera.shake = 0;
  game.clockState = clockState(game.clock);
  game.env = environmentAt(game);
}

function startRun(game) {
  resetRun(game);
  game.mode = 'play';
  game.say('Dawn, day one. Gather wood and stone before the sun climbs.');
  game.say('The way out is the SIGNAL BEACON: six wood, four stone, three ember.');
}

function step(game, dt) {
  // Hit-stop: the world holds its breath for a few frames when something lands, which is what makes a
  // swing feel like it has weight without slowing the game down.
  if (game.hitStop > 0) {
    game.hitStop = Math.max(0, game.hitStop - dt);
    dt = Math.max(0.0006, dt * 0.16);
  }
  game.animT += dt;
  game.clock += dt;
  game.clockState = clockState(game.clock);
  game.audio.setNight(game.clockState.isNight);
  game.damageFlash = Math.max(0, game.damageFlash - dt * 2.3);

  if (game.mode === 'play') {
    updateBuildings(game, dt);
    if (!game.craftOpen && !game.notesOpen) updatePlayer(game, dt, environmentAt(game));
    updateCreatures(game, dt, game.clockState);
    updateKites(game, dt, game.clockState);
    updateSurvival(game, dt);
    game.env = environmentAt(game);
    game.footTimer -= dt;
    if (game.player.moving && game.footTimer <= 0) {
      game.footTimer = 0.34;
      game.footsteps.push({ x: game.player.x, y: game.player.y + 7, a: game.player.facing, t: game.animT });
      if (game.footsteps.length > 26) game.footsteps.shift();
    }
    if (game.selectedBuild) {
      const m = game.camera.screenToWorld(game.input.mouse.x, game.input.mouse.y);
      const check = canPlace(game, game.selectedBuild, m.x, m.y);
      game.ghost = { type: game.selectedBuild, x: m.x, y: m.y, ok: check.ok, reason: check.reason };
    } else {
      game.ghost = null;
    }
  }
  updateEffects(game.effects, dt);
  updateCamera(game.camera, game, game.mode === 'title' ? dt * 0.4 : dt);
  game.audio.tick(dt);
  game.footsteps = game.footsteps.filter((f) => game.animT - f.t < 9);
}

function draw(game, ctx) {
  drawScene(ctx, game);
  drawHud(ctx, game);
}

function boot() {
  const canvas = document.getElementById('game');
  canvas.width = VIEW.w;
  canvas.height = VIEW.h;
  const ctx = canvas.getContext('2d', { alpha: false });
  const params = new URLSearchParams(location.search);
  const seed = Number(params.get('seed') ?? SEED_DEFAULT) || SEED_DEFAULT;
  const game = createGame(seed);
  game.input = createInput(canvas);

  const errors = [];
  window.__errors = errors;
  window.addEventListener('error', (e) => errors.push(String(e.message ?? e)));
  window.addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));
  window.__HOLLOWSUN = game;

  const toCanvas = (e) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * VIEW.w,
      y: ((e.clientY - r.top) / r.height) * VIEW.h,
    };
  };

  canvas.addEventListener('pointerdown', (e) => {
    game.audio.unlock();
    const m = toCanvas(e);
    if (game.mode === 'title') {
      startRun(game);
      return;
    }
    if (game.mode === 'dead' || game.mode === 'win') {
      startRun(game);
      return;
    }
    if (game.craftOpen) {
      const recipe = craftCardAt(m.x, m.y);
      if (recipe) doCraft(game, recipe);
      return;
    }
    if (game.selectedBuild) {
      doPlace(game);
      return;
    }
    game.attackQueued = true;
  });

  canvas.addEventListener('pointermove', (e) => {
    const m = toCanvas(e);
    if (game.craftOpen) {
      const recipe = craftCardAt(m.x, m.y);
      game.hoverRecipe = recipe ? recipe.id : null;
    }
  });

  window.addEventListener('keydown', (e) => {
    game.audio.unlock();
    if (e.code === 'KeyC') {
      if (game.mode === 'play') {
        game.craftOpen = !game.craftOpen;
        if (game.craftOpen) game.notesOpen = false;
      }
      return;
    }
    if (e.code === 'KeyH') {
      game.notesOpen = !game.notesOpen;
      if (game.notesOpen) game.craftOpen = false;
      return;
    }
    if (e.code === 'Escape') {
      game.craftOpen = false;
      game.notesOpen = false;
      game.selectedBuild = null;
      return;
    }
    if (/^Digit[1-4]$/.test(e.code) || /^Numpad[1-4]$/.test(e.code)) {
      if (game.mode !== 'play') return;
      const index = Number(e.code.slice(-1)) - 1;
      const id = BUILD_IDS[index];
      game.selectedBuild = game.selectedBuild === id ? null : id;
      return;
    }
    if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      if (game.mode !== 'play') startRun(game);
    }
  });

  const fit = () => {
    const scale = Math.min(window.innerWidth / VIEW.w, window.innerHeight / VIEW.h);
    canvas.style.width = `${Math.floor(VIEW.w * scale)}px`;
    canvas.style.height = `${Math.floor(VIEW.h * scale)}px`;
  };
  window.addEventListener('resize', fit);
  fit();

  const shot = params.get('shot');
  if (shot && SHOT_NAMES.includes(shot)) {
    setupShot(game, shot);
    game.shotName = shot;
    game.frozen = true;
    game.mode = 'play';
    draw(game, ctx);
    window.__probe = probeShot(game, canvas);
    window.__shotReady = true;
    const still = () => {
      draw(game, ctx);
      requestAnimationFrame(still);
    };
    requestAnimationFrame(still);
    return;
  }

  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    step(game, dt);
    draw(game, ctx);
    game.input.endFrame();
    requestAnimationFrame(loop);
  };
  draw(game, ctx);
  requestAnimationFrame(loop);
}

function doCraft(game, recipe) {
  const result = craft(game, recipe);
  if (!result.ok) {
    game.say(`Not enough gathered for the ${recipe.name.toLowerCase()}.`);
    return;
  }
  game.audio.play('craft');
  if (result.kind === 'build') {
    const slot = BUILD_IDS.indexOf(result.structure) + 1;
    game.say(`${result.name} made. Press ${slot} to place it on the sand.`);
    game.selectedBuild = result.structure;
  } else {
    game.say(`${result.name} made. It is yours to carry.`);
  }
  game.floater(game.player.x, game.player.y - 40, result.name, '#f7ead0');
}

function doPlace(game) {
  const ghost = game.ghost;
  if (!ghost) return;
  const result = placeBuilding(game, ghost.type, ghost.x, ghost.y);
  if (!result.ok) {
    game.say(`Cannot build there: ${result.reason}.`);
    return;
  }
  game.audio.play('place');
  game.stats.built += 1;
  if (game.bench.stock[ghost.type] <= 0) game.selectedBuild = null;
}

boot();
