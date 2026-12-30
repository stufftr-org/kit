/**
 * Marmot: private chats and groups with MLS encryption over Nostr relays (marmot-ts). Members are
 * Nostr accounts; each of their devices has keys of its own, made here and kept on the device.
 * Experimental: marmot-ts is alpha software, and a new version may not read older groups.
 *
 * Inspired by Nostrautica's browser client (MIT, https://github.com/jooray/nostrautica).
 */

import {
  createApplicationMessageIntent,
  deserializeApplicationData,
  encryptedMediaBlossomDefault,
  MarmotClient,
  type MarmotClientOptions,
  type MarmotGroup,
  Proposals,
} from '@internet-privacy/marmot-ts';
import { mlsExporter } from '@internet-privacy/marmot-ts/mls';
import type {
  ChatTransport,
  Conversation,
  Rumor,
  TransportContext,
  TransportSession,
} from '@stufftr/chat';
import { bytesToHex } from '@stufftr/core/helpers/hex';
import { asError, fail, ok, type Result } from '@stufftr/core/helpers/result';
import { DEFAULT_RELAYS, type SignedEvent } from '@stufftr/signer';
import { clearDatabase } from './database';
import { deviceLinks, isActive, isAdmin, leaveGroup, OTHER_TAB, removePerson } from './deviceLinks';
import { allowSeveralDevices } from './devices';
import { groupFiles } from './files';
import { fetchKeyPackages, withOldKeyPackages } from './keyPackages';
import { isUnreachable, marmotNetwork } from './network';
import type { TabRun, TabTurn } from './oneTab';
import { packDevice, unpackDevice } from './pack';
import { type KeyValueStore, type MarmotStorage, memoryStorage } from './storage';
import { pending, tabState } from './tabState';
import { takeTurns } from './turns';
import { moveV09Groups, V09_STORES } from './v09';

const MARMOT_TEXT_KIND = 9;
const WELCOME_KIND = 444;
const DELETION_KIND = 5;

/** Where encrypted files are looked for when a message's own link fails */
const DEFAULT_MEDIA_SERVERS = ['https://blossom.primal.net'];

/** Why a group's messages can't be sent or read (#780) */
const NO_PUBLIC_RELAY =
  "This chat can't connect: its relays are on a private network or aren't secure (wss://)";

/** How often invitations another tab received are looked for (ms) */
const PENDING_CHECK_MS = 30_000;

/** Everything beside the database but the device's slot (`device`), which its next keys replace these in */
const GROUP_STORES = [...V09_STORES, 'invitations', 'files'];
const STORES = [...GROUP_STORES, 'device-requests', 'device-link'];

export interface MarmotOptions {
  /** Where groups and keys are kept (`indexedDbMarmotStorage`; default: in memory, for tests) */
  storage?: (pubkey: string) => MarmotStorage;
  /**
   * Relays of new groups and of the user's key packages. A group's other relays are only used
   * when they are public `wss://` ones; these always are, also `ws://` or on a private network
   */
  relays?: readonly string[];
  /**
   * Lets one tab at a time run the groups (`oneTab`): two tabs changing the same group break it.
   * The other tabs show what is kept on the device, and can take over.
   */
  exclusive?: (name: string, run: TabRun) => TabTurn;
  /** Let others add the user to Marmot chats (publishes a key package); default true */
  reachable?: boolean;
  /** Media servers members may keep encrypted files on */
  mediaServers?: readonly string[];
}

type Group = MarmotGroup;
type Client = MarmotClient;

const unique = (values: readonly string[]): string[] => [...new Set(values)];

const conversationOf = (group: Group): Conversation => {
  const { members, groupData } = group.snapshot;
  return {
    id: `marmot:${group.idStr}`,
    transport: 'marmot',
    target: group.idStr,
    members: unique(members),
    admins: groupData ? [...groupData.adminPubkeys] : [],
    relays: group.relays ?? [],
    closed: isActive(group) ? undefined : 'removed',
    ...(groupData?.name ? { title: groupData.name } : {}),
    ...(groupData?.description ? { about: groupData.description } : {}),
    // The group's timer (MIP message retention), for every member's app
    ...(groupData?.messageRetention ? { disappearAfter: Number(groupData.messageRetention) } : {}),
  };
};

/** marmot-ts keeps messages too: those their author deleted go there as well (NIP-09) */
async function removeDeleted(group: Group, rumor: Rumor): Promise<void> {
  if (rumor.kind !== DELETION_KIND) return;
  for (const [name, id] of rumor.tags) {
    if (name !== 'e' || !id) continue;
    const message = await group.store.getEvent(id);
    if (message?.pubkey === rumor.pubkey) await group.store.remove(id);
  }
}

/** The slot this device's key packages replace each other in */
async function deviceSlot(store: KeyValueStore<string>): Promise<string> {
  const kept = await store.getItem('slot');
  return kept ?? store.setItem('slot', bytesToHex(crypto.getRandomValues(new Uint8Array(32))));
}

async function createClient(
  context: TransportContext,
  storage: MarmotStorage,
  relays: readonly string[]
): Promise<Client> {
  await moveV09Groups(storage, relays);
  return new MarmotClient({
    signer: context.signer as unknown as MarmotClientOptions['signer'],
    network: marmotNetwork(context.inbox, relays),
    database: storage.database,
    clientId: await deviceSlot(storage('device')),
  });
}

export function marmotTransport(options: MarmotOptions = {}): ChatTransport {
  allowSeveralDevices();
  const relays = options.relays ?? DEFAULT_RELAYS;
  const mediaServers = options.mediaServers ?? DEFAULT_MEDIA_SERVERS;

  const connect = async (context: TransportContext): Promise<TransportSession> => {
    const storage = (options.storage ?? (() => memoryStorage()))(context.pubkey);
    const invitations = storage<Rumor>('invitations');
    const stops: Array<() => void> = [];
    /** Of what runs while this tab has the groups */
    const runStops: Array<() => void> = [];
    let isOver = false;
    const attached = new WeakSet<Group>();
    let client: Client | undefined;
    const { tab, show, settled, hadOther } = tabState(context.onChange);
    const devices = deviceLinks({ context, storage, client: () => client });
    stops.push(devices.stop);

    const attach = (group: Group): void => {
      const show = () => context.onConversation(conversationOf(group));
      if (attached.has(group)) {
        show(); // added again after a removal
        return;
      }
      attached.add(group);
      takeTurns(group);
      group.on('applicationMessage', (data) => {
        if (devices.take(group, data)) return;
        const conversation = conversationOf(group).id;
        const rumor = deserializeApplicationData(data) as Rumor;
        void removeDeleted(group, rumor).catch(() => undefined);
        context.onMessage({ ...rumor, conversation, state: 'sent' });
      });
      group.on('stateChanged', show);
      group.on('removed', show);
      show();
    };

    const joinInvitations = async (): Promise<void> => {
      if (!client) return;
      for (const id of await invitations.keys()) {
        const welcomeRumor = await invitations.getItem(id);
        if (!welcomeRumor) continue;
        type Welcome = Parameters<Client['joinGroupFromWelcome']>[0]['welcomeRumor'];
        await client
          .joinGroupFromWelcome({ welcomeRumor: welcomeRumor as unknown as Welcome })
          .then(({ group }) => {
            attach(group);
            return devices.joined();
          })
          // Made for another device, or for keys this one no longer has
          .catch(() => undefined);
        await invitations.removeItem(id);
      }
    };

    /** Every device of these people and the user's other ones; fails when someone has none */
    const devicesOf = async (c: Client, members: readonly string[]): Promise<SignedEvent[]> => {
      const packages = await fetchKeyPackages(unique([...members, context.pubkey]), relays);
      if (members.some((m) => m !== context.pubkey && !packages.has(m))) {
        throw new Error("Some of these people can't use this chat yet");
      }
      const isThisDevice = (event: SignedEvent) =>
        event.tags.some((t) => t[0] === 'd' && t[1] === c.keyPackages.clientId);
      return [...packages.values()].flat().filter((event) => !isThisDevice(event));
    };

    const run = async (): Promise<void> => {
      const started = await createClient(context, storage, relays);
      if (hadOther()) await context.reread();
      if (isOver) return;
      client = started;
      for (const group of await started.groups.loadAll()) attach(group);
      started.groups.connectAll({ fallbackRelays: [...relays] });
      const timer = setInterval(() => void joinInvitations(), PENDING_CHECK_MS);
      runStops.push(
        () => started.groups.disconnectAll(),
        () => clearInterval(timer)
      );
      await joinInvitations();
      context.onChange(); // what waited for the groups
      if (options.reachable !== false) {
        // The user may say no: then others can't add them yet
        void Promise.resolve(context.ready)
          .then(() => (client === started ? undefined : Promise.reject(new Error(OTHER_TAB))))
          .then(() => started.keyPackages.ensurePublished({ relays: [...relays] }))
          .then(() => context.inbox.announce()) // where invitations (and NIP-17 messages) go
          .then(() => devices.start(async () => (await devicesOf(started, [])).length > 0))
          .catch(() => undefined);
      }
    };

    stops.push(
      context.inbox.read([WELCOME_KIND], async (rumor) => {
        await invitations.setItem(rumor.id, rumor);
        await joinInvitations();
      })
    );
    const inUse = pending();
    /** Lets go of the groups, after what is being sent: nothing is written to them afterwards */
    const halt = async (): Promise<void> => {
      const c = client;
      client = undefined;
      await inUse.done();
      for (const stop of runStops.splice(0)) stop();
      for (const group of [...(c?.groups.loaded ?? [])]) {
        await c?.groups.unload(group.id).catch(() => undefined);
      }
      c?.dispose();
    };
    let turn: TabTurn | undefined;
    if (options.exclusive) {
      turn = options.exclusive(`stufftr-marmot:${context.pubkey}`, {
        start: run,
        stop: halt,
        show,
      });
    } else {
      await run();
      show({ state: 'here' });
    }

    /** Stops for good */
    const end = async (): Promise<void> => {
      isOver = true;
      for (const stop of stops.splice(0)) stop();
      await halt();
      turn?.end();
    };

    /** The groups, once they started here; throws why not */
    const running = async (): Promise<Client> => {
      if (!client) await settled();
      if (client) return client;
      const now = tab.state();
      throw new Error(now.state === 'failed' ? now.reason : OTHER_TAB);
    };
    const withClient = <T>(use: (c: Client) => Promise<Result<T>>): Promise<Result<T>> =>
      inUse.add(running().then(use)).catch((error: unknown) => fail(asError(error)));
    const groupOf = (c: Client, conversation: Conversation): Promise<Group> =>
      c.groups.get(conversation.target);
    /** A device that can't be added (its keys are too old) doesn't keep the others out */
    const addDevices = async (c: Client, group: string, devices: readonly SignedEvent[]) => {
      type KeyPackage = Parameters<Client['groups']['invite']>[1];
      const added: boolean[] = [];
      for (const device of devices) {
        const invited = c.groups.invite(group, device as unknown as KeyPackage);
        added.push(
          await invited.then(
            () => true,
            () => false
          )
        );
      }
      return added.includes(true);
    };

    const files = groupFiles(async (conversation) => {
      return groupOf(await running(), conversation);
    }, storage('files'));

    return {
      create: ({ members = [], title = '', about }) =>
        withClient(async (c) => {
          // A new group takes one device of each person; the rest are added before anyone writes
          const devices = await devicesOf(c, members);
          const isFirst = (event: SignedEvent, i: number) =>
            event.pubkey !== context.pubkey &&
            devices.findIndex((e) => e.pubkey === event.pubkey) === i;
          const invitees = devices.filter(isFirst);
          const group = await c.groups.create(title, {
            relays: [...relays],
            ...(about ? { description: about } : {}),
            // Admins add their own later devices: in a chat of two, both do
            ...(members.length === 1 ? { adminPubkeys: [...members] } : {}),
            encryptedMedia: encryptedMediaBlossomDefault([...mediaServers]),
            invitees: invitees as unknown as NonNullable<
              Parameters<Client['groups']['create']>[1]
            >['invitees'],
          });
          attach(group);
          await c.groups.connect(group.id);
          await addDevices(
            c,
            group.idStr,
            devices.filter((event, i) => !isFirst(event, i))
          );
          return ok(conversationOf(group));
        }),
      open: (target) =>
        withClient(async (c) =>
          (await c.groups.has(target))
            ? ok(conversationOf(await c.groups.get(target)))
            : fail('You are not in this chat')
        ),
      send: (conversation, rumor) =>
        withClient(async (c) => {
          const group = await groupOf(c, conversation);
          if (isUnreachable(group.relays, relays)) return fail(NO_PUBLIC_RELAY);
          type Message = Parameters<typeof createApplicationMessageIntent>[0];
          const expectedParent = files.parentOf(rumor);
          const intent = createApplicationMessageIntent(
            rumor as unknown as Message,
            expectedParent ? { expectedParent } : undefined
          );
          const results = await c.groups.send(conversation.target, intent);
          const taken = results.some((r) => Object.values(r.response).some((answer) => answer.ok));
          if (taken) await removeDeleted(group, rumor);
          return taken ? ok(undefined) : fail('No relay took the message');
        }),
      invite: (conversation, pubkey) =>
        withClient(async (c) => {
          const devices = (await devicesOf(c, [pubkey])).filter((e) => e.pubkey === pubkey);
          return (await addDevices(c, conversation.target, devices))
            ? ok(undefined)
            : fail("None of this person's devices could be added");
        }),
      remove: (conversation, pubkey) =>
        withClient(async (c) => {
          const group = await groupOf(c, conversation);
          if (!isAdmin(group, context.pubkey) || isAdmin(group, pubkey))
            return fail("Only the chat's admins can remove people, and not each other");
          return (await removePerson(c, group, pubkey))
            ? ok(undefined)
            : fail('Something else in the chat changed at the same time. Try again.');
        }),
      deleteClosed: async (conversation) => {
        const c = await running();
        if (await c.groups.has(conversation.target)) await c.groups.destroy(conversation.target);
      },
      canBeAdded: async () => {
        if (client && options.reachable !== false) {
          await client.keyPackages.ensurePublished({ relays: [...relays] });
          await context.inbox.announce();
          return true;
        }
        return (await fetchKeyPackages([context.pubkey], relays)).has(context.pubkey);
      },
      leave: (conversation) =>
        withClient(async (c) => {
          await leaveGroup(c, await groupOf(c, conversation), context.pubkey);
          return ok(undefined);
        }),
      setDisappearing: (conversation, seconds) =>
        withClient(async (c) => {
          const group = await groupOf(c, conversation);
          if (!isAdmin(group, context.pubkey))
            return fail("Only the chat's admins can change this");
          await c.groups.commit(group.id, {
            extraProposals: [Proposals.proposeUpdateMetadata({ messageRetention: seconds })],
          });
          return ok(undefined);
        }),
      reaches: async (pubkeys) => {
        const packages = await fetchKeyPackages(
          pubkeys.filter((p) => p !== context.pubkey),
          relays
        );
        return pubkeys.filter((p) => p === context.pubkey || packages.has(p));
      },
      outdated: (pubkeys) => withOldKeyPackages(pubkeys, relays),
      devices: devices.links,
      ...(turn ? { tab: { ...tab, takeOver: turn.takeOver } } : {}),
      forget: async (stay) => {
        if (!stay) await devices.remove();
        await end();
        for (const name of STORES) await storage(name).clear();
        await clearDatabase(storage.database);
      },
      pack: async () => {
        if (!client) return undefined; // another tab runs the groups
        await end();
        return packDevice(storage, GROUP_STORES);
      },
      unpack: (device) =>
        withClient(async (c) => {
          await unpackDevice(storage, GROUP_STORES, device);
          await moveV09Groups(storage, relays); // from a device that still had 0.9
          for (const group of await c.groups.loadAll()) attach(group);
          await devices.links.dismiss();
          return ok(undefined);
        }),
      files,
      exportSecret: (conversation, label) =>
        withClient(async (c) => {
          const { state, ciphersuite } = await groupOf(c, conversation);
          const secret = state.keySchedule.exporterSecret;
          return ok(await mlsExporter(secret, label, new Uint8Array(), 32, ciphersuite));
        }),
      stop: () => void end(),
    };
  };

  return {
    id: 'marmot',
    level: 'high',
    readOnce: true,
    capabilities: {
      create: ['dm', 'group'],
      invite: true,
      remove: true,
      files: true,
      reactions: true,
      disappearing: 'chat',
    },
    textKind: MARMOT_TEXT_KIND,
    tagsFor: () => [],
    connect,
  };
}
