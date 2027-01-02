// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import type { StrTheme } from '../theme';
import type { ThemePreset, ThemePresetAt } from '../themeLooks';
import './themeEditor';
import type { StrThemeEditor } from './themeEditor';
import { setThemeKeeping } from './themeKeeping';

afterEach(() => document.body.replaceChildren());

const zine = { label: 'Zine', theme: { font: 'Courier', scheme: 'light' as const } };
const hard = { label: 'Fog', theme: { scheme: 'light' as const, seeds: { surface: '#777777' } } };

async function add(set: Partial<StrThemeEditor>) {
  const el = Object.assign(document.createElement('str-theme-editor'), set);
  document.body.append(el);
  await el.updateComplete;
  const buttons = () => [...(el.shadowRoot?.querySelectorAll('button') ?? [])];
  const press = async (text: string) => {
    buttons()
      .find((button) => button.textContent?.trim() === text)
      ?.click();
    await el.updateComplete;
  };
  const text = () => el.shadowRoot?.textContent?.replace(/\s+/g, ' ') ?? '';
  return { el, buttons, press, text };
}

const app = () => add({ mode: 'compact', apply: 'page', looks: [], theme: { fontSize: 18 } });
const page = (presets: (ThemePreset | ThemePresetAt)[]) =>
  add({ embedded: true, apply: 'page', theme: { font: 'Arial' }, presets });
const pick = (el: StrThemeEditor, value: string) =>
  el.shadowRoot
    ?.querySelector('str-segmented')
    ?.dispatchEvent(new CustomEvent('str-segmented-change', { detail: { value } }));

it('changes nothing in an app, and shows nothing where no app takes looks', async () => {
  const { el } = await page([zine]);
  expect(el.shadowRoot?.children.length).toBe(0);
  expect(document.head.querySelector('[data-str-theme]')).toBeNull();
});

it('offers its looks, and the app has the added one until it is taken out', async () => {
  const settings = await app();
  const offered = await page([zine, hard]);
  const kept: ThemePreset[][] = [];
  const themes: StrTheme[] = [];
  settings.el.addEventListener('str-looks-change', (e) => kept.push(e.detail.looks));
  settings.el.addEventListener('str-theme-change', (e) => themes.push(e.detail.theme));

  expect(offered.buttons()).toHaveLength(2);
  expect(offered.text().match(/hard to read/g)).toHaveLength(1);
  // The previews carry the looks, the page doesn't
  expect(offered.el.shadowRoot?.querySelectorAll('[data-str-theme]')).toHaveLength(2);
  await offered.press('Add to my themes');
  expect(kept).toEqual([[zine]]);
  expect(themes).toEqual([]);
  await settings.el.updateComplete;
  await offered.el.updateComplete;
  expect(offered.buttons()).toHaveLength(1);
  expect(offered.text()).toContain('In your themes');

  // Picked, it is the whole look; light or dark afterwards isn't half of it
  pick(settings.el, 'preset:0');
  expect(themes.at(-1)).toEqual(zine.theme);
  await settings.el.updateComplete;
  pick(settings.el, 'dark');
  expect(themes.at(-1)).toEqual({ scheme: 'dark' });
  await settings.el.updateComplete;
  expect(settings.text()).not.toContain('Remove');

  pick(settings.el, 'preset:0');
  await settings.el.updateComplete;
  await settings.press('Remove “Zine”');
  expect(kept.at(-1)).toEqual([]);
  expect(themes.at(-1)).toEqual({ scheme: 'auto' });
  await offered.el.updateComplete;
  expect(offered.buttons()).toHaveLength(2);

  // The app's settings gone: nobody takes looks
  settings.el.remove();
  await offered.el.updateComplete;
  expect(offered.buttons()).toHaveLength(0);
});

it("keeps the added look when the page's own changes, and numbers a name in use", async () => {
  const settings = await app();
  const offered = await page([zine]);
  await offered.press('Add to my themes');
  offered.el.presets = [{ label: 'Zine', theme: { font: 'Georgia' } }];
  await offered.el.updateComplete;
  expect(settings.el.looks).toEqual([zine]);
  await offered.press('Add to my themes');
  offered.el.presets = [{ label: 'Dark', theme: { scheme: 'dark', roundness: 0 } }];
  await offered.el.updateComplete;
  await offered.press('Add to my themes');
  expect(settings.el.looks?.map((look) => look.label)).toEqual(['Zine', 'Zine 2', 'Dark 2']);
});

it('offers a published theme by its address, once it was read; one not found is left out (#714)', async () => {
  const published = vi.fn(async (src: string) => (src.endsWith(':zine') ? zine : undefined));
  const settings = await app();
  const at = (d: string) => `36767:${'a'.repeat(64)}:${d}`;
  const offered = await page([{ src: at('zine') }, { src: at('gone') }]);
  expect(offered.buttons()).toHaveLength(0);
  const driver = { read: vi.fn(), write: vi.fn(), explicit: () => false, share: vi.fn() };
  setThemeKeeping({ ...driver, published });
  await vi.waitFor(() => expect(offered.buttons()).toHaveLength(1));
  await offered.press('Add to my themes');
  expect(settings.el.looks).toEqual([zine]);

  // Under a name of the page's; what was read isn't read again
  offered.el.presets = [{ src: at('zine'), label: 'Ours' }];
  await offered.el.updateComplete;
  expect(offered.text()).toContain('Ours');
  expect(published).toHaveBeenCalledTimes(2);
  setThemeKeeping(undefined);
});
