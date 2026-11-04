import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class FakeParam {
  value = 0;
  setValueAtTime = vi.fn();
  linearRampToValueAtTime = vi.fn();
  exponentialRampToValueAtTime = vi.fn();
}

class FakeNode {
  connect = vi.fn();
}

class FakeOscillator extends FakeNode {
  type: OscillatorType = 'sine';
  frequency = new FakeParam();
  start = vi.fn();
  stop = vi.fn();
}

class FakeBufferSource extends FakeNode {
  buffer: unknown = null;
  start = vi.fn();
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  currentTime = 10;
  sampleRate = 100;
  state: AudioContextState = 'running';
  destination = new FakeNode();
  oscillators: FakeOscillator[] = [];
  sources: FakeBufferSource[] = [];
  createBuffer = vi.fn((_channels: number, length: number) => {
    const data = new Float32Array(length);
    return { getChannelData: () => data };
  });

  constructor() {
    FakeAudioContext.instances.push(this);
  }

  createOscillator() {
    const oscillator = new FakeOscillator();
    this.oscillators.push(oscillator);
    return oscillator;
  }
  createBufferSource() {
    const source = new FakeBufferSource();
    this.sources.push(source);
    return source;
  }
  createGain() { return Object.assign(new FakeNode(), { gain: new FakeParam() }); }
  createBiquadFilter() {
    return Object.assign(new FakeNode(), { type: 'lowpass', frequency: new FakeParam() });
  }
  createDynamicsCompressor() {
    return Object.assign(new FakeNode(), {
      threshold: new FakeParam(),
      knee: new FakeParam(),
      ratio: new FakeParam(),
      attack: new FakeParam(),
      release: new FakeParam(),
    });
  }
  resume = vi.fn(async () => undefined);
  suspend = vi.fn(async () => undefined);
}

async function loadAudio() {
  vi.resetModules();
  FakeAudioContext.instances = [];
  vi.stubGlobal('AudioContext', FakeAudioContext);
  const audio = await import('./audio');
  audio.resumeAudio();
  return { audio, ac: FakeAudioContext.instances[0] };
}

describe('audio engine', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('routes voices through a single master chain instead of the destination', async () => {
    const { audio, ac } = await loadAudio();
    audio.sfxExplosion();

    const directToDestination = [...ac.oscillators, ...ac.sources]
      .flatMap(node => node.connect.mock.calls)
      .filter(([target]) => target === ac.destination);
    expect(directToDestination).toHaveLength(0);
  });

  it('generates the noise buffer once and reuses it across bursts', async () => {
    const { audio, ac } = await loadAudio();
    audio.sfxExplosion();
    audio.sfxPlayerHit();
    audio.sfxBossAppear();

    expect(ac.createBuffer).toHaveBeenCalledTimes(1);
    expect(ac.sources).toHaveLength(3);
    expect(new Set(ac.sources.map(source => source.buffer)).size).toBe(1);
    const [when, offset, duration] = ac.sources[2].start.mock.calls[0];
    expect(when).toBe(10);
    expect(duration).toBe(0.4);
    expect(offset).toBeGreaterThanOrEqual(0);
    expect(offset + duration).toBeLessThanOrEqual(1);
  });

  it('throttles rapid shots on the audio clock', async () => {
    const { audio, ac } = await loadAudio();
    audio.sfxShoot();
    audio.sfxShoot();
    expect(ac.oscillators).toHaveLength(1);

    ac.currentTime += 0.05;
    audio.sfxShoot();
    expect(ac.oscillators).toHaveLength(2);
  });

  it('schedules multi-note cues on the audio clock without timers', async () => {
    const { audio, ac } = await loadAudio();
    audio.sfxPowerUp();

    expect(vi.getTimerCount()).toBe(0);
    const starts = ac.oscillators.map(osc => osc.start.mock.calls[0][0]);
    expect(starts).toEqual([10, 10.08, 10.16]);
  });

  it('stays silent while muted', async () => {
    const { audio, ac } = await loadAudio();
    audio.setMuted(true);
    audio.sfxWaveClear();
    audio.sfxShoot();

    expect(ac.oscillators).toHaveLength(0);
  });
});
