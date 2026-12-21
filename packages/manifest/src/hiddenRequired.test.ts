import { describe, expect, it } from 'vitest';
import { hiddenRequiredFields } from './hiddenRequired';
import type { PostField } from './types';

const field = (id: string, extra: Partial<PostField> = {}): PostField => ({
  id,
  type: 'string',
  uiPlugin: 'text',
  mapTo: [],
  required: true,
  ...extra,
});

describe('required fields hidden with no value (Q22 on #698)', () => {
  it('are the hidden required ones with neither a value nor a default', () => {
    const fields = [
      field('a'),
      field('b'),
      field('c', { input: { value: { schema: { type: 'string', default: 'x' } } } }),
      field('d', { required: false }),
      field('e'),
    ];
    const ids = hiddenRequiredFields(fields, [['a', 'b'], undefined, ['c', 'd']], { b: 'set' });
    expect(ids.map((f) => f.id)).toEqual(['a']);
  });
});
