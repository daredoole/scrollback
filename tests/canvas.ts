import { vi } from 'vitest';
import type { Ctx } from '../src/ui/share';
export function mockCtx() {
  const texts: string[] = [];
  const gradient = { addColorStop: vi.fn() };
  const ctx = {
    fillStyle: '',
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    fillRect: vi.fn(),
    fillText: vi.fn((t: string) => texts.push(t)),
    measureText: vi.fn((t: string) => ({ width: t.length * 40 })),
    createLinearGradient: vi.fn(() => gradient),
    createRadialGradient: vi.fn(() => gradient),
    beginPath: vi.fn(),
    roundRect: vi.fn(),
    fill: vi.fn(),
  };
  return { ctx: ctx as unknown as Ctx & typeof ctx, texts };
}
