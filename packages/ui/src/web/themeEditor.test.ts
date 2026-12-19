// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import type { StrTheme } from '../theme';
import './themeEditor';
import type { StrThemeEditor } from './themeEditor';

afterEach(() => document.body.replaceChildren());

async function editor(setup: (el: StrThemeEditor) => void = () => {}) {
  const el = document.createElement('str-theme-editor');
  setup(el);
  document.body.append(el);
  await el.updateComplete;
  const changes: StrTheme[] = [];
  el.addEventListener('str-theme-change', (e) => changes.push(e.detail.theme));
  const root = el.shadowRoot as ShadowRoot;
  const input = <T extends Element>(name: string) =>
    root.querySelector(`[name="${name}"]`) as unknown as T;
  const themeStyles = () => document.querySelectorAll('style[data-str-theme]').length;
  return { el, root, changes, input, themeStyles };
}

const fire = (
  target: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
  value: string,
  type = 'input'
) => {
  target.value = value;
  target.dispatchEvent(new Event(type, { bubbles: true }));
};

describe('<str-theme-editor>', () => {
  it("shows the theme's values and fires the changed theme", async () => {
    const { el, changes, input } = await editor((el) => {
      el.theme = { design: 'fluent', seeds: { primary: '#c00' } };
    });
    expect(input<HTMLSelectElement>('design').value).toBe('fluent');
    expect(input<HTMLInputElement>('primary').value).toBe('#cc0000');

    fire(input<HTMLInputElement>('roundness'), '0');
    fire(input<HTMLInputElement>('secondary'), '#444444');
    fire(input<HTMLSelectElement>('design'), 'indigo', 'change');
    expect(changes.at(-1)).toEqual({
      design: 'indigo',
      seeds: { primary: '#c00', secondary: '#444444' },
      roundness: 0,
    });
    expect(el.theme).toEqual(changes.at(-1));
  });

  it('sets light or dark, and leaves it to the app again', async () => {
    const { el, root, changes } = await editor();
    const scheme = root.querySelector('str-segmented') as HTMLElement;
    await (scheme as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    const buttons = [...(scheme.shadowRoot?.querySelectorAll('button') ?? [])];
    buttons[3]?.click();
    expect(changes.at(-1)).toEqual({ scheme: 'dark' });
    await el.updateComplete;
    buttons[0]?.click();
    expect(changes.at(-1)).toEqual({});
  });

  it('starts from a preset and resets', async () => {
    const { el, root, changes } = await editor((el) => {
      el.presets = [{ label: 'Zine', theme: { design: 'bootstrap', roundness: 0 } }];
    });
    const buttons = [...root.querySelectorAll<HTMLButtonElement>('[part~="actions"] button')];
    expect(buttons.map((b) => b.textContent?.trim())).toEqual(['Zine', 'Reset']);
    buttons[0]?.click();
    expect(el.theme).toEqual({ design: 'bootstrap', roundness: 0 });
    buttons[1]?.click();
    expect(changes).toEqual([{ design: 'bootstrap', roundness: 0 }, {}]);
  });

  it('edits the theme as JSON, keeping it while the text is no theme', async () => {
    const { el, root, changes, input } = await editor((el) => {
      el.theme = { elevation: 0 };
    });
    const json = input<HTMLTextAreaElement>('json');
    expect(JSON.parse(json.value)).toEqual({ elevation: 0 });
    fire(json, '{ "elevation": ');
    await el.updateComplete;
    expect(changes).toEqual([]);
    expect(root.querySelector('[role=alert]')?.textContent).toContain('Not valid JSON');

    fire(json, '{ "parts": { "*": { "media": { "filter": "grayscale(1)" } } } }');
    await el.updateComplete;
    expect(changes).toEqual([{ parts: { '*': { media: { filter: 'grayscale(1)' } } } }]);
    expect(root.querySelector('[role=alert]')).toBeNull();
    expect(root.querySelector('pre')?.textContent).toContain('::part(media)');
  });

  it('copies the theme as JSON and as CSS', async () => {
    const { root } = await editor((el) => {
      el.theme = { roundness: 0 };
    });
    const copies = [...root.querySelectorAll('str-copy')].map((c) => c.text);
    expect(JSON.parse(copies[0] ?? '')).toEqual({ roundness: 0 });
    expect(copies[1]).toContain('--str-roundness: 0');
  });

  it('with hide-code, leaves the JSON and CSS out', async () => {
    const { root } = await editor((el) => {
      el.hideCode = true;
    });
    expect(root.querySelector('textarea')).toBeNull();
    expect(root.querySelector('str-copy')).toBeNull();
  });

  it('with apply, puts the theme on the page while it is there', async () => {
    const { el, input, themeStyles } = await editor((el) => {
      el.apply = true;
      el.theme = { roundness: 0 };
    });
    expect(themeStyles()).toBe(1);
    fire(input<HTMLInputElement>('roundness'), '1');
    await el.updateComplete;
    expect(themeStyles()).toBe(1);
    expect(document.querySelector('style[data-str-theme]')?.textContent).toContain(
      '--str-roundness: 1'
    );
    el.remove();
    expect(themeStyles()).toBe(0);
  });

  it('without apply, leaves the page alone', async () => {
    const { themeStyles } = await editor((el) => {
      el.theme = { roundness: 0 };
    });
    expect(themeStyles()).toBe(0);
  });
});
