// Lightweight Web Audio API sound effects for Usta Challenge
// Safe across browsers, mobile WebViews, and muted/blocked autoplay environments.

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  try {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  type: OscillatorType,
  gainPeak: number
): void {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

/** Crisp ascending two-note chime for a correct answer */
export function playCorrectSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    playTone(ctx, 523.25, 0, 0.14, 'triangle', 0.18); // C5
    playTone(ctx, 659.25, 0.09, 0.22, 'triangle', 0.2); // E5
  } catch {
    // ignore
  }
}

/** Short soft descending buzz for a wrong answer */
export function playWrongSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    playTone(ctx, 240, 0, 0.14, 'sawtooth', 0.08);
    playTone(ctx, 180, 0.11, 0.2, 'sawtooth', 0.07);
  } catch {
    // ignore
  }
}

/** Celebratory ascending fanfare chord for completing a stage */
export function playStageCompleteSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    playTone(ctx, 523.25, 0, 0.18, 'triangle', 0.16); // C5
    playTone(ctx, 659.25, 0.1, 0.18, 'triangle', 0.16); // E5
    playTone(ctx, 783.99, 0.2, 0.22, 'triangle', 0.17); // G5
    playTone(ctx, 1046.5, 0.3, 0.45, 'triangle', 0.2); // C6
  } catch {
    // ignore
  }
}
