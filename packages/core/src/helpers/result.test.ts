import { expect, it } from 'vitest';
import { asError } from './result';

it('keeps an error, and wraps anything else with its message', () => {
  const error = new TypeError('No tiles');
  expect(asError(error)).toBe(error);
  expect(asError('Refused')).toEqual(new Error('Refused'));
  // MapLibre 6 reports errors that needn't be `Error`s
  expect(asError({ message: 'Unauthorized' })).toEqual(new Error('Unauthorized'));
  expect(asError(undefined)).toEqual(new Error('undefined'));
});
