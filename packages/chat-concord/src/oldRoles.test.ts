/** A community on Concord's older roles, as those founded in older apps are */

import { unwrap } from '@stufftr/test-fixtures/account';
import { installTestRelay } from '@stufftr/test-fixtures/relay';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { has, type Opened, stopAll, town, WAIT } from './fixtures/town';

vi.mock('./founding', () => ({
  foundedHere: async () => ({ add: async () => undefined, finish: async () => undefined }),
}));

describe("a community on Concord's older roles", () => {
  beforeAll(() => {
    installTestRelay();
  });
  afterEach(stopAll);

  it('has no private channels, and none in which only some write', async () => {
    const { owner, id, channel } = await town(0);
    expect(owner.manager.hasNewRoles(id)).toBe(false);
    const general = channel.split(':')[2] ?? '';
    expect(owner.manager.access(id, general)).toBeUndefined();
    expect((await owner.manager.addChannel(id, 'mill', { isPrivate: true })).success).toBe(false);
    const closed = { isPrivate: true, isRestricted: true, guests: [] };
    expect((await owner.manager.setAccess(id, general, closed)).success).toBe(false);
  }, 60_000);

  it("keeps an admin's bans when their role is taken, or they are removed", async () => {
    const { owner, people, id } = await town(3);
    const [ann, ben, cleo] = people as [Opened, Opened, Opened];
    const of = (who: Opened, about: Opened) => who.manager.person(id, about.pubkey);
    const makeAdmin = async () => {
      unwrap(await owner.manager.setRole(id, ann.pubkey, 'admin', true, 'Admin'));
      await vi.waitFor(() => expect(of(ann, cleo).mayBan).toBe(true), WAIT);
    };
    const banBy = async (who: Opened, about: Opened) => {
      unwrap(await who.manager.ban(id, about.pubkey, { newKeys: false }));
      await vi.waitFor(() => expect(of(owner, about).isBanned).toBe(true), WAIT);
    };
    await makeAdmin();
    await banBy(ann, ben);
    expect(of(owner, ann).endingBans).toEqual([]);
    unwrap(await owner.manager.setRole(id, ann.pubkey, 'admin', false, 'Admin'));
    await vi.waitFor(() => expect(has(of(owner, ann))).toEqual([]), WAIT);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(owner.manager.banned(id)).toEqual([ben.pubkey]);

    await vi.waitFor(() => expect(of(ann, cleo).mayBan).toBe(false), WAIT);
    await makeAdmin();
    await banBy(ann, cleo);
    unwrap(await owner.manager.kick(id, ann.pubkey));
    await vi.waitFor(() => expect(has(of(owner, ann))).toEqual([]), WAIT);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(owner.manager.banned(id).sort()).toEqual([ben.pubkey, cleo.pubkey].sort());
  }, 60_000);
});
