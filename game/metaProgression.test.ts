import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInitialGameStats, createInitialPlayer } from '../utils/gameState';
import { applyLoadout, creditRun, emptyProfile, getMetaProgress, isLoadoutUnlocked, mergeProfiles, parseProfile, readProfile, writeProfile } from './metaProgression';

describe('meta progression', () => {
  it('credits cumulative waves once across checkpoint replay, repeated settlement and failures', () => {
    const stats = createInitialGameStats();
    stats.wavesCleared = 3;
    let profile = creditRun(emptyProfile(), stats);
    expect(creditRun(profile, stats)).toBe(profile);
    expect(creditRun(profile, { ...stats, wavesCleared: 1 })).toBe(profile);
    profile = creditRun(profile, { ...stats, wavesCleared: 5, outcome: 'defeat' });
    expect(getMetaProgress(profile)).toEqual({ waves: 5, wins: 0, bonusHp: 2 });
    expect(isLoadoutUnlocked(profile, 'spread')).toBe(true);
    expect(isLoadoutUnlocked(profile, 'pierce')).toBe(false);
    profile = creditRun(profile, { ...stats, wavesCleared: 5, outcome: 'victory' });
    expect(getMetaProgress(profile).wins).toBe(1);
    expect(creditRun(profile, { ...stats, wavesCleared: 5, outcome: 'victory' })).toBe(profile);
    expect(isLoadoutUnlocked(profile, 'pierce')).toBe(true);
  });

  it('caps permanent HP and applies only one unlocked loadout to a fresh player', () => {
    let profile = emptyProfile();
    for (let i = 0; i < 10; i++) profile = creditRun(profile, { runId: `run-${i}`, wavesCleared: 5, outcome: 'victory' });
    expect(getMetaProgress(profile).bonusHp).toBe(10);
    const player = createInitialPlayer();
    applyLoadout(player, profile, 'pierce');
    expect(player.hp).toBe(110);
    expect(player.weaponLevel).toBe(1);
    expect(player.pierceLevel).toBe(1);
    const locked = createInitialPlayer();
    applyLoadout(locked, emptyProfile(), 'spread');
    expect(locked.weaponLevel).toBe(1);
  });

  it('round-trips independent profiles and rejects corrupt or unsupported data', () => {
    const profile = creditRun(emptyProfile(), { runId: 'test-run', wavesCleared: 5, outcome: 'victory' });
    const restored = parseProfile(JSON.parse(JSON.stringify(profile)))!;
    restored.runs['test-run'].waves = 1;
    expect(profile.runs['test-run'].waves).toBe(5);
    for (const value of [null, {}, { version: 2, runs: {} }, { version: 1, runs: [] },
      { version: 1, runs: { x: { waves: 6, won: false } } },
      { version: 1, runs: { x: { waves: 1, won: true } } },
      JSON.parse('{"version":1,"runs":{"__proto__":{"waves":5,"won":true}}}')]) expect(parseProfile(value)).toBeNull();
  });
});

describe('browser progression storage', () => {
  afterEach(() => vi.unstubAllGlobals());
  const victory = creditRun(emptyProfile(), { runId: 'A', wavesCleared: 5, outcome: 'victory' });
  const partial = creditRun(emptyProfile(), { runId: 'A', wavesCleared: 2, outcome: 'active' });
  const other = creditRun(emptyProfile(), { runId: 'B', wavesCleared: 1, outcome: 'active' });

  it('keeps victories across stale saves and repeated merges without mutating inputs', () => {
    expect(mergeProfiles(victory, partial)).toBe(victory);
    expect(mergeProfiles(partial, victory)).toEqual(victory);
    expect(partial.runs.A.waves).toBe(2);
    expect(mergeProfiles(victory, victory)).toBe(victory);
  });

  it('merges stale tabs even without Web Locks and skips redundant writes', async () => {
    let raw: string | null = null;
    const setItem = vi.fn((_key: string, value: string) => { raw = value; });
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('localStorage', { getItem: () => raw, setItem });
    await writeProfile(victory);
    await writeProfile(other);
    await writeProfile(partial);
    expect(getMetaProgress(readProfile())).toEqual({ waves: 6, wins: 1, bonusHp: 2 });
    expect(setItem).toHaveBeenCalledTimes(2);
  });

  it.each(['{', '{"version":2,"runs":{}}', '{"version":1,"runs":[]}'])('preserves unreadable data %s', async raw => {
    const setItem = vi.fn();
    vi.stubGlobal('localStorage', { getItem: () => raw, setItem });
    expect(readProfile()).toEqual(emptyProfile());
    await expect(writeProfile(other)).rejects.toThrow();
    expect(setItem).not.toHaveBeenCalled();
  });

  it('falls back to session state when storage access is blocked', async () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); } });
    expect(readProfile()).toEqual(emptyProfile());
    await expect(writeProfile(other)).rejects.toThrow('blocked');
  });
});
