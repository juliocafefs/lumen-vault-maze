// Tiny WebAudio chimes for Lumen Vault: no audio files, no network.
// Every sound is two or three sine/triangle notes with a soft envelope.

let context = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function ensureContext() {
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    context = new AudioCtor();
  }
  if (context.state === "suspended") context.resume();
  return context;
}

function tone(freq, at, length, type = "sine", gain = 0.08) {
  const ctx = ensureContext();
  if (!ctx || muted) return;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  const start = ctx.currentTime + at;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + 0.02);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(amp).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + length + 0.05);
}

export function playStep() {
  tone(196, 0, 0.07, "triangle", 0.025);
}

export function playBump() {
  tone(98, 0, 0.12, "square", 0.03);
}

export function playGem() {
  tone(1318, 0, 0.16, "sine", 0.07);
  tone(1760, 0.07, 0.2, "sine", 0.06);
}

export function playKey() {
  tone(784, 0, 0.18, "triangle", 0.09);
  tone(1046, 0.1, 0.22, "triangle", 0.09);
  tone(1568, 0.2, 0.3, "sine", 0.07);
}

export function playHurt() {
  tone(220, 0, 0.25, "sawtooth", 0.05);
  tone(147, 0.12, 0.32, "sawtooth", 0.05);
}

export function playUnlock() {
  [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.11, 0.34, "triangle", 0.09));
}

export function playVictory() {
  [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => tone(f, i * 0.13, 0.5, "triangle", 0.09));
  tone(262, 0, 1.1, "sine", 0.05);
}
