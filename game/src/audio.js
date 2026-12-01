// Every sound in HOLLOWSUN is synthesised right here with the Web Audio API: no audio files, so the game
// stays a set of static files with nothing to fetch. Wind, fire, stone hits, the Hollow's call, and a
// night drone that comes in when the light goes.

export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    noise: null,
    started: false,
    windGain: null,
    droneGain: null,
    fireGain: null,
    night: 0,
    target: 0,
    lastPlay: {},
    unlock() {
      if (audio.started) return;
      const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Ctx) return;
      try {
        audio.ctx = new Ctx();
        audio.master = audio.ctx.createGain();
        audio.master.gain.value = 0.55;
        audio.master.connect(audio.ctx.destination);
        audio.noise = makeNoise(audio.ctx);
        audio.started = true;
        startBeds(audio);
      } catch {
        audio.started = false;
      }
    },
    setNight(night) {
      audio.target = night ? 1 : 0;
    },
    tick(dt) {
      if (!audio.started) return;
      audio.night += (audio.target - audio.night) * Math.min(1, dt * 0.8);
      audio.droneGain.gain.value = 0.05 + audio.night * 0.10;
      audio.windGain.gain.value = 0.05 + (1 - audio.night) * 0.06;
    },
    play(name) {
      if (!audio.started) return;
      const now = audio.ctx.currentTime;
      // Rate-limit repeated one-shots so gathering does not stack into noise.
      if (audio.lastPlay[name] && now - audio.lastPlay[name] < 0.045) return;
      audio.lastPlay[name] = now;
      switch (name) {
        case 'gather': blip(audio, 660, 0.06, 0.05, 'triangle'); break;
        case 'swing': whoosh(audio, 0.09, 0.06); break;
        case 'hit': thud(audio, 84, 0.16, 0.16); break;
        case 'hitWraith': thud(audio, 116, 0.13, 0.13); break;
        case 'wraithDie': sweep(audio, 220, 60, 0.4, 0.1, 'sawtooth'); break;
        case 'howl': sweep(audio, 320, 140, 0.85, 0.12, 'sawtooth'); break;
        case 'kite': sweep(audio, 980, 520, 0.4, 0.07, 'triangle'); break;
        case 'craft': blip(audio, 520, 0.1, 0.06, 'square'); blip(audio, 780, 0.12, 0.05, 'triangle'); break;
        case 'place': thud(audio, 60, 0.18, 0.14); break;
        case 'fire': crackle(audio, 0.3, 0.1); break;
        case 'cool': sweep(audio, 1400, 400, 0.35, 0.05, 'sine'); break;
        case 'beacon': chord(audio, [392, 494, 587, 784], 1.6, 0.09); break;
        case 'death': chord(audio, [196, 147, 98], 1.4, 0.1); break;
        default: blip(audio, 440, 0.05, 0.04, 'sine');
      }
    },
  };
  return audio;
}

function makeNoise(ctx) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last * 3.2;
  }
  return buffer;
}

function startBeds(audio) {
  const ctx = audio.ctx;
  const now = ctx.currentTime;

  // Wind: a slowly breathing filtered noise bed.
  const wind = ctx.createBufferSource();
  wind.buffer = audio.noise;
  wind.loop = true;
  const windFilter = ctx.createBiquadFilter();
  windFilter.type = 'bandpass';
  windFilter.frequency.value = 420;
  windFilter.Q.value = 0.6;
  audio.windGain = ctx.createGain();
  audio.windGain.gain.value = 0.06;
  wind.connect(windFilter).connect(audio.windGain).connect(audio.master);
  wind.start(now);

  // Night drone: two detuned low oscillators that slide in after dusk.
  audio.droneGain = ctx.createGain();
  audio.droneGain.gain.value = 0.05;
  audio.droneGain.connect(audio.master);
  for (const [freq, detune] of [[55, -6], [82.5, 7], [110, 2]]) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    osc.detune.value = detune;
    const g = ctx.createGain();
    g.gain.value = 0.3;
    osc.connect(g).connect(audio.droneGain);
    osc.start(now);
  }

  // Fire bed: filtered noise that only comes up when a fire is near (driven by the caller through `fire`).
  const fire = ctx.createBufferSource();
  fire.buffer = audio.noise;
  fire.loop = true;
  const fireFilter = ctx.createBiquadFilter();
  fireFilter.type = 'highpass';
  fireFilter.frequency.value = 900;
  audio.fireGain = ctx.createGain();
  audio.fireGain.gain.value = 0;
  fire.connect(fireFilter).connect(audio.fireGain).connect(audio.master);
  fire.start(now);
}

function blip(audio, freq, dur, gain, type) {
  const ctx = audio.ctx;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  g.gain.setValueAtTime(0, now);
  g.gain.linearRampToValueAtTime(gain, now + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(g).connect(audio.master);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

function sweep(audio, from, to, dur, gain, type) {
  const ctx = audio.ctx;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, to), now + dur);
  g.gain.setValueAtTime(gain, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(g).connect(audio.master);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

function thud(audio, freq, dur, gain) {
  const ctx = audio.ctx;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.55, now + dur);
  g.gain.setValueAtTime(gain, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(g).connect(audio.master);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

function whoosh(audio, dur, gain) {
  const ctx = audio.ctx;
  const now = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = audio.noise;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(700, now);
  filter.frequency.exponentialRampToValueAtTime(2400, now + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  src.connect(filter).connect(g).connect(audio.master);
  src.start(now, Math.random());
  src.stop(now + dur + 0.02);
}

function crackle(audio, dur, gain) {
  const ctx = audio.ctx;
  const now = ctx.currentTime;
  for (let i = 0; i < 4; i++) {
    const src = ctx.createBufferSource();
    src.buffer = audio.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1500;
    const g = ctx.createGain();
    const at = now + i * (dur / 5);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain * (0.5 + Math.random() * 0.6), at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.07);
    src.connect(filter).connect(g).connect(audio.master);
    src.start(at, Math.random());
    src.stop(at + 0.09);
  }
}

function chord(audio, freqs, dur, gain) {
  const ctx = audio.ctx;
  const now = ctx.currentTime;
  freqs.forEach((f, i) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = i % 2 === 0 ? 'triangle' : 'sine';
    osc.frequency.value = f;
    const at = now + i * 0.045;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(g).connect(audio.master);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  });
}
