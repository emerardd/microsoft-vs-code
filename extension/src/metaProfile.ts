export interface MetaProfile {
  version: 1;
  runs: Record<string, { waves: number; won: boolean }>;
}

export const emptyProfile = (): MetaProfile => ({ version: 1, runs: {} });

export function parseProfile(value: unknown): MetaProfile | null {
  if (!value || typeof value !== 'object') return null;
  const p = value as Partial<MetaProfile>;
  if (p.version !== 1 || !p.runs || typeof p.runs !== 'object' || Array.isArray(p.runs)) return null;
  const runs: MetaProfile['runs'] = {};
  for (const [id, run] of Object.entries(p.runs)) {
    if (!/^[a-zA-Z0-9-]{1,100}$/.test(id) || ['__proto__', 'constructor', 'prototype'].includes(id)
      || !run || typeof run !== 'object' || !Number.isInteger(run.waves) || run.waves < 0 || run.waves > 5
      || typeof run.won !== 'boolean' || (run.won && run.waves !== 5)) return null;
    runs[id] = { waves: run.waves, won: run.won };
  }
  return { version: 1, runs };
}

/** Preserve the original reference when the incoming snapshot adds no progress. */
export function mergeProfiles(base: MetaProfile, incoming: MetaProfile): MetaProfile {
  let merged = base;
  for (const [id, run] of Object.entries(incoming.runs)) {
    const previous = Object.hasOwn(base.runs, id) ? base.runs[id] : undefined;
    if (previous && previous.waves >= run.waves && (previous.won || !run.won)) continue;
    if (merged === base) merged = { version: 1, runs: { ...base.runs } };
    merged.runs[id] = { waves: Math.max(previous?.waves ?? 0, run.waves), won: !!previous?.won || run.won };
  }
  return merged;
}
