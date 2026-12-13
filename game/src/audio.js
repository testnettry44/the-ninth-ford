// audio.js — synthesized WebAudio feedback: no files, no network. Short
// oscillator envelopes for steps, strikes, misses, healing and fanfares.

let context = null;
let muted = false;

function ensureContext() {
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    context = new AudioCtor();
  }
  if (context.state === 'suspended') context.resume();
  return context;
}

function tone(freq, duration, type = 'sine', volume = 0.12, slideTo = null, delay = 0) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function noiseBurst(duration, volume = 0.1, delay = 0) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * duration), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  const gain = ctx.createGain();
  gain.gain.value = volume;
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(start);
}

export const sounds = {
  select() { tone(660, 0.07, 'triangle', 0.06); },
  step() { noiseBurst(0.05, 0.03); },
  move() { tone(220, 0.12, 'triangle', 0.05, 330); },
  hit() { noiseBurst(0.14, 0.16); tone(140, 0.16, 'square', 0.07, 70); },
  crit() { noiseBurst(0.2, 0.2); tone(880, 0.22, 'sawtooth', 0.08, 220); },
  miss() { tone(900, 0.16, 'sine', 0.05, 420); },
  heal() { tone(523, 0.18, 'sine', 0.08); tone(784, 0.24, 'sine', 0.08, null, 0.1); },
  blast() { noiseBurst(0.4, 0.22); tone(90, 0.4, 'sawtooth', 0.1, 40); },
  mark() { tone(1175, 0.12, 'triangle', 0.07); tone(1568, 0.16, 'triangle', 0.06, null, 0.08); },
  death() { tone(330, 0.35, 'triangle', 0.1, 110); },
  turn() { tone(440, 0.09, 'triangle', 0.05); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.32, 'triangle', 0.1, null, i * 0.14)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.36, 'triangle', 0.1, null, i * 0.16)); },
};

export function setMuted(value) {
  muted = value;
}

export function unlockAudio() {
  ensureContext();
}
