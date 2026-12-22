import type { UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const availability = vi.fn();
vi.mock('./fetch', () => ({ checkEntityDTag: (...args: unknown[]) => availability(...args) }));

const { wikiPageCheck } = await import('./wikiPageCheck');

const page = {
  kind: 30818,
  content: '',
  created_at: 1,
  tags: [['d', 'garage']],
} as unknown as UnsignedNostrEvent;
const context = { post: { fields: [] } as never, values: {}, pubkey: 'p', editing: false };

describe('wikiPageCheck (Q23 on #698)', () => {
  beforeEach(() => availability.mockReset());

  it('refuses a new page whose d another entity has', async () => {
    availability.mockResolvedValue('taken');
    expect(await wikiPageCheck()(page, context)).toEqual({
      refused: expect.stringContaining('garage'),
    });
  });

  it("says it couldn't tell when too few relays answered, and passes a free one", async () => {
    availability.mockResolvedValue('unknown');
    expect(await wikiPageCheck()(page, context)).toEqual({
      unknown: expect.stringContaining('garage'),
    });
    availability.mockResolvedValue('free');
    expect(await wikiPageCheck()(page, context)).toBeUndefined();
  });

  it('checks nothing when a page is edited, and asks the chosen relays', async () => {
    expect(await wikiPageCheck()(page, { ...context, editing: true })).toBeUndefined();
    expect(availability).not.toHaveBeenCalled();
    availability.mockResolvedValue('free');
    await wikiPageCheck()(page, { ...context, relays: ['wss://r'] });
    expect(availability).toHaveBeenCalledWith('garage', ['wss://r']);
  });
});
