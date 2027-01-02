import type { EventBundle, NostrPostManifest, PostField } from '@stufftr/manifest/types';
import { describe, expect, it } from 'vitest';
import { templateDTag, templateTitle, withTemplateTitle } from './postTemplates';

const post = (templates: Partial<NostrPostManifest>) =>
  ({ id: 'beer', version: '1', fields: [], ...templates }) as NostrPostManifest;
const title = { pattern: '{title} (Beer)', mode: 'raw' } as const;

describe('a post’s title and d-tag templates (Q20 on #698)', () => {
  it('fill the title, and the d-tag from its template, else the title', () => {
    const values = { title: 'Bitcoin', brewery: 'Pivovar' };
    expect(templateTitle(post({ titleTemplate: title }), values)).toBe('Bitcoin (Beer)');
    expect(templateDTag(post({ titleTemplate: title }), values)).toBe('bitcoin-beer');
    const dTagTemplate = { pattern: '{title}-{brewery}', mode: 'raw' } as const;
    expect(templateDTag(post({ titleTemplate: title, dTagTemplate }), values)).toBe(
      'bitcoin-pivovar'
    );
    expect(templateDTag(post({}), values)).toBeUndefined();
    expect(templateTitle(post({ titleTemplate: title }), {})).toBe('(Beer)');
  });

  it('name the event a post links by its address, whatever its kind (#851)', () => {
    const about = {
      id: 'about',
      type: 'string',
      uiPlugin: 'str-text',
      mapTo: [{ kind: 34259, target: 'tag', tagName: 'a' }],
    } as unknown as PostField;
    const review = post({
      fields: [about],
      dTagTemplate: { pattern: 'manifest:{about}', mode: 'id' },
    });
    const address = `30078:${'a'.repeat(64)}:stufftr:zine`;
    expect(templateDTag(review, { about: address })).toBe(`manifest:${address}`);
    expect(templateDTag(review, { about: 'the zine' })).toBeUndefined();
  });

  it('set the title tag of every event, replacing one a field mapped', () => {
    const bundle = {
      manifest: post({ titleTemplate: title }),
      events: [{ kind: 30818, created_at: 1, pubkey: '', content: '', tags: [['title', 'x']] }],
    } as EventBundle;
    expect(withTemplateTitle(bundle, { title: 'Bitcoin' }).events[0]?.tags).toEqual([
      ['title', 'Bitcoin (Beer)'],
    ]);
    const plain = { ...bundle, manifest: post({}) };
    expect(withTemplateTitle(plain, { title: 'Bitcoin' })).toBe(plain);
  });
});
