import type { NostrPostManifest } from '@stufftr/manifest/types';
import { describe, expect, it } from 'vitest';
import { fromVersions, rewritten, thinFields, valueText } from './improve';
import { fieldsToFill, fillPrompt } from './index';

const manifest: NostrPostManifest = {
  id: 'venue',
  version: '1',
  fields: [
    { id: 'title', type: 'string', uiPlugin: 'text', mapTo: [] },
    { id: 'about', type: 'string', uiPlugin: 'textarea', mapTo: [] },
    { id: 'links', type: 'string[]', uiPlugin: 'links', mapTo: [] },
  ],
};
const LONG = 'x'.repeat(300);

describe('improving a page (#509)', () => {
  it('takes only short prose as thin', () => {
    const ids = (values: object) => thinFields(manifest, { ...values }).map((f) => f.id);
    expect(ids({ title: 'JAM', about: 'A bar.' })).toEqual(['about']);
    expect(ids({ title: 'JAM', about: LONG })).toEqual([]);
    expect(ids({ title: 'JAM' })).toEqual([]);
  });

  it('asks for thin fields again only when told to', () => {
    const values = { title: 'JAM', about: 'A bar.' };
    expect(fieldsToFill(manifest, { values }).map((f) => f.id)).toEqual(['links']);
    const options = { values, improve: ['about'] };
    expect(fieldsToFill(manifest, options).map((f) => f.id)).toEqual(['about', 'links']);
    expect(fillPrompt(manifest, '', options)).toContain('Write these better');
    expect(fillPrompt(manifest, '', { values })).not.toContain('Write these better');
  });

  it('finds what other versions have: empty fields, and longer texts', () => {
    const versions = [
      { pubkey: 'a', values: { title: 'Jam!', about: 'A bar in Bangkok.', links: ['https://a'] } },
      { pubkey: 'b', values: { about: LONG, links: ['https://b'] } },
    ];
    const found = fromVersions(manifest, { title: 'JAM', about: 'A bar.' }, versions);
    expect(found.map(({ id, pubkey }) => [id, pubkey])).toEqual([
      ['about', 'b'],
      ['links', 'a'],
    ]);
    expect(fromVersions(manifest, { title: 'JAM', about: LONG, links: ['x'] }, versions)).toEqual(
      []
    );
  });

  it('compares what the AI rewrote', () => {
    const values = { about: 'A bar.', title: 'JAM' };
    const formData = { about: 'A music bar.', title: 'Other' };
    expect(rewritten(manifest, values, formData, ['about'])).toEqual([
      { id: 'about', label: 'about', current: 'A bar.', suggested: 'A music bar.' },
    ]);
    expect(valueText(['a', { b: 'c' }, null])).toBe('a, c');
  });
});
