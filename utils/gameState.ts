import { COLORS, CANVAS_HEIGHT, MAX_AMMO, PLAYFIELD_WIDTH } from '../constants';
import type { GameStats, Player } from '../types';

export function createInitialPlayer(): Player {
  return {
    id: 'player',
    x: PLAYFIELD_WIDTH / 2,
    y: CANVAS_HEIGHT - 60,
    width: 40,
    height: 40,
    vx: 0,
    vy: 0,
    color: COLORS.accent,
    hp: 100,
    maxHp: 100,
    invulnerable: 0,
    weaponLevel: 1,
    speedBuff: 0,
    weaponBuff: 0,
    shield: 0,
    damageMultiplier: 1,
    ammo: MAX_AMMO,
    maxAmmo: MAX_AMMO,
    isReloading: false,
    reloadTimer: 0,
    specialCharge: 0,
  };
}

export function createInitialGameStats(lastLog = ''): GameStats {
  return {
    // randomUUID is unavailable on ordinary HTTP origins.
    runId: crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)),
      byte => byte.toString(16).padStart(2, '0')).join(''), wavesCleared: 0, outcome: 'active',
    elapsedMs: 0, entityCount: 0, projectileCount: 0, frameTimeMs: 0, updateTimeMs: 0, renderTimeMs: 0,
    upgradeHistory: [], damageTaken: {}, deathCause: '',
    score: 0,
    bugsFixed: 0,
    linesOfCode: 0,
    wave: 1,
    fps: 60,
    lastLog,
    levelProgress: 0,
    levelTarget: 15,
    bossActive: false,
    combo: 0,
    comboTimer: 0,
    maxCombo: 0,
    weaponLevel: 1,
    ammo: MAX_AMMO,
    maxAmmo: MAX_AMMO,
    specialCharge: 0,
    shieldActive: false,
    pendingUpgrades: [],
  };
}
