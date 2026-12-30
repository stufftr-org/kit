import { testAccount, unwrap } from '@stufftr/test-fixtures/account';
import { installTestRelay } from '@stufftr/test-fixtures/relay';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { has, open, stopAll, town, WAIT } from './fixtures/town';

describe('moderating people', () => {
  beforeAll(() => {
    installTestRelay();
  });
  afterEach(stopAll);

  it('gives the ready-made roles, each only what ranks below', async () => {
    const { owner, people, id } = await town(3);
    const [ann, ben, cleo] = people as [typeof owner, typeof owner, typeof owner];
    const of = (who: typeof owner, about: typeof owner) => who.manager.person(id, about.pubkey);
    const can = (who: typeof owner, about: typeof owner) =>
      of(who, about)
        .roles.filter((r) => r.canChange)
        .map((r) => r.id);
    const nothing = {
      isBanned: false,
      mayRemove: false,
      mayBan: false,
      endingBans: [],
      roles: [],
    };
    expect(of(ann, ben)).toEqual(nothing);
    expect(of(owner, owner)).toMatchObject({ mayRemove: false, mayBan: false, roles: [] });

    // The moderator first: the admin's role goes above it
    unwrap(await owner.manager.setRole(id, ben.pubkey, 'moderator', true, 'Moderator'));
    unwrap(await owner.manager.setRole(id, ann.pubkey, 'admin', true, 'Admin'));
    await vi.waitFor(() => expect(has(of(owner, ann))).toEqual(['admin']), WAIT);
    await vi.waitFor(() => expect(can(ann, cleo)).toEqual(['moderator']), WAIT);
    await vi.waitFor(() => expect(of(ben, cleo).mayBan).toBe(true), WAIT);
    expect(can(ben, cleo)).toEqual([]);
    expect(of(ann, ben)).toMatchObject({ mayRemove: true, mayBan: true });
    await vi.waitFor(() => expect(of(ben, ann).mayBan).toBe(false), WAIT);
    expect(of(ben, ann)).toEqual(nothing);
    expect((await ben.manager.kick(id, ann.pubkey)).success).toBe(false);
    expect((await ben.manager.ban(id, ann.pubkey, { newKeys: false })).success).toBe(false);

    // An admin's own changes: the role that exists, and a ban
    unwrap(await ann.manager.setRole(id, cleo.pubkey, 'moderator', true, 'Moderator'));
    await vi.waitFor(() => expect(has(of(owner, cleo))).toEqual(['moderator']), WAIT);
    unwrap(await ann.manager.ban(id, ben.pubkey, { newKeys: false }));
    await vi.waitFor(() => expect(of(owner, ben).isBanned).toBe(true), WAIT);

    // Taking one role leaves the person's other one. What they changed as an admin stays
    expect(of(owner, ann).endingBans).toEqual([]);
    unwrap(await owner.manager.setRole(id, ann.pubkey, 'moderator', true, 'Moderator'));
    await vi.waitFor(() => expect(has(of(owner, ann))).toEqual(['admin', 'moderator']), WAIT);
    unwrap(await owner.manager.setRole(id, ann.pubkey, 'admin', false, 'Admin'));
    await vi.waitFor(() => expect(has(of(owner, ann))).toEqual(['moderator']), WAIT);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(has(of(owner, cleo))).toEqual(['moderator']);
    expect(of(owner, ben).isBanned).toBe(true);
  }, 60_000);

  it('removes someone: the community goes from their device, and an invite link brings them back', async () => {
    const { owner, people, id, channel, url, texts } = await town(1);
    const [ann] = people as [typeof owner];
    const isMember = () => ann.chat.conversation(channel)?.closed === undefined;
    unwrap(await owner.manager.kick(id, ann.pubkey));
    await vi.waitFor(() => expect(ann.chat.conversation(channel)).toBeUndefined(), WAIT);
    expect(texts(ann.chat)).toEqual([]);
    expect(ann.chat.removals.list()).toEqual([{ community: id, title: 'Bakers', isBanned: false }]);
    expect(owner.manager.person(id, ann.pubkey).mayRemove).toBe(false);
    expect(unwrap(await ann.chat.preview('concord', url)).joined).toBeUndefined();
    unwrap(await ann.chat.open('concord', url));
    expect(ann.chat.removals.list()).toEqual([]);
    await vi.waitFor(() => expect(isMember()).toBe(true), WAIT);
    unwrap(await ann.chat.send(channel, { content: 'Back' }));
    await vi.waitFor(() => expect(texts(owner.chat)).toContain('Back'), WAIT);
    // The old removal is still there to read: it doesn't count anymore
    await new Promise((resolve) => setTimeout(resolve, 5_000));
    expect(ann.chat.conversation(channel)).toBeDefined();
    expect(texts(ann.chat)).toContain('Back');
  }, 60_000);

  it('bans someone by the list alone: hidden, and gone from their device; and lifts it', async () => {
    const { owner, people, id, channel, texts } = await town(1);
    const [ann] = people as [typeof owner];
    expect(owner.manager.hasPublicLink(id)).toBe(true);
    unwrap(await owner.manager.ban(id, ann.pubkey, { newKeys: false }));
    await vi.waitFor(() => expect(texts(owner.chat)).toEqual([]), WAIT);
    expect(owner.manager.banned(id)).toEqual([ann.pubkey]);
    expect(owner.manager.person(id, ann.pubkey)).toEqual({
      isBanned: true,
      mayRemove: false,
      mayBan: true,
      endingBans: [],
      roles: [],
    });
    expect(owner.manager.hasPublicLink(id)).toBe(true);
    await vi.waitFor(() => expect(ann.chat.conversation(channel)).toBeUndefined(), WAIT);
    unwrap(await owner.manager.unban(id, ann.pubkey));
    await vi.waitFor(() => expect(owner.manager.banned(id)).toEqual([]), WAIT);
    expect(ann.chat.removals.list()).toEqual([{ community: id, title: 'Bakers', isBanned: true }]);
  }, 60_000);

  it('bans someone with new keys: they read nothing new, the others go on, links are retired', async () => {
    const { owner, people, id, channel, url, texts } = await town(2);
    const [ann, ben] = people as [typeof owner, typeof owner];
    unwrap(await owner.manager.ban(id, ann.pubkey, { newKeys: true }));
    await vi.waitFor(() => expect(ann.chat.conversation(channel)).toBeUndefined(), WAIT);
    expect(ann.chat.removals.list()).toMatchObject([{ community: id }]);
    unwrap(await owner.chat.send(channel, { content: 'After the ban' }));
    await vi.waitFor(() => expect(texts(ben.chat)).toContain('After the ban'), WAIT);
    unwrap(await ben.chat.send(channel, { content: 'Ben again' }));
    await vi.waitFor(() => expect(texts(owner.chat)).toContain('Ben again'), WAIT);
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(texts(ann.chat)).not.toContain('After the ban');

    await vi.waitFor(() => expect(owner.manager.invites(id)).toEqual([]), WAIT);
    const late = await open(testAccount());
    expect((await late.chat.preview('concord', url)).success).toBe(false);
    const next = unwrap(await owner.manager.invite(id));
    unwrap(await late.chat.open('concord', next.url));
    await vi.waitFor(() => expect(texts(late.chat)).toContain('Ben again'), WAIT);
  }, 60_000);
});
