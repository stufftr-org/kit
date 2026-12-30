import { ALL_DAY_EVENT_KIND, TIMED_EVENT_KIND } from '@stufftr/plugin-date';
import type { SignedEvent } from '@stufftr/signer';
import { expect, it } from 'vitest';
import { endOf } from './pinnedEvent';
import { livePins, nextPinEnd, postKey, withoutPin, withPin } from './pins';

const now = Math.floor(Date.now() / 1000);
const picks = { post: 'a'.repeat(64), label: 'My picks', until: now + 60 };
const over = { post: 'b'.repeat(64), label: 'Last year', until: now - 60 };
const page = '["gigs"]';

it('leaves out a post whose time is over, and forgets it with the next change', () => {
  const pins = [page, over, picks];
  expect(livePins(pins)).toEqual([page, picks]);
  expect(nextPinEnd(pins)).toBe(picks.until);
  expect(nextPinEnd([page])).toBeUndefined();
  expect(withoutPin(pins, page)).toEqual([picks]);
});

it('has a post once, with what was chosen last', () => {
  const longer = { post: picks.post, label: 'Bands' };
  expect(withPin([picks, page], longer)).toEqual([page, longer]);
  expect(withoutPin([longer, page], postKey(picks.post))).toEqual([page]);
});

it('knows when an event is over, in every time zone and without an end', () => {
  const at = (kind: number, ...tags: SignedEvent['tags']) =>
    endOf({ id: '', pubkey: '', sig: '', created_at: 0, content: '', kind, tags });
  const half = 12 * 3600;
  expect(at(TIMED_EVENT_KIND, ['start', '1000'], ['end', '5000'])).toBe(5000);
  expect(at(TIMED_EVENT_KIND, ['start', '1000'])).toBe(1000 + half);
  // The end of an all-day event is the day after
  expect(at(ALL_DAY_EVENT_KIND, ['start', '2027-07-08'], ['end', '2027-07-11'])).toBe(
    Date.UTC(2027, 6, 11) / 1000 + half
  );
  expect(at(TIMED_EVENT_KIND)).toBeUndefined();
});
