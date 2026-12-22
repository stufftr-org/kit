import type { PostField } from '@stufftr/manifest/types';
import { checked, checkResult } from '@stufftr/plugins/checks';
import { registerField } from '@stufftr/plugins/fields';
import { afterEach, describe, expect, it } from 'vitest';
import { canAddRow, groupPlugin, groupResolveAction, moved, newRow, shownRows } from './index';

const lineup: PostField = {
  id: 'lineup',
  type: 'object[]',
  uiPlugin: 'group',
  mapTo: [{ kind: 1, target: 'table' }],
  metadata: { label: 'Line-up' },
  input: {
    value: { schema: { maxItems: 2 } },
    fields: [
      {
        id: 'band',
        type: 'string',
        uiPlugin: 'text',
        mapTo: [],
        required: true,
        metadata: { label: 'Band' },
      },
      {
        id: 'stage',
        type: 'string',
        uiPlugin: 'stage-test',
        mapTo: [],
        input: { value: { schema: { default: 'Main' } } },
      },
    ],
  },
};

const removers: (() => void)[] = [];
afterEach(() => {
  for (const remove of removers.splice(0)) remove();
});

const validate = (value: unknown, field = lineup) => checkResult(groupPlugin, value, field);

describe('groupPlugin', () => {
  it('names the row and field that is wrong, checked by the field’s plugin', () => {
    removers.push(
      registerField({
        id: 'stage-test',
        type: 'string',
        check: checked((value, field) =>
          value === 'Main'
            ? { success: true, data: undefined }
            : { success: false, error: { field: field.id, message: 'unknown stage', code: 'X' } }
        ),
      })
    );
    expect(validate([{ band: 'A', stage: 'Main' }])?.success).toBe(true);
    expect(validate([{ band: 'A' }, { band: 'B', stage: 'Side' }])).toMatchObject({
      error: { message: 'stage (2): unknown stage' },
    });
    expect(validate([{ stage: 'Main' }])).toMatchObject({
      error: { message: 'Band (1): is required' },
    });
  });

  it('ignores empty rows, and needs one when required', () => {
    expect(validate([{}, { band: '' }])?.success).toBe(true);
    expect(validate([{}], { ...lineup, required: true })).toMatchObject({
      error: { message: 'Line-up is required' },
    });
  });

  it('describes its rows for an AI’s answer', () => {
    expect(groupPlugin.jsonSchema?.(lineup)).toMatchObject({
      type: 'array',
      items: { type: 'object', properties: { band: {} } },
    });
  });

  it('resolves each row with its fields’ plugins', async () => {
    const result = await groupResolveAction.run({
      value: [{ band: 'A', stage: null }, { band: 'B' }],
      field: lineup,
    });
    expect(result.value).toEqual([{ band: 'A' }, { band: 'B' }]);
  });
});

describe('rows', () => {
  it('start with the defaults, up to maxItems', () => {
    expect(newRow(lineup)).toEqual({ stage: 'Main' });
    expect(canAddRow(lineup, 1)).toBe(true);
    expect(canAddRow(lineup, 2)).toBe(false);
    expect(shownRows(lineup, undefined)).toEqual([]);
    expect(shownRows({ ...lineup, type: 'object' }, undefined)).toHaveLength(1);
  });

  it('move within the list only', () => {
    expect(moved(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moved(['a', 'b'], 1, 2)).toEqual(['a', 'b']);
  });
});
