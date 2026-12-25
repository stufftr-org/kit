import { kindPostType } from '@stufftr/manifest/kindPostTypes';
import { getComponent } from '@stufftr/plugins/components';
import { getField } from '@stufftr/plugins/fields';
import { readerForKind } from '@stufftr/plugins/kindReaders';
import { describe, expect, it } from 'vitest';
import './components';
import { STANDARD_WIKI_ENVELOPE, WIKI_KIND } from './nip54';
import type { WikiEvent } from './resolver';
import { registerWikiDraft, wikiDTagOf, wikiPageAt } from './wikiPageAt';

describe("the wiki page's parts (#698, Q12)", () => {
  it('are components loaded on demand', () => {
    for (const id of [
      'str-wiki-header',
      'str-wiki-infobox',
      'str-wiki-links',
      'str-wiki-versions',
    ]) {
      expect(getComponent(id)?.load).toBeTypeOf('function');
    }
  });

  it('reads a page that is not published while it is registered, without versions', async () => {
    const event = { kind: WIKI_KIND, pubkey: '0', tags: [['d', 'bar-venue']] } as WikiEvent;
    const stop = registerWikiDraft(event);
    expect(await wikiPageAt('30818:0:bar-venue')).toEqual({ events: [], shown: event });
    stop();
    // Another draft of the same address stays
    const second = registerWikiDraft({ ...event });
    stop();
    expect((await wikiPageAt('30818:0:bar-venue')).shown).toEqual(event);
    second();
  });

  it('has the article as a field, its view without a label', () => {
    expect(getField('wiki-article')).toMatchObject({
      type: 'string',
      viewWithoutLabel: true,
    });
  });

  it('draws a page without a post type with the standard one, read by the wiki', () => {
    expect(kindPostType(WIKI_KIND)).toBe(STANDARD_WIKI_ENVELOPE);
    expect(readerForKind(WIKI_KIND)?.id).toBe('wiki');
    expect(wikiDTagOf(`30818:${'a'.repeat(64)}:the-clash-(band)`)).toBe('the-clash-(band)');
  });
});
