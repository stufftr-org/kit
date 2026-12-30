import { beforeEach, describe, expect, it, vi } from 'vitest';

const signer = vi.hoisted(() => ({ fetchEvents: vi.fn(), signAndPublish: vi.fn() }));
const [me, ann, ben] = ['1', '2', '3'].map((c) => c.repeat(64)) as [string, string, string];
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<object>()),
  ...signer,
  getPublicKey: async () => me,
  fetchUserRelays: async () => ['wss://relay.example'],
}));

import { addPersonToList, removePersonFromList } from './ownPeople';
import { onFollowsChange, readFollows } from './people';

const list = (created_at: number, tags: string[][]) => ({
  id: `${created_at}`,
  kind: 3,
  pubkey: me,
  sig: '',
  content: 'kept',
  created_at,
  tags,
});

describe('adding somebody to a public list', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    signer.signAndPublish.mockResolvedValue({ publishResults: { success: 1 } });
  });

  it('keeps everybody and everything in the newest one, and is newer', async () => {
    const future = Math.floor(Date.now() / 1000) + 100;
    const tags = [
      ['p', ann, 'wss://a.example', 'Annie'],
      ['t', 'x'],
    ];
    signer.fetchEvents.mockResolvedValue([list(1, []), list(future, tags)]);
    expect((await addPersonToList(ben, { kind: 3 })).success).toBe(true);
    expect(signer.signAndPublish).toHaveBeenCalledExactlyOnceWith({
      kind: 3,
      pubkey: me,
      content: 'kept',
      created_at: future + 1,
      tags: [...tags, ['p', ben]],
    });
  });

  it('publishes nothing when the list wasn’t found, or has them already', async () => {
    signer.fetchEvents.mockResolvedValue([]);
    expect((await addPersonToList(ben, { kind: 3 })).success).toBe(false);
    signer.fetchEvents.mockResolvedValue([list(1, [['p', ben]])]);
    expect((await addPersonToList(ben, { kind: 3 })).success).toBe(true);
    expect(signer.signAndPublish).not.toHaveBeenCalled();
  });

  it('takes one off, keeps the rest, and says so on the page (#617)', async () => {
    const changed = vi.fn();
    const stop = onFollowsChange(changed);
    const tags = [
      ['p', ann, 'wss://a.example', 'Annie'],
      ['p', ben],
      ['t', ben],
    ];
    signer.fetchEvents.mockResolvedValue([list(1, tags)]);
    expect((await removePersonFromList(ben, { kind: 3 })).success).toBe(true);
    expect(signer.signAndPublish.mock.calls[0]?.[0]).toMatchObject({
      content: 'kept',
      tags: [tags[0], tags[2]],
    });
    expect(changed).toHaveBeenCalledTimes(1);
    expect(await readFollows(me)).toEqual([ann]);
    stop();

    signer.signAndPublish.mockClear();
    signer.fetchEvents.mockResolvedValue([]);
    expect((await removePersonFromList(ann, { kind: 3 })).success).toBe(false);
    expect(signer.signAndPublish).not.toHaveBeenCalled();
  });

  it('asks for the list by its name, and fails when no relay took it', async () => {
    signer.fetchEvents.mockResolvedValue([{ ...list(1, [['d', 'friends']]), kind: 30000 }]);
    signer.signAndPublish.mockResolvedValue({ publishResults: { success: 0 } });
    expect((await addPersonToList(ben, { kind: 30000, d: 'friends' })).success).toBe(false);
    expect(signer.fetchEvents.mock.calls[0]?.[0]).toEqual({
      kinds: [30000],
      authors: [me],
      '#d': ['friends'],
    });
  });
});
