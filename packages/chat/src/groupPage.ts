/**
 * A group's page (#868): the address of a page (a manifest) in the group's shared storage. The
 * menu then shows the group once, as the page with its chat in it. Only the group names its page:
 * a page can't claim a group.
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
import type { KeptPage } from './settings';
import { historyKey, isProof } from './sharedHistory';
import type { Conversation } from './types';

const PAGE = 'page';

interface PageValue {
  /** The space's lasting id: an entry of one group doesn't count in another */
  space: string;
  proof: SignedEvent;
  /** The page's address; null: the group has none anymore */
  page: string | null;
  /** When it was set (ms) */
  at: number;
}

/** Whether it is a manifest's address: `30078:…` or `naddr1…` */
export const isPageAddress = (address: unknown): address is string =>
  typeof address === 'string' && parseAddress(address)?.kind === NIP78_KIND;

/** What an entry says about the group's page, if its author wrote it for this group */
export function pageOf(
  { name, pubkey, value }: Pick<HistoryEntry, 'name' | 'pubkey' | 'value'>,
  space: string
): KeptPage | undefined {
  const { proof, page, at, space: of } = (value ?? {}) as Partial<PageValue>;
  if (name !== PAGE || of !== space || typeof at !== 'number') return undefined;
  if (!isProof(proof, pubkey) || !(page === null || isPageAddress(page))) return undefined;
  return { page, by: proof.pubkey, at };
}

/** Who may set the group's page: its admins; in a group without admins every member */
export const maySetPage = (
  { admins = [], members, closed }: Conversation,
  pubkey: string
): boolean => !closed && (admins.length > 0 ? admins : members).includes(pubkey);

const isSame = (a: KeptPage, b: KeptPage | undefined): boolean =>
  a.page === b?.page && a.by === b.by && a.at === b.at;

/**
 * The entry that counts. `known`: the one that counted here before; it stays when who set it is no
 * admin anymore, until an admin sets another
 */
export const countingPage = (
  pages: readonly KeptPage[],
  conversation: Conversation,
  known: KeptPage | undefined
): KeptPage | undefined =>
  [...(known ? [known] : []), ...pages]
    .filter((page) => isSame(page, known) || maySetPage(conversation, page.by))
    .reduce<KeptPage | undefined>(
      (top, page) => (top && top.at >= page.at ? top : page),
      undefined
    );

export interface GroupPages {
  /** The address of a group's page, as far as this device knows it */
  page: (conversation: string) => string | undefined;
  /** Sets the group's page; without an address the group has none anymore */
  set: (conversation: string, page: string | undefined) => Promise<Result<void>>;
  stop: () => void;
}

export interface GroupPagesOptions {
  open: OpenRows;
  /** Settings on this device, for its key */
  settings: SettingsStore;
  onChange: () => void;
}

interface Followed {
  keys: GroupKeys;
  log?: HistoryLog;
  page?: string;
}

/** Follows the pages of the user's groups; a group's storage opens once the device has its keys */
export function groupPages(chat: Chat, options: GroupPagesOptions): GroupPages {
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
    const { groupPage: known } = await chat.settings(id);
    if (of.keys.ring().length === 0) {
      // Another device of the user knows the page: this one asks for the keys
      if (isNew && known?.page) await of.keys.request();
      return;
    }
    const entries = await logOf(id, of).entries();
    const pages = entries.flatMap((entry) => pageOf(entry, of.keys.spaceId()) ?? []);
    const counts = countingPage(pages, conversation, known);
    if (counts && !isSame(counts, known)) await chat.configure(id, { groupPage: counts });
    const page = counts?.page ?? undefined;
    if (page) await of.keys.handOut();
    if (page === of.page || stopped) return;
    of.page = page;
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
      else if (followed.get(id)?.page) {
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
    page: (id) => followed.get(id)?.page,
    set: async (id, page) => {
      const conversation = chat.conversation(id);
      if (!conversation || !hasPrivateSpace(chat, conversation)) return fail('Not a private group');
      if (!maySetPage(conversation, chat.pubkey))
        return fail("Only the group's admins can change this");
      if (page !== undefined && !isPageAddress(page)) return fail("This isn't a page's address");
      const of = follow(id);
      const started = await startKeysOf(of.keys);
      if (!started.success) return started;
      const { secretKey, proof } = await historyKey(chat, options.settings);
      const { groupPage: known } = await chat.settings(id);
      const value: PageValue = {
        space: of.keys.spaceId(),
        proof,
        page: page ?? null,
        // Later than the one it replaces, also when that member's clock is ahead
        at: Math.max(Date.now(), (known?.at ?? 0) + 1),
      };
      const put = await logOf(id, of).put(PAGE, value, secretKey);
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
