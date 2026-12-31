import { expect, it } from 'vitest';
import { draftItem, signedItem, withState } from '../item';
import { waitingAmong } from './waiting';

const now = 1_800_000_000;
const event = { id: 'a', pubkey: 'me', sig: 's', kind: 1, created_at: now, content: '', tags: [] };
const post = (options: Partial<Parameters<typeof signedItem>[0]> = {}) =>
  signedItem({ pubkey: 'me', events: [{ event, relays: [] }], now, ...options });
const photo = { fileKey: 'f', sha256: 's', url: 'u', server: '', type: 'image/png', size: 1 };

it('says why posts wait, when the next is sent, and which failed (#467)', () => {
  const items = [
    post({ sendAt: now + 7200 }),
    post({ sendAt: now + 3600 }),
    post({ sendAt: now - 10 }),
    post({ uploads: [photo], wifiOnly: true }),
    { ...post(), draft: { manifest: 'm', formData: {}, space: 'group' } },
    withState(post(), 'failed'),
    withState(post(), 'publishing', { now }),
    draftItem({ pubkey: 'me', draft: { manifest: 'm', formData: {} } }),
  ];
  expect(waitingAmong(items, { now })).toEqual({
    waiting: { time: 2, wifi: 1, space: 1 },
    nextAt: now + 3600,
    failed: 1,
  });
  // On Wi-Fi, with the space open, those are on their way
  expect(waitingAmong(items, { now, wifi: true, spaces: ['group'] }).waiting).toEqual({ time: 2 });
  expect(waitingAmong([], { now })).toEqual({ waiting: {}, failed: 0 });
});
