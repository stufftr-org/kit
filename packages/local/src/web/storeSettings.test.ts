// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import type { EvolustrSync } from '../evolustr/syncTypes';
import { readStoreChoices, saveStoreChoices } from '../storeChoices';
import { registerStores } from '../storeRegistry';
import './storeSettings';

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
  saveStoreChoices({});
  localStorage.clear();
});

const register = () =>
  stops.push(
    registerStores({
      id: 'services/app',
      label: 'App',
      readerLabels: { StrApp: 'The app' },
      stores: {
        path: 'services/app/${service}',
        data: {
          key: {
            label: 'API keys',
            default: 'private',
            max: 'private',
            merge: 'newest',
            secret: true,
            readers: ['StrApp'],
          },
        },
      },
    })
  );

const show = async (sync?: Partial<EvolustrSync>, of = 'services/app') => {
  const el = document.createElement('str-store-settings');
  el.of = of;
  if (sync) el.sync = { subscribe: () => () => {}, ...sync } as EvolustrSync;
  document.body.append(el);
  await el.updateComplete;
  const text = () => el.shadowRoot?.textContent?.replace(/\s+/g, ' ') ?? '';
  const press = async (label: string) => {
    const button = [...(el.shadowRoot?.querySelectorAll('button') ?? [])].find(
      (b) => b.textContent?.trim() === label
    );
    button?.click();
    await Promise.resolve();
    await el.updateComplete;
  };
  const pick = async (value: string) => {
    el.shadowRoot
      ?.querySelector('str-segmented')
      ?.dispatchEvent(new CustomEvent('str-segmented-change', { detail: { value } }));
    await el.updateComplete;
  };
  return { el, text, press, pick };
};

it('keeps a key here, says who reads it, and asks about the copy elsewhere (#923)', async () => {
  register();
  const removeSynced = vi.fn(async () => {});
  const { text, press, pick } = await show({
    state: () => ({ state: 'ready', status: null }),
    choices: () => 'same',
    removeSynced,
  });
  expect(text()).toContain('Used by: The app');
  await pick('device');
  expect(readStoreChoices()['services/app']?.key?.write).toEqual(['device']);
  expect(text()).toContain('Your other devices still have what synced before');
  expect(removeSynced).not.toHaveBeenCalled();
  await press('Remove the synced copy');
  expect(removeSynced).toHaveBeenCalledWith({ path: 'services/app', data: 'key' });
  await vi.waitFor(() => expect(text()).toContain('The synced copy is removed'));
});

it('asks whether to do as another device does', async () => {
  register();
  const joinChoices = vi.fn(async () => {});
  const { text, press } = await show({
    state: () => ({ state: 'ready', status: null }),
    choices: () => 'differs',
    joinChoices,
  });
  expect(text()).toContain('You chose differently on another device');
  await press('Use the same here');
  expect(joinChoices).toHaveBeenCalledWith(true);
});

it('says so when nothing there can leave this device', async () => {
  const { text } = await show(undefined, 'nowhere');
  expect(text()).toContain('Nothing here can leave this device');
});
