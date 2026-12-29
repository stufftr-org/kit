// @vitest-environment happy-dom
import { memorySettings } from '@stufftr/local';
import { afterEach, describe, expect, it } from 'vitest';
import { keepMapSettingsIn } from '../browser/userSettings';
import { MAP_SETTING, writeMapSettings } from '../mapSettings';
import './mapSettings';

afterEach(() => document.body.replaceChildren());

/** The settings on a page, and what is in their fields */
async function show() {
  const element = document.createElement('str-map-settings');
  document.body.append(element);
  await element.updateComplete;
  const field = (name: string) =>
    element.shadowRoot?.querySelector(`#${name}`) as HTMLInputElement | null;
  const type = async (name: string, value: string) => {
    const input = field(name) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await element.updateComplete;
  };
  const save = () => element._save(new Event('submit'));
  return { field, type, save };
}

describe('map settings kept in a sync (#1034)', () => {
  it('show what comes after they were drawn, and keep it when something else is saved', async () => {
    const store = memorySettings();
    await keepMapSettingsIn(store);
    const { field, type, save } = await show();
    expect(field('googleApiKey')?.value).toBe('');

    await writeMapSettings(store, { googleApiKey: 'AIza' });
    await expect.poll(() => field('googleApiKey')?.value).toBe('AIza');

    await type('nominatimUrl', 'https://osm.example');
    await save();
    expect(await store.all()).toEqual({
      [MAP_SETTING.googleApiKey]: 'AIza',
      [MAP_SETTING.nominatimUrl]: 'https://osm.example',
    });
  });

  it('don’t remove a setting that wasn’t read yet', async () => {
    const kept = memorySettings();
    await writeMapSettings(kept, { googleApiKey: 'AIza' });
    // Not open yet: it knows nothing of what is kept
    await keepMapSettingsIn({ ...kept, get: async () => undefined, subscribe: () => () => {} });
    const { type, save } = await show();
    await type('nominatimUrl', 'https://osm.example');
    await save();
    expect(await kept.get(MAP_SETTING.googleApiKey)).toBe('AIza');
  });

  it('remove what the user emptied', async () => {
    const store = memorySettings();
    await writeMapSettings(store, { googleApiKey: 'AIza' });
    await keepMapSettingsIn(store);
    const { field, type, save } = await show();
    await expect.poll(() => field('googleApiKey')?.value).toBe('AIza');
    await type('googleApiKey', '');
    await save();
    expect(await store.all()).toEqual({});
  });
});
