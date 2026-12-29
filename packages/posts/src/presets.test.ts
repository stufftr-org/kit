import { memorySettings } from '@stufftr/local';
import { describe, expect, it } from 'vitest';
import {
  duplicatePreset,
  LAST_PRESET_SETTING,
  newPreset,
  PRESET_PREFIX,
  PRESET_STORES,
  presetFormData,
  presetFromForm,
  settingsPresetStore,
  sharedFormData,
  validatePreset,
} from './presets';

describe('presets', () => {
  it('are validated as kept or from another device', () => {
    const preset = newPreset(' Gig photos ', {
      manifest: { address: '30078:abc:nostr-post:gig' },
      composer: { prefill: { t: ['live'] }, uploadLater: true, relays: ['wss://r'] },
    });
    expect(preset.name).toBe('Gig photos');
    expect(validatePreset(preset).success).toBe(true);
    expect(validatePreset({ ...preset, name: '' }).success).toBe(false);
    expect(validatePreset({ ...preset, manifest: { json: { name: 'x' } } }).success).toBe(false);
    // A flat manifest has no body to draw (review 6472229869)
    const flat = { id: 'flat', fields: [{ id: 'title', type: 'string' }] };
    expect(validatePreset({ ...preset, manifest: { json: flat } }).success).toBe(false);
    expect(validatePreset({ ...preset, manifest: { json: { ...flat, body: [] } } }).success).toBe(
      true
    );
    expect(validatePreset({ ...preset, composer: { prefill: 'x' } }).success).toBe(false);
    expect(duplicatePreset(preset, 'Copy').id).not.toBe(preset.id);
  });

  it('fill a form: preset values, then shared content, then the user, empty ones skipped', () => {
    const preset = newPreset('Tags', {
      composer: { prefill: { t: ['nostr'], content: 'Seen today:' } },
    });
    const shared = sharedFormData(undefined, { text: 'A photo', url: 'https://x.io' });
    expect(shared).toEqual({ content: 'A photo\nhttps://x.io' });
    expect(presetFormData(preset, shared, { t: [], title: 'Mine' })).toEqual({
      t: ['nostr'],
      content: 'A photo\nhttps://x.io',
      title: 'Mine',
    });
  });

  it('put shared text and links in the fields the manifest marks', () => {
    const manifest = {
      fields: [
        { id: 'note', type: 'string', input: { sources: { share: 'text' } } },
        { id: 'link', type: 'string', input: { sources: { share: 'url' } } },
      ],
    } as never;
    expect(sharedFormData(manifest, { text: 'Hi', url: 'https://x.io' })).toEqual({
      note: 'Hi',
      link: 'https://x.io',
    });
    expect(
      sharedFormData({ fields: [{ id: 'title', type: 'string' }] } as never, { text: 'Hi' })
    ).toEqual({});
  });

  it('save a form without what was shared or left empty', () => {
    const preset = presetFromForm(
      'Mine',
      { t: ['live'], content: 'shared', empty: '' },
      { skip: ['content'], composer: { uploadLater: true } }
    );
    expect(preset.composer).toEqual({ uploadLater: true, prefill: { t: ['live'] } });
  });

  it('are kept one setting each, with the last used, and sync as a part', async () => {
    const settings = memorySettings();
    const store = settingsPresetStore(settings);
    const saved = await store.put(newPreset('B'));
    await store.put(newPreset('A'));
    expect((await store.list()).map((p) => p.name)).toEqual(['A', 'B']);
    if (!saved.success) throw saved.error;
    await store.setLast(saved.data.id);
    expect((await store.last())?.name).toBe('B');
    await store.remove(saved.data.id);
    expect((await store.list()).map((p) => p.name)).toEqual(['A']);
    const { setting } = PRESET_STORES;
    expect(setting?.(`${PRESET_PREFIX}x`)).toEqual({ path: 'presets', data: 'presets' });
    expect(setting?.(LAST_PRESET_SETTING)).toBeDefined();
    expect(setting?.('theme')).toBeUndefined();
  });
});
