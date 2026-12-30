import type { Envelope } from '@stufftr/manifest/envelope';
import { envelopeToEvent } from '@stufftr/manifest/envelopeNostr';
import * as signer from '@stufftr/signer';
import { expect, it, vi } from 'vitest';
import { MANIFEST_LISTING } from './manifestListing';
import { ownPostTypeSearch } from './manifestSearch';

const ME = 'a'.repeat(64);

it('finds the reader’s own post types, read once (#1005)', async () => {
  const event = (id: string, name: string) =>
    envelopeToEvent({ ...MANIFEST_LISTING, id, metadata: { name } } as Envelope, ME);
  const known = vi.spyOn(signer, 'knownPublicKey').mockReturnValue(undefined);
  const asked = vi
    .spyOn(signer, 'fetchEvents')
    .mockResolvedValue([event('gig', 'Gig'), event('beer', 'Beer')] as never);
  const { near } = ownPostTypeSearch({ relays: ['wss://relay.example'] });
  expect(await near('')).toEqual([]);
  expect(asked).not.toHaveBeenCalled();

  known.mockReturnValue(ME);
  expect((await near('')).map(({ label }) => label).sort()).toEqual(['Beer', 'Gig']);
  const [gig] = await near('gi');
  expect(gig?.label).toBe('Gig');
  expect(gig?.id).toMatch(new RegExp(`^30078:${ME}:.*gig$`));
  expect(asked).toHaveBeenCalledTimes(1);
  expect(asked.mock.calls[0]?.[0]).toMatchObject({ authors: [ME], '#l': ['manifest'] });
});
