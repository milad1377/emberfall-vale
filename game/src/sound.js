// Emberfall Vale — sound: every effect and the wind, synthesized live in WebAudio.
// No audio files: each sound is a few oscillators and filtered noise.

export function createSound() {
  return { ctx: null, muted: false, wind: null, fire: null };
}

function ensure(sound) {
  if (sound.ctx) return sound.ctx;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    sound.ctx = new Ctx();
  } catch (e) { sound.ctx = null; }
  return sound.ctx;
}

export function unlockSound(sound) {
  const ctx = ensure(sound);
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  startWind(sound);
}

function startWind(sound) {
  const ctx = sound.ctx;
  if (!ctx || sound.wind) return;
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf; src.loop = true;
  const filt = ctx.createBiquadFilter();
  filt.type = 'lowpass'; filt.frequency.value = 320; filt.Q.value = 0.6;
  const gain = ctx.createGain(); gain.gain.value = 0.045;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.02;
  lfo.connect(lfoGain); lfoGain.connect(gain.gain);
  src.connect(filt); filt.connect(gain); gain.connect(ctx.destination);
  src.start(); lfo.start();
  sound.wind = { src, gain };
}

function blip(sound, freq, dur, type, vol, slideTo) {
  const ctx = ensure(sound);
  if (!ctx || sound.muted) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(ctx.destination);
  o.start(t); o.stop(t + dur + 0.02);
}

function noiseBurst(sound, dur, filterFreq, vol, type = 'bandpass') {
  const ctx = ensure(sound);
  if (!ctx || sound.muted) return;
  const t = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const filt = ctx.createBiquadFilter(); filt.type = type; filt.frequency.value = filterFreq;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(filt); filt.connect(g); g.connect(ctx.destination);
  src.start(t);
}

export function playSound(sound, name) {
  if (!sound.ctx || sound.muted) return;
  switch (name) {
    case 'chop': noiseBurst(sound, 0.09, 900, 0.5, 'lowpass'); blip(sound, 140, 0.08, 'triangle', 0.25, 70); break;
    case 'pickup': blip(sound, 620, 0.09, 'sine', 0.3, 940); break;
    case 'eat': noiseBurst(sound, 0.12, 500, 0.4, 'lowpass'); blip(sound, 300, 0.1, 'sine', 0.2, 180); break;
    case 'build': blip(sound, 220, 0.12, 'triangle', 0.3, 330); noiseBurst(sound, 0.15, 1200, 0.3); break;
    case 'craft': blip(sound, 440, 0.1, 'sine', 0.25, 660); blip(sound, 660, 0.14, 'sine', 0.2, 880); break;
    case 'hurt': blip(sound, 180, 0.25, 'sawtooth', 0.3, 60); noiseBurst(sound, 0.2, 300, 0.4, 'lowpass'); break;
    case 'spear': noiseBurst(sound, 0.14, 2400, 0.35, 'highpass'); break;
    case 'spearHit': noiseBurst(sound, 0.1, 700, 0.5, 'lowpass'); blip(sound, 90, 0.12, 'square', 0.2, 50); break;
    case 'wolfDown': blip(sound, 320, 0.5, 'sawtooth', 0.22, 50); break;
    case 'bite': noiseBurst(sound, 0.12, 400, 0.5, 'lowpass'); break;
    case 'howl': blip(sound, 420, 1.4, 'sine', 0.12, 640); blip(sound, 640, 1.1, 'sine', 0.08, 380); break;
    case 'dawn': blip(sound, 523, 0.3, 'sine', 0.18); blip(sound, 784, 0.4, 'sine', 0.15); break;
    case 'dusk': blip(sound, 392, 0.35, 'sine', 0.16); blip(sound, 262, 0.5, 'sine', 0.14); break;
    case 'win': [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(sound, f, 0.35, 'sine', 0.2), i * 140)); break;
    case 'lose': [392, 330, 262, 196].forEach((f, i) => setTimeout(() => blip(sound, f, 0.4, 'sine', 0.18), i * 170)); break;
    case 'spike': noiseBurst(sound, 0.08, 1600, 0.3, 'bandpass'); break;
    default: break;
  }
}

export function toggleMute(sound) {
  sound.muted = !sound.muted;
  if (sound.wind) sound.wind.gain.gain.value = sound.muted ? 0 : 0.045;
  return sound.muted;
}
