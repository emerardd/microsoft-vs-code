import { describe, expect, it, vi } from 'vitest';
import { CANVAS_HEIGHT, CANVAS_WIDTH } from '../constants';
import { createInitialGameStats, createInitialPlayer } from '../utils/gameState';
import { isPlayerVisible, renderPausedFrame, renderScene } from './renderScene';

const createStubContext = () => ({
  save: vi.fn(),
  restore: vi.fn(),
  drawImage: vi.fn(),
  fillRect: vi.fn(),
  fillText: vi.fn(),
  fillStyle: '',
  font: '',
  textAlign: 'left' as CanvasTextAlign,
});

const render = (
  ctx: ReturnType<typeof createStubContext>,
  showPauseMessage: boolean,
  frozenFrame: CanvasImageSource | null = null,
) => renderPausedFrame(
  ctx as unknown as CanvasRenderingContext2D,
  showPauseMessage,
  frozenFrame,
);

describe('player blink', () => {
  it('is driven by the simulated invulnerability counter', () => {
    expect(isPlayerVisible({ invulnerable: 0 })).toBe(true);
    expect(isPlayerVisible({ invulnerable: 1 })).toBe(true);
    expect(isPlayerVisible({ invulnerable: 4 })).toBe(false);
    expect(isPlayerVisible({ invulnerable: 7 })).toBe(true);
  });
});

describe('scene overlays', () => {
  it('submits the grid and scanlines as one stroke and one fill', () => {
    const calls: Record<string, number> = {};
    const ctx = new Proxy({} as Record<string | symbol, unknown>, {
      get(target, prop) {
        if (prop in target) return target[prop];
        if (prop === 'createRadialGradient') return () => ({ addColorStop: () => {} });
        if (prop === 'measureText') return () => ({ width: 10 });
        return () => {
          calls[String(prop)] = (calls[String(prop)] ?? 0) + 1;
        };
      },
      set(target, prop, value) {
        target[prop] = value;
        return true;
      },
    });

    renderScene({
      ctx: ctx as unknown as CanvasRenderingContext2D,
      timestamp: 0,
      frameScale: 1,
      player: createInitialPlayer(),
      stats: createInitialGameStats('init'),
      backgroundParticles: [],
      enemyProjectiles: [],
      enemies: [],
      projectiles: [],
      powerUps: [],
      particles: [],
      floatingTexts: [],
      shake: 0,
    });

    // Previously one stroke per grid line and one fillRect per scanline.
    expect(calls.rect).toBe(Math.ceil(CANVAS_HEIGHT / 4) + 1);
    expect(calls.fill).toBe(2); // scanlines + player ship
    // HUD and minimap strokes remain, but the grid adds just one.
    expect(calls.stroke).toBeLessThan(Math.ceil(CANVAS_HEIGHT / 40));
    expect(calls.fillRect ?? 0).toBeLessThan(20);
  });
});

describe('paused frame', () => {
  it('repaints the frozen frame before dimming so the overlay cannot stack', () => {
    const ctx = createStubContext();
    const frozenFrame = {} as CanvasImageSource;

    render(ctx, true, frozenFrame);

    expect(ctx.drawImage).toHaveBeenCalledWith(
      frozenFrame,
      0,
      0,
      CANVAS_WIDTH,
      CANVAS_HEIGHT,
    );
    expect(ctx.drawImage.mock.invocationCallOrder[0])
      .toBeLessThan(ctx.fillRect.mock.invocationCallOrder[0]);
  });

  it('still dims the canvas when no frozen frame is available', () => {
    const ctx = createStubContext();

    render(ctx, false);

    expect(ctx.drawImage).not.toHaveBeenCalled();
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    expect(ctx.fillText).not.toHaveBeenCalled();
  });
});
