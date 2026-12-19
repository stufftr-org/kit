import type { PostField } from '@stufftr/manifest/types';
import { describe, expect, it } from 'vitest';
import { hiddenRequiredFields, presetHiddenRequired } from './hiddenFields';

const field = (id: string, required: boolean): PostField =>
  ({
    id,
    type: 'string',
    uiPlugin: '',
    mapTo: [],
    required,
    metadata: { label: id === 'venue' ? 'Venue' : id },
  }) as PostField;
const fields = [field('venue', true), field('note', false), field('title', true)];

describe('hidden required fields (Q22 on #698)', () => {
  it('finds the required fields hidden with no value', () => {
    expect(
      hiddenRequiredFields(fields, [['venue', 'note'], undefined], {}).map((f) => f.id)
    ).toEqual(['venue']);
    expect(hiddenRequiredFields(fields, [['venue']], { venue: 'x' })).toEqual([]);
  });

  it("names a preset's by label", () => {
    expect(
      presetHiddenRequired({ fields }, { hideFields: ['venue', 'title'], prefill: { title: 'T' } })
    ).toEqual(['Venue']);
  });
});
