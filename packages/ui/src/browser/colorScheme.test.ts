import { afterEach, describe, expect, it, vi } from 'vitest';
import { followColorScheme, setSignerColorScheme } from './colorScheme';

const g = globalThis as { document?: unknown; NostrBridge?: unknown };

/** An element as far as followColorScheme uses it */
const element = () => ({ classList: { toggle: vi.fn() } }) as unknown as Element;

afterEach(() => {
  delete g.NostrBridge;
  vi.unstubAllGlobals();
});

describe('the sign-in widget follows the page', () => {
  it('gets the scheme in its own words', () => {
    const setTheme = vi.fn();
    g.NostrBridge = { setTheme };
    for (const scheme of ['system', 'light', 'dark'] as const) setSignerColorScheme(scheme);
    expect(setTheme.mock.calls).toEqual([['auto'], ['light'], ['dark']]);
  });

  it('is told for the whole page only, not for a part of it', () => {
    const setTheme = vi.fn();
    g.NostrBridge = { setTheme };
    const root = element();
    vi.stubGlobal('document', { documentElement: root });
    followColorScheme('dark', element());
    expect(setTheme).not.toHaveBeenCalled();
    followColorScheme('dark');
    expect(setTheme).toHaveBeenCalledWith('dark');
  });

  it('may be missing, or too old to know themes', () => {
    expect(() => setSignerColorScheme('dark')).not.toThrow();
    g.NostrBridge = {};
    expect(() => setSignerColorScheme('dark')).not.toThrow();
  });
});
