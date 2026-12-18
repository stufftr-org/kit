import type { NostrPostManifest } from '@stufftr/manifest/types';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  consentScope,
  dataSettings,
  rememberChoice,
  setConsentPolicy,
  settingChoices,
  settingsHash,
  withConsent,
} from './consent';
import type { ConsentSetting, FieldPlugin } from './types';

// A plugin like the media field's: upload servers, and keeping a photo's location
const servers: ConsentSetting = {
  id: 'upload-servers',
  uses: (input) => Array.isArray(input.blossomServers) || input.userServers === false,
  beforePublish: true,
  withheld: (input) => {
    if (input.userServers === false) return undefined;
    const { blossomServers: _b, ...rest } = input;
    return rest;
  },
  values: (input) => input.blossomServers,
  messages: { label: 'Upload', withheld: 'Own servers' },
};
const location: ConsentSetting = {
  id: 'keep-location',
  uses: (input) => input.keepMetadata === true,
  beforePublish: true,
  withheld: (input) => ({ ...input, keepMetadata: false }),
  values: (input) => input.keepMetadata,
  messages: { label: 'Keep location', withheld: 'Stripped' },
};
const plugins: Record<string, FieldPlugin> = {
  media: { id: 'media', type: 'string', consent: [servers, location] },
};
const pluginOf = (id: string) => plugins[id];

const manifest = (input: Record<string, unknown>): NostrPostManifest => ({
  format: 2,
  id: 'photos',
  version: '1',
  fields: [
    { id: 'text', type: 'string', uiPlugin: 'text', mapTo: [{ kind: 1, target: 'content' }] },
    {
      id: 'photo',
      type: 'string[]',
      uiPlugin: 'media',
      input,
      mapTo: [{ kind: 1, target: 'tag', tagName: 'r' }],
    },
  ],
});

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  globalThis.localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  } as Storage;
  setConsentPolicy({});
});

describe('consent in a group (#558)', () => {
  const grouped = (input: Record<string, unknown>): NostrPostManifest => {
    const [text, photo] = manifest(input).fields;
    const gallery = {
      id: 'gallery',
      type: 'object[]' as const,
      uiPlugin: 'group',
      mapTo: [{ kind: 1, target: 'table' as const }],
      input: { fields: photo ? [photo] : [] },
    };
    return { ...manifest(input), fields: text ? [text, gallery] : [gallery] };
  };

  it('is asked at the group, and withheld in its fields', () => {
    const m = grouped({ blossomServers: ['https://their.example'] });
    expect(dataSettings(m, pluginOf)).toMatchObject([
      { id: 'gallery.photo:upload-servers', at: 'gallery' },
    ]);
    const agreed = withConsent(m, {}, pluginOf);
    expect(JSON.stringify(agreed.manifest)).not.toContain('their.example');
    expect(JSON.stringify(m)).toContain('their.example');
  });

  it('leaves out a field that can’t work without it, not the group', () => {
    const m = grouped({ blossomServers: ['https://their.example'], userServers: false });
    const agreed = withConsent(m, {}, pluginOf);
    expect(agreed.manifest.fields.map((f) => f.id)).toEqual(['text', 'gallery']);
    expect(agreed.manifest.fields[1]?.input?.fields).toEqual([]);
  });
});

describe('consent to data settings (#598)', () => {
  const m = manifest({ blossomServers: ['https://their.example'], keepMetadata: true });

  it('lists the settings that send data elsewhere, per field', () => {
    expect(dataSettings(m, pluginOf).map((d) => d.id)).toEqual([
      'photo:upload-servers',
      'photo:keep-location',
    ]);
    expect(dataSettings(manifest({}), pluginOf)).toEqual([]);
  });

  it('starts unticked for a manifest the app does not trust, ticked for one it trusts', () => {
    const scope = 'photos';
    expect(settingChoices(m, scope, {}, { pluginOf })).toEqual({
      'photo:upload-servers': false,
      'photo:keep-location': false,
    });
    setConsentPolicy({ trusts: (manifest) => manifest.id === 'photos' });
    expect(Object.values(settingChoices(m, scope, {}, { pluginOf }))).toEqual([true, true]);
  });

  it('remembers the last choice per manifest and settings; changed settings ask again', () => {
    const scope = `30078:pk:stufftr:photos#${settingsHash(m, pluginOf)}`;
    rememberChoice(scope, 'photo:upload-servers', true);
    expect(settingChoices(m, scope, {}, { pluginOf })['photo:upload-servers']).toBe(true);
    const other = manifest({ blossomServers: ['https://elsewhere.example'], keepMetadata: true });
    expect(settingsHash(other, pluginOf)).not.toBe(settingsHash(m, pluginOf));
    expect(consentScope(m, '30078:pk:stufftr:photos')).toMatch(/^30078:pk:stufftr:photos#/);
  });

  it('withholds unticked settings: own servers, location stripped', () => {
    const { manifest: agreed, disabled } = withConsent(m, {}, pluginOf);
    expect(agreed.fields[1]?.input).toEqual({ keepMetadata: false });
    expect(disabled).toEqual({});
    const ticked = withConsent(
      m,
      { 'photo:upload-servers': true, 'photo:keep-location': true },
      pluginOf
    );
    expect(ticked.manifest).toBe(m);
  });

  it('disables a field that allows nothing else (userServers: false)', () => {
    const only = manifest({ blossomServers: ['https://their.example'], userServers: false });
    const { disabled } = withConsent(only, {}, pluginOf);
    expect(disabled.photo?.setting.id).toBe('upload-servers');
    expect(withConsent(only, { 'photo:upload-servers': true }, pluginOf).disabled).toEqual({});
  });
});
