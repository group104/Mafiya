let audioCtx: AudioContext | null = null;
let musicMasterGain: GainNode | null = null;
let musicStarted = false;
let musicEnabledState = true;
let musicDucked = false;

const AMBIENT_NORMAL_GAIN = 0.065;
const AMBIENT_DUCKED_GAIN = 0.012;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function vibrate(pattern: number | number[] = 30): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore if blocked by browser policy
    }
  }
}

export function unlockAudioAndStartMusic(enabled: boolean): void {
  musicEnabledState = enabled;
  const ctx = getCtx();
  if (!ctx) return;

  if (!musicStarted) {
    musicStarted = true;
    try {
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.connect(ctx.destination);
      musicMasterGain = master;

      // Subtle low-pass filter for warm dark-blue nocturnal ambience
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(340, ctx.currentTime);
      filter.Q.setValueAtTime(1.2, ctx.currentTime);
      filter.connect(master);

      // Gentle slow LFO modulating filter warmth
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.07, ctx.currentTime);
      lfoGain.gain.setValueAtTime(90, ctx.currentTime);
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();

      // Soft nocturnal A-minor suspended drone chord
      const freqs = [110, 164.81, 220, 261.63];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(f, ctx.currentTime);
        osc.detune.setValueAtTime((idx - 1.5) * 4, ctx.currentTime);
        g.gain.setValueAtTime(idx === 0 ? 0.45 : 0.18, ctx.currentTime);
        osc.connect(g);
        g.connect(filter);
        osc.start();
      });
    } catch {
      // Ignore Web Audio errors gracefully
    }
  }

  applyMusicGain();
}

function applyMusicGain(): void {
  const ctx = audioCtx;
  if (!ctx || !musicMasterGain) return;
  const target = !musicEnabledState
    ? 0.0001
    : musicDucked
      ? AMBIENT_DUCKED_GAIN
      : AMBIENT_NORMAL_GAIN;
  try {
    musicMasterGain.gain.cancelScheduledValues(ctx.currentTime);
    musicMasterGain.gain.setTargetAtTime(target, ctx.currentTime, 0.25);
  } catch {
    // Ignore
  }
}

export function setAmbientMusicEnabled(enabled: boolean): void {
  musicEnabledState = enabled;
  applyMusicGain();
}

export function setAmbientMusicDucked(ducked: boolean): void {
  musicDucked = ducked;
  applyMusicGain();
}

function tone(
  freq: number,
  dur: number,
  type: OscillatorType,
  gainVal: number,
  delay = 0,
): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + dur + 0.03);
}

export function playPhaseSound(
  kind: 'night' | 'morning' | 'vote' | 'win' | 'click' | 'confirm',
  enabled: boolean,
): void {
  if (!enabled) return;
  try {
    if (kind === 'click') {
      tone(540, 0.06, 'sine', 0.045);
    } else if (kind === 'confirm') {
      tone(440, 0.09, 'triangle', 0.065, 0);
      tone(659.25, 0.16, 'sine', 0.065, 0.065);
    } else if (kind === 'night') {
      tone(196, 0.65, 'triangle', 0.075, 0);
      tone(146.83, 0.9, 'sine', 0.06, 0.14);
    } else if (kind === 'morning') {
      tone(293.66, 0.45, 'triangle', 0.065, 0);
      tone(440, 0.55, 'sine', 0.06, 0.12);
    } else if (kind === 'vote') {
      tone(349.23, 0.2, 'triangle', 0.06, 0);
      tone(415.3, 0.25, 'sine', 0.05, 0.1);
    } else if (kind === 'win') {
      tone(261.63, 0.35, 'triangle', 0.065, 0);
      tone(329.63, 0.4, 'triangle', 0.065, 0.12);
      tone(392, 0.65, 'sine', 0.075, 0.24);
    }
  } catch {
    // Ignore audio errors
  }
}
