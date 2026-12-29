// @vitest-environment happy-dom
import { chooseStore, memorySettings, readStoreChoices, saveStoreChoices } from '@stufftr/local';
import { listComponents } from '@stufftr/plugins/components';
import { afterEach, expect, it, vi } from 'vitest';
import { keepAiKeysIn, rememberedKey, rememberedProvider, rememberKey } from '../browser';
import { registerAiProvider } from '../index';
import { registerAi } from '../stub';
import './aiSettings';

const provider = (id: string, name: string) =>
  registerAiProvider({
    id,
    name,
    keyLabel: `Your ${name} key`,
    keyUrl: 'https://keys.example',
    keySteps: ['Sign up', 'Copy it'],
    ask: async () => '{}',
  });
provider('one', 'One');
provider('two', 'Two');

afterEach(() => {
  document.body.replaceChildren();
  saveStoreChoices({});
  localStorage.clear();
});

const show = async () => {
  const el = document.createElement('str-ai-settings');
  document.body.append(el);
  await el.updateComplete;
  const root = el.shadowRoot as ShadowRoot;
  const type = (key: string) => {
    const input = root.querySelector('input') as HTMLInputElement;
    input.value = key;
    input.dispatchEvent(new Event('input'));
  };
  const save = async () => {
    root.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    await el.updateComplete;
  };
  return { el, root, type, save };
};

it('keeps the AI and its key, and forgets it when emptied (#1030)', async () => {
  const { el, root, type, save } = await show();
  expect(root.textContent).toContain('How do I get a key?');
  const select = root.querySelector('select') as HTMLSelectElement;
  select.value = 'two';
  select.dispatchEvent(new Event('change'));
  await el.updateComplete;
  type(' secret ');
  expect(rememberedKey('two')).toBe('');
  await save();
  expect([rememberedProvider(), rememberedKey('two')]).toEqual(['two', 'secret']);
  expect(root.textContent).toContain('Saved');
  type('');
  await save();
  expect(rememberedKey('two')).toBe('');
});

it('shows where they are kept once the app says so, and a key from another device', async () => {
  const { el, root } = await show();
  expect(root.querySelector('str-store-settings')).toBeNull();
  const settings = memorySettings();
  const stop = await keepAiKeysIn(settings);
  await settings.set('stufftr:ai-provider', 'one');
  await settings.set('stufftr:ai-key:one', 'from the phone');
  await vi.waitFor(async () => {
    await el.updateComplete;
    expect(root.querySelector('input')?.value).toBe('from the phone');
  });
  expect(root.querySelector('str-store-settings')?.getAttribute('of')).toBe('services/ai');
  chooseStore({ path: 'services/ai', data: 'key' }, { write: ['device'], read: ['device'] });
  expect(readStoreChoices()['services/ai']).toBeDefined();
  rememberKey('one', undefined);
  stop();
});

it('is offered without its code', () => {
  const load = vi.fn(async () => {});
  registerAi(load);
  expect(listComponents().find(({ id }) => id === 'str-ai-settings')?.uses).toEqual([
    'services/ai',
  ]);
  expect(load).not.toHaveBeenCalled();
});
