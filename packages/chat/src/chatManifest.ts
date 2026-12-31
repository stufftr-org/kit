/**
 * A group's manifest (#868): its address, in the group's shared storage. The menu then shows the
 * group once, as that manifest with its chat in it. Only the group names its manifest: a manifest
 * can't claim a group.
 *
 * Every member can write to the storage, so an entry counts only from an admin; where a group has
 * none (NIP-17), from any member. The newest one wins.
 */

import { fail, ok, type Result } from '@stufftr/core/helpers/result';
import { parseAddress } from '@stufftr/core/nostr/address';
import type { SettingsStore } from '@stufftr/local';
import { NIP78_KIND } from '@stufftr/manifest/nip78';
import type { SignedEvent } from '@stufftr/signer';
import type { Chat } from './chat';
import { type GroupKeys, groupKeys, startKeysOf } from './groupKeys';
import { type HistoryEntry, type HistoryLog, historyLog, type OpenRows } from './historyLog';
import { hasPrivateSpace } from './security';
import type { KeptManifest } from './settings';
import { historyKey, isProof } from './sharedHistory';
import type { Conversation } from './types';

const ENTRY = 'manifest';

interface ManifestValue {
  /** The space's lasting id: an entry of one group doesn't count in another */
  space: string;
  proof: SignedEvent;
  /** The manifest's address; null: the group has none anymore */
  manifest: string | null;
  /** When it was set (ms) */
  at: number;
}

/** Whether it is a manifest's address: `30078:…` or `naddr1…` */
export const isManifestAddress = (address: unknown): address is string =>
  typeof address === 'string' && parseAddress(address)?.kind === NIP78_KIND;

/** What an entry says about the group's manifest, if its author wrote it for this group */
export function manifestOf(
  { name, pubkey, value }: Pick<HistoryEntry, 'name' | 'pubkey' | 'value'>,
  space: string
): KeptManifest | undefined {
  const { proof, manifest, at, space: of } = (value ?? {}) as Partial<ManifestValue>;
  if (name !== ENTRY || of !== space || typeof at !== 'number') return undefined;
  if (!isProof(proof, pubkey) || !(manifest === null || isManifestAddress(manifest)))
    return undefined;
  return { manifest, by: proof.pubkey, at };
}

/** Who may set the group's manifest: its admins; in a group without admins every member */
export const maySetManifest = (
  { admins = [], members, closed }: Conversation,
  pubkey: string
): boolean => !closed && (admins.length > 0 ? admins : members).includes(pubkey);

const isSame = (a: KeptManifest, b: KeptManifest | undefined): boolean =>
  a.manifest === b?.manifest && a.by === b.by && a.at === b.at;

/**
 * The entry that counts. `known`: the one that counted here before; it stays when who set it is no
 * admin anymore, until an admin sets another
 */
export const countingManifest = (
  manifests: readonly KeptManifest[],
  conversation: Conversation,
  known: KeptManifest | undefined
): KeptManifest | undefined =>
  [...(known ? [known] : []), ...manifests]
    .filter((manifest) => isSame(manifest, known) || maySetManifest(conversation, manifest.by))
    .reduce<KeptManifest | undefined>(
      (top, manifest) => (top && top.at >= manifest.at ? top : manifest),
      undefined
    );

export interface ChatManifests {
  /** The address of a group's manifest, as far as this device knows it */
  manifest: (conversation: string) => string | undefined;
  /** Sets the group's manifest; without an address the group has none anymore */
  set: (conversation: string, manifest: string | undefined) => Promise<Result<void>>;
  stop: () => void;
}

export interface ChatManifestsOptions {
  open: OpenRows;
  /** Settings on this device, for its key */
  settings: SettingsStore;
  onChange: () => void;
}

interface Followed {
  keys: GroupKeys;
  log?: HistoryLog;
  manifest?: string;
}

/** Follows the manifests of the user's groups; a group's storage opens once the device has its keys */
export function chatManifests(chat: Chat, options: ChatManifestsOptions): ChatManifests {
  const followed = new Map<string, Followed>();
  /** Groups to look at again */
  const waiting = new Set<string>();
  let stopped = false;

  const unfollow = (id: string): void => {
    const of = followed.get(id);
    of?.log?.stop();
    of?.keys.stop();
    followed.delete(id);
  };

  const follow = (id: string): Followed => {
    const existing = followed.get(id);
    if (existing) return existing;
    const of: Followed = { keys: groupKeys(chat, id) };
    followed.set(id, of);
    of.keys.subscribe(() => update(id));
    return of;
  };

  const logOf = (id: string, of: Followed): HistoryLog => {
    if (!of.log) {
      of.log = historyLog(of.keys, options.open);
      of.log.onChange(() => update(id));
    }
    return of.log;
  };

  const look = async (conversation: Conversation): Promise<void> => {
    const { id } = conversation;
    const isNew = !followed.has(id);
    const of = follow(id);
    const { chatManifest: known } = await chat.settings(id);
    if (of.keys.ring().length === 0) {
      // Another device of the user knows the manifest: this one asks for the keys
      if (isNew && known?.manifest) await of.keys.request();
      return;
    }
    const entries = await logOf(id, of).entries();
    const manifests = entries.flatMap((entry) => manifestOf(entry, of.keys.spaceId()) ?? []);
    const counts = countingManifest(manifests, conversation, known);
    if (counts && !isSame(counts, known)) await chat.configure(id, { chatManifest: counts });
    const manifest = counts?.manifest ?? undefined;
    if (manifest) await of.keys.handOut();
    if (manifest === of.manifest || stopped) return;
    of.manifest = manifest;
    options.onChange();
  };

  const run = async (): Promise<void> => {
    const ids = [...waiting];
    waiting.clear();
    for (const id of ids) {
      const conversation = chat.conversation(id);
      const isMeant =
        conversation && !conversation.closed && hasPrivateSpace(chat, conversation) && !stopped;
      // Offline: tried again with the group's next change
      if (isMeant) await look(conversation).catch(() => undefined);
      else if (followed.get(id)?.manifest) {
        unfollow(id);
        options.onChange();
      } else unfollow(id);
    }
  };

  // One after another; changes meanwhile are one more run
  let working: Promise<void> = Promise.resolve();
  function update(...ids: string[]): void {
    if (stopped) return;
    const isWaiting = waiting.size > 0;
    for (const id of ids) waiting.add(id);
    if (!isWaiting && waiting.size > 0) working = working.then(run);
  }
  const updateAll = async (): Promise<void> => {
    const list = await chat.list();
    update(...followed.keys(), ...list.map(({ conversation }) => conversation.id));
  };
  const unsubscribe = chat.subscribe(({ conversation }) => {
    if (conversation) update(conversation);
    else void updateAll();
  });
  void updateAll();

  return {
    manifest: (id) => followed.get(id)?.manifest,
    set: async (id, manifest) => {
      const conversation = chat.conversation(id);
      if (!conversation || !hasPrivateSpace(chat, conversation)) return fail('Not a private group');
      if (!maySetManifest(conversation, chat.pubkey))
        return fail("Only the group's admins can change this");
      if (manifest !== undefined && !isManifestAddress(manifest))
        return fail("This isn't a manifest's address");
      const of = follow(id);
      const started = await startKeysOf(of.keys);
      if (!started.success) return started;
      const { secretKey, proof } = await historyKey(chat, options.settings);
      const { chatManifest: known } = await chat.settings(id);
      const value: ManifestValue = {
        space: of.keys.spaceId(),
        proof,
        manifest: manifest ?? null,
        // Later than the one it replaces, also when that member's clock is ahead
        at: Math.max(Date.now(), (known?.at ?? 0) + 1),
      };
      const put = await logOf(id, of).put(ENTRY, value, secretKey);
      if (!put.success) return put;
      update(id);
      await working;
      return ok(undefined);
    },
    stop: () => {
      stopped = true;
      unsubscribe();
      for (const id of [...followed.keys()]) unfollow(id);
    },
  };
}
