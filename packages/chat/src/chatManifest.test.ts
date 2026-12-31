import { memorySettings } from '@stufftr/local';
import { memoryRows } from '@stufftr/local/private';
import type { SignedEvent } from '@stufftr/signer';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type Chat, createChat } from './chat';
import { chatManifests, countingManifest, manifestOf, maySetManifest } from './chatManifest';
import type { KeptManifest } from './settings';
import { memoryRelays, testAccount } from './testing';
import { nip17Transport } from './transports/nip17';
import type { Conversation } from './types';

const relays = vi.hoisted(() => ({ current: undefined as unknown }));
vi.mock('./relays', () => {
  const now = () => relays.current as ReturnType<typeof memoryRelays>;
  return {
    INBOX_RELAYS_KIND: 10050,
    followRelays: (...args: Parameters<ReturnType<typeof memoryRelays>['followRelays']>) =>
      now().followRelays(...args),
    sendTo: (event: SignedEvent) => now().sendTo(event),
    inboxRelays: () => now().inboxRelays(),
    announceInbox: async () => {},
    accountLogin: () => undefined,
  };
});

const manifest = (d: string) => `30078:${'a'.repeat(64)}:stufftr:${d}`;
const set = (by: string, at: number, to: string | null = manifest(by)): KeptManifest => ({
  manifest: to,
  by,
  at,
});
const group = (more: Partial<Conversation> = {}): Conversation => ({
  id: 'marmot:g',
  transport: 'marmot',
  target: 'g',
  members: ['ann', 'ben', 'eve'],
  admins: ['ann', 'ben'],
  ...more,
});

describe("which manifest is a group's", () => {
  it("is the newest an admin set; a member's doesn't count", () => {
    const manifests = [set('ann', 1), set('ben', 2), set('eve', 3)];
    expect(countingManifest(manifests, group(), undefined)?.by).toBe('ben');
    expect(maySetManifest(group(), 'eve')).toBe(false);
    expect(maySetManifest(group({ closed: 'removed' }), 'ann')).toBe(false);
  });

  it('is the newest of any member, in a group without admins', () => {
    const { admins: _, ...without } = group();
    expect(countingManifest([set('ann', 1), set('eve', 3)], without, undefined)?.by).toBe('eve');
    expect(countingManifest([set('gone', 4)], without, undefined)).toBeUndefined();
  });

  it('stays when who set it is no admin anymore, until an admin changes it', () => {
    const now = group({ admins: ['ben'] });
    const known = set('ann', 5);
    // What they set after it doesn't count
    expect(countingManifest([known, set('ann', 6)], now, known)).toEqual(known);
    expect(countingManifest([known], now, undefined)).toBeUndefined();
    expect(countingManifest([known, set('ben', 7, null)], now, known)?.manifest).toBeNull();
  });

  it("needs its author's word for the key", () => {
    const value = { space: 's', manifest: manifest('x'), at: 1 };
    expect(manifestOf({ name: 'manifest', pubkey: 'a'.repeat(64), value }, 's')).toBeUndefined();
  });
});

describe("a group's manifest", () => {
  beforeEach(() => {
    relays.current = memoryRelays();
  });

  it('shows to every member, until one takes it away', async () => {
    const [ann, ben, eve] = [testAccount(), testAccount(), testAccount()];
    const start = (account: typeof ann) =>
      createChat({ signer: account.signer, transports: [nip17Transport()] });
    const [a, b] = await Promise.all([start(ann), start(ben)]);
    const open = memoryRows(new Map());
    const follow = (chat: Chat) => {
      const onChange = vi.fn();
      const settings = memorySettings();
      return {
        onChange,
        ...chatManifests(chat, { open: async (keys) => open(keys), settings, onChange }),
      };
    };
    const [pa, pb] = [follow(a), follow(b)];
    const made = await a.create('nip17', { members: [ben.pubkey, eve.pubkey], title: 'Zine' });
    if (!made.success) throw made.error;
    const { id } = made.data;

    expect(await pa.set(id, 'https://example.com')).toMatchObject({ success: false });
    expect(await pa.set(id, manifest('zine'))).toMatchObject({ success: true });
    expect(pa.manifest(id)).toBe(manifest('zine'));
    await expect.poll(() => pb.manifest(id)).toBe(manifest('zine'));
    expect(pb.onChange).toHaveBeenCalled();
    // The same second: the later one still wins
    expect(await pb.set(id, manifest('other'))).toMatchObject({ success: true });
    await expect.poll(() => pa.manifest(id)).toBe(manifest('other'));
    expect(await pa.set(id, undefined)).toMatchObject({ success: true });
    await expect.poll(() => pb.manifest(id)).toBeUndefined();
    for (const { stop } of [pa, pb, a, b]) stop();
  });
});
