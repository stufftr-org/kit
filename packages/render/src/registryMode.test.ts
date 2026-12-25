import { registerComponent, strictInput } from '@stufftr/plugins/components';
import { expect, it } from 'vitest';
import type { PropertyContext } from './components';
import { registryLookup } from './registry';

it('gives the mode to a component that takes it, e.g. a disclosure, and to no other (#705)', () => {
  const own = { tagName: 'x-test', input: strictInput({}) };
  registerComponent({ ...own, id: 'takes-mode', takesMode: true });
  registerComponent({ ...own, id: 'no-mode' });
  const context = { id: 'x', mode: 'view', state: {} } as unknown as PropertyContext;
  const given = (type: string) => registryLookup(type)?.properties?.({}, context);
  expect(given('StrTakesMode')).toEqual({ mode: 'view' });
  expect(given('StrNoMode')).toEqual({});
});
