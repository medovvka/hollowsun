// The wanderer: walking, sprinting on a dwindling breath, the swing of a club or spear, and the hold-to-
// gather that turns a cactus or a dead brush into something you can carry. Also decides what E will do
// next, so the HUD prompt and the action can never disagree.

import { PLAYER, GATHER, DRAIN } from './config.js';
import { clamp, angleDelta } from './rng.js';
import { addItem, countOf } from './inventory.js';
import { terrainBlocks, nearestResource } from './world.js';
import { structureBlocks, nearestStructure, nearestFire, addWoodToFire, pourWaterOnAwning, lightBeacon } from './building.js';
import { wraithsInArc, damageWraith, kitesInArc, damageKite } from './creatures.js';

export function createPlayer(x, y) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    facing: -Math.PI / 2,
    walk: 0,
    moving: false,
    sprinting: false,
    stamina: 100,
    attackTimer: 0,
    attackCd: 0,
    swing: 0,
    gatherT: 0,
    gatherKind: null,
    stepDust: 0,
    torchFlame: 0,
    hurtT: 0,
  };
}

/** The one thing E would do here: light the beacon, feed a fire, wet an awning, drink, or gather. */
export function interactionFor(game, x = game.player.x, y = game.player.y) {
  const beacon = nearestStructure(game, x, y, 'beacon', 58);
  if (beacon && !beacon.lit) return { kind: 'beacon', target: beacon, label: 'LIGHT THE BEACON' };

  const fire = nearestStructure(game, x, y, 'campfire', 58);
  if (fire && fire.fuel < 82) {
    return countOf(game.inventory, 'wood') > 0
      ? { kind: 'feedFire', target: fire, label: 'FEED THE FIRE  -1 WOOD' }
      : { kind: 'needWood', target: fire, label: 'THE FIRE NEEDS WOOD' };
  }

  const awning = nearestStructure(game, x, y, 'awning', 62);
  if (awning && awning.cooled < 8) {
    return countOf(game.inventory, 'water') > 0
      ? { kind: 'coolAwning', target: awning, label: 'POUR WATER ON THE CLOTH  -1 WATER' }
      : { kind: 'needWater', target: awning, label: 'THE CLOTH IS DRY, AND SO ARE YOU' };
  }

  const node = nearestResource(game.world, x, y, GATHER.range);
  if (node) {
    if (node.kind === 'oasis') {
      return countOf(game.inventory, 'water') >= 6
        ? { kind: 'waterFull', target: node, label: 'YOUR SKIN IS FULL' }
        : { kind: 'drink', target: node, label: 'FILL THE SKINS  +1 WATER' };
    }
    return { kind: 'gather', target: node, label: `GATHER ${nodeLabel(node)}` };
  }
  return null;
}

function nodeLabel(node) {
  if (node.kind === 'brush') return 'DRY BRUSH';
  if (node.kind === 'cactus') return 'CACTUS FIBER';
  if (node.kind === 'figbush') return 'FIG';
  if (node.kind === 'rock') return 'STONE';
  if (node.kind === 'emberrock') return 'EMBER';
  return 'WATER';
}

export function updatePlayer(game, dt, env) {
  const p = game.player;
  const input = game.input;
  const world = game.world;

  p.attackCd = Math.max(0, p.attackCd - dt);
  p.attackTimer = Math.max(0, p.attackTimer - dt);
  p.swing = Math.max(0, p.swing - dt * 4.4);
  p.hurtT = Math.max(0, p.hurtT - dt * 2.4);

  // Aim: the mouse, unless it has never moved (then keep the last facing).
  if (input.mouse.inside) {
    const world2 = game.camera.screenToWorld(input.mouse.x, input.mouse.y);
    p.facing = Math.atan2(world2.y - p.y, world2.x - p.x);
  }

  // Walk or run: Shift spends the breath bar, and the desert takes extra hunger for it.
  const axis = input.moveAxis();
  const wantsSprint = input.held.has('ShiftLeft') || input.held.has('ShiftRight');
  const canSprint = wantsSprint && p.stamina > 1 && (axis.x !== 0 || axis.y !== 0);
  p.sprinting = canSprint;
  const speed = canSprint ? PLAYER.sprint : PLAYER.speed;
  p.stamina = clamp(p.stamina + (canSprint ? -PLAYER.sprintDrain : PLAYER.staminaRegen) * dt, 0, PLAYER.staminaMax);

  const nx = p.x + axis.x * speed * dt;
  const ny = p.y + axis.y * speed * dt;
  p.moving = axis.x !== 0 || axis.y !== 0;
  if (p.moving) {
    if (!terrainBlocks(world, nx, p.y, PLAYER.radius) && !structureBlocks(game, nx, p.y, PLAYER.radius)) p.x = nx;
    if (!terrainBlocks(world, p.x, ny, PLAYER.radius) && !structureBlocks(game, p.x, ny, PLAYER.radius)) p.y = ny;
    p.walk += dt * (canSprint ? 13 : 9);
    p.stepDust -= dt;
    if (p.stepDust <= 0) {
      p.stepDust = canSprint ? 0.1 : 0.19;
      game.effects.dust(p.x, p.y + 8, canSprint ? 2 : 1);
    }
  } else {
    p.walk *= 1 - Math.min(1, dt * 6);
  }

  // Strike: a short arc in front of the body; the spear reaches further and hits harder.
  const wantsAttack = game.attackQueued || input.consume('Space');
  game.attackQueued = false;
  if (wantsAttack && p.attackCd <= 0) {
    p.attackCd = PLAYER.attackCooldown;
    p.attackTimer = 0.18;
    p.swing = 1;
    game.audio.play('swing');
    const reach = PLAYER.attackRange + (game.bench.equipment.spear ? 14 : 0);
    const damage = game.bench.equipment.spear ? PLAYER.spearDamage : PLAYER.clubDamage;
    const hits = wraithsInArc(game, p.x, p.y, p.facing, reach, PLAYER.attackArc);
    for (const w of hits) {
      damageWraith(game, w, damage, p.x, p.y);
      game.audio.play('hitWraith');
      game.camera.shake = Math.min(10, game.camera.shake + 2);
      game.hitStop = Math.max(game.hitStop, 0.05);
    }
    // A kite that has come low enough to dive is low enough to hit.
    const kites = kitesInArc(game, p.x, p.y, p.facing, reach + 10, PLAYER.attackArc);
    for (const k of kites) {
      damageKite(game, k, damage, p.x, p.y);
      game.audio.play('hitWraith');
      game.camera.shake = Math.min(10, game.camera.shake + 2);
      game.hitStop = Math.max(game.hitStop, 0.04);
    }
    if (hits.length === 0 && kites.length === 0) game.effects.dust(p.x + Math.cos(p.facing) * 34, p.y + Math.sin(p.facing) * 34, 2);
  }

  // Hold E: one context action, chosen by what is nearest.
  const wantInteract = input.held.has('KeyE');
  const action = interactionFor(game, p.x, p.y);
  game.interaction = action;
  if (!wantInteract || !action) {
    p.gatherT = Math.max(0, p.gatherT - dt * 2.4);
    p.gatherKind = null;
  } else {
    actOnInteraction(game, action, dt);
  }

  // Eat and drink.
  if (input.consume('KeyQ')) game.eat();
  if (input.consume('KeyR')) game.drink();

  game.env = env;
}

function actOnInteraction(game, action, dt) {
  const p = game.player;
  if (action.kind === 'beacon') {
    lightBeacon(game, action.target);
    game.audio.play('beacon');
    p.gatherT = 0;
    return;
  }
  if (action.kind === 'feedFire') {
    const res = addWoodToFire(game, action.target);
    if (res.ok) {
      game.audio.play('fire');
      game.floater(action.target.x, action.target.y - 26, 'FIRE FED', '#ffb443');
    }
    p.gatherT = 0;
    return;
  }
  if (action.kind === 'coolAwning') {
    const res = pourWaterOnAwning(game, action.target);
    if (res.ok) {
      game.audio.play('cool');
      game.floater(action.target.x, action.target.y - 28, 'CLOTH COOLED', '#5aa9c9');
    }
    p.gatherT = 0;
    return;
  }
  if (action.kind === 'drink') {
    addItem(game.inventory, 'water', 1);
    game.audio.play('gather');
    game.floater(action.target.x, action.target.y - 20, 'WATER +1', '#5aa9c9');
    p.gatherT = 0;
    return;
  }
  if (action.kind !== 'gather') {
    p.gatherT = 0;
    return;
  }
  const node = action.target;
  if (p.gatherKind !== node.id) {
    p.gatherKind = node.id;
    p.gatherT = 0;
  }
  p.gatherT += dt / GATHER.hold;
  if (p.gatherT >= 1) {
    p.gatherT = 0;
    const got = addItem(game.inventory, node.item, 1);
    node.amount -= 1;
    node.wobble = 1;
    game.audio.play('gather');
    if (got > 0) {
      game.stats.gathered += 1;
      game.floater(node.x, node.y - node.radius - 6, `${nodeLabel(node)} +1`, '#f7ead0');
      game.effects.burst(node.x, node.y, 5, '#d9c08a');
    }
    if (node.amount <= 0) {
      node.amount = 0;
      p.gatherKind = null;
    }
  }
}
