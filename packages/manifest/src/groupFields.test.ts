import { encodeNaddr, encodeNpub } from '@stufftr/core/nostr/nip19';
import { describe, expect, it } from 'vitest';
import { coordinateEvents, validateFormData } from './coordinator';
import { loadManifest } from './loader';
import { readPostRoles } from './postRoles';
import type { NostrPostManifest, PostField } from './types';

const pk = 'a'.repeat(64);
const person = 'b'.repeat(64);

const lineup = (mapTo: PostField['mapTo']): PostField => ({
  id: 'lineup',
  type: 'object[]',
  uiPlugin: 'group',
  mapTo,
  input: {
    value: { schema: { maxItems: 3 } },
    fields: [
      {
        id: 'band',
        type: 'ref',
        uiPlugin: 'wiki-entity-picker',
        mapTo: [{ kind: 31923, target: 'tag', tagName: 'a' }],
      },
      {
        id: 'who',
        type: 'profile[]',
        uiPlugin: 'profile',
        mapTo: [{ kind: 31923, target: 'tag', tagName: 'p', tagExtra: ['', 'performer'] }],
      },
      {
        id: 'start',
        type: 'string',
        uiPlugin: 'text',
        required: true,
        metadata: { label: 'Start' },
      },
      { id: 'minutes', type: 'number', uiPlugin: 'number' },
      {
        id: 'stage',
        type: 'enum',
        uiPlugin: 'select',
        input: { options: [{ value: 'main', label: 'Main | big stage' }, 'small'] },
      },
      { id: 'styles', type: 'string[]', uiPlugin: 'hashtag' },
      { id: 'when', type: 'date', uiPlugin: 'date' },
    ],
  },
});

const manifest = (kind: number, target: 'content' | 'table', path?: string): NostrPostManifest => ({
  id: 'gig',
  version: '1.0.0',
  fields: [
    { id: 'text', type: 'string', uiPlugin: 'textarea', mapTo: [{ kind, target: 'content' }] },
    lineup([{ kind, target, ...(path ? { path } : {}) }]),
  ],
});

const rows = [
  {
    band: { dTag: 'not-proven', resolvedPubkey: pk, externalIds: [] },
    who: [{ pubkey: person }],
    start: '20:00 | doors \\ open',
    minutes: 45,
    stage: 'main',
    styles: ['punk, loud', 'noise'],
    when: { start: '2026-12-15T20:00', end: '2026-12-15T21:00', tzid: 'Europe/Prague' },
  },
  { start: '21:00\nsharp', band: { displayName: 'New, Band', externalIds: ['https://b.example'] } },
];

const made = (m: NostrPostManifest, data: Record<string, unknown>) => {
  const result = coordinateEvents(m, data, {
    createdAt: 1,
    // As the plugins do: people's tags come whole from `extraTags`
    tagSerializer: (_value, field) => (field.uiPlugin === 'profile' ? '' : undefined),
    extraTagsFn: (value, field) =>
      field.uiPlugin === 'profile'
        ? (value as { pubkey: string }[]).map((p) => ['p', p.pubkey] as [string, string])
        : undefined,
  });
  if (!result.success) throw new Error(JSON.stringify(result.error));
  const [event] = result.data.events;
  if (!event) throw new Error('no event');
  return event;
};

describe('groups in plain-text content', () => {
  const m = manifest(31923, 'table');
  const event = made(m, { text: 'Come!', lineup: rows });

  it('are a table after the text, readable by any client', () => {
    const lines = event.content.split('\n');
    expect(lines.slice(0, 4)).toEqual([
      'Come!',
      '',
      '| band | who | start | minutes | stage | styles | when |',
      '|---|---|---|---|---|---|---|',
    ]);
    expect(lines[4]).toBe(
      `| nostr:${encodeNaddr(`30818:${pk}:not-proven`)} | nostr:${encodeNpub(person)} | 20:00 \\| doors \\ open | 45 | Main \\| big stage | punk\\, loud, noise | 2026-12-15T20:00/2026-12-15T21:00 Europe/Prague |`
    );
    expect(lines[5]).toBe('| New, Band (https://b.example) |  | 21:00 sharp |  |  |  |  |');
  });

  it('tag what relays must find, marked with the group', () => {
    expect(event.tags).toContainEqual(['a', `30818:${pk}:not-proven`, '', 'stufftr:lineup.band']);
    expect(event.tags).toContainEqual(['p', person, '', 'performer']);
  });

  it('read back, out of the text and the other fields', () => {
    const read = readPostRoles(event, m.fields);
    expect(read.text).toBe('Come!');
    expect(read.values.lineup).toMatchObject([
      { ...rows[0], band: { dTag: 'not-proven', resolvedPubkey: pk } },
      {
        start: '21:00 sharp',
        band: { displayName: 'New, Band', externalIds: ['https://b.example'] },
      },
    ]);
    expect(read.tags.filter((t) => t[0] === 'a' || t[0] === 'p')).toEqual([]);
  });

  it('keep role lines last and tables of other text', () => {
    const prose = '| name | price |\n|---|---|\n| Beer | 60 |';
    const withTable = made(m, { text: prose, lineup: [{ start: '20:00' }] });
    const read = readPostRoles(withTable, m.fields);
    expect(read.text).toBe(prose);
    expect(read.values.lineup).toEqual([{ start: '20:00' }]);
  });

  it('read a table of a newer or older manifest by its columns', () => {
    const older = {
      kind: 31923,
      tags: [],
      content: '| start | minutes |\n| --- | :-: |\n| 20:00 | x |',
    };
    expect(readPostRoles(older, m.fields).values.lineup).toEqual([{ start: '20:00' }]);
  });
});

describe('groups in JSON content', () => {
  it('are stored as they are at their path, pages as addresses', () => {
    const event = made(manifest(30078, 'content', 'gig.lineup'), { lineup: rows });
    expect(JSON.parse(event.content).gig.lineup[0]).toMatchObject({
      band: `30818:${pk}:not-proven`,
      minutes: 45,
      stage: 'main',
    });
  });

  it('hold one object without a list', () => {
    const m = manifest(30078, 'content');
    const single = {
      ...m,
      fields: m.fields.map((f) =>
        f.id === 'lineup'
          ? { ...f, type: 'object' as const, input: { fields: f.input?.fields } }
          : f
      ),
    };
    expect(JSON.parse(made(single, { lineup: { start: '20:00', minutes: '' } }).content)).toEqual({
      lineup: { start: '20:00' },
    });
  });
});

describe('a group value', () => {
  const m = manifest(31923, 'table');
  const errors = (value: unknown) => {
    const result = validateFormData(m, { lineup: value });
    return result.success ? [] : result.error.map((e) => e.message);
  };

  it('names the field and row that is wrong', () => {
    expect(errors([{ start: 'a' }, { minutes: 5 }])).toEqual(['Start (2): Required']);
    expect(errors([{ start: 'a', minutes: 'x' }])).toEqual(['minutes (1): Must be of type number']);
    expect(errors([{ start: 'a' }, { start: 'a' }, { start: 'a' }, { start: 'a' }])).toEqual([
      'Must have at most 3 items',
    ]);
  });

  it('may have empty rows, left out when publishing', () => {
    expect(errors([{}, { start: '' }])).toEqual([]);
    expect(made(m, { text: 'x', lineup: [{}, { start: '' }] }).content).toBe('x');
  });
});

describe('loading groups', () => {
  const load = (field: object) =>
    loadManifest({ format: 2, id: 'x', version: '1', fields: [field] }).issues.filter(
      (i) => i.severity !== 'warning'
    );

  it('accepts a group without its fields mapped', () => {
    expect(load(lineup([{ kind: 1, target: 'table' }]))).toEqual([]);
  });

  it('refuses unsafe ids, missing fields, wrong targets and groups in tables', () => {
    const at = (fields: object[], target = 'table', kind = 1) =>
      load({ ...lineup([]), mapTo: [{ kind, target }], input: { fields } }).map(
        (i) => `${i.code} ${i.path}${i.detail ? ` ${i.detail}` : ''}`
      );
    const text = { id: 'a', type: 'string', uiPlugin: 'text' };
    expect(at([{ ...text, id: '__proto__' }])).not.toEqual([]);
    expect(at([])).not.toEqual([]);
    expect(at([text], 'tag')).not.toEqual([]);
    expect(at([text], 'content')).toEqual(['structure /fields/0/target INVALID_TARGET']);
    expect(at([text], 'table', 30078)).toEqual(['structure /fields/0/target INVALID_TARGET']);
    expect(at([text, text])).toEqual([
      'structure /fields/0/input/fields/1/id DUPLICATE_GROUP_FIELD_ID',
    ]);
    const inner = { id: 'g', type: 'object', uiPlugin: 'group', input: { fields: [text] } };
    expect(at([inner])).toEqual(['structure /fields/0/input/fields/0 NESTED_GROUP_IN_TABLE']);
    expect(at([inner], 'content', 30078)).toEqual([]);
  });

  it('refuses two tables with the same columns on one kind', () => {
    const a = lineup([{ kind: 1, target: 'table' }]);
    const result = loadManifest({
      format: 2,
      id: 'x',
      version: '1',
      fields: [a, { ...a, id: 'other' }],
    });
    expect(result.issues.map((i) => i.detail)).toContain('SAME_GROUP_COLUMNS');
  });
});
