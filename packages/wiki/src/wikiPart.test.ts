import { loadManifest } from '@stufftr/manifest/loader';
import { describe, expect, it } from 'vitest';
import './wikiPart';

const manifest = (wikiConfig: unknown) => ({
  id: 'beer',
  version: '1',
  fields: [],
  wikiConfig,
});

describe('wikiConfig as part of the format', () => {
  it('needs an id on each derived link', () => {
    const ok = loadManifest(
      manifest({
        links: [{ id: 'bjcp', label: 'BJCP', url: { pattern: 'https://x', mode: 'raw' } }],
      })
    );
    expect(ok.issues).toEqual([]);
    const noId = loadManifest(
      manifest({ links: [{ label: 'BJCP', url: { pattern: 'https://x', mode: 'raw' } }] })
    );
    expect(noId.issues).toEqual([
      expect.objectContaining({ severity: 'event', code: 'part', keyword: 'required' }),
    ]);
  });

  it('takes web links only (#651)', () => {
    const link = (url: string) =>
      loadManifest(
        manifest({ links: [{ id: 'x', label: 'X', url: { pattern: url, mode: 'raw' } }] })
      ).issues.map((i) => i.keyword);
    expect(link('https://example.com/{name}')).toEqual([]);
    expect(link('http://example.com')).toEqual([]);
    for (const url of ['javascript:alert(1)', 'data:text/html,x', '{site}', '//x']) {
      expect(link(url)).toEqual(['pattern']);
    }
  });

  it('takes a link’s url as { pattern, mode } only, with a mode (#698)', () => {
    const issues = (url: unknown) =>
      loadManifest(manifest({ links: [{ id: 'x', label: 'X', url }] })).issues.map(
        (i) => i.keyword
      );
    expect(issues({ pattern: 'https://x/{name}', mode: 'raw' })).toEqual([]);
    expect(issues('https://x/{name}')).toEqual(['type']);
    expect(issues({ pattern: 'https://x/{name}' })).toEqual(['required']);
    expect(issues({ pattern: 'https://x', mode: 'plain' })).toEqual(['enum']);
  });
});
