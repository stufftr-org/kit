// @vitest-environment happy-dom
import type { SignedEvent } from '@stufftr/signer';
import { expect, it } from 'vitest';
import { pageHost } from './postPagePart';

const id = 'a'.repeat(64);
/** A post's page; the `-` tag is what a post in a private space has */
const page = (tags: string[][]) =>
  ({ shown: { id, tags } as unknown as SignedEvent, view: { event: { id } } }) as never;

it('marks a private post in /host/event, also with a linkValue (review on #727)', () => {
  const venue = { name: 'Bar' };
  expect(pageHost({ linkValue: venue }, page([])).event).toEqual({ id, value: venue });
  expect(pageHost({ linkValue: venue }, page([['-']])).event).toEqual({
    id,
    value: venue,
    private: true,
  });
  expect(pageHost({}, page([['-']])).event).toEqual({ id, private: true });
});

it('marks a page only a private post tells of, though its event is not private (#727)', () => {
  const venue = { name: 'Bar' };
  expect(pageHost({ linkValue: venue, isPrivate: true }, page([])).event).toEqual({
    id,
    value: venue,
    private: true,
  });
});
