// The clock that makes the desert turn: dawn, a long hot day, dusk, and the night that belongs to the
// Hollow. It also owns the sky's colour keyframes and the heat and cold curves the survival rules read,
// so what the screen shows and what hurts you always agree.

import { CYCLE, CYCLE_LEN } from './config.js';
import { clamp, smoothstep, lerp } from './rng.js';

const SKY_STOPS = [
  { t: 0, top: '#6a5a8c', bottom: '#f0b070' },
  { t: 7, top: '#b98a9a', bottom: '#f8c890' },
  { t: 16, top: '#eccfa2', bottom: '#fbeac8' },
  { t: 46, top: '#f4dcae', bottom: '#fdf0d2' },
  { t: 76, top: '#f7e2b4', bottom: '#fdefcf' },
  { t: 86, top: '#e0a479', bottom: '#f2b06e' },
  { t: 94, top: '#a9627e', bottom: '#e58a5c' },
  { t: 100, top: '#5c4472', bottom: '#b06a68' },
  { t: 106, top: '#2a2a54', bottom: '#5c4a70' },
  { t: 114, top: '#111832', bottom: '#243050' },
  { t: 130, top: '#0c1226', bottom: '#1c2742' },
  { t: 140, top: '#2b2c50', bottom: '#4a3f62' },
  { t: CYCLE_LEN, top: '#6a5a8c', bottom: '#f0b070' },
];

function toRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}
function toHex(rgb) {
  return `#${rgb.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('')}`;
}
export function hexLerp(a, b, t) {
  const ca = toRgb(a);
  const cb = toRgb(b);
  return toHex([lerp(ca[0], cb[0], t), lerp(ca[1], cb[1], t), lerp(ca[2], cb[2], t)]);
}
export function rgba(hex, alpha) {
  const [r, g, b] = toRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}
export function shade(hex, amount) {
  const [r, g, b] = toRgb(hex);
  const f = (v) => (amount < 0 ? v * (1 + amount) : v + (255 - v) * amount);
  return toHex([f(r), f(g), f(b)]);
}

// Phase boundaries inside one cycle: dawn, day, dusk, night.
const DAWN_END = CYCLE.dawn;
const DAY_END = DAWN_END + CYCLE.day;
const DUSK_END = DAY_END + CYCLE.dusk;

/** Everything the renderer, the HUD and the survival rules need to know about one moment. */
export function clockState(clock) {
  const day = Math.floor(clock / CYCLE_LEN) + 1;
  const t = ((clock % CYCLE_LEN) + CYCLE_LEN) % CYCLE_LEN;
  const phase = t < DAWN_END ? 'dawn' : t < DAY_END ? 'day' : t < DUSK_END ? 'dusk' : 'night';

  // The sun climbs from the eastern horizon to the western one, and is gone after dusk.
  const sunT = clamp(t / DUSK_END, 0, 1);
  const elevation = Math.sin(Math.PI * sunT);
  const sunX = Math.cos(Math.PI * sunT);
  const sunY = 1 - elevation;
  const moonT = clamp((t - DUSK_END) / (CYCLE_LEN - DUSK_END), 0, 1);

  const heat = phase === 'day' ? Math.sin(Math.PI * clamp((t - DAWN_END) / CYCLE.day, 0, 1)) : 0;
  const cold = phase === 'night'
    ? smoothstep(DUSK_END, DUSK_END + 14, t) * (1 - 0.85 * smoothstep(CYCLE_LEN - 6, CYCLE_LEN, t))
    : phase === 'dawn'
      ? 0.22 * (1 - smoothstep(0, DAWN_END, t))
      : phase === 'dusk'
        ? 0.12 * smoothstep(DAY_END, DUSK_END, t)
        : 0;

  let light = 1;
  if (phase === 'dawn') light = lerp(0.28, 0.95, smoothstep(0, DAWN_END, t));
  else if (phase === 'dusk') light = lerp(0.95, 0.34, smoothstep(DAY_END, DUSK_END, t));
  else if (phase === 'night') light = 0.22;

  // Sky colour: interpolate the keyframes around t.
  let i = 0;
  while (i < SKY_STOPS.length - 2 && SKY_STOPS[i + 1].t <= t) i++;
  const a = SKY_STOPS[i];
  const b = SKY_STOPS[i + 1];
  const k = clamp((t - a.t) / (b.t - a.t), 0, 1);
  const skyTop = hexLerp(a.top, b.top, k);
  const skyBottom = hexLerp(a.bottom, b.bottom, k);

  const label = phase === 'dawn' ? 'DAWN'
    : phase === 'day' ? (heat > 0.82 ? 'MIDDAY' : heat > 0.3 ? 'MORNING' : 'AFTERNOON')
      : phase === 'dusk' ? 'DUSK' : 'NIGHT';

  const untilNight = phase === 'day' ? DAY_END - t : phase === 'dawn' ? DAY_END - t : 0;
  const untilDawn = phase === 'night' ? CYCLE_LEN - t : 0;

  return {
    clock,
    day,
    t,
    phase,
    label,
    sunT,
    elevation,
    sunX,
    sunY,
    moonT,
    heat,
    cold,
    light,
    skyTop,
    skyBottom,
    untilNight,
    untilDawn,
    isNight: phase === 'night',
    isDay: phase === 'day' || phase === 'dawn',
    sunVisible: phase === 'day' || (phase === 'dawn' && t > 2) || (phase === 'dusk' && t < DAY_END + 4),
  };
}

/** The short line the HUD shows under the dial. */
export function clockHint(state) {
  if (state.phase === 'night') return `Dawn in ${Math.max(0, Math.round(state.untilDawn))}s`;
  if (state.phase === 'dusk') return 'The Hollow are waking';
  if (state.phase === 'dawn') return `Day ${state.day} begins`;
  return `Night in ${Math.max(0, Math.round(state.untilNight))}s`;
}
