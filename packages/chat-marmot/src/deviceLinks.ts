/**
 * The account's devices in its groups: a device set up later asks the others for their chats
 * (confirmed by the user, who compares a code), and a device the user signs out of leaves them.
 */

import {
  createApplicationMessageIntent,
  deserializeApplicationData,
  type MarmotClient,
  type MarmotGroup,
  Proposals,
} from '@internet-privacy/marmot-ts';
import { getKeyPackage, getPubkeyLeafNodeIndexes } from '@internet-privacy/marmot-ts/core';
import { defaultProposalTypes } from '@internet-privacy/marmot-ts/mls';
import {
  type DeviceLinks,
  type DeviceRequest,
  draftToRumor,
  expirationTags,
  giftWrap,
  type Rumor,
  sendTo,
  type TransportContext,
} from '@stufftr/chat';
import { newestOf } from '@stufftr/core/helpers/compare';
import { bytesToHex } from '@stufftr/core/helpers/hex';
import { fail, ok } from '@stufftr/core/helpers/result';
import type { SignedEvent } from '@stufftr/signer';
import { KEY_PACKAGE_KIND } from './keyPackages';
import type { MarmotStorage } from './storage';

/** Messages between devices, in the account's own inbox and in groups; never shown */
const DEVICE_KIND = 4459;

/** A request older than this isn't shown anymore (s) */
const REQUEST_AGE = 24 * 60 * 60;

export const OTHER_TAB = 'These chats are open in another tab. Use them here first.';

interface Join {
  type: 'join';
  /** The new device's key package, as published */
  keyPackage: SignedEvent;
  /** The groups it's in already */
  groups?: readonly string[];
}
interface Leave {
  type: 'leave';
  /** The device's signature key in the group */
  key: string;
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** What the user compares on both devices: 60 bits of the key package's id */
export const deviceCode = (id: string): string =>
  [...(id.slice(0, 24).match(/../g) ?? [])]
    .map((byte) => ALPHABET[Number.parseInt(byte, 16) % 32])
    .join('')
    .replace(/(.{4})(?=.)/g, '$1-');

export function parseDeviceMessage(rumor: Rumor): Join | Leave | undefined {
  try {
    const message = JSON.parse(rumor.content) as {
      type?: string;
      key?: unknown;
      keyPackage?: SignedEvent;
    };
    if (message.type === 'leave' && typeof message.key === 'string')
      return message as unknown as Leave;
    const { keyPackage } = message;
    // Only its own devices: others are invited, not linked
    if (keyPackage?.kind !== KEY_PACKAGE_KIND || keyPackage.pubkey !== rumor.pubkey) return;
    return typeof keyPackage.id === 'string' ? (message as unknown as Join) : undefined;
  } catch {
    return undefined;
  }
}

type Leaf = { leaf?: { signaturePublicKey: Uint8Array } } | undefined;

const leafKey = ({ state }: MarmotGroup, index: number): string => {
  const node = state.ratchetTree[index * 2] as Leaf;
  return node?.leaf ? bytesToHex(node.leaf.signaturePublicKey) : '';
};

export const isAdmin = (group: MarmotGroup, pubkey: string): boolean =>
  group.snapshot.groupData?.adminPubkeys.includes(pubkey) ?? false;

/** Whether this device is still in the group; one it was removed from stays, to be read */
export const isActive = (group: MarmotGroup): boolean => group.status === 'active';

/** How often an admin's app tries to take devices out: another change at the same time may undo it */
const REMOVE_TRIES = 5;

/** Several admins may do the same: the first one's change is enough */
const wait = () => new Promise((resolve) => setTimeout(resolve, Math.random() * 2_000));

type Invited = Parameters<MarmotClient['groups']['invite']>[1];

/** Takes these devices out of the group (an admin's client); Marmot updates its admins */
async function removeLeaves(
  client: MarmotClient,
  group: MarmotGroup,
  leaves: readonly number[]
): Promise<void> {
  await client.groups.commit(group.id, {
    extraProposals: leaves.map((removed) => ({
      proposalType: defaultProposalTypes.remove,
      remove: { removed },
    })) as NonNullable<Parameters<MarmotClient['groups']['commit']>[1]>['extraProposals'],
  });
}

/** Takes a person, with all their devices, out of a group (an admin's client) */
export async function removePerson(
  client: MarmotClient,
  group: MarmotGroup,
  pubkey: string
): Promise<boolean> {
  const devices = () => getPubkeyLeafNodeIndexes(group.state, pubkey);
  for (let tries = 0; tries < REMOVE_TRIES && devices().length > 0; tries++) {
    if (tries > 0) await wait();
    const isLast = tries === REMOVE_TRIES - 1;
    await removeLeaves(client, group, devices()).catch((error: unknown) => {
      if (isLast) throw error;
    });
  }
  return devices().length === 0;
}

/** Takes the account, with all its devices, out of a group */
export async function leaveGroup(
  client: MarmotClient,
  group: MarmotGroup,
  pubkey: string
): Promise<void> {
  if (isAdmin(group, pubkey)) {
    const own = group.state.privatePath.leafIndex;
    const siblings = getPubkeyLeafNodeIndexes(group.state, pubkey).filter((i) => i !== own);
    if (siblings.length > 0) await removeLeaves(client, group, siblings);
    // Admins can't leave: the others take over
    const admins = group.snapshot.groupData?.adminPubkeys.filter((a) => a !== pubkey) ?? [];
    const people = group.snapshot.members.filter((m) => m !== pubkey);
    const next = admins.length > 0 ? admins : [...new Set(people)];
    if (next.length > 0) {
      await client.groups.commit(group.id, {
        extraProposals: [Proposals.proposeUpdateMetadata({ adminPubkeys: next })],
      });
    }
  }
  await client.groups.leave(group.id);
}

export interface DeviceLinksOptions {
  context: TransportContext;
  storage: MarmotStorage;
  /** The client, in the tab that runs the groups */
  client: () => MarmotClient | undefined;
}

export function deviceLinks({ context, storage, client }: DeviceLinksOptions) {
  const { pubkey, signer, inbox } = context;
  const requests = storage<{ message: Join; at: number }>('device-requests');
  /** `new`: other devices have chats this one hasn't; a code: it asked for them */
  const own = storage<string>('device-link');

  const stopReading = inbox.read([DEVICE_KIND], async (rumor) => {
    const message = rumor.pubkey === pubkey ? parseDeviceMessage(rumor) : undefined;
    if (message?.type !== 'join') return;
    const code = deviceCode(message.keyPackage.id);
    if (code === (await own.getItem('state'))) return; // asked here
    await requests.setItem(code, { message, at: rumor.created_at });
    context.onChange();
  });

  const deviceMessage = (message: Join | Leave): Rumor =>
    draftToRumor({ content: JSON.stringify(message) }, pubkey, DEVICE_KIND);

  const tell = async (c: MarmotClient, group: MarmotGroup, message: Join | Leave) => {
    type Message = Parameters<typeof createApplicationMessageIntent>[0];
    const rumor = deviceMessage(message) as unknown as Message;
    await c.groups.send(group.id, createApplicationMessageIntent(rumor));
  };

  /** Adds the device where this account may, and asks an admin elsewhere */
  const addTo = async (c: MarmotClient, group: MarmotGroup, message: Join): Promise<void> => {
    if (!isAdmin(group, pubkey)) return tell(c, group, message);
    await c.groups.invite(group.id, message.keyPackage as unknown as Invited);
  };

  /**
   * Whether a request was answered: the device is in a group already (another device added it),
   * or it's this one (its own request came back, e.g. after it signed in again)
   */
  const isAnswered = async (keyPackage: SignedEvent): Promise<boolean> => {
    const c = client();
    if (!c) return false;
    const mine = (await c.keyPackages.list()).flatMap((p) => p.published ?? []);
    if (mine.some((event) => event.id === keyPackage.id)) return true;
    let key: string;
    try {
      key = bytesToHex(getKeyPackage(keyPackage as never).leafNode.signaturePublicKey);
    } catch {
      return false;
    }
    return c.groups.loaded.some((group) =>
      getPubkeyLeafNodeIndexes(group.state, pubkey).some((i) => leafKey(group, i) === key)
    );
  };

  /** Open requests; answered ones are removed */
  const openRequests = async () => {
    const all = await Promise.all((await requests.keys()).map((code) => requests.getItem(code)));
    const open: Array<{ message: Join; at: number }> = [];
    for (const request of all) {
      if (!request) continue;
      if (await isAnswered(request.message.keyPackage)) {
        await requests.removeItem(deviceCode(request.message.keyPackage.id));
      } else open.push(request);
    }
    return open;
  };

  const links: DeviceLinks = {
    state: async () => {
      const state = (await own.getItem('state')) ?? '';
      const open = await openRequests();
      const since = Math.floor(Date.now() / 1000) - REQUEST_AGE;
      return {
        isNew: state === 'new',
        ...(state.includes('-') ? { code: state } : {}),
        requests: open.flatMap((r): DeviceRequest[] =>
          r.at > since ? [{ code: deviceCode(r.message.keyPackage.id), at: r.at }] : []
        ),
      };
    },
    ask: async () => {
      const c = client();
      if (!c) return fail(OTHER_TAB);
      const packages = await c.keyPackages.list();
      const published = packages
        .filter((p) => !p.used && !p.nonCurrent && p.identifier === c.keyPackages.clientId)
        .flatMap((p) => p.published ?? []);
      const keyPackage = newestOf(published) as SignedEvent | undefined;
      if (!keyPackage) return fail('Your signer has to allow Marmot chats on this device first');
      const code = deviceCode(keyPackage.id);
      const groups = c.groups.loaded.filter(isActive).map((g) => g.idStr);
      const message: Join = { type: 'join', keyPackage, groups };
      await own.setItem('state', code);
      // Expires when it's no longer shown, so relays drop it and other devices skip it unread
      const rumor = deviceMessage(message);
      const expiry = expirationTags(REQUEST_AGE, rumor.created_at);
      const wrap = await giftWrap(rumor, pubkey, signer, expiry);
      if (!(await sendTo(wrap, await inbox.relaysOf(pubkey)))) return fail('No relay took it');
      context.onChange();
      return ok(code);
    },
    dismiss: async () => {
      await own.setItem('state', 'done');
      context.onChange();
    },
    answer: async (code, add) => {
      const c = client();
      const request = await requests.getItem(code);
      if (!c && add) return fail(OTHER_TAB);
      if (add && c && request) {
        const groups = c.groups.loaded.filter(
          (g) => isActive(g) && !request.message.groups?.includes(g.idStr)
        );
        const added: boolean[] = [];
        for (const group of groups) {
          const done = addTo(c, group, request.message);
          added.push(
            await done.then(
              () => true,
              () => false
            )
          );
        }
        if (groups.length > 0 && !added.includes(true)) return fail("The device couldn't be added");
      }
      await requests.removeItem(code);
      context.onChange();
      return ok(undefined);
    },
  };

  return {
    links,
    /** Whether other devices have chats this one lacks, when the account's chats first start here */
    start: async (others: () => Promise<boolean>): Promise<void> => {
      const c = client();
      if (!c || (await own.getItem('state'))) return;
      const isNew = c.groups.loaded.length === 0 && (await others());
      await own.setItem('state', isNew ? 'new' : 'done');
      if (isNew) context.onChange();
    },
    /** This device joined a group: what it asked for came */
    joined: async (): Promise<void> => {
      const state = await own.getItem('state');
      if (!state?.includes('-')) return;
      await own.setItem('state', 'done');
      context.onChange();
    },
    /** Takes a device's message out of a group's messages; admins do what it asks */
    take: (group: MarmotGroup, data: Uint8Array): boolean => {
      const rumor = deserializeApplicationData(data) as Rumor;
      if (rumor.kind !== DEVICE_KIND) return false;
      const message = parseDeviceMessage(rumor);
      const c = client();
      if (!message || !c || !isAdmin(group, pubkey)) return true;
      const act = async (): Promise<void> => {
        await wait();
        if (message.type === 'join') {
          await c.groups.invite(group.id, message.keyPackage as unknown as Invited);
          return;
        }
        // Another change at the same time may undo this one: until the device is out
        for (let tries = 0; tries < REMOVE_TRIES; tries++) {
          if (!c.groups.loaded.includes(group)) return; // signed out here too
          const leaves = getPubkeyLeafNodeIndexes(group.state, rumor.pubkey);
          const leaving = leaves.filter((index) => leafKey(group, index) === message.key);
          if (leaving.length === 0) return;
          await removeLeaves(c, group, leaving).catch(() => undefined);
          await wait();
        }
      };
      void act().catch(() => undefined);
      return true;
    },
    /** Takes this device out of its groups */
    remove: async (): Promise<void> => {
      const c = client();
      if (!c) return;
      for (const group of [...c.groups.loaded]) {
        const index = group.state.privatePath.leafIndex;
        const isLast = getPubkeyLeafNodeIndexes(group.state, pubkey).length < 2;
        const left = isLast
          ? leaveGroup(c, group, pubkey)
          : isAdmin(group, pubkey)
            ? tell(c, group, { type: 'leave', key: leafKey(group, index) })
            : c.groups.leave(group.id);
        // Offline, or no one can take it out: without its keys it can't read them anyway
        await left.catch(() => undefined);
        // Closes it too: nothing is written after the stores are cleared
        await c.groups.destroy(group.id).catch(() => undefined);
      }
    },
    stop: stopReading,
  };
}
