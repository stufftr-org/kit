import { describe, expect, it, vi } from 'vitest';
import { peopleSearch } from './peopleSearch';

const [eva, ota, me] = ['a', 'b', 'c'].map((c) => c.repeat(64)) as [string, string, string];

vi.mock('./people', async (original) => ({
  ...(await original<typeof import('./people')>()),
  nearPeople: async () => [
    { pubkey: eva, profile: { name: 'Eva', picture: 'javascript:x' }, relation: 'known' },
    { pubkey: ota, profile: { name: 'Ota' }, relation: 'follows' },
  ],
}));
vi.mock('./search', async (original) => ({
  ...(await original<typeof import('./search')>()),
  searchProfiles: async (_: string, { onFound }: { onFound?: (found: unknown[]) => void }) => {
    onFound?.([{ pubkey: eva, profile: { name: 'Eva' } }]);
    return [{ pubkey: ota, profile: { name: 'Ota', picture: 'https://x.example/o.png' } }];
  },
}));

describe('peopleSearch', () => {
  const search = peopleSearch({ self: me, selfLabel: 'Note to self', knownLabel: 'In your chats' });

  it('gives the user first, then who they know, each marked', async () => {
    const found = await search.near('');
    expect(found.map(({ id, label, mark }) => [id, label, mark])).toEqual([
      [me, 'Note to self', ''],
      [eva, 'Eva', 'In your chats'],
      [ota, 'Ota', 'Following'],
    ]);
    // Only a web address or a picture itself
    expect(found[1]?.picture).toBeUndefined();
    expect((await search.near('ev'))[0]?.id).toBe(eva);
  });

  it('shows whom relays found as they answer, without those picked already', async () => {
    const show = vi.fn();
    const found = await peopleSearch({ exclude: [eva] }).search('ot', show);
    expect(show).toHaveBeenCalledWith([]);
    expect(found).toMatchObject([{ id: ota, picture: 'https://x.example/o.png' }]);
  });

  it('knows a pasted key as that person', () => {
    expect(search.exact(eva)?.id).toBe(eva);
    expect(search.exact('Eva')).toBeUndefined();
  });
});
