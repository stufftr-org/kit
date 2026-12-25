/**
 * @stufftr/signer - Several accounts on one device: their list, the active one, and a signer
 * for each. Which signers exist is up to backends: the page's signer (`pageBackend`: NIP-07, an
 * OAuth login) has one account at a time; NIP-46 bunkers (`@stufftr/signer/bunker`) answer for
 * each of theirs. The accounts are listed on the device only, nothing about them is published.
 */

import { isObject } from '@stufftr/core/helpers/json';
import { listOf, parseStored } from '@stufftr/core/helpers/storedJson';
import type { UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import type { SignedEvent } from './index';
import { knownPublicKey, onKnownPublicKeyChange } from './knownPubkey';
import { moveLegacyKeys } from './legacyStorage';

/** Signs and encrypts as one account */
export interface AccountSigner {
  getPublicKey: () => Promise<string>;
  signEvent: (event: Omit<UnsignedNostrEvent, 'pubkey'>) => Promise<SignedEvent>;
  nip44: {
    encrypt: (pubkey: string, plaintext: string) => Promise<string>;
    decrypt: (pubkey: string, ciphertext: string) => Promise<string>;
  };
}

export interface Account {
  pubkey: string;
  /** The backend that signs for it, e.g. `page` or `bunker` */
  via: string;
  /** What the backend needs to connect again */
  connection?: string;
}

export interface AccountBackend {
  id: string;
  signer: (account: Account) => AccountSigner;
  /** Whether it can sign for the account now; the user may have to switch in their signer */
  ready: (account: Account) => boolean;
  /**
   * The account was removed, or added again with another connection: close what it opened for
   * it; signers handed out for it before stop signing
   */
  forget?: (account: Account) => void;
}

/** Where the list is kept; `localStorage` fits */
export interface AccountStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export interface Accounts {
  list: () => readonly Account[];
  active: () => Account | undefined;
  /** Adds an account (or updates it), without making it the active one */
  add: (account: Account) => void;
  remove: (pubkey: string) => void;
  switchTo: (pubkey: string) => void;
  /** The account's signer; undefined for an account that isn't listed */
  signer: (pubkey: string) => AccountSigner | undefined;
  /** Whether it can sign now (`AccountBackend.ready`) */
  ready: (pubkey: string) => boolean;
  subscribe: (listener: () => void) => () => void;
}

const KEY = 'stufftr:accounts';

interface Kept {
  accounts: readonly Account[];
  active?: string;
}

const isAccount = (value: unknown): value is Account =>
  typeof (value as Account | null)?.pubkey === 'string' &&
  typeof (value as Account | null)?.via === 'string';

const asKept = (value: unknown): Kept | undefined =>
  isObject(value)
    ? {
        accounts: listOf(isAccount)(value.accounts) ?? [],
        ...(typeof value.active === 'string' && value.active ? { active: value.active } : {}),
      }
    : undefined;

export const parseAccounts = (json: string | null): Kept =>
  parseStored(json, asKept, { accounts: [] });

const memory = (): AccountStorage => {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
};

export function createAccounts(options: {
  backends: readonly AccountBackend[];
  storage?: AccountStorage;
}): Accounts {
  const storage = options.storage ?? memory();
  moveLegacyKeys();
  const listeners = new Set<() => void>();
  let kept = parseAccounts(storage.getItem(KEY));

  const change = (next: Kept): void => {
    if (JSON.stringify(next) === JSON.stringify(kept)) return;
    kept = next;
    storage.setItem(KEY, JSON.stringify(next));
    for (const listener of listeners) listener();
  };
  const find = (pubkey: string) => kept.accounts.find((a) => a.pubkey === pubkey);
  const backendOf = (account?: Account) => options.backends.find((b) => b.id === account?.via);

  return {
    list: () => kept.accounts,
    active: () => find(kept.active ?? '') ?? kept.accounts[0],
    add: (account) => {
      const known = find(account.pubkey);
      // A new connection (a bunker reconnected): the old one is closed, the new one used
      if (known && (known.via !== account.via || known.connection !== account.connection)) {
        backendOf(known)?.forget?.(known);
      }
      const accounts = known
        ? kept.accounts.map((a) => (a === known ? account : a))
        : [...kept.accounts, account];
      change({ ...kept, accounts });
    },
    remove: (pubkey) => {
      const known = find(pubkey);
      if (known) backendOf(known)?.forget?.(known);
      change({ ...kept, accounts: kept.accounts.filter((a) => a.pubkey !== pubkey) });
    },
    switchTo: (pubkey) => {
      if (find(pubkey)) change({ ...kept, active: pubkey });
    },
    signer: (pubkey) => {
      const account = find(pubkey);
      return account && backendOf(account)?.signer(account);
    },
    ready: (pubkey) => {
      const account = find(pubkey);
      return !!account && !!backendOf(account)?.ready(account);
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

const SWITCH = 'Switch to this account in your signer, then try again';

/** nostr-shard-signer's widget */
interface AuthSource {
  onAuthChange: (listener: (state: { pubkey?: string | null }) => void) => () => void;
  getAuthState?: () => { loggedIn: boolean };
}

const authSource = () => (globalThis as { NostrBridge?: AuthSource }).NostrBridge;

/** The page's signer (`window.nostr`). It answers for an account while that one is signed in. */
export function pageBackend(page: AccountSigner): AccountBackend {
  const ready = (account: Account) => knownPublicKey() === account.pubkey;
  return {
    id: 'page',
    ready,
    signer: (account) => {
      const as = async <T>(run: () => Promise<T>): Promise<T> => {
        // Asking it while signed out would open its sign-in
        if (authSource()?.getAuthState?.().loggedIn === false) throw new Error(SWITCH);
        if ((await page.getPublicKey()) !== account.pubkey) throw new Error(SWITCH);
        return run();
      };
      return {
        getPublicKey: async () => account.pubkey,
        signEvent: (event) => as(() => page.signEvent(event)),
        nip44: {
          encrypt: (pubkey, text) => as(() => page.nip44.encrypt(pubkey, text)),
          decrypt: (pubkey, text) => as(() => page.nip44.decrypt(pubkey, text)),
        },
      };
    },
  };
}

/**
 * Lists whoever signs in with the page's signer and makes them active, so switching there (an
 * extension's account, an OAuth identity) switches the app. Signing out there removes the page
 * signer's accounts: what they read isn't for who comes next. Returns the function that stops.
 */
export function followPageSigner(accounts: Accounts): () => void {
  const follow = (pubkey: string | undefined): void => {
    if (!pubkey) {
      for (const account of accounts.list()) {
        if (account.via === 'page') accounts.remove(account.pubkey);
      }
      return;
    }
    if (!accounts.list().some((a) => a.pubkey === pubkey)) accounts.add({ pubkey, via: 'page' });
    accounts.switchTo(pubkey);
  };
  const known = knownPublicKey();
  if (known) follow(known); // else no one, or not known yet
  const stop = onKnownPublicKeyChange(follow);
  // nostr-shard-signer also says so when a session from before is over
  const stopBridge = authSource()?.onAuthChange((state) => follow(state.pubkey ?? undefined));
  return () => {
    stop();
    stopBridge?.();
  };
}
