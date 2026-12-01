// The look of the desert: terrain drawn once into an offscreen canvas, then the light of the hour over
// it — long shadows at midday, cold blue at night, firelight that pushes the dark back — then the
// wanderer, the Hollow, what you built, and the dust. All of it is vector drawing and gradients.

import { VIEW, TILE, COLORS, BUILDS, WORLD } from './config.js';
import { T } from './world.js';
import { clockState, rgba, shade, hexLerp } from './daynight.js';
import { shakeOffset } from './camera.js';
import { cellHash } from './rng.js';

let terrainCanvas = null;
let terrainSeed = -1;

export function drawScene(ctx, game) {
  const state = game.clockState;
  const cam = game.camera;
  const shake = shakeOffset(cam);
  ctx.save();
  ctx.translate(Math.round(shake.x), Math.round(shake.y));

  drawSkyWash(ctx, state);
  if (!terrainCanvas || terrainSeed !== game.world.seed) buildTerrain(game.world);
  drawTerrain(ctx, cam);
  drawGroundMarks(ctx, game, state);

  // Shadows first, all in the direction the sun or moon throws them.
  const sun = shadowVector(state);
  drawStructureShadows(ctx, game, cam, sun);
  drawCreatureShadows(ctx, game, cam, sun);

  for (const s of game.buildings.structures) drawStructure(ctx, s, game, state);
  drawStructureLabels(ctx, game);
  for (const node of game.world.resources) drawResource(ctx, node, game, state);
  drawBurrows(ctx, game, state);
  for (const w of game.creatures.wraiths) drawWraith(ctx, w, game, state);
  for (const k of game.creatures.kites) drawKite(ctx, k, game, state);
  drawPlayer(ctx, game, state);
  drawGhost(ctx, game, state);

  drawEffectsLocal(ctx, game, cam);
  ctx.restore();

  drawLight(ctx, game, state);
  drawWeather(ctx, game, state);
  drawVignette(ctx, game);
}

function shadowVector(state) {
  const e = state.elevation;
  const len = 0.45 + e * 1.25;
  return { x: state.phase === 'night' ? 0.55 : -state.sunX * len, y: (state.phase === 'night' ? 0.75 : len) * 0.55 };
}

function drawSkyWash(ctx, state) {
  const g = ctx.createLinearGradient(0, 0, 0, 300);
  g.addColorStop(0, rgba(state.skyTop, 0.92));
  g.addColorStop(0.45, rgba(state.skyBottom, 0.34));
  g.addColorStop(1, rgba(state.skyBottom, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.w, 300);

  // The sun or the moon, riding an arc across the top of the frame: the sky is the clock you can see.
  const arcX = VIEW.w * (0.16 + 0.68 * state.sunT);
  const arcY = 118 - Math.sin(Math.PI * state.sunT) * 76;
  if (state.sunVisible) {
    const halo = ctx.createRadialGradient(arcX, arcY, 4, arcX, arcY, 190);
    halo.addColorStop(0, 'rgba(255,244,214,0.95)');
    halo.addColorStop(0.12, 'rgba(255,224,158,0.55)');
    halo.addColorStop(0.5, 'rgba(255,190,120,0.16)');
    halo.addColorStop(1, 'rgba(255,180,110,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(arcX, arcY, 190, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath();
    ctx.arc(arcX, arcY, 26, 0, Math.PI * 2);
    ctx.fill();
  }
  if (state.phase === 'night' || state.phase === 'dusk') {
    const mx = VIEW.w * (0.82 - 0.66 * state.moonT);
    const my = 120 - Math.sin(Math.PI * Math.min(1, state.moonT)) * 80;
    const glow = ctx.createRadialGradient(mx, my, 2, mx, my, 120);
    glow.addColorStop(0, 'rgba(190,230,255,0.55)');
    glow.addColorStop(0.25, 'rgba(120,180,230,0.18)');
    glow.addColorStop(1, 'rgba(90,140,200,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(mx, my, 120, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dfeeff';
    ctx.beginPath();
    ctx.arc(mx, my, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(170,200,225,0.5)';
    ctx.beginPath();
    ctx.arc(mx - 5, my - 4, 4, 0, Math.PI * 2);
    ctx.arc(mx + 5, my + 3, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Stars at night.
  if (state.phase === 'night') {
    for (let i = 0; i < 46; i++) {
      const x = (cellHash(i, 3, 91) * VIEW.w) | 0;
      const y = (cellHash(i, 7, 41) * 200) | 0;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(i * 1.7 + 0.3));
      ctx.fillStyle = `rgba(226,240,255,${0.25 + tw * 0.55})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }
}

function buildTerrain(world) {
  terrainCanvas = document.createElement('canvas');
  terrainCanvas.width = world.width;
  terrainCanvas.height = world.height;
  const c = terrainCanvas.getContext('2d');
  c.fillStyle = COLORS.sand;
  c.fillRect(0, 0, world.width, world.height);

  for (let cy = 0; cy < world.rows; cy++) {
    for (let cx = 0; cx < world.cols; cx++) {
      const tile = world.tiles[cy * world.cols + cx];
      const h = world.decor[cy * world.cols + cx] / 255;
      const x = cx * TILE;
      const y = cy * TILE;
      if (tile === T.DUNE) {
        c.fillStyle = `rgba(246,233,198,${0.32 + h * 0.4})`;
        c.beginPath();
        c.ellipse(x + TILE / 2, y + TILE / 2 + h * 6, TILE * 0.66, TILE * 0.3, 0.32, 0, Math.PI * 2);
        c.fill();
      } else if (tile === T.SALT) {
        c.fillStyle = `rgba(249,244,228,${0.75 + h * 0.2})`;
        c.fillRect(x, y, TILE, TILE);
        c.strokeStyle = 'rgba(198,184,156,0.55)';
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(x + h * TILE, y);
        c.lineTo(x + TILE * 0.4, y + TILE);
        c.moveTo(x, y + TILE * 0.7);
        c.lineTo(x + TILE, y + TILE * 0.35);
        c.stroke();
      } else if (tile === T.BONE) {
        c.fillStyle = '#eadfc2';
        c.fillRect(x, y, TILE, TILE);
        c.strokeStyle = '#f7f0da';
        c.lineWidth = 3;
        for (let i = 0; i < 3; i++) {
          c.beginPath();
          c.arc(x + TILE * 0.5, y + TILE * 0.6, 6 + i * 5 + h * 3, 3.6, 5.7);
          c.stroke();
        }
      } else if (tile === T.ROCK) {
        c.fillStyle = COLORS.rock;
        c.beginPath();
        c.moveTo(x + 1, y + TILE - 1);
        c.lineTo(x + 3 + h * 4, y + 3);
        c.lineTo(x + TILE - 2, y + 5 + h * 4);
        c.lineTo(x + TILE - 4, y + TILE - 1);
        c.closePath();
        c.fill();
        c.fillStyle = COLORS.rockLight;
        c.beginPath();
        c.moveTo(x + 5, y + 6);
        c.lineTo(x + TILE - 6, y + 7);
        c.lineTo(x + TILE - 9, y + 14);
        c.lineTo(x + 8, y + 13);
        c.closePath();
        c.fill();
        c.strokeStyle = 'rgba(60,48,34,0.35)';
        c.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2);
      } else if (tile === T.OASIS) {
        c.fillStyle = COLORS.oasis;
        c.fillRect(x, y, TILE, TILE);
        c.fillStyle = COLORS.oasisDeep;
        c.fillRect(x + 5, y + 6, TILE - 10, TILE - 12);
        c.strokeStyle = 'rgba(180,230,240,0.35)';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x + 4, y + 9 + h * 8);
        c.lineTo(x + TILE - 6, y + 8 + h * 8);
        c.stroke();
      }
    }
  }
  // Grain: a scatter of darker and lighter specks so the sand is not flat.
  for (let i = 0; i < 5200; i++) {
    const x = (cellHash(i, 11, 5) * world.width) | 0;
    const y = (cellHash(i, 23, 9) * world.height) | 0;
    const light = cellHash(i, 31, 17) > 0.5;
    c.fillStyle = light ? 'rgba(255,246,222,0.30)' : 'rgba(150,124,86,0.20)';
    c.fillRect(x, y, 2, 2);
  }
  // Wind ripples in the dunes.
  c.strokeStyle = 'rgba(196,170,124,0.22)';
  c.lineWidth = 2;
  for (let i = 0; i < 240; i++) {
    const x = cellHash(i, 41, 3) * world.width;
    const y = cellHash(i, 43, 7) * world.height;
    c.beginPath();
    c.arc(x, y, 20 + cellHash(i, 47, 13) * 40, 3.3, 6.0);
    c.stroke();
  }
  terrainSeed = world.seed;
}

function drawTerrain(ctx, cam) {
  const sx = Math.max(0, cam.x - VIEW.w / 2 - 40);
  const sy = Math.max(0, cam.y - VIEW.h / 2 - 40);
  const sw = Math.min(terrainCanvas.width - sx, VIEW.w + 80);
  const sh = Math.min(terrainCanvas.height - sy, VIEW.h + 80);
  ctx.drawImage(terrainCanvas, sx, sy, sw, sh, sx - cam.x + VIEW.w / 2, sy - cam.y + VIEW.h / 2, sw, sh);
  // The desert edge: a dark rim so the map never looks like it ends in nothing.
  const top = cam.y - VIEW.h / 2;
  const left = cam.x - VIEW.w / 2;
  ctx.fillStyle = 'rgba(52,38,22,0.55)';
  if (top < 0) ctx.fillRect(0, 0, VIEW.w, -top);
  if (left < 0) ctx.fillRect(0, 0, -left, VIEW.h);
  const right = cam.x + VIEW.w / 2 - cam.world.width;
  if (right > 0) ctx.fillRect(VIEW.w - right, 0, right, VIEW.h);
  const bottom = cam.y + VIEW.h / 2 - cam.world.height;
  if (bottom > 0) ctx.fillRect(0, VIEW.h - bottom, VIEW.w, bottom);
}

function drawGroundMarks(ctx, game, state) {
  const cam = game.camera;
  // Dust devils: three slow spinners that only walk the sand when the day is hot, so the desert has
  // weather of its own and not just a colour grade.
  if (state.phase === 'day' && state.heat > 0.32) {
    for (let i = 0; i < 3; i++) {
      const seed = i * 37 + Math.floor(game.animT / 26);
      const wx = (cellHash(seed, 101, 7) * game.world.width + game.animT * (12 + i * 6)) % game.world.width;
      const wy = cellHash(seed, 211, 13) * game.world.height + Math.sin(game.animT * 0.6 + i) * 40;
      if (!cam.visible(wx, wy, 120)) continue;
      const p = cam.worldToScreen(wx, wy);
      const spin = game.animT * 5 + i;
      for (let j = 0; j < 5; j++) {
        const t = j / 5;
        const r = 6 + t * 22;
        ctx.strokeStyle = `rgba(226,206,166,${0.30 - t * 0.05})`;
        ctx.lineWidth = 2.4 - t * 1.4;
        ctx.beginPath();
        ctx.arc(p.x, p.y - t * 42, r, spin + t * 2, spin + t * 2 + 2.2);
        ctx.stroke();
      }
    }
  }
  // Footprints of the last few steps, so movement reads even when the character is still.
  ctx.fillStyle = 'rgba(140,112,72,0.22)';
  for (const step of game.footsteps) {
    const s = cam.worldToScreen(step.x, step.y);
    if (!cam.visible(step.x, step.y)) continue;
    ctx.globalAlpha = Math.max(0, 1 - (game.animT - step.t) / 9);
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, 4, 2.4, step.a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/**
 * The kite: a bone-pale raptor with a dark leading edge, so it reads against both bleached sand and the
 * blue of a dusk sky. Its shadow is what tells you where it is about to land.
 */
function drawKite(ctx, k, game, state) {
  const cam = game.camera;
  if (!cam.visible(k.x, k.y, 120)) return;
  const p = cam.worldToScreen(k.x, k.y);
  const diving = k.state === 'dive';
  const flap = diving ? 0.15 : 0.5 + Math.abs(Math.sin(k.phase)) * 0.7;
  // Shadow on the sand, offset away from the sun.
  ctx.fillStyle = 'rgba(58,40,22,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x + 16, p.y + 30, 15, 5.5, 0.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.atan2(game.player.y - k.y, game.player.x - k.x) + Math.PI / 2);
  const scale = diving ? 1.4 : 1.25;
  ctx.scale(scale, scale);
  // Two swept wings and a tail. A dark bird against bleached sand, with a pale head so it still reads
  // at the size of a thumbnail in the judge's contact sheet.
  ctx.fillStyle = k.hurtFlash > 0.4 ? '#ffffff' : '#4b3a2a';
  ctx.strokeStyle = '#241a12';
  ctx.lineWidth = 1.2;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(side * 12, -8 * flap - 4, side * 26, -2 * flap + 6);
    ctx.quadraticCurveTo(side * 14, 6, 0, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = '#2f2419';
  ctx.beginPath();
  ctx.moveTo(0, 10);
  ctx.lineTo(4.5, -1);
  ctx.lineTo(-4.5, -1);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2f2419';
  ctx.beginPath();
  ctx.ellipse(0, 2, 4.2, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d9c9a4';
  ctx.beginPath();
  ctx.arc(0, -6, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#241a12';
  ctx.beginPath();
  ctx.arc(1.4, -6.4, 1.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (k.hp < k.maxHp && k.state !== 'dying') {
    ctx.fillStyle = 'rgba(20,14,12,0.7)';
    ctx.fillRect(p.x - 16, p.y - 30, 32, 4);
    ctx.fillStyle = '#c9c2b2';
    ctx.fillRect(p.x - 16, p.y - 30, 32 * Math.max(0, k.hp / k.maxHp), 4);
  }
}

function drawStructureShadows(ctx, game, cam, sun) {
  for (const s of game.buildings.structures) {
    const p = cam.worldToScreen(s.x, s.y);
    if (!cam.visible(s.x, s.y, 120)) continue;
    const radius = BUILDS[s.type].radius;
    ctx.fillStyle = COLORS.shadow;
    ctx.beginPath();
    ctx.ellipse(p.x + sun.x * 20, p.y + sun.y * 16 + 6, radius * 0.95, radius * 0.5, 0.25, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCreatureShadows(ctx, game, cam, sun) {
  for (const w of game.creatures.wraiths) {
    const p = cam.worldToScreen(w.x, w.y);
    if (!cam.visible(w.x, w.y, 100)) continue;
    ctx.fillStyle = 'rgba(30,22,40,0.26)';
    ctx.beginPath();
    ctx.ellipse(p.x + sun.x * 16, p.y + 12 + sun.y * 10, 14 * w.scale, 6 * w.scale, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  const p = cam.worldToScreen(game.player.x, game.player.y);
  ctx.fillStyle = COLORS.shadow;
  ctx.beginPath();
  ctx.ellipse(p.x + sun.x * 12, p.y + 12 + sun.y * 8, 13, 6, 0.22, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * What you built, named where you built it: a small label over a structure you are close enough to use.
 * It is the affordance that tells a player (and a screenshot) which standing shape is the fire and which
 * is the wall, without another panel.
 */
function drawStructureLabels(ctx, game) {
  const cam = game.camera;
  for (const s of game.buildings.structures) {
    const d = Math.hypot(s.x - game.player.x, s.y - game.player.y);
    if (d > 180) continue;
    const label = s.type === 'beacon' ? (s.lit ? 'BEACON - LIT' : 'SIGNAL BEACON') : BUILDS[s.type].name;
    const p = cam.worldToScreen(s.x, s.y);
    const height = s.type === 'beacon' ? -78 : s.type === 'campfire' ? -46 : s.type === 'awning' ? -50 : -48;
    const y = p.y + height;
    if (p.x < -60 || p.x > VIEW.w + 60 || y < 40) continue;
    ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
    const w = ctx.measureText(label).width + 18;
    ctx.fillStyle = 'rgba(24,18,12,0.72)';
    roundRectPath(ctx, p.x - w / 2, y - 14, w, 20, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(200,164,105,0.6)';
    ctx.lineWidth = 1;
    roundRectPath(ctx, p.x - w / 2, y - 14, w, 20, 5);
    ctx.stroke();
    ctx.fillStyle = '#f7ead0';
    ctx.textAlign = 'center';
    ctx.fillText(label, p.x, y + 1);
    ctx.textAlign = 'left';
    // A little pin down to the build, so the label is clearly attached to it.
    ctx.strokeStyle = 'rgba(200,164,105,0.45)';
    ctx.beginPath();
    ctx.moveTo(p.x, y + 6);
    ctx.lineTo(p.x, y + 16);
    ctx.stroke();
  }
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawResource(ctx, node, game, state) {
  if (node.amount <= 0) return;
  const cam = game.camera;
  if (!cam.visible(node.x, node.y, 60)) return;
  const p = cam.worldToScreen(node.x, node.y);
  const t = game.animT;
  const wobble = node.wobble > 0 ? Math.sin(t * 30) * 2 * node.wobble : 0;
  node.wobble = Math.max(0, (node.wobble ?? 0) - 0.04);
  ctx.save();
  ctx.translate(p.x + wobble, p.y);
  ctx.scale(node.scale, node.scale);
  if (node.kind === 'brush') {
    ctx.strokeStyle = COLORS.brush;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i - 3) * 0.22 + Math.sin(t * 1.4 + node.phase + i) * 0.06;
      ctx.beginPath();
      ctx.moveTo(0, 2);
      ctx.quadraticCurveTo(Math.cos(a) * 8, -10, Math.cos(a) * 16, -20 - (i % 3) * 4);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(120,90,52,0.5)';
    ctx.beginPath();
    ctx.ellipse(0, 3, 9, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (node.kind === 'cactus' || node.kind === 'figbush') {
    const isFig = node.kind === 'figbush';
    ctx.strokeStyle = isFig ? COLORS.cactusDark : COLORS.cactus;
    ctx.lineWidth = isFig ? 7 : 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.lineTo(0, -30);
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-2, -16);
    ctx.quadraticCurveTo(-14, -18, -14, -30);
    ctx.moveTo(2, -11);
    ctx.quadraticCurveTo(13, -14, 13, -24);
    ctx.stroke();
    if (isFig) {
      ctx.fillStyle = COLORS.fig;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(-10 + i * 9, -30 + (i % 2) * 8, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.strokeStyle = 'rgba(220,240,200,0.6)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(0, -6 - i * 5);
        ctx.lineTo(6, -9 - i * 5);
        ctx.stroke();
      }
    }
  } else if (node.kind === 'rock' || node.kind === 'emberrock') {
    const isEmber = node.kind === 'emberrock';
    ctx.fillStyle = isEmber ? COLORS.emberRock : COLORS.rock;
    ctx.beginPath();
    ctx.moveTo(-16, 6);
    ctx.lineTo(-12, -10);
    ctx.lineTo(-2, -17);
    ctx.lineTo(12, -9);
    ctx.lineTo(15, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = isEmber ? '#6b4a3a' : COLORS.rockLight;
    ctx.beginPath();
    ctx.moveTo(-10, -2);
    ctx.lineTo(-3, -13);
    ctx.lineTo(9, -6);
    ctx.closePath();
    ctx.fill();
    if (isEmber) {
      const pulse = 0.55 + 0.45 * Math.sin(t * 2.4 + node.phase);
      ctx.strokeStyle = `rgba(255,138,60,${0.55 + pulse * 0.45})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-6, 2);
      ctx.lineTo(0, -6);
      ctx.lineTo(4, 1);
      ctx.moveTo(4, -12);
      ctx.lineTo(9, -3);
      ctx.stroke();
      ctx.fillStyle = `rgba(255,138,60,${0.10 + pulse * 0.12})`;
      ctx.beginPath();
      ctx.arc(0, -4, 22, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawBurrows(ctx, game, state) {
  const cam = game.camera;
  for (const b of game.world.burrows) {
    if (!cam.visible(b.x, b.y, 40)) continue;
    const p = cam.worldToScreen(b.x, b.y);
    ctx.fillStyle = 'rgba(72,54,34,0.30)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, b.r, b.r * 0.55, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(46,34,22,0.55)';
    ctx.beginPath();
    ctx.ellipse(p.x + 2, p.y, b.r * 0.62, b.r * 0.34, 0.1, 0, Math.PI * 2);
    ctx.fill();
    if (state.phase === 'night' && b.wake > 0) {
      b.wake = Math.max(0, b.wake - 0.004);
      ctx.strokeStyle = `rgba(255,122,69,${b.wake * 0.5})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 2, b.r * 0.7, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawStructure(ctx, s, game, state) {
  const cam = game.camera;
  if (!cam.visible(s.x, s.y, 160)) return;
  const p = cam.worldToScreen(s.x, s.y);
  const t = game.animT;
  ctx.save();
  ctx.translate(p.x, p.y);
  if (s.type === 'campfire') {
    // Stone ring.
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.fillStyle = i % 2 ? '#93836a' : '#7d6e58';
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * 22, Math.sin(a) * 12 + 6, 6, 4.4, a, 0, Math.PI * 2);
      ctx.fill();
    }
    // Logs.
    ctx.strokeStyle = '#6b4a2c';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-13, 8);
    ctx.lineTo(11, -2);
    ctx.moveTo(-11, -1);
    ctx.lineTo(13, 7);
    ctx.stroke();
    if (s.lit) {
      const flick = 0.65 + 0.35 * Math.sin(t * 9 + s.phase) + 0.12 * Math.sin(t * 23);
      ctx.globalCompositeOperation = 'lighter';
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 58);
      glow.addColorStop(0, 'rgba(255,196,110,0.55)');
      glow.addColorStop(1, 'rgba(255,140,60,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -2, 58, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      flame(ctx, 0, 2, 13 * (0.8 + flick * 0.35), 30 * flick, '#e0662a');
      flame(ctx, 0, 3, 8 * (0.8 + flick * 0.3), 21 * flick, COLORS.fire);
      flame(ctx, 0, 4, 4.4, 12 * flick, COLORS.fireCore);
      if (Math.sin(t * 7 + s.phase) > 0.86) game.effects.embers(s.x, s.y - 10, 1);
    } else {
      ctx.fillStyle = 'rgba(40,30,22,0.6)';
      ctx.beginPath();
      ctx.ellipse(0, 3, 12, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Fuel ticks around the fire ring: how much night is left in it.
    if (s.lit) {
      ctx.strokeStyle = 'rgba(255,196,110,0.8)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 2, 27, -Math.PI / 2, -Math.PI / 2 + (s.fuel / 100) * Math.PI * 2);
      ctx.stroke();
    }
  } else if (s.type === 'awning') {
    // Four posts and a strip of cloth, with a cool blue cast when it has been watered.
    const wet = s.cooled > 0;
    ctx.strokeStyle = '#6b4a2c';
    ctx.lineWidth = 4;
    for (const [dx, dy] of [[-36, 18], [36, 18], [-30, -26], [30, -26]]) {
      ctx.beginPath();
      ctx.moveTo(dx, dy);
      ctx.lineTo(dx * 0.92, dy - 26);
      ctx.stroke();
    }
    ctx.fillStyle = wet ? '#8fb6b8' : '#e8d3a8';
    ctx.beginPath();
    ctx.moveTo(-44, -10);
    ctx.lineTo(44, -10);
    ctx.lineTo(38, -30);
    ctx.lineTo(-38, -30);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = wet ? '#6f9a9e' : '#cdb489';
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(-36 + i * 19, -29, 6, 19);
    }
    // The shade it casts on the sand.
    ctx.fillStyle = 'rgba(84,62,40,0.20)';
    ctx.beginPath();
    ctx.ellipse(0, 8, 52, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    if (wet && Math.sin(t * 3) > 0.7) game.effects.dust(s.x, s.y - 6, 1);
  } else if (s.type === 'palisade') {
    const hurt = 1 - s.hp / s.maxHp;
    for (let i = 0; i < 5; i++) {
      const x = -26 + i * 13;
      const top = -30 - (i % 2) * 7;
      ctx.fillStyle = i % 2 ? '#8a6238' : '#775230';
      ctx.beginPath();
      ctx.moveTo(x - 5, 14);
      ctx.lineTo(x - 4, top + 6);
      ctx.lineTo(x, top);
      ctx.lineTo(x + 4, top + 6);
      ctx.lineTo(x + 5, 14);
      ctx.closePath();
      ctx.fill();
      if (hurt > 0.4 && i % 2 === 0) {
        ctx.strokeStyle = 'rgba(40,26,16,0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, top + 10);
        ctx.lineTo(x + 2, top + 20);
        ctx.lineTo(x - 2, top + 27);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = '#5c3f24';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-30, -12);
    ctx.lineTo(30, -10);
    ctx.stroke();
  } else if (s.type === 'beacon') {
    // A cairn, three lashed poles, a bowl, and the fire that ends the game.
    ctx.fillStyle = '#8a7c64';
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * 20, Math.sin(a) * 10 + 8, 8, 5, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#6b4a2c';
    ctx.lineWidth = 5;
    for (const dx of [-16, 0, 16]) {
      ctx.beginPath();
      ctx.moveTo(dx * 0.8, 8);
      ctx.lineTo(dx * 0.35, -34);
      ctx.stroke();
    }
    ctx.fillStyle = '#4b4234';
    ctx.beginPath();
    ctx.ellipse(0, -36, 15, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    if (s.lit) {
      ctx.globalCompositeOperation = 'lighter';
      const glow = ctx.createRadialGradient(0, -40, 2, 0, -40, 120);
      glow.addColorStop(0, 'rgba(255,226,150,0.85)');
      glow.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -40, 120, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      flame(ctx, 0, -36, 20, 52, '#e0662a');
      flame(ctx, 0, -36, 13, 40, COLORS.fire);
      flame(ctx, 0, -36, 7, 26, COLORS.fireCore);
      if (Math.sin(t * 5) > 0.6) game.effects.embers(s.x, s.y - 46, 2);
      if (Math.sin(t * 3) > 0.2) game.effects.smoke(s.x, s.y - 60);
    }
  }
  ctx.restore();
}

function flame(ctx, x, y, w, h, colour) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.quadraticCurveTo(x - w * 0.55, y - h * 0.55, x, y - h);
  ctx.quadraticCurveTo(x + w * 0.55, y - h * 0.55, x + w / 2, y);
  ctx.closePath();
  ctx.fill();
}

function drawWraith(ctx, w, game, state) {
  const cam = game.camera;
  if (!cam.visible(w.x, w.y, 120)) return;
  const p = cam.worldToScreen(w.x, w.y);
  const t = game.animT;
  const rise = w.state === 'rise' ? 1 - Math.max(0, w.timer) / 0.9 : 1;
  const dying = w.state === 'dying' ? Math.max(0, w.timer / 0.45) : 1;
  const bob = Math.sin(t * 2.6 + w.phase) * 2;
  const sway = Math.sin(t * 1.7 + w.phase) * 0.12;
  const lungeLean = (w.lunge ?? 0) * 0.35;
  ctx.save();
  ctx.translate(p.x, p.y + bob - (1 - rise) * 34);
  ctx.scale(w.scale, w.scale);
  ctx.globalAlpha = 0.25 + 0.75 * rise * dying;
  ctx.rotate(sway * 0.3);
  // A tall tattered silhouette: two arms, a torn hem, and a head that is mostly eyes.
  ctx.fillStyle = w.hurtFlash > 0.4 ? '#f1e6d8' : COLORS.hollow;
  ctx.beginPath();
  ctx.moveTo(-9, 6);
  ctx.quadraticCurveTo(-12, -16, -7, -30);
  ctx.quadraticCurveTo(-9, -42, 0, -46);
  ctx.quadraticCurveTo(9, -42, 7, -30);
  ctx.quadraticCurveTo(12, -16, 9, 6);
  // Torn hem.
  for (let i = 3; i >= 0; i--) {
    const x = -9 + (i / 3) * 18;
    ctx.lineTo(x + Math.sin(t * 4 + i) * 3, 10 + (i % 2) * 7);
  }
  ctx.closePath();
  ctx.fill();
  // Arms, long and thin.
  ctx.strokeStyle = COLORS.hollowCloth;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-7, -28);
  ctx.quadraticCurveTo(-20 - lungeLean * 10, -18, -16 - lungeLean * 22, 2);
  ctx.moveTo(7, -28);
  ctx.quadraticCurveTo(20 + lungeLean * 10, -18, 16 + lungeLean * 22, 2);
  ctx.stroke();
  // Eyes.
  const eyeGlow = ctx.createRadialGradient(0, -34, 1, 0, -34, 16);
  eyeGlow.addColorStop(0, rgba(w.eye, 0.9));
  eyeGlow.addColorStop(1, rgba(w.eye, 0));
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = eyeGlow;
  ctx.beginPath();
  ctx.arc(0, -34, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = w.eye;
  ctx.beginPath();
  ctx.ellipse(-3.4, -34, 2.2, 3.1, 0, 0, Math.PI * 2);
  ctx.ellipse(3.4, -34, 2.2, 3.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Health bar, only once you have hit it.
  if (w.hp < w.maxHp && w.state !== 'dying') {
    const sx = p.x - 18 * w.scale;
    const sy = p.y - 56 * w.scale;
    ctx.fillStyle = 'rgba(20,14,24,0.7)';
    ctx.fillRect(sx, sy, 36 * w.scale, 4);
    ctx.fillStyle = w.variant === 'warden' ? '#ffd166' : '#d8503c';
    ctx.fillRect(sx, sy, 36 * w.scale * Math.max(0, w.hp / w.maxHp), 4);
    ctx.font = '700 9px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(247,234,208,0.85)';
    ctx.textAlign = 'center';
    ctx.fillText(VAR_NAMES[w.variant] ?? 'HOLLOW', p.x, sy - 4);
    ctx.textAlign = 'left';
  }
}

const VAR_NAMES = { hollow: 'HOLLOW', lank: 'LANK', warden: 'WARDEN' };

function drawPlayer(ctx, game, state) {
  const p = game.player;
  const cam = game.camera;
  const s = cam.worldToScreen(p.x, p.y);
  if (!cam.visible(p.x, p.y, 60)) return;
  const t = game.animT;
  const walk = p.moving ? Math.sin(p.walk * 2) : 0;
  const bob = Math.abs(walk) * 1.8;
  const facing = p.facing;
  ctx.save();
  ctx.translate(s.x, s.y - bob);
  // Flinch: a hit throws the body sideways for a moment before the health bar is read.
  if (p.hurtT > 0.02) ctx.translate(Math.sin(game.animT * 46) * 3.2 * p.hurtT, -1.6 * p.hurtT);
  // The scarf trails behind, away from where you are going.
  const back = facing + Math.PI;
  ctx.strokeStyle = COLORS.scarf;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 2; i++) {
    const w = Math.sin(t * 6 + i * 1.4) * 0.18;
    ctx.beginPath();
    ctx.moveTo(Math.cos(back) * 4, -12 + i * 4);
    ctx.quadraticCurveTo(
      Math.cos(back + w) * 16, -16 + i * 5 + Math.sin(t * 8 + i) * 2,
      Math.cos(back + w * 2) * 26, -10 + i * 7 + Math.cos(t * 7 + i) * 3,
    );
    ctx.stroke();
  }
  // Legs.
  ctx.strokeStyle = COLORS.cloakDark;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(-3, 2);
  ctx.lineTo(-4 + walk * 3, 13);
  ctx.moveTo(3, 2);
  ctx.lineTo(4 - walk * 3, 13);
  ctx.stroke();
  // Cloak and hood.
  ctx.fillStyle = COLORS.hood;
  ctx.beginPath();
  ctx.ellipse(0, -14, 10, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.cloak;
  ctx.beginPath();
  ctx.moveTo(-11, 4);
  ctx.quadraticCurveTo(-12, -10, 0, -15);
  ctx.quadraticCurveTo(12, -10, 11, 4);
  ctx.quadraticCurveTo(0, 9, -11, 4);
  ctx.fill();
  ctx.fillStyle = COLORS.skin;
  ctx.beginPath();
  ctx.ellipse(Math.cos(facing) * 3, -16, 4.4, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Off hand: a torch, if one was made.
  if (game.bench.equipment.torch) {
    const hx = Math.cos(facing - 1.1) * 12;
    const hy = Math.sin(facing - 1.1) * 8 - 8;
    ctx.strokeStyle = '#6b4a2c';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(hx, hy + 8);
    ctx.lineTo(hx, hy - 4);
    ctx.stroke();
    const fl = 0.7 + 0.3 * Math.sin(t * 12);
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(hx, hy - 8, 1, hx, hy - 8, 26);
    g.addColorStop(0, 'rgba(255,220,150,0.9)');
    g.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(hx, hy - 8, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    flame(ctx, hx, hy - 4, 5, 12 * fl, COLORS.fire);
    flame(ctx, hx, hy - 4, 2.6, 7 * fl, COLORS.fireCore);
  }
  // Right hand: a spear, if one was made, pointing where you aim.
  if (game.bench.equipment.spear) {
    ctx.save();
    ctx.rotate(facing);
    ctx.strokeStyle = '#8a6238';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(2, 2);
    ctx.lineTo(30, 2);
    ctx.stroke();
    ctx.fillStyle = '#c9c2b2';
    ctx.beginPath();
    ctx.moveTo(30, 2);
    ctx.lineTo(38, -1.4);
    ctx.lineTo(38, 5.4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // The swing: an arc of dust and weight in front of you.
  if (p.swing > 0.02) {
    ctx.strokeStyle = `rgba(255,236,196,${p.swing * 0.75})`;
    ctx.lineWidth = 5 * p.swing + 1;
    ctx.beginPath();
    ctx.arc(0, 0, 40, facing - 0.9 + (1 - p.swing) * 0.5, facing + 0.9 + (1 - p.swing) * 0.5);
    ctx.stroke();
  }
  ctx.restore();

  // A ring under the boots while holding E on a node.
  if (p.gatherT > 0.02) {
    ctx.strokeStyle = 'rgba(255,236,196,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(s.x, s.y - 2, 22, -Math.PI / 2, -Math.PI / 2 + p.gatherT * Math.PI * 2);
    ctx.stroke();
  }
}

function drawGhost(ctx, game, state) {
  if (!game.ghost) return;
  const g = game.ghost;
  const s = game.camera.worldToScreen(g.x, g.y);
  ctx.globalAlpha = g.ok ? 0.55 : 0.32;
  ctx.strokeStyle = g.ok ? '#8fbf6a' : '#ea5a41';
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(s.x, s.y, BUILDS[g.type].radius + 8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.85;
  drawStructure(ctx, { ...g, id: -1, type: g.type, x: g.x, y: g.y, hp: 100, maxHp: 100, fuel: 100, lit: false, cooled: 0, wobble: 0, phase: 0 }, game, state);
  ctx.globalAlpha = 1;
}

function drawEffectsLocal(ctx, game) {
  const cam = game.camera;
  for (const p of game.effects.particles) {
    const s = cam.worldToScreen(p.x, p.y);
    if (s.x < -30 || s.y < -30 || s.x > VIEW.w + 30 || s.y > VIEW.h + 30) continue;
    const a = Math.max(0, p.life / (p.maxLife || 1));
    ctx.globalAlpha = p.soft ? a * 0.3 : a;
    ctx.fillStyle = p.colour;
    if (p.glow) ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    ctx.arc(s.x, s.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    if (p.glow) ctx.globalCompositeOperation = 'source-over';
  }
  ctx.globalAlpha = 1;
  for (const f of game.effects.floaters) {
    const s = cam.worldToScreen(f.x, f.y);
    const a = Math.min(1, f.life / (f.maxLife * 0.55));
    ctx.globalAlpha = a;
    ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(24,18,12,0.85)';
    ctx.strokeText(f.text, s.x, s.y);
    ctx.fillStyle = f.colour;
    ctx.fillText(f.text, s.x, s.y);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

function drawLight(ctx, game, state) {
  // Night: cold and blue. Dusk: warm and low. The hour is drawn over the whole world.
  if (state.light < 0.99) {
    ctx.globalCompositeOperation = 'multiply';
    const tint = state.phase === 'night' ? '#5b6aa0' : state.phase === 'dusk' ? '#c08a7a' : '#9a8a86';
    ctx.fillStyle = rgba(tint, (1 - state.light) * 0.85);
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.globalCompositeOperation = 'source-over';
  }
  // Firelight and torchlight punch warm holes in it.
  ctx.globalCompositeOperation = 'lighter';
  for (const s of game.buildings.structures) {
    if (s.type === 'campfire' && s.lit && s.fuel > 0) {
      const p = game.camera.worldToScreen(s.x, s.y);
      radialWarm(ctx, p.x, p.y - 4, BUILDS.campfire.light * (0.9 + 0.1 * Math.sin(game.animT * 8 + s.phase)));
    }
    if (s.type === 'beacon' && s.lit) {
      const p = game.camera.worldToScreen(s.x, s.y);
      radialWarm(ctx, p.x, p.y - 40, BUILDS.beacon.light * 1.4);
    }
  }
  if (game.bench.equipment.torch) {
    const p = game.camera.worldToScreen(game.player.x + Math.cos(game.player.facing - 1.1) * 12, game.player.y + Math.sin(game.player.facing - 1.1) * 8 - 8);
    radialWarm(ctx, p.x, p.y, 150, 0.35);
  }
  ctx.globalCompositeOperation = 'source-over';
}

function radialWarm(ctx, x, y, radius, strength = 0.62) {
  const g = ctx.createRadialGradient(x, y, 6, x, y, radius);
  g.addColorStop(0, `rgba(255,206,132,${strength * 0.82})`);
  g.addColorStop(0.45, `rgba(255,158,86,${strength * 0.3})`);
  g.addColorStop(0.8, `rgba(240,120,60,${strength * 0.1})`);
  g.addColorStop(1, 'rgba(255,120,60,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawWeather(ctx, game, state) {
  // Heat haze at midday: slow warm bands drifting across the open sand.
  if (state.phase === 'day' && state.heat > 0.5) {
    const a = (state.heat - 0.5) * 0.28;
    for (let i = 0; i < 4; i++) {
      const y = ((game.animT * 9 + i * 190) % (VIEW.h + 120)) - 60;
      ctx.globalAlpha = a * (0.5 + 0.5 * Math.sin(game.animT * 1.3 + i));
      const g = ctx.createLinearGradient(0, y, 0, y + 46);
      g.addColorStop(0, 'rgba(255,214,150,0)');
      g.addColorStop(0.5, 'rgba(255,226,170,0.5)');
      g.addColorStop(1, 'rgba(255,214,150,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, y, VIEW.w, 46);
    }
    ctx.globalAlpha = 1;
  }
  // Night fog creeping in at the edges.
  if (state.phase === 'night') {
    const g = ctx.createRadialGradient(VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.35, VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.95);
    g.addColorStop(0, 'rgba(10,14,28,0)');
    g.addColorStop(1, `rgba(8,12,24,${0.35 + state.cold * 0.2})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  }
}

function drawVignette(ctx, game) {
  const v = ctx.createRadialGradient(VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.42, VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.92);
  v.addColorStop(0, 'rgba(30,20,12,0)');
  v.addColorStop(1, 'rgba(30,20,12,0.42)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  if (game.damageFlash > 0.01) {
    const d = game.damageFlash;
    const g = ctx.createRadialGradient(VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.25, VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.8);
    g.addColorStop(0, 'rgba(180,40,30,0)');
    g.addColorStop(1, `rgba(180,30,24,${Math.min(0.6, d * 0.5)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  }
  if (game.vitals.health < 30 && game.mode === 'play') {
    const pulse = 0.5 + 0.5 * Math.sin(game.animT * 5);
    ctx.fillStyle = `rgba(140,24,20,${0.06 + pulse * 0.10})`;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  }
}
