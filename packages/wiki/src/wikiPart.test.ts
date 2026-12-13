import { loadManifest } from '@stufftr/manifest/loader';
import { describe, expect, it } from 'vitest';
import './wikiPart';

const manifest = (wikiConfig: unknown) => ({
  format: 2,
  id: 'beer',
  version: '1',
  fields: [],
  wikiConfig,
});

describe('wikiConfig as part of the format', () => {
  it('needs an id on each derived link', () => {
    const ok = loadManifest(manifest({ links: [{ id: 'bjcp', label: 'BJCP', url: 'https://x' }] }));
    expect(ok.issues).toEqual([]);
    const noId = loadManifest(manifest({ links: [{ label: 'BJCP', url: 'https://x' }] }));
    expect(noId.issues).toEqual([
      expect.objectContaining({ severity: 'event', code: 'part', keyword: 'required' }),
    ]);
  });
});
