// @vitest-environment happy-dom
import { getField } from '@stufftr/plugins/fields';
import { expect, it } from 'vitest';

it('keeps the list field’s input when the main entry is imported after /web', async () => {
  await import('./web');
  await import('./index');
  expect(getField('list')?.inputTagName).toBe('str-list-input');
});
