// The interface: the four vitals, the sun's dial, the beacon objective, the six-slot satchel, the build
// hotbar, the bench, and the lines the desert says to you. Drawn in the same ochre-and-rust art as the
// world, and kept large so it reads even in a shrunken screenshot.

import { VIEW, ITEMS, ITEM_KEYS, RECIPES, BUILDS, BUILD_IDS, COLORS } from './config.js';
import { clockHint } from './daynight.js';
import { recipeStatus, beaconProgress, hotbarRows } from './crafting.js';

const FONT = '"Segoe UI", system-ui, -apple-system, Roboto, sans-serif';
const font = (size, weight = 700) => `${weight} ${size}px ${FONT}`;

const PANEL = {
  vitals: { x: 22, y: 18, w: 306, h: 150 },
  dial: { x: 452, y: 14, w: 376, h: 104 },
  objective: { x: 930, y: 18, w: 328, h: 138 },
  satchel: { x: 22, y: 586, w: 458, h: 120 },
  hotbar: { x: 496, y: 590, w: 312, h: 116 },
  notes: { x: 930, y: 552, w: 328, h: 148 },
};

export function drawHud(ctx, game) {
  const state = game.clockState;
  if (game.mode === 'title') {
    drawTitle(ctx, game);
    return;
  }
  if (game.craftOpen || game.notesOpen || game.mode === 'dead' || game.mode === 'win') {
    ctx.fillStyle = game.mode === 'dead' ? 'rgba(16,10,10,0.62)' : game.craftOpen ? 'rgba(10,8,6,0.26)' : 'rgba(10,8,6,0.5)';
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  }
  drawVitals(ctx, game);
  drawDial(ctx, game, state);
  drawObjective(ctx, game);
  drawSatchel(ctx, game);
  drawHotbar(ctx, game);
  drawNotes(ctx, game, state);
  drawPrompt(ctx, game);
  drawAlerts(ctx, game, state);
  if (game.craftOpen) drawBench(ctx, game);
  if (game.notesOpen) drawHelp(ctx, game);
  if (game.mode === 'dead') drawEndCard(ctx, game, false);
  if (game.mode === 'win') drawEndCard(ctx, game, true);
}

/* ---------- shared furniture ---------- */

function panel(ctx, r, opts = {}) {
  ctx.save();
  ctx.fillStyle = opts.fill ?? COLORS.panel;
  roundRect(ctx, r.x, r.y, r.w, r.h, 8);
  ctx.fill();
  ctx.strokeStyle = opts.frame ?? COLORS.frame;
  ctx.lineWidth = 1.6;
  roundRect(ctx, r.x + 0.8, r.y + 0.8, r.w - 1.6, r.h - 1.6, 8);
  ctx.stroke();
  // Scratched corner ticks, in the same hand as the world's rocks.
  ctx.strokeStyle = opts.tick ?? COLORS.frameDim;
  ctx.lineWidth = 2;
  const c = 9;
  for (const [x, y, sx, sy] of [[r.x + 5, r.y + 5, 1, 1], [r.x + r.w - 5, r.y + 5, -1, 1], [r.x + 5, r.y + r.h - 5, 1, -1], [r.x + r.w - 5, r.y + r.h - 5, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(x, y + sy * c);
    ctx.lineTo(x, y);
    ctx.lineTo(x + sx * c, y);
    ctx.stroke();
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, s, x, y, size, colour = COLORS.ink, weight = 700, align = 'left') {
  ctx.font = font(size, weight);
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
  ctx.textAlign = 'left';
}

function bar(ctx, x, y, w, h, value, colour, back = 'rgba(12,9,6,0.66)') {
  ctx.fillStyle = back;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  const pct = Math.max(0, Math.min(1, value / 100));
  if (pct > 0.001) {
    ctx.fillStyle = colour;
    roundRect(ctx, x, y, Math.max(h, w * pct), h, h / 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,246,220,0.22)';
    roundRect(ctx, x + 1.5, y + 1.5, Math.max(h, w * pct) - 3, h * 0.34, h * 0.2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(12,9,6,0.8)';
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.stroke();
}

/* ---------- vitals ---------- */

function drawVitals(ctx, game) {
  const r = PANEL.vitals;
  panel(ctx, r);
  const v = game.vitals;
  const rows = [
    { label: 'HEALTH', value: v.health, colour: COLORS.health, glyph: 'heart' },
    { label: 'HUNGER', value: v.hunger, colour: COLORS.hunger, glyph: 'meat' },
    { label: 'WATER', value: v.water, colour: COLORS.water, glyph: 'drop' },
    { label: 'WARMTH', value: v.warmth, colour: COLORS.warmth, glyph: 'flame' },
  ];
  rows.forEach((row, i) => {
    const y = r.y + 16 + i * 33;
    glyph(ctx, row.glyph, r.x + 15, y + 9, 12, row.colour);
    text(ctx, row.label, r.x + 36, y + 14, 16, COLORS.inkDim);
    bar(ctx, r.x + 134, y + 1, 116, 17, row.value, row.colour);
    text(ctx, `${Math.round(row.value)}`, r.x + r.w - 14, y + 15, 20, COLORS.ink, 700, 'right');
  });
  // Breath, thinner and quieter than the four that kill you.
  const y = r.y + 16 + 4 * 33 - 6;
  text(ctx, 'BREATH', r.x + 34, y + 13, 11, COLORS.inkDim, 600);
  bar(ctx, r.x + 116, y + 2, 100, 10, v.stamina ?? 100, '#b9a86a');
  if (game.bench.equipment.torch) chip(ctx, r.x + 224, y - 3, 'TORCH', '#ffb443');
  if (game.bench.equipment.spear) chip(ctx, r.x + 224, y + 8, 'SPEAR', '#c9c2b2');
}

function glyph(ctx, kind, x, y, size, colour) {
  ctx.save();
  ctx.strokeStyle = colour;
  ctx.fillStyle = colour;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  if (kind === 'heart') {
    ctx.moveTo(x, y + size * 0.6);
    ctx.bezierCurveTo(x - size, y - size * 0.3, x - size * 0.2, y - size, x, y - size * 0.25);
    ctx.bezierCurveTo(x + size * 0.2, y - size, x + size, y - size * 0.3, x, y + size * 0.6);
    ctx.fill();
  } else if (kind === 'meat') {
    ctx.ellipse(x, y, size * 0.8, size * 0.55, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = COLORS.panel;
    ctx.beginPath();
    ctx.moveTo(x - size * 0.4, y + size * 0.1);
    ctx.lineTo(x + size * 0.4, y - size * 0.1);
    ctx.stroke();
  } else if (kind === 'drop') {
    ctx.moveTo(x, y - size);
    ctx.quadraticCurveTo(x + size * 0.9, y + size * 0.1, x, y + size * 0.8);
    ctx.quadraticCurveTo(x - size * 0.9, y + size * 0.1, x, y - size);
    ctx.fill();
  } else if (kind === 'flame') {
    ctx.moveTo(x, y + size * 0.9);
    ctx.quadraticCurveTo(x - size, y + size * 0.1, x - size * 0.2, y - size);
    ctx.quadraticCurveTo(x + size * 0.9, y + size * 0.1, x, y + size * 0.9);
    ctx.fill();
  }
  ctx.restore();
}

function chip(ctx, x, y, label, colour) {
  ctx.font = font(9, 700);
  const w = ctx.measureText(label).width + 10;
  ctx.fillStyle = 'rgba(12,9,6,0.5)';
  roundRect(ctx, x, y, w, 13, 4);
  ctx.fill();
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, 13, 4);
  ctx.stroke();
  text(ctx, label, x + 5, y + 10, 9, colour, 700);
}

/* ---------- the sun's dial ---------- */

function drawDial(ctx, game, state) {
  const r = PANEL.dial;
  panel(ctx, r);
  // An arc from dawn to dusk with a marker; the night is the dark half of the ring.
  const cx = r.x + r.w / 2;
  const cy = r.y + 46;
  const rad = 62;
  ctx.save();
  ctx.lineWidth = 7;
  ctx.strokeStyle = 'rgba(12,9,6,0.55)';
  ctx.beginPath();
  ctx.arc(cx, cy, rad, Math.PI * 0.92, Math.PI * 0.08);
  ctx.stroke();
  // Daylight span (dawn end → dusk start) in warm ochre.
  const dayStart = Math.PI * 0.92 + ((Math.PI * 1.84) * (12 / 144));
  const dayEnd = dayStart + Math.PI * 1.84 * (70 / 144);
  ctx.strokeStyle = 'rgba(240,190,110,0.85)';
  ctx.beginPath();
  ctx.arc(cx, cy, rad, dayStart, dayEnd);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(112,150,210,0.55)';
  ctx.beginPath();
  ctx.arc(cx, cy, rad, dayEnd, Math.PI * 0.92 + Math.PI * 1.84);
  ctx.stroke();
  // The marker: sun by day, moon by night.
  const frac = state.t / 144;
  const a = Math.PI * 0.92 + Math.PI * 1.84 * frac;
  const mx = cx + Math.cos(a) * rad;
  const my = cy + Math.sin(a) * rad;
  ctx.fillStyle = state.isNight ? '#d9ecff' : '#ffe9b0';
  ctx.beginPath();
  ctx.arc(mx, my, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = state.isNight ? 'rgba(150,200,255,0.55)' : 'rgba(255,210,140,0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(mx, my, 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  // Labels inside the ring: the day number and the hour.
  text(ctx, `DAY ${state.day}`, cx - 44, cy - 14, 12, COLORS.inkDim);
  text(ctx, state.label, cx + 4, cy - 12, 22, COLORS.ink, 700, 'left');
  text(ctx, clockHint(state), cx + 4, cy + 8, 12, state.isNight ? '#a9c6ff' : COLORS.inkDim, 600, 'left');
  const clock = state.isNight ? `NIGHT ${state.day}` : `NIGHT IN ${Math.max(0, Math.round(state.untilNight))}S`;
  text(ctx, clock, cx - 44, cy + 26, 10, COLORS.inkDim, 700);
}

/* ---------- the beacon objective ---------- */

function drawObjective(ctx, game) {
  const r = PANEL.objective;
  panel(ctx, r, { frame: game.bench.stock.beacon > 0 ? COLORS.good : COLORS.frame });
  text(ctx, 'THE WAY OUT', r.x + 16, r.y + 26, 12, COLORS.inkDim);
  text(ctx, 'SIGNAL BEACON', r.x + 16, r.y + 48, 19, COLORS.ink);
  const prog = beaconProgress(game.inventory, game.bench);
  prog.rows.forEach((row, i) => {
    const x = r.x + 16 + i * 100;
    const y = r.y + 66;
    itemIcon(ctx, row.item, x + 10, y + 7, ITEMS[row.item].colour, row.have);
    text(ctx, `${row.have}/${row.need}`, x + 20, y + 11, 14, row.have >= row.need ? COLORS.good : COLORS.ink);
    bar(ctx, x, y + 16, 86, 6, Math.min(100, (row.have / row.need) * 100), ITEMS[row.item].colour);
  });
  const built = game.bench.stock.beacon > 0;
  const lit = game.buildings.structures.some((s) => s.type === 'beacon' && s.lit);
  const line = lit ? 'THE SIGNAL IS BURNING — DAWN IS COMING'
    : built ? 'PLACE IT (KEY 4), THEN PRESS E AT THE BEACON'
      : prog.ready ? 'CRAFT IT AT THE BENCH (C), THEN PLACE IT (4)'
        : 'GATHER WOOD, STONE AND EMBER';
  text(ctx, line, r.x + 16, r.y + 122, 11, lit || built ? COLORS.good : COLORS.inkDim, 700);
}

/* ---------- satchel and hotbar ---------- */

function drawSatchel(ctx, game) {
  const r = PANEL.satchel;
  panel(ctx, r);
  text(ctx, 'SATCHEL', r.x + 16, r.y + 20, 11, COLORS.inkDim);
  const slotW = 68;
  ITEM_KEYS.forEach((key, i) => {
    const x = r.x + 12 + i * (slotW + 4);
    const y = r.y + 30;
    const active = game.gatherItem === key;
    ctx.fillStyle = 'rgba(12,9,6,0.55)';
    roundRect(ctx, x, y, slotW, slotW, 6);
    ctx.fill();
    ctx.strokeStyle = active ? COLORS.good : 'rgba(200,164,105,0.45)';
    ctx.lineWidth = active ? 2.4 : 1.2;
    roundRect(ctx, x, y, slotW, slotW, 6);
    ctx.stroke();
    itemIcon(ctx, key, x + slotW / 2, y + 26, ITEMS[key].colour, game.inventory.counts[key]);
    text(ctx, `${game.inventory.counts[key]}`, x + slotW - 7, y + slotW - 7, 19, COLORS.ink, 700, 'right');
    text(ctx, ITEMS[key].name, x + slotW / 2, y + slotW + 13, 10, COLORS.inkDim, 700, 'center');
  });
}

function itemIcon(ctx, key, x, y, colour, count) {
  ctx.save();
  ctx.translate(x, y);
  if (key === 'wood') {
    ctx.strokeStyle = colour;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-11, 8);
    ctx.lineTo(10, -8);
    ctx.moveTo(-10, -7);
    ctx.lineTo(11, 7);
    ctx.stroke();
  } else if (key === 'fiber') {
    ctx.strokeStyle = colour;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(-10 + i * 6, 10);
      ctx.quadraticCurveTo(-6 + i * 6, -2, -12 + i * 7, -11);
      ctx.stroke();
    }
  } else if (key === 'stone') {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(-12, 7);
    ctx.lineTo(-8, -8);
    ctx.lineTo(4, -11);
    ctx.lineTo(12, 2);
    ctx.lineTo(6, 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.moveTo(-7, -1);
    ctx.lineTo(0, -9);
    ctx.lineTo(6, -2);
    ctx.closePath();
    ctx.fill();
  } else if (key === 'ember') {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.quadraticCurveTo(11, -2, 0, 10);
    ctx.quadraticCurveTo(-11, -2, 0, -12);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,240,190,0.75)';
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.quadraticCurveTo(5, 0, 0, 6);
    ctx.quadraticCurveTo(-5, 0, 0, -5);
    ctx.fill();
  } else if (key === 'fig') {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.ellipse(0, 0, 8, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,235,220,0.7)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-2, -9);
    ctx.quadraticCurveTo(2, -13, 5, -12);
    ctx.stroke();
  } else if (key === 'water') {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.quadraticCurveTo(10, -1, 0, 9);
    ctx.quadraticCurveTo(-10, -1, 0, -12);
    ctx.fill();
  }
  ctx.restore();
}

function drawHotbar(ctx, game) {
  const r = PANEL.hotbar;
  panel(ctx, r);
  text(ctx, 'BUILD  ·  PRESS 1-4, THEN CLICK THE SAND', r.x + 14, r.y + 18, 10, COLORS.inkDim);
  const rows = hotbarRows(game.bench);
  const slotW = 68;
  rows.forEach((row, i) => {
    const x = r.x + 12 + i * (slotW + 4);
    const y = r.y + 26;
    const selected = game.selectedBuild === row.id;
    ctx.fillStyle = selected ? 'rgba(200,164,105,0.22)' : 'rgba(12,9,6,0.55)';
    roundRect(ctx, x, y, slotW, slotW, 6);
    ctx.fill();
    ctx.strokeStyle = selected ? COLORS.frame : row.count > 0 ? 'rgba(200,164,105,0.6)' : 'rgba(200,164,105,0.25)';
    ctx.lineWidth = selected ? 2.6 : 1.2;
    roundRect(ctx, x, y, slotW, slotW, 6);
    ctx.stroke();
    buildIcon(ctx, row.id, x + slotW / 2, y + 28, row.count > 0);
    text(ctx, row.key, x + 6, y + 15, 11, COLORS.inkDim);
    text(ctx, `${row.count}`, x + slotW - 6, y + slotW - 6, 17, row.count > 0 ? COLORS.ink : COLORS.frameDim, 700, 'right');
    text(ctx, BUILDS[row.id].name.split(' ')[0], x + slotW / 2, y + slotW + 13, 10, selected ? COLORS.frame : COLORS.inkDim, 700, 'center');
  });
}

function buildIcon(ctx, id, x, y, has) {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = has ? 1 : 0.4;
  if (id === 'campfire') {
    ctx.fillStyle = '#8a7c64';
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 10, Math.sin(a) * 6 + 5, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#e0662a';
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.quadraticCurveTo(8, 0, 0, 7);
    ctx.quadraticCurveTo(-8, 0, 0, -12);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.quadraticCurveTo(4, 1, 0, 5);
    ctx.quadraticCurveTo(-4, 1, 0, -5);
    ctx.fill();
  } else if (id === 'awning') {
    ctx.fillStyle = '#e8d3a8';
    ctx.beginPath();
    ctx.moveTo(-13, -4);
    ctx.lineTo(13, -4);
    ctx.lineTo(9, -12);
    ctx.lineTo(-9, -12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#6b4a2c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-11, -4);
    ctx.lineTo(-11, 9);
    ctx.moveTo(11, -4);
    ctx.lineTo(11, 9);
    ctx.stroke();
  } else if (id === 'palisade') {
    ctx.fillStyle = '#775230';
    for (let i = 0; i < 3; i++) {
      const px = -9 + i * 9;
      ctx.beginPath();
      ctx.moveTo(px - 3, 10);
      ctx.lineTo(px - 3, -6);
      ctx.lineTo(px, -11);
      ctx.lineTo(px + 3, -6);
      ctx.lineTo(px + 3, 10);
      ctx.closePath();
      ctx.fill();
    }
  } else if (id === 'beacon') {
    ctx.strokeStyle = '#6b4a2c';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-8, 10);
    ctx.lineTo(-3, -10);
    ctx.moveTo(8, 10);
    ctx.lineTo(3, -10);
    ctx.stroke();
    ctx.fillStyle = '#8a7c64';
    ctx.beginPath();
    ctx.ellipse(0, -11, 7, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffb443';
    ctx.beginPath();
    ctx.arc(0, -14, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/* ---------- notes, prompt, alerts ---------- */

function drawNotes(ctx, game, state) {
  const r = PANEL.notes;
  panel(ctx, r, { fill: COLORS.panelSoft });
  text(ctx, 'FIELD NOTES', r.x + 14, r.y + 20, 11, COLORS.inkDim);
  const lines = game.log.slice(-3);
  lines.forEach((line, i) => {
    wrapText(ctx, line, r.x + 14, r.y + 40 + i * 18, r.w - 28, 12, i === lines.length - 1 ? COLORS.ink : COLORS.inkDim);
  });
  // The trade the desert is always making, named at the bottom of the notes: what each resource is
  // worth tonight, so a player can see the choice before they spend it.
  const trade = state.phase === 'night'
    ? 'WOOD IS WARMTH TONIGHT. THE FIRE IS THE WALL.'
    : state.phase === 'day'
      ? 'WOOD IS WALLS. WATER IS A DRINK — OR A BETTER AWNING.'
      : 'EMBER IS A TORCH — OR ONE THIRD OF THE WAY OUT.';
  text(ctx, trade, r.x + 14, r.y + 100, 11, COLORS.frame, 700);
  text(ctx, 'WASD MOVE  ·  E GATHER  ·  CLICK STRIKE', r.x + 14, r.y + 120, 10, COLORS.frameDim);
  text(ctx, 'C BENCH  ·  1-4 BUILD  ·  Q FIG  ·  R WATER  ·  SHIFT RUN', r.x + 14, r.y + 136, 10, COLORS.frameDim);
  text(ctx, 'H HELP', r.x + r.w - 58, r.y + 20, 10, COLORS.frameDim);
}

function wrapText(ctx, s, x, y, maxW, size, colour) {
  ctx.font = font(size, 600);
  ctx.fillStyle = colour;
  const words = s.split(' ');
  let line = '';
  let yy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, yy);
      line = word;
      yy += size + 5;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, yy);
}

function drawPrompt(ctx, game) {
  const action = game.interaction;
  if (!action) return;
  const label = action.label;
  ctx.font = font(15, 700);
  const w = ctx.measureText(label).width + 78;
  const x = VIEW.w / 2 - w / 2;
  const y = 546;
  ctx.fillStyle = 'rgba(20,15,10,0.82)';
  roundRect(ctx, x, y, w, 34, 8);
  ctx.fill();
  ctx.strokeStyle = COLORS.frame;
  ctx.lineWidth = 1.4;
  roundRect(ctx, x, y, w, 34, 8);
  ctx.stroke();
  // The E key, drawn as a keycap.
  ctx.fillStyle = COLORS.ink;
  roundRect(ctx, x + 10, y + 7, 21, 21, 4);
  ctx.fill();
  text(ctx, 'E', x + 20.5, y + 22, 14, '#241a12', 700, 'center');
  text(ctx, label, x + 40, y + 23, 15, COLORS.ink);
  if (game.player.gatherT > 0.02) {
    ctx.strokeStyle = COLORS.good;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x + w - 20, y + 17, 10, -Math.PI / 2, -Math.PI / 2 + game.player.gatherT * Math.PI * 2);
    ctx.stroke();
  }
}

function drawAlerts(ctx, game, state) {
  const alerts = [];
  if (game.damageFlash > 0.25 && game.lastHurt === 'hollow') alerts.push({ text: 'THE HOLLOW HAVE YOU', colour: COLORS.danger });
  else if (state.phase === 'day' && state.heat > 0.62 && !game.env?.shade) alerts.push({ text: 'SUNSCORCH — GET UNDER AN AWNING', colour: COLORS.danger });
  else if (state.isNight && state.cold > 0.45 && !game.env?.inFirelight) alerts.push({ text: 'THE COLD IS TAKING YOU — FIND FIRE', colour: '#a9c6ff' });
  else if (game.threatNear) alerts.push({ text: 'THE HOLLOW ARE CLOSE', colour: COLORS.danger });
  if (alerts.length === 0) return;
  const a = alerts[0];
  ctx.font = font(16, 700);
  const w = ctx.measureText(a.text).width + 44;
  const x = VIEW.w / 2 - w / 2;
  const y = 128;
  const pulse = 0.6 + 0.4 * Math.sin(game.animT * 4);
  ctx.fillStyle = 'rgba(20,12,10,0.82)';
  roundRect(ctx, x, y, w, 30, 6);
  ctx.fill();
  ctx.strokeStyle = a.colour;
  ctx.lineWidth = 1.6;
  roundRect(ctx, x, y, w, 30, 6);
  ctx.stroke();
  ctx.globalAlpha = pulse;
  text(ctx, a.text, x + 22, y + 21, 16, a.colour);
  ctx.globalAlpha = 1;
}

/* ---------- the bench ---------- */

export const CRAFT_RECT = { x: 250, y: 108, w: 780, h: 508 };
export const CRAFT_CARD = { w: 366, h: 132, gapX: 18, gapY: 14, padX: 14, padY: 52 };

export function craftCardAt(mx, my) {
  const grid = CRAFT_RECT;
  for (let i = 0; i < RECIPES.length; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = grid.x + CRAFT_CARD.padX + col * (CRAFT_CARD.w + CRAFT_CARD.gapX);
    const y = grid.y + CRAFT_CARD.padY + row * (CRAFT_CARD.h + CRAFT_CARD.gapY);
    if (mx >= x && mx <= x + CRAFT_CARD.w && my >= y && my <= y + CRAFT_CARD.h) return RECIPES[i];
  }
  return null;
}

function drawBench(ctx, game) {
  const r = CRAFT_RECT;
  panel(ctx, r, { fill: 'rgba(34,26,18,0.96)' });
  text(ctx, 'THE BENCH', r.x + 20, r.y + 34, 22, COLORS.ink);
  text(ctx, 'WHAT YOU CARRY IS WHAT YOU CAN MAKE  ·  CLICK A CARD  ·  C TO CLOSE', r.x + 154, r.y + 32, 11, COLORS.inkDim);
  RECIPES.forEach((recipe, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = r.x + CRAFT_CARD.padX + col * (CRAFT_CARD.w + CRAFT_CARD.gapX);
    const y = r.y + CRAFT_CARD.padY + row * (CRAFT_CARD.h + CRAFT_CARD.gapY);
    const status = recipeStatus(game.inventory, game.bench, recipe);
    const hover = game.hoverRecipe === recipe.id;
    ctx.fillStyle = status.ok ? (hover ? 'rgba(200,164,105,0.20)' : 'rgba(70,54,36,0.55)') : 'rgba(24,18,12,0.55)';
    roundRect(ctx, x, y, CRAFT_CARD.w, CRAFT_CARD.h, 7);
    ctx.fill();
    ctx.strokeStyle = status.ok ? (hover ? COLORS.frame : 'rgba(200,164,105,0.55)') : 'rgba(120,98,66,0.35)';
    ctx.lineWidth = status.ok ? 1.8 : 1;
    roundRect(ctx, x, y, CRAFT_CARD.w, CRAFT_CARD.h, 7);
    ctx.stroke();
    text(ctx, recipe.name, x + 14, y + 26, 17, status.ok ? COLORS.ink : COLORS.inkDim);
    text(ctx, recipe.kind === 'build' ? 'BUILD' : 'CARRY', x + CRAFT_CARD.w - 14, y + 24, 10, COLORS.frameDim, 700, 'right');
    // Costs, with what you have under each.
    let cx = x + 14;
    for (const [item, need] of Object.entries(recipe.cost)) {
      const have = game.inventory.counts[item] ?? 0;
      const ok = have >= need;
      ctx.fillStyle = 'rgba(12,9,6,0.5)';
      roundRect(ctx, cx, y + 38, 62, 32, 5);
      ctx.fill();
      itemIcon(ctx, item, cx + 15, y + 54, ITEMS[item].colour, have);
      text(ctx, `${have}/${need}`, cx + 28, y + 60, 14, ok ? COLORS.good : COLORS.danger);
      cx += 68;
    }
    wrapText(ctx, recipe.hint, x + 14, y + 92, CRAFT_CARD.w - 28, 11, COLORS.inkDim);
    if (status.owned) text(ctx, 'ALREADY CARRIED', x + CRAFT_CARD.w - 14, y + 116, 10, COLORS.good, 700, 'right');
    else if (!status.affordable) text(ctx, 'GATHER MORE', x + CRAFT_CARD.w - 14, y + 116, 10, COLORS.frameDim, 700, 'right');
    else text(ctx, 'CLICK TO MAKE', x + CRAFT_CARD.w - 14, y + 116, 10, COLORS.frame, 700, 'right');
  });
}

function drawHelp(ctx, game) {
  const r = { x: 250, y: 140, w: 780, h: 440 };
  panel(ctx, r, { fill: 'rgba(34,26,18,0.97)' });
  text(ctx, 'HOW TO STAY ALIVE', r.x + 24, r.y + 40, 22, COLORS.ink);
  const lines = [
    'DAY — the sun drinks your water. Build an AWNING (2) and stand in its shade at midday;',
    '      pour WATER on the cloth (E) to cool it, which costs a drink to stop the sunscorch.',
    'NIGHT — the cold takes your warmth and the HOLLOW climb out of the burrows.',
    '      A CAMPFIRE (1) keeps you warm and the Hollow will not cross its light; feed it WOOD (E).',
    'FIGHT — click to swing; a SPEAR hits harder. A PALISADE (3) is a wall they must claw down.',
    'GATHER — hold E at brush, cactus, stone, ember seams and the oasis. Q eats a fig, R drinks.',
    'OUT — gather 6 wood, 4 stone, 3 ember, craft the SIGNAL BEACON (C), place it (4), light it (E).',
    'DAWN — the Hollow flee the light. Each dawn you have survived is another day the desert lost.',
  ];
  lines.forEach((line, i) => text(ctx, line, r.x + 26, r.y + 88 + i * 30, 15, i % 2 === 0 ? COLORS.ink : COLORS.inkDim, 600));
  text(ctx, 'CLICK OR PRESS H TO CLOSE', r.x + 26, r.y + r.h - 26, 11, COLORS.frameDim);
}

/* ---------- title and endings ---------- */

function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(14,10,8,0.55)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // The name, scratched into the sand: a big warm word with a hard shadow.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = font(108, 800);
  ctx.fillStyle = 'rgba(20,12,8,0.65)';
  ctx.fillText('HOLLOWSUN', VIEW.w / 2 + 5, 236 + 5);
  const grad = ctx.createLinearGradient(0, 150, 0, 250);
  grad.addColorStop(0, '#fff1c8');
  grad.addColorStop(0.55, '#f3c777');
  grad.addColorStop(1, '#c9703c');
  ctx.fillStyle = grad;
  ctx.fillText('HOLLOWSUN', VIEW.w / 2, 236);
  ctx.font = font(20, 600);
  ctx.fillStyle = COLORS.ink;
  ctx.fillText('The sun is a monster here. The night is worse.', VIEW.w / 2, 286);
  ctx.textAlign = 'left';
  ctx.restore();

  const r = { x: 372, y: 330, w: 536, h: 214 };
  panel(ctx, r);
  const lines = [
    ['WASD / ARROWS', 'walk'],
    ['MOUSE', 'aim, click to strike'],
    ['HOLD E', 'gather, drink, feed a fire, light the beacon'],
    ['C', 'the bench: craft what you gathered'],
    ['1 2 3 4', 'place campfire, awning, palisade, beacon'],
    ['Q / R', 'eat a fig / drink water'],
    ['SHIFT', 'run (costs breath)'],
  ];
  lines.forEach(([key, what], i) => {
    text(ctx, key, r.x + 24, r.y + 36 + i * 25, 14, COLORS.frame);
    text(ctx, what, r.x + 168, r.y + 36 + i * 25, 14, COLORS.inkDim, 600);
  });
  const pulse = 0.55 + 0.45 * Math.sin(game.animT * 2.6);
  ctx.globalAlpha = pulse;
  text(ctx, 'CLICK TO WAKE IN THE DESERT', VIEW.w / 2, 596, 19, COLORS.ink, 700, 'center');
  ctx.globalAlpha = 1;
  text(ctx, 'a game of one more dawn', VIEW.w / 2, 654, 12, COLORS.frameDim, 600, 'center');
}

function drawEndCard(ctx, game, won) {
  const r = { x: 340, y: 190, w: 600, h: 320 };
  panel(ctx, r, { frame: won ? COLORS.good : COLORS.danger });
  text(ctx, won ? 'SIGNAL SENT' : 'THE DESERT KEEPS YOU', VIEW.w / 2, r.y + 62, 40, won ? COLORS.good : COLORS.danger, 800, 'center');
  text(ctx, won ? 'The rescue finds you at first light.' : game.deathCause ? deathText(game.deathCause) : 'You did not see another dawn.', VIEW.w / 2, r.y + 104, 16, COLORS.ink, 600, 'center');
  const stat = `DAY ${game.clockState.day}  ·  ${Math.round(game.stats.gathered)} GATHERED  ·  ${Math.round(game.stats.built)} BUILT  ·  ${game.creatures.killed} HOLLOW DOWN`;
  text(ctx, stat, VIEW.w / 2, r.y + 156, 14, COLORS.inkDim, 700, 'center');
  text(ctx, `wood ${game.inventory.counts.wood} · stone ${game.inventory.counts.stone} · ember ${game.inventory.counts.ember} · water ${game.inventory.counts.water}`, VIEW.w / 2, r.y + 184, 13, COLORS.frameDim, 600, 'center');
  const pulse = 0.6 + 0.4 * Math.sin(game.animT * 3);
  ctx.globalAlpha = pulse;
  text(ctx, 'CLICK OR PRESS ENTER TO TRY AGAIN', VIEW.w / 2, r.y + 240, 16, COLORS.ink, 700, 'center');
  ctx.globalAlpha = 1;
}

function deathText(cause) {
  if (cause === 'thirst') return 'The sun drank the last of you.';
  if (cause === 'cold') return 'The night kept you.';
  if (cause === 'hunger') return 'You sat down in the sand and did not get up.';
  if (cause === 'hollow') return 'The Hollow took you before dawn.';
  if (cause === 'kite') return 'A kite came down out of the glare.';
  if (cause === 'sunscorch') return 'No shade, no water, no shade.';
  return 'The desert keeps what it takes.';
}

/** A one-line summary the probe and the HUD share, for tests that cannot look at pixels. */
export function hudSummary(game) {
  return {
    health: Math.round(game.vitals.health),
    hunger: Math.round(game.vitals.hunger),
    water: Math.round(game.vitals.water),
    warmth: Math.round(game.vitals.warmth),
    inventory: { ...game.inventory.counts },
    structures: game.buildings.placed,
    stock: { ...game.bench.stock },
    wraiths: game.creatures.wraiths.length,
    day: game.clockState.day,
    phase: game.clockState.phase,
    objective: beaconProgress(game.inventory, game.bench),
    hotbar: hotbarRows(game.bench),
  };
}
