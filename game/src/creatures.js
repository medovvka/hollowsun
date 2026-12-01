// The Hollow: what climbs out of the burrows after dusk. Three shapes, so you can tell at a glance which
// one is coming — the Hollow, the lank that runs, and the warden that takes a spear twice — and all of
// them afraid of a fire they cannot pass.

import { WRATH, CYCLE, CYCLE_LEN } from './config.js';
import { clockState } from './daynight.js';
import { angleDelta, clamp } from './rng.js';
import { addItem } from './inventory.js';
import { isInFirelight, structureBlocks, nearestFire } from './building.js';
import { terrainBlocks } from './world.js';

export const VARIANTS = {
  hollow: { scale: 1, speed: 1, hp: 1, damage: 1, eye: '#ff7a45', name: 'HOLLOW' },
  lank: { scale: 0.82, speed: 1.4, hp: 0.66, damage: 0.82, eye: '#8fe3ff', name: 'LANK' },
  warden: { scale: 1.55, speed: 0.78, hp: 2.4, damage: 1.6, eye: '#ffd166', name: 'WARDEN' },
};

export function createCreatureState() {
  return { wraiths: [], nextId: 1, lastSpawn: 0, lastNight: 0, killed: 0 };
}

export function createWraith(game, x, y, variant) {
  const def = VARIANTS[variant];
  const day = clockState(game.clock).day;
  const hp = Math.round(WRATH.hp * def.hp + day * 3);
  return {
    id: game.creatures.nextId++,
    x,
    y,
    homeX: x,
    homeY: y,
    vx: 0,
    vy: 0,
    variant,
    scale: def.scale,
    speed: WRATH.speed * def.speed,
    damage: WRATH.damage * def.damage,
    eye: def.eye,
    hp,
    maxHp: hp,
    state: 'rise',
    timer: 0.9,
    attackCd: 0,
    stagger: 0,
    phase: (game.creatures.nextId * 2.3) % 6.28,
    facing: 0,
    bob: 0,
    hurtFlash: 0,
  };
}

function pickVariant(day, rng) {
  if (day >= 4 && rng.chance(0.18)) return 'warden';
  if (day >= 2 && rng.chance(0.34)) return 'lank';
  return 'hollow';
}

/** The pack that comes with the dark: one more each night, out of the burrows nearest you. */
export function spawnNightPack(game, state) {
  const s = clockState(game.clock);
  if (!s.isNight || game.creatures.lastNight === s.day) return;
  game.creatures.lastNight = s.day;
  const packSize = Math.min(WRATH.maxAlive, WRATH.spawnBase + s.day * WRATH.spawnPerDay);
  const ranked = [...game.world.burrows]
    .map((b) => ({ b, d: Math.hypot(b.x - game.player.x, b.y - game.player.y) }))
    .filter((r) => r.d > 120 && r.d < 1100)
    .sort((a, b) => a.d - b.d);
  for (let i = 0; i < packSize; i++) {
    const pick = ranked[i % Math.max(1, ranked.length)];
    const b = pick ? pick.b : game.world.burrows[0];
    if (!b) break;
    const x = b.x + (i % 2 === 0 ? 18 : -18);
    const y = b.y + 12;
    game.creatures.wraiths.push(createWraith(game, x, y, pickVariant(s.day, game.rng)));
    b.wake = 1;
  }
  game.say(s.day === 1 ? 'The Hollow wake. Keep a fire between you and them.' : `Night ${s.day}. They are out.`);
  game.audio.play('howl');
}

/** One frame of Hollow behaviour: rise, hunt, fear the fire, hit the player, fall, and flee at dawn. */
export function updateCreatures(game, dt, state) {
  const s = state;
  spawnNightPack(game, s);

  // A slow trickle after the first pack so a long night does not become empty.
  s.lastSpawn += dt;
  if (s.isNight && s.lastSpawn > 16 && game.creatures.wraiths.length < WRATH.maxAlive - 1) {
    s.lastSpawn = 0;
    const burrows = game.world.burrows.filter((b) => {
      const d = Math.hypot(b.x - game.player.x, b.y - game.player.y);
      return d > 220 && d < 760;
    });
    if (burrows.length > 0) {
      const b = burrows[Math.floor(game.rng() * burrows.length)];
      game.creatures.wraiths.push(createWraith(game, b.x + 10, b.y + 8, pickVariant(s.day, game.rng)));
    }
  }

  const player = game.player;
  let threatNear = false;

  for (const w of game.creatures.wraiths) {
    w.phase += dt * 2.4;
    if (w.lunge > 0) w.lunge = Math.max(0, w.lunge - dt * 3.2);
    w.hurtFlash = Math.max(0, w.hurtFlash - dt * 4);
    w.attackCd = Math.max(0, w.attackCd - dt);
    if (w.stagger > 0) {
      w.stagger -= dt;
      w.x += w.vx * dt;
      w.y += w.vy * dt;
      w.vx *= 0.86;
      w.vy *= 0.86;
      continue;
    }

    if (w.state === 'rise') {
      w.timer -= dt;
      if (w.timer <= 0) w.state = 'hunt';
      continue;
    }
    if (w.state === 'dying') {
      w.timer -= dt;
      continue;
    }

    const toPlayer = Math.hypot(player.x - w.x, player.y - w.y);
    const fire = nearestFire(game, w.x, w.y);
    const afraid = fire !== null;
    if (!s.isNight) {
      w.state = 'flee';
    } else if (!afraid) {
      w.state = 'hunt';
    }

    let targetX = player.x;
    let targetY = player.y;
    let speed = w.speed;
    if (w.state === 'flee') {
      const b = nearestBurrow(game, w.x, w.y);
      if (b) {
        targetX = b.x;
        targetY = b.y;
        speed = w.speed * 1.5;
        if (Math.hypot(b.x - w.x, b.y - w.y) < 26) {
          w.state = 'dying';
          w.timer = 0.05;
        }
      } else {
        targetX = w.x + (w.x - player.x);
        targetY = w.y + (w.y - player.y);
      }
    } else if (afraid) {
      // Stay out of the light, circling at its edge rather than charging the fire.
      const runX = w.x - fire.x;
      const runY = w.y - fire.y;
      const len = Math.hypot(runX, runY) || 1;
      targetX = fire.x + (runX / len) * 220;
      targetY = fire.y + (runY / len) * 220;
      speed = w.speed * 0.8;
    }

    const dx = targetX - w.x;
    const dy = targetY - w.y;
    const dist = Math.hypot(dx, dy) || 1;
    w.facing = Math.atan2(dy, dx);
    const step = speed * dt;
    let nx = w.x + (dx / dist) * step;
    let ny = w.y + (dy / dist) * step;

    // A palisade in the way is something to claw, not to walk through.
    const blocker = structureBlocks(game, nx, ny, 14 * w.scale);
    if (blocker) {
      if (blocker.type === 'palisade') {
        blocker.hp -= (w.variant === 'warden' ? 26 : 12) * dt;
        blocker.wobble = 1;
        if (blocker.hp <= 0) game.say('A palisade falls.');
        game.effects.burst(nx, ny, 3, '#a8793f');
      }
      nx = w.x;
      ny = w.y;
    }
    if (!terrainBlocks(game.world, nx, ny, 10 * w.scale)) {
      w.x = nx;
      w.y = ny;
    } else {
      w.x += (dy / dist) * step * 0.6;
      w.y -= (dx / dist) * step * 0.6;
    }

    if (toPlayer < 200) threatNear = true;

    // Attack: reach plus a lunge, only when it is actually hunting and not standing in firelight.
    if (w.state === 'hunt' && !afraid && toPlayer < 30 * w.scale + 10 && w.attackCd <= 0) {
      w.attackCd = WRATH.cooldown;
      w.lunge = 1;
      game.audio.play('hit');
      game.camera.shake = Math.min(18, game.camera.shake + 6);
      game.hurtPlayer(w.damage, 'hollow');
      game.effects.burst(player.x, player.y, 8, '#b3443a');
    }
  }

  game.creatures.wraiths = game.creatures.wraiths.filter((w) => {
    if (w.state === 'dying' && w.timer <= 0) {
      if (w.dead) return false;
      addItem(game.inventory, 'ember', WRATH.emberDrop);
      game.floater(w.x, w.y - 20, 'EMBER +1', '#e2703a');
      game.creatures.killed += 1;
      game.effects.burst(w.x, w.y, 16, '#3a3050');
      game.audio.play('wraithDie');
      return false;
    }
    return true;
  });

  game.threatNear = threatNear;
}

function nearestBurrow(game, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const b of game.world.burrows) {
    const d = Math.hypot(b.x - x, b.y - y);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return best;
}

/** A hit from the player's club or spear. */
export function damageWraith(game, w, amount, fromX, fromY) {
  if (w.state === 'dying' || w.state === 'rise') return false;
  w.hp -= amount;
  w.hurtFlash = 1;
  w.stagger = 0.16;
  const a = Math.atan2(w.y - fromY, w.x - fromX);
  w.vx = Math.cos(a) * 190;
  w.vy = Math.sin(a) * 190;
  game.effects.burst(w.x, w.y, 6, '#ffb443');
  if (w.hp <= 0) {
    w.state = 'dying';
    w.timer = 0.45;
  }
  return true;
}

/** The wraiths within a swing arc: what the player's strike actually hits. */
export function wraithsInArc(game, fromX, fromY, angle, range, arc) {
  return game.creatures.wraiths.filter((w) => {
    if (w.state === 'dying' || w.state === 'rise') return false;
    const d = Math.hypot(w.x - fromX, w.y - fromY);
    if (d > range + 12 * w.scale) return false;
    const a = Math.atan2(w.y - fromY, w.x - fromX);
    return Math.abs(angleDelta(angle, a)) < arc / 2;
  });
}
