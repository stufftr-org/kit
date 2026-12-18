import { describe, expect, it } from 'vitest';
import { filterSpam, registerSpamFilter } from './spamFilter';

describe('the spam filter of widened lists (#700)', () => {
  it('lets everything through until one is registered', () => {
    const events = [{ pubkey: 'a' }, { pubkey: 'b' }];
    expect(filterSpam(events)).toEqual(events);
    const remove = registerSpamFilter((list) => list.filter((e) => e.pubkey !== 'b'));
    expect(filterSpam(events)).toEqual([{ pubkey: 'a' }]);
    remove();
    expect(filterSpam(events)).toEqual(events);
  });
});
