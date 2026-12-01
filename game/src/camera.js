// The camera: it lags the wanderer a little, leans toward where the mouse is looking, shakes when
// something hits, and clamps to the edge of the desert so the void never shows.

import { VIEW } from './config.js';
import { clamp } from './rng.js';

export function createCamera(world, player) {
  return {
    x: player.x,
    y: player.y,
    targetX: player.x,
    targetY: player.y,
    shake: 0,
    shakePhase: 0,
    lead: { x: 0, y: 0 },
    zoom: 1,
    world,
    screenToWorld(sx, sy) {
      return { x: sx + this.x - VIEW.w / 2, y: sy + this.y - VIEW.h / 2 };
    },
    worldToScreen(wx, wy) {
      return { x: wx - this.x + VIEW.w / 2, y: wy - this.y + VIEW.h / 2 };
    },
    visible(wx, wy, pad = 80) {
      return Math.abs(wx - this.x) < VIEW.w / 2 + pad && Math.abs(wy - this.y) < VIEW.h / 2 + pad;
    },
  };
}

export function updateCamera(cam, game, dt) {
  const p = game.player;
  // Lean a little toward the aim so the danger ahead of the swing is on screen before it arrives.
  const aim = cam.screenToWorld(game.input.mouse.x, game.input.mouse.y);
  const leanX = clamp((aim.x - p.x) * 0.16, -90, 90);
  const leanY = clamp((aim.y - p.y) * 0.16, -70, 70);
  cam.lead.x += (leanX - cam.lead.x) * Math.min(1, dt * 2.4);
  cam.lead.y += (leanY - cam.lead.y) * Math.min(1, dt * 2.4);
  cam.targetX = p.x + cam.lead.x;
  cam.targetY = p.y + cam.lead.y;
  cam.x += (cam.targetX - cam.x) * Math.min(1, dt * 6.5);
  cam.y += (cam.targetY - cam.y) * Math.min(1, dt * 6.5);

  const halfW = VIEW.w / 2;
  const halfH = VIEW.h / 2;
  cam.x = clamp(cam.x, halfW, cam.world.width - halfW);
  cam.y = clamp(cam.y, halfH, cam.world.height - halfH);

  cam.shake = Math.max(0, cam.shake - dt * 26);
  cam.shakePhase += dt * 42;
}

/** The screen offset a shake adds right now; call once per frame before drawing the world. */
export function shakeOffset(cam) {
  if (cam.shake <= 0.01) return { x: 0, y: 0 };
  const a = cam.shakePhase;
  return { x: Math.sin(a * 1.7) * cam.shake * 0.6, y: Math.cos(a * 2.3) * cam.shake * 0.5 };
}
