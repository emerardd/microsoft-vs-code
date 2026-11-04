// Lightweight WebAudio SFX engine — no external deps, no audio files.
// All sounds are synthesised from oscillators & noise.
//
// Every voice is routed through one master gain and a compressor, so bursts of
// overlapping effects are levelled instead of clipping. Multi-note cues are
// scheduled on the audio clock rather than with timers, so suspending the
// context also holds back notes that have not played yet.

const MASTER_GAIN = 0.8;
const NOISE_SECONDS = 1;
/** Minimum spacing, in seconds, between repeats of high-frequency effects. */
const SHOOT_MIN_INTERVAL = 0.045;
const HIT_MIN_INTERVAL = 0.03;

let ctx: AudioContext | null = null;
let output: AudioNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let muted = false;
const lastPlayedAt = new Map<string, number>();

function getCtx(): AudioContext | null {
  if (muted) return null;
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
    output = createOutputChain(ctx);
    noiseBuffer = null;
    lastPlayedAt.clear();
  }
  // Resume if suspended (browser autoplay policy)
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function createOutputChain(ac: AudioContext): AudioNode {
  const master = ac.createGain();
  master.gain.value = MASTER_GAIN;
  const compressor = ac.createDynamicsCompressor();
  compressor.threshold.value = -18;
  compressor.knee.value = 12;
  compressor.ratio.value = 6;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.15;
  master.connect(compressor);
  compressor.connect(ac.destination);
  return master;
}

function getNoiseBuffer(ac: AudioContext): AudioBuffer {
  if (noiseBuffer) return noiseBuffer;
  const length = Math.floor(ac.sampleRate * NOISE_SECONDS);
  noiseBuffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return noiseBuffer;
}

/** Returns false when the same effect played less than `minInterval` seconds ago. */
function claimSlot(ac: AudioContext, key: string, minInterval: number): boolean {
  const last = lastPlayedAt.get(key);
  if (last !== undefined && ac.currentTime - last < minInterval) return false;
  lastPlayedAt.set(key, ac.currentTime);
  return true;
}

/** Call once on the first real user interaction to unlock audio on all browsers. */
export function resumeAudio(): void {
  getCtx();
}

/** Suspend the shared audio context while the game is hidden in an editor tab. */
export async function suspendAudio(): Promise<void> {
  if (ctx?.state === 'running') {
    await ctx.suspend();
  }
}

export function setMuted(value: boolean): void {
  muted = value;
}

export function isMuted(): boolean {
  return muted;
}

// ---- helpers ----

function playTone(
  ac: AudioContext,
  frequency: number,
  duration: number,
  type: OscillatorType = 'square',
  gainPeak: number = 0.3,
  freqEnd?: number,
  delay = 0,
): void {
  const start = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.connect(gain);
  gain.connect(output ?? ac.destination);

  osc.type = type;
  osc.frequency.setValueAtTime(frequency, start);
  if (freqEnd !== undefined) {
    osc.frequency.linearRampToValueAtTime(freqEnd, start + duration);
  }
  gain.gain.setValueAtTime(gainPeak, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

  osc.start(start);
  osc.stop(start + duration);
}

function playNoise(
  ac: AudioContext,
  duration: number,
  gainPeak: number = 0.15,
  filterFreq = 2000,
): void {
  const start = ac.currentTime;
  const source = ac.createBufferSource();
  source.buffer = getNoiseBuffer(ac);

  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;

  const gain = ac.createGain();
  gain.gain.setValueAtTime(gainPeak, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(output ?? ac.destination);
  // A random window into the shared buffer keeps repeated bursts from sounding identical.
  const offset = Math.random() * Math.max(0, NOISE_SECONDS - duration);
  source.start(start, offset, duration);
}

function playSequence(
  ac: AudioContext,
  notes: readonly number[],
  step: number,
  duration: number | readonly number[],
  type: OscillatorType,
  gainPeak: number,
): void {
  notes.forEach((frequency, index) => {
    const noteDuration = typeof duration === 'number' ? duration : duration[index];
    playTone(ac, frequency, noteDuration, type, gainPeak, undefined, index * step);
  });
}

// ---- public SFX API ----

/** Small pew when the player shoots */
export function sfxShoot(): void {
  const ac = getCtx();
  if (!ac || !claimSlot(ac, 'shoot', SHOOT_MIN_INTERVAL)) return;
  playTone(ac, 880, 0.06, 'square', 0.1, 440);
}

/** Bullet impact on enemy */
export function sfxHit(): void {
  const ac = getCtx();
  if (!ac || !claimSlot(ac, 'hit', HIT_MIN_INTERVAL)) return;
  playTone(ac, 300, 0.05, 'sawtooth', 0.12, 180);
}

/** Enemy explodes */
export function sfxExplosion(): void {
  const ac = getCtx();
  if (!ac) return;
  playNoise(ac, 0.18, 0.25, 800);
  playTone(ac, 120, 0.18, 'sawtooth', 0.15, 40);
}

/** Player picks up a power-up */
export function sfxPowerUp(): void {
  const ac = getCtx();
  if (!ac) return;
  playSequence(ac, [660, 880, 1100], 0.08, [0.08, 0.08, 0.12], 'sine', 0.2);
}

/** Heal specifically (slightly different timbre) */
export function sfxHeal(): void {
  const ac = getCtx();
  if (!ac) return;
  playSequence(ac, [523, 659, 784], 0.1, [0.1, 0.1, 0.15], 'sine', 0.18);
}

/** Boss enters the arena */
export function sfxBossAppear(): void {
  const ac = getCtx();
  if (!ac) return;
  playNoise(ac, 0.4, 0.3, 400);
  playTone(ac, 80, 0.5, 'sawtooth', 0.35, 60);
}

/** Refactor ultimate */
export function sfxUltimate(): void {
  const ac = getCtx();
  if (!ac) return;
  playTone(ac, 200, 0.1, 'square', 0.25);
  playTone(ac, 400, 0.1, 'square', 0.25, undefined, 0.08);
  playTone(ac, 800, 0.25, 'sawtooth', 0.3, 200, 0.16);
  playNoise(ac, 0.4, 0.2, 1200);
}

/** Player takes damage */
export function sfxPlayerHit(): void {
  const ac = getCtx();
  if (!ac) return;
  playTone(ac, 150, 0.15, 'sawtooth', 0.2, 80);
  playNoise(ac, 0.1, 0.15, 600);
}

/** Boss defeated / wave clear */
export function sfxWaveClear(): void {
  const ac = getCtx();
  if (!ac) return;
  playSequence(ac, [523, 659, 784, 1047], 0.1, 0.15, 'sine', 0.25);
}
