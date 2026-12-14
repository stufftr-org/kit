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

  it('takes web links only (#651)', () => {
    const link = (url: string) =>
      loadManifest(manifest({ links: [{ id: 'x', label: 'X', url }] })).issues.map(
        (i) => i.keyword
      );
    expect(link('https://example.com/{name}')).toEqual([]);
    expect(link('http://example.com')).toEqual([]);
    for (const url of ['javascript:alert(1)', 'data:text/html,x', '{site}', '//x']) {
      expect(link(url)).toEqual(['pattern']);
    }
  });
});
