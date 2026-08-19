type OscType = OscillatorType;

export type SoundEngine = {
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
  fire: () => void;
  hit: () => void;
  explosion: () => void;
  pickup: () => void;
  countdownBeep: () => void;
  matchStart: () => void;
  win: () => void;
};

function getAudioContextClass(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function tone(
  ctx: AudioContext,
  frequency: number,
  durationSeconds: number,
  type: OscType = 'square',
  gainStart = 0.08,
  startAt = 0
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, ctx.currentTime + startAt);
  gain.gain.setValueAtTime(gainStart, ctx.currentTime + startAt);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startAt + durationSeconds);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + startAt);
  osc.stop(ctx.currentTime + startAt + durationSeconds);
}

function noiseBurst(ctx: AudioContext, durationSeconds: number, gainStart = 0.12) {
  const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * durationSeconds));
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainStart, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSeconds);
  source.connect(gain);
  gain.connect(ctx.destination);
  source.start();
}

export function createSoundEngine(): SoundEngine {
  const AudioContextClass = getAudioContextClass();
  let ctx: AudioContext | null = null;
  let enabled = true;

  const ensureContext = (): AudioContext | null => {
    if (!enabled || !AudioContextClass) return null;
    if (!ctx) {
      ctx = new AudioContextClass();
    }
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    return ctx;
  };

  const safely = (fn: (context: AudioContext) => void) => {
    try {
      const context = ensureContext();
      if (context) fn(context);
    } catch {
      // Audio is best-effort; never let sound errors break gameplay.
    }
  };

  return {
    get enabled() {
      return enabled;
    },
    set enabled(value: boolean) {
      enabled = value;
    },
    setEnabled(value: boolean) {
      enabled = value;
    },
    fire: () => safely((context) => tone(context, 620, 0.08, 'square', 0.05)),
    hit: () => safely((context) => tone(context, 180, 0.12, 'sawtooth', 0.09)),
    explosion: () => safely((context) => noiseBurst(context, 0.35, 0.15)),
    pickup: () =>
      safely((context) => {
        tone(context, 660, 0.08, 'triangle', 0.07);
        tone(context, 990, 0.1, 'triangle', 0.06, 0.06);
      }),
    countdownBeep: () => safely((context) => tone(context, 440, 0.12, 'square', 0.06)),
    matchStart: () =>
      safely((context) => {
        tone(context, 440, 0.1, 'square', 0.07);
        tone(context, 660, 0.16, 'square', 0.07, 0.1);
      }),
    win: () =>
      safely((context) => {
        tone(context, 523, 0.15, 'triangle', 0.08, 0);
        tone(context, 659, 0.15, 'triangle', 0.08, 0.15);
        tone(context, 784, 0.25, 'triangle', 0.08, 0.3);
      }),
  };
}
