// @vitest-environment happy-dom

import type { StrTheme } from '@stufftr/ui';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@stufftr/ui/web/theme-editor';
import { type StrThemeEditor, THEME_KEEP_DELAY_MS } from '@stufftr/ui/web/theme-editor';
import { type Keeper, registerKeeper } from '../keep';
import { clearKeepChoices } from '../keepChoices';
import { setKeepPrompt } from '../keepQuestion';
import './keep';

const stops: (() => void)[] = [];
// The user agrees whenever asked (`keepConsent.test.ts` asks otherwise)
beforeEach(() => {
  stops.push(setKeepPrompt(async () => 'target'));
});
afterEach(() => {
  clearKeepChoices();
  document.body.replaceChildren();
  for (const stop of stops.splice(0)) stop();
  for (const style of document.querySelectorAll('style[data-str-theme]')) style.remove();
  document.documentElement.classList.remove('dark');
  localStorage.clear();
  vi.useRealTimers();
});

async function editor(setup: (el: StrThemeEditor) => void = () => {}) {
  const el = document.createElement('str-theme-editor');
  const changes: StrTheme[] = [];
  el.addEventListener('str-theme-change', (e) => changes.push(e.detail.theme));
  setup(el);
  document.body.append(el);
  await el.updateComplete;
  return { el, root: el.shadowRoot as ShadowRoot, changes };
}

const themeStyles = () => document.querySelectorAll('style[data-str-theme]').length;

const segments = async (root: ShadowRoot) => {
  const switcher = root.querySelector('str-segmented') as HTMLElement & {
    updateComplete: Promise<unknown>;
  };
  await switcher.updateComplete;
  return [...(switcher.shadowRoot?.querySelectorAll('button') ?? [])];
};

/** A keeper in memory, recording what it was asked */
function testKeeper(start: Record<string, unknown> = {}) {
  const values = new Map(Object.entries(start));
  const writes: [string, unknown][] = [];
  const keeper: Keeper = {
    read: async (key) => ({ success: true, data: values.get(key) }),
    write: async (key, value) => {
      writes.push([key, value]);
      values.set(key, value);
      return { success: true, data: undefined };
    },
  };
  return { keeper, values, writes };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('<str-theme-editor mode="compact">', () => {
  it('shows only the switch: auto, light, dark and the presets', async () => {
    const { root } = await editor((el) => {
      el.mode = 'compact';
      el.presets = [{ label: 'Zine', theme: { design: 'bootstrap', roundness: 0 } }];
    });
    const labels = (await segments(root)).map((b) => b.textContent?.trim());
    expect(labels).toEqual(['Auto', 'Light', 'Dark', 'Zine']);
    expect(root.querySelector('[name="design"]')).toBeNull();
    expect(root.querySelector('textarea')).toBeNull();
  });

  it('sets light or dark on the theme, and picks a preset', async () => {
    const zine = { design: 'bootstrap', roundness: 0 } as const;
    const { el, root, changes } = await editor((el) => {
      el.mode = 'compact';
      el.theme = { roundness: 0.2 };
      el.presets = [{ label: 'Zine', theme: zine }];
    });
    let buttons = await segments(root);
    expect(buttons[0]?.getAttribute('aria-pressed')).toBe('true');
    buttons[2]?.click();
    expect(changes.at(-1)).toEqual({ scheme: 'dark', roundness: 0.2 });
    await el.updateComplete;
    buttons[3]?.click();
    expect(changes.at(-1)).toEqual(zine);
    await el.updateComplete;
    buttons = await segments(root);
    expect(buttons[3]?.getAttribute('aria-pressed')).toBe('true');
  });

  it('Customize opens the full editor', async () => {
    const { el, root } = await editor((el) => {
      el.mode = 'compact';
    });
    const customize = root.querySelector('button[aria-expanded]') as HTMLButtonElement;
    expect(customize.textContent?.trim()).toBe('Customize');
    expect(customize.getAttribute('aria-expanded')).toBe('false');
    customize.click();
    await el.updateComplete;
    expect(customize.getAttribute('aria-expanded')).toBe('true');
    expect(root.querySelector('str-popover-panel')?.open).toBe(true);
    expect(root.querySelector('[name="design"]')).toBeTruthy();
    expect(root.querySelector('textarea')).toBeTruthy();
  });

  it('with customize-below, Customize opens it under the switch, not over the page', async () => {
    const { el, root } = await editor((el) => {
      el.mode = 'compact';
      el.customizeBelow = true;
    });
    const customize = root.querySelector('button[aria-expanded]') as HTMLButtonElement;
    customize.click();
    await el.updateComplete;
    expect(root.querySelector('str-popover-panel')).toBeNull();
    expect(root.querySelector('.below [name="design"]')).toBeTruthy();
    customize.click();
    await el.updateComplete;
    expect(root.querySelector('.below')).toBeNull();
  });
});

describe('<str-theme-editor apply>', () => {
  it('apply="preview" takes the theme off when the editor leaves', async () => {
    const { el } = await editor((el) => {
      el.setAttribute('apply', 'preview');
      el.theme = { roundness: 0 };
    });
    expect(el.apply).toBe('preview');
    expect(themeStyles()).toBe(1);
    el.remove();
    expect(themeStyles()).toBe(0);
  });

  it('apply without a value is preview', async () => {
    const { el } = await editor((el) => el.setAttribute('apply', ''));
    expect(el.apply).toBe('preview');
  });

  it('apply="page" leaves the theme on, and the next page theme replaces it', async () => {
    const { el } = await editor((el) => {
      el.setAttribute('apply', 'page');
      el.theme = { scheme: 'dark' };
    });
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    el.remove();
    expect(themeStyles()).toBe(1);
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    await editor((el) => {
      el.apply = 'page';
      el.theme = { roundness: 1 };
    });
    expect(themeStyles()).toBe(1);
    expect(document.querySelector('style[data-str-theme]')?.textContent).toContain(
      '--str-roundness: 1'
    );
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});

describe('<str-theme-editor keep>', () => {
  it('reads the kept theme back when it connects', async () => {
    const { keeper } = testKeeper({ look: { roundness: 0, design: 'nope' } });
    stops.push(registerKeeper('test', keeper));
    const { el, changes } = await editor((el) => {
      el.keep = 'test';
      el.keepKey = 'look';
      el.theme = { roundness: 1 };
    });
    await settle();
    expect(el.theme).toEqual({ roundness: 0 });
    expect(changes).toEqual([{ roundness: 0 }]);
  });

  it('writes the theme shortly after it changed, and when it leaves', async () => {
    const { keeper, writes } = testKeeper();
    stops.push(registerKeeper('test', keeper));
    vi.useFakeTimers();
    const { el, root } = await editor((el) => {
      el.keep = 'test';
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(writes).toEqual([]);
    const roundness = root.querySelector('[name="roundness"]') as HTMLInputElement;
    for (const value of ['0.2', '0.3']) {
      roundness.value = value;
      roundness.dispatchEvent(new Event('input'));
      await el.updateComplete;
    }
    await vi.advanceTimersByTimeAsync(THEME_KEEP_DELAY_MS);
    expect(writes).toEqual([['theme', { roundness: 0.3 }]]);

    el.theme = { roundness: 0.4 };
    await el.updateComplete;
    el.remove();
    await vi.advanceTimersByTimeAsync(0);
    expect(writes.at(-1)).toEqual(['theme', { roundness: 0.4 }]);
  });

  it('asks and writes nothing while no theme was chosen', async () => {
    const { keeper, writes } = testKeeper();
    stops.push(registerKeeper('test', keeper));
    const asked = vi.fn(async () => 'target' as const);
    stops.push(setKeepPrompt(asked));
    const { el } = await editor((e) => {
      e.keep = 'test';
    });
    await settle();
    vi.useFakeTimers();
    await vi.advanceTimersByTimeAsync(THEME_KEEP_DELAY_MS * 2);
    el.remove();
    expect(asked).not.toHaveBeenCalled();
    expect(writes).toEqual([]);
  });

  it('asks nothing when it leaves before the theme was placed (#705 review)', async () => {
    const { keeper, writes } = testKeeper();
    stops.push(registerKeeper('test', keeper));
    const asked = vi.fn(async () => 'target' as const);
    stops.push(setKeepPrompt(asked));
    vi.useFakeTimers();
    const { el } = await editor((el) => {
      el.keep = 'test';
    });
    await vi.advanceTimersByTimeAsync(0);
    el.theme = { roundness: 0.4 };
    // Changed, then gone before the write was due: written quietly, on this device
    el._keepSoon();
    el.remove();
    await vi.advanceTimersByTimeAsync(THEME_KEEP_DELAY_MS);
    expect(asked).not.toHaveBeenCalled();
    expect(writes).toEqual([]);
  });

  it('waits for its keeper to be registered', async () => {
    const { el } = await editor((el) => {
      el.keep = 'later';
    });
    const { keeper } = testKeeper({ theme: { scheme: 'light' } });
    stops.push(registerKeeper('later', keeper));
    await settle();
    expect(el.theme).toEqual({ scheme: 'light' });
  });

  it('says when keeping failed', async () => {
    stops.push(
      registerKeeper('broken', {
        read: async () => ({ success: false, error: new Error('offline') }),
        write: async () => ({ success: false, error: new Error('offline') }),
      })
    );
    const errors: Error[] = [];
    const el = document.createElement('str-theme-editor');
    el.addEventListener('str-theme-keep-error', (e) => errors.push(e.detail.error));
    el.keep = 'broken';
    document.body.append(el);
    await settle();
    expect(errors.map((e) => e.message)).toEqual(['offline']);
  });

  it('keeps it in this browser with keep="device"', async () => {
    localStorage.setItem('stufftr:kept:my-theme', JSON.stringify({ scheme: 'dark' }));
    const { el } = await editor((el) => {
      el.setAttribute('keep', 'device');
      el.setAttribute('keep-key', 'my-theme');
    });
    await settle();
    expect(el.theme).toEqual({ scheme: 'dark' });
    el.theme = { scheme: 'light' };
    await el.updateComplete;
    el.remove();
    await settle();
    expect(JSON.parse(localStorage.getItem('stufftr:kept:my-theme') ?? '')).toEqual({
      scheme: 'light',
    });
  });
});
