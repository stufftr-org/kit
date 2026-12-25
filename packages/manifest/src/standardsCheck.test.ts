import { describe, expect, it } from 'vitest';
import { isStandardIdType, isStandardTag, registerNostrExtension } from './nostrStandards';
import { eventStandardsIssues, standardsIssues } from './standardsCheck';
import type { PostField } from './types';

const field = (uiPlugin: string, mapTo: PostField['mapTo'], input?: PostField['input']) =>
  ({ id: uiPlugin, type: 'string', uiPlugin, mapTo, ...(input ? { input } : {}) }) as PostField;

const codes = (fields: PostField[]) => standardsIssues(fields).map((i) => [i.severity, i.code]);

describe('the NIPs table', () => {
  it('knows each kind’s tags, the generic ones and NIP-73’s identifiers', () => {
    expect(isStandardTag(30023, 'summary')).toBe(true);
    expect(isStandardTag(1, 'summary')).toBe(false);
    expect(isStandardTag(1, 't')).toBe(true);
    expect(isStandardTag(30818, 'd')).toBe(true);
    expect(isStandardTag(30078, 'anything')).toBe(true);
    expect(isStandardTag(4242, 'anything')).toBe(true);
    expect(isStandardIdType('osm:node')).toBe(true);
    expect(isStandardIdType('bitcoin:tx')).toBe(true);
    expect(isStandardIdType('gtin')).toBe(false);
  });
});

describe('standardsIssues', () => {
  it('warns about Markdown in a kind 1’s content, never several lines of plain text', () => {
    expect(codes([field('markdown', [{ kind: 1, target: 'content' }])])).toEqual([
      ['warning', 'standard-content'],
    ]);
    expect(codes([field('textarea', [{ kind: 1, target: 'content' }])])).toEqual([]);
    expect(codes([field('markdown', [{ kind: 30023, target: 'content' }])])).toEqual([]);
    expect(codes([field('markdown', [{ kind: 30818, target: 'content' }])])).toEqual([
      ['warning', 'standard-content'],
    ]);
    expect(codes([field('wiki-article', [{ kind: 30818, target: 'content' }])])).toEqual([]);
  });

  it('warns about a tag the kind doesn’t define and text of several lines in a tag', () => {
    expect(codes([field('text', [{ kind: 1, target: 'tag', tagName: 'venue' }])])).toEqual([
      ['warning', 'standard-tag'],
    ]);
    expect(
      codes([field('textarea', [{ kind: 30023, target: 'tag', tagName: 'summary' }])])
    ).toEqual([['warning', 'standard-tag-value']]);
    expect(codes([field('text', [{ kind: 31923, target: 'tag', tagName: 'location' }])])).toEqual(
      []
    );
  });

  it('warns about an identifier NIP-73 doesn’t list', () => {
    const id = (prefix: string) =>
      field('identifier', [{ kind: 1, target: 'tag', tagName: 'i' }], { prefix });
    expect(codes([id('gtin')])).toEqual([['warning', 'standard-id']]);
    expect(codes([id('isbn')])).toEqual([]);
  });

  it('says nothing about an intended extension', () => {
    const undo = registerNostrExtension({
      id: 'test',
      tags: [{ name: 'venue', kinds: [1] }],
      idTypes: ['gtin'],
    });
    expect(codes([field('text', [{ kind: 1, target: 'tag', tagName: 'venue' }])])).toEqual([]);
    expect(
      codes([field('identifier', [{ kind: 1, target: 'tag', tagName: 'i' }], { prefix: 'gtin' })])
    ).toEqual([]);
    undo();
    expect(codes([field('text', [{ kind: 1, target: 'tag', tagName: 'venue' }])])).toHaveLength(1);
  });
});

describe('eventStandardsIssues', () => {
  it('reads what an event would publish', () => {
    const issues = eventStandardsIssues({
      kind: 1,
      content: '## Heading\n\nSome **bold** text',
      tags: [
        ['t', 'beer'],
        ['venue', 'a'],
        ['venue', 'b'],
        ['i', 'gtin:123'],
        ['i', 'isbn:978'],
        ['subject', 'one\ntwo'],
        ['client', 'stufftr'],
      ],
    });
    expect(issues.map((i) => [i.code, i.at])).toEqual([
      ['standard-content', 'content'],
      ['standard-tag', 'venue'],
      ['standard-id', 'gtin:123'],
      ['standard-tag-value', 'subject'],
    ]);
    expect(eventStandardsIssues({ kind: 1, content: 'Just text\non lines', tags: [] })).toEqual([]);
  });
});
