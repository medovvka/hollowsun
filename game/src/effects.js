// Small particles and floating words: sand kicked up by boots, embers off a fire, dust when a Hollow
// comes apart, the "+1 WOOD" that tells you a gather worked. All of it is drawn in screen space by the
// renderer, and none of it is kept after it fades.

import { VIEW } from './config.js';

export function createEffects() {
  const fx = { particles: [], floaters: [] };
  fx.burst = (x, y, n, colour, spread = 70, size = 3) => burst(fx, x, y, n, colour, spread, size);
  fx.dust = (x, y, n = 1) => dust(fx, x, y, n);
  fx.embers = (x, y, n = 1, colour) => embers(fx, x, y, n, colour);
  fx.smoke = (x, y) => smoke(fx, x, y);
  fx.floater = (x, y, text, colour) => addFloater(fx, x, y, text, colour);
  return fx;
}

export function updateEffects(fx, dt) {
  for (const p of fx.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += (p.gravity ?? 0) * dt;
    p.vx *= 1 - Math.min(0.9, (p.drag ?? 1.5) * dt);
    p.vy *= 1 - Math.min(0.9, (p.drag ?? 1.5) * dt);
  }
  fx.particles = fx.particles.filter((p) => p.life > 0);
  for (const f of fx.floaters) {
    f.life -= dt;
    f.y -= 26 * dt;
  }
  fx.floaters = fx.floaters.filter((f) => f.life > 0);
}

export function burst(fx, x, y, n, colour, spread = 70, size = 3) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = Math.random() * spread;
    fx.particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - 18,
      life: 0.32 + Math.random() * 0.42,
      maxLife: 0.74,
      colour,
      size: size * (0.6 + Math.random() * 0.9),
      drag: 2.4,
      gravity: 12,
    });
  }
}

export function dust(fx, x, y, n) {
  for (let i = 0; i < n; i++) {
    fx.particles.push({
      x: x + (Math.random() - 0.5) * 12,
      y: y + (Math.random() - 0.5) * 6,
      vx: (Math.random() - 0.5) * 22,
      vy: -6 - Math.random() * 10,
      life: 0.28 + Math.random() * 0.3,
      maxLife: 0.58,
      colour: '#d9c39a',
      size: 2 + Math.random() * 2.6,
      drag: 3,
      gravity: 2,
    });
  }
}

export function embers(fx, x, y, n = 1, colour = '#ffb443') {
  for (let i = 0; i < n; i++) {
    fx.particles.push({
      x: x + (Math.random() - 0.5) * 14,
      y: y + (Math.random() - 0.5) * 6,
      vx: (Math.random() - 0.5) * 16,
      vy: -22 - Math.random() * 26,
      life: 0.5 + Math.random() * 0.8,
      maxLife: 1.3,
      colour,
      size: 1.4 + Math.random() * 1.8,
      drag: 0.8,
      gravity: -6,
      glow: true,
    });
  }
}

export function smoke(fx, x, y) {
  fx.particles.push({
    x: x + (Math.random() - 0.5) * 8,
    y,
    vx: (Math.random() - 0.5) * 8,
    vy: -14 - Math.random() * 8,
    life: 1.2 + Math.random(),
    maxLife: 2.2,
    colour: '#b9a98f',
    size: 4 + Math.random() * 5,
    drag: 0.4,
    gravity: -3,
    soft: true,
  });
}

export function addFloater(fx, x, y, text, colour) {
  fx.floaters.push({ x, y, text, colour, life: 1.15, maxLife: 1.15 });
}

export function drawEffects(ctx, fx, cam) {
  for (const p of fx.particles) {
    const s = cam.worldToScreen(p.x, p.y);
    if (s.x < -40 || s.y < -40 || s.x > VIEW.w + 40 || s.y > VIEW.h + 40) continue;
    const a = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = p.soft ? a * 0.35 : a;
    ctx.fillStyle = p.colour;
    if (p.glow) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.beginPath();
      ctx.arc(s.x, s.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    } else {
      ctx.beginPath();
      ctx.arc(s.x, s.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  for (const f of fx.floaters) {
    const s = cam.worldToScreen(f.x, f.y);
    const a = Math.min(1, f.life / (f.maxLife * 0.6));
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
