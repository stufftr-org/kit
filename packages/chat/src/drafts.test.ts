import { createOutbox, deferUpload, memoryStorage, type OutboxUpload } from '@stufftr/local';
import { draftForComposer } from '@stufftr/posts';
import { expect, it, vi } from 'vitest';
import { createChat } from './chat';
import { testAccount } from './testing';

const photo: OutboxUpload = {
  fileKey: 'upload-1',
  sha256: '1',
  url: 'pending:0123456789ab.png',
  server: '',
  type: 'image/png',
  size: 3,
  name: 'a.png',
};
const file = { url: photo.url, name: 'a.png', type: 'image/png' };

/** Two sessions of one account over one outbox, as two devices whose drafts sync */
async function setUp() {
  const outbox = createOutbox(memoryStorage());
  const { signer } = testAccount();
  const open = () => createChat({ signer, transports: [], outbox });
  return { outbox, a: await open(), b: await open() };
}

it('keeps a chat’s draft in the outbox, as a post’s, and tells the other device', async () => {
  const { outbox, a, b } = await setUp();
  const heard = vi.fn();
  b.subscribe(heard);
  await a.configure('c1', { draft: 'hello' });
  await a.configure('c1', { threads: { t1: { draft: 'in the thread', muted: true } } });
  expect(heard).toHaveBeenCalledWith({ conversation: 'c1' });
  expect(await b.settings('c1')).toMatchObject({
    draft: 'hello',
    threads: { t1: { draft: 'in the thread' } },
  });
  expect((await a.settings('c1')).threads?.t1?.muted).toBe(true);
  expect(await outbox.list(a.pubkey)).toHaveLength(2);
  // Sent, or emptied: no draft stays behind
  await a.configure('c1', { draft: '' });
  expect((await b.settings('c1')).draft).toBeUndefined();
  expect(await outbox.list(a.pubkey)).toHaveLength(1);
  await a.forget();
  expect(await outbox.list(a.pubkey)).toHaveLength(0);
});

it('keeps the draft’s photo with it, whatever is typed', async () => {
  const { outbox, a } = await setUp();
  deferUpload(photo, new Blob(['png']));
  await a.configure('c1', { draftFiles: [file] });
  await a.configure('c1', { draft: 'look' });
  expect(await a.settings('c1')).toMatchObject({ draft: 'look', draftFiles: [file] });
  const item = await a.draftItem('c1');
  expect(item && (await draftForComposer(outbox, item)).missingFiles).toEqual([]);
  await a.configure('c1', { draftFiles: [] });
  expect(await outbox.file(photo.fileKey)).toBeUndefined();
  expect((await a.settings('c1')).draft).toBe('look');
});
