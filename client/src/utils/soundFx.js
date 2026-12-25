let audioCtx = null;

function getCtx() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

function tone(freq, duration = 0.09, type = 'triangle', gainVal = 0.08, endFreq = null, delay = 0) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainVal, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playBidSound(enabled = true) {
  if (!enabled) return;
  tone(520, 0.07, 'triangle', 0.09, 680);
}

export function playFinalCallBell(enabled = true) {
  if (!enabled) return;
  tone(880, 0.22, 'sine', 0.07, 660, 0);
  tone(660, 0.24, 'sine', 0.06, 440, 0.18);
}

export function playHammerSold(enabled = true) {
  if (!enabled) return;
  tone(190, 0.11, 'square', 0.07, 90, 0);
  tone(523.25, 0.16, 'triangle', 0.08, 523.25, 0.08);
  tone(659.25, 0.22, 'triangle', 0.08, 659.25, 0.17);
  tone(783.99, 0.28, 'triangle', 0.09, 783.99, 0.26);
}

export function playUnsoldTone(enabled = true) {
  if (!enabled) return;
  tone(310, 0.16, 'sawtooth', 0.05, 220, 0);
  tone(220, 0.24, 'sawtooth', 0.05, 145, 0.14);
}

