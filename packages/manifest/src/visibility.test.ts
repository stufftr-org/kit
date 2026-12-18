import { describe, expect, it } from 'vitest';
import { coordinateEvents, validateFormData } from './coordinator';
import { loadManifest } from './loader';
import type { NostrPostManifest, PostField } from './types';
import { hiddenByRule, publishedFormData, visibleManifest } from './visibility';

const field = (id: string, more: Partial<PostField> = {}): PostField => ({
  id,
  type: 'string',
  uiPlugin: 'text',
  mapTo: [{ kind: 1, target: 'tag', tagName: id }],
  ...more,
});

const manifest: NostrPostManifest = {
  id: 'x',
  version: '1',
  constants: { gig: 'gig' },
  fields: [
    field('type'),
    field('venue', {
      required: true,
      visibility: { edit: { '==': [{ var: 'type' }, { var: 'constants.gig' }] } },
    }),
    field('room', { visibility: { edit: { '!!': [{ var: 'venue' }] }, view: 'hidden' } }),
    field('note', { visibility: { view: { '!': [{ var: 'venue' }] } } }),
  ],
};

describe('visibility rules', () => {
  it('hide a field, and the ones that depend on it', () => {
    expect([...hiddenByRule(manifest, { type: 'talk', venue: 'Pub', room: 'Back' })]).toEqual([
      'venue',
      'room',
    ]);
    expect([...hiddenByRule(manifest, { type: 'gig', venue: 'Pub' })]).toEqual([]);
  });

  it('leave a hidden field out of the post and its requirements', () => {
    expect(validateFormData(manifest, { type: 'talk', venue: 'Pub' }).success).toBe(true);
    expect(validateFormData(manifest, { type: 'gig' }).success).toBe(false);
    const made = coordinateEvents(manifest, { type: 'talk', venue: 'Pub', room: 'Back' });
    const tags = made.success ? (made.data.events[0]?.tags ?? []) : [];
    expect(tags.map((t) => t[0])).not.toContain('venue');
    expect(tags.map((t) => t[0])).not.toContain('room');
  });

  it('are answered once per outcome, so the same manifest comes back', () => {
    const a = visibleManifest(manifest, { type: 'gig', venue: 'A' });
    const b = visibleManifest(manifest, { type: 'gig', venue: 'B' });
    expect(a).toBe(b);
    expect(a.fields.map((f) => f.visibility)).toEqual([
      undefined,
      { edit: 'visible' },
      { edit: 'visible', view: 'hidden' },
      { view: 'hidden' },
    ]);
    const plain = { ...manifest, fields: [field('a', { visibility: { edit: 'readonly' } })] };
    expect(visibleManifest(plain, {})).toBe(plain);
  });

  it('that depend on each other end', () => {
    const not = (id: string) => ({ edit: { '!': [{ var: id }] } });
    const loop = {
      ...manifest,
      fields: [field('a', { visibility: not('b') }), field('b', { visibility: not('a') })],
    };
    expect(hiddenByRule(loop, { a: '1', b: '1' })).toBeInstanceOf(Set);
  });

  it('read the row first in a group', () => {
    const group = field('group', {
      type: 'object[]',
      uiPlugin: 'group',
      mapTo: [{ kind: 30078, target: 'content' }],
      input: {
        fields: [
          field('type'),
          field('size', { visibility: { edit: { '==': [{ var: 'type' }, 'a'] } } }),
        ],
      },
    });
    expect(
      publishedFormData(
        { ...manifest, fields: [field('type'), group] },
        { type: 'a', group: [{ type: 'b', size: '1' }, { type: 'a', size: '2' }, { size: '3' }] }
      ).group
    ).toEqual([{ type: 'b' }, { type: 'a', size: '2' }, { size: '3' }]);
  });

  it('ask for a required field of a row only while it shows', () => {
    const group = field('group', {
      type: 'object[]',
      uiPlugin: 'group',
      mapTo: [{ kind: 1, target: 'table' }],
      input: {
        fields: [
          field('type'),
          field('size', {
            required: true,
            visibility: { edit: { '==': [{ var: 'type' }, 'a'] } },
          }),
        ],
      },
    });
    const check = (value: unknown) => {
      const result = validateFormData({ ...manifest, fields: [group] }, { group: value });
      return result.success ? [] : result.error.map((e) => e.message);
    };
    expect(check([{ type: 'b' }])).toEqual([]);
    expect(check([{ type: 'b' }, { type: 'a' }])).toEqual(['size (2): Required']);
  });

  it('with an unknown operator keep a composer from publishing', () => {
    const { issues } = loadManifest({
      format: 2,
      id: 'x',
      version: '1',
      fields: [field('a', { visibility: { edit: { in: ['a', 'b'] }, view: { in: [] } } })],
    });
    expect(issues.map((i) => [i.severity, i.code, i.path])).toEqual([
      ['event', 'rule', '/fields/0/visibility/edit'],
      ['presentation', 'rule', '/fields/0/visibility/view'],
    ]);
  });
});
