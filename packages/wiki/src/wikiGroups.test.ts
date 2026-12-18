import type { NostrPostManifest } from '@stufftr/manifest/types';
import { describe, expect, it } from 'vitest';
import { manifestToWikiEvent, unmappedTableRows, wikiEventToManifestData } from './nip54';
import type { WikiEvent } from './resolver';
import { validateWikiForm } from './validate';

const PK = 'a'.repeat(64);
const manifest: NostrPostManifest = {
  id: 'band-page',
  version: '1.0.0',
  fields: [
    {
      id: 'name',
      type: 'string',
      uiPlugin: 'text',
      mapTo: [{ kind: 30818, target: 'tag', tagName: 'title' }],
    },
    {
      id: 'founded',
      type: 'number',
      uiPlugin: 'number',
      mapTo: [{ kind: 30818, target: 'table' }],
    },
    {
      id: 'members',
      type: 'object[]',
      uiPlugin: 'group',
      mapTo: [{ kind: 30818, target: 'table' }],
      input: {
        fields: [
          {
            id: 'person',
            type: 'ref',
            uiPlugin: 'wiki-entity-picker',
            mapTo: [{ kind: 30818, target: 'tag', tagName: 'a' }],
          },
          { id: 'plays', type: 'string', uiPlugin: 'text', mapTo: [] },
        ],
      },
    },
    {
      id: 'ended',
      type: 'string',
      uiPlugin: 'text',
      required: true,
      visibility: { edit: { '!!': [{ var: 'founded' }] } },
      mapTo: [{ kind: 30818, target: 'table' }],
    },
    {
      id: 'about',
      type: 'string',
      uiPlugin: 'markdown',
      mapTo: [{ kind: 30818, target: 'content' }],
    },
  ],
};

const person = (dTag: string, displayName: string) => ({
  dTag,
  resolvedPubkey: PK,
  externalIds: [],
  displayName,
});
const data = {
  name: 'Pivní bratři',
  founded: 1999,
  ended: '2004',
  about: 'A band.\n\nWith two members.',
  members: [
    { person: person('jana-musician', 'Jana, the | one'), plays: 'bass | *keys*' },
    { person: person('petr-musician', 'Petr'), plays: 'drums' },
  ],
};

describe('groups on wiki pages', () => {
  const event = manifestToWikiEvent(manifest, data) as unknown as WikiEvent;

  it('are a table after the infobox, with wikilinks and a tag per row', () => {
    expect(event.content).toContain('| person | plays |\n|---|---|');
    expect(event.content).toContain('| [Petr][petr-musician] | drums |');
    expect(event.content.indexOf('founded')).toBeLessThan(event.content.indexOf('person'));
    expect(event.tags.filter((t) => t[0] === 'a')).toEqual([
      ['a', `30818:${PK}:jana-musician`],
      ['a', `30818:${PK}:petr-musician`],
    ]);
  });

  it('read back, apart from the infobox and the text', () => {
    const read = wikiEventToManifestData(event, manifest);
    expect(read.members).toMatchObject(data.members);
    expect(read.founded).toBe(1999);
    expect(read.about).toBe(data.about);
    expect(unmappedTableRows(event, manifest)).toEqual([]);
  });

  it('read back without an infobox', () => {
    const only = manifestToWikiEvent(manifest, { name: 'X', members: data.members, about: 'Hi' });
    expect(wikiEventToManifestData(only as unknown as WikiEvent, manifest)).toMatchObject({
      members: data.members,
      about: 'Hi',
    });
  });
});

describe('fields shown by a rule', () => {
  it('are required and written only while shown', () => {
    expect(validateWikiForm(manifest, { name: 'X' })).toBeUndefined();
    expect(validateWikiForm(manifest, { name: 'X', founded: 1 })).toBe('ended is required');
    expect(manifestToWikiEvent(manifest, { name: 'X', ended: '2004' }).content).toBe('');
  });
});
