import { afterEach, describe, expect, it, vi } from 'vitest';
import { advancedMode, onAdvancedModeChange, setAdvancedMode } from './advancedMode';

const memoryStorage = () => {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('advancedMode', () => {
  it('is off without localStorage, and setting it does nothing', () => {
    vi.stubGlobal('localStorage', undefined);
    setAdvancedMode(true);
    expect(advancedMode()).toBe(false);
  });

  it('is kept on the device and tells listeners', () => {
    vi.stubGlobal('localStorage', memoryStorage());
    // Node has no window events: a target stands in for it
    const target = new EventTarget();
    vi.stubGlobal('addEventListener', target.addEventListener.bind(target));
    vi.stubGlobal('removeEventListener', target.removeEventListener.bind(target));
    vi.stubGlobal('dispatchEvent', target.dispatchEvent.bind(target));
    const seen: boolean[] = [];
    const stop = onAdvancedModeChange((on) => seen.push(on));
    setAdvancedMode(true);
    expect(advancedMode()).toBe(true);
    setAdvancedMode(false);
    expect(advancedMode()).toBe(false);
    stop();
    setAdvancedMode(true);
    expect(seen).toEqual([true, false]);
  });
});
