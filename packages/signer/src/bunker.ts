/**
 * @stufftr/signer/bunker - NIP-46 bunkers (Amber, nsec.app, …) as accounts: each has a
 * connection of its own, so it signs and reads messages also while another account is active
 */

import { BunkerSigner, parseBunkerInput } from 'nostr-tools/nip46';
import { generateSecretKey } from 'nostr-tools/pure';
import type { Account, AccountBackend, AccountSigner } from './accounts';
import type { SignedEvent } from './index';

interface Connection {
  /** This app's key for talking to the bunker (hex); not the user's */
  client: string;
  pubkey: string;
  relays: string[];
  secret: string | null;
}

const toHex = (bytes: Uint8Array): string =>
  [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
const fromHex = (hex: string): Uint8Array =>
  Uint8Array.from(hex.match(/../g) ?? [], (byte) => Number.parseInt(byte, 16));

/** Whether the bunker's approval page may be opened: `https:` only, never `javascript:` (#777) */
export const isApprovalUrl = (url: string): boolean => {
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
};

const bunkerOf = (connection: Connection, onAuth?: (url: string) => void): BunkerSigner => {
  const { client, ...pointer } = connection;
  const onauth = onAuth && ((url: string) => (isApprovalUrl(url) ? onAuth(url) : undefined));
  return BunkerSigner.fromBunker(fromHex(client), pointer, onauth ? { onauth } : {});
};

/** Connects a bunker (`bunker://…` or its NIP-05 name); the account to add (`Accounts.add`) */
export async function connectBunker(
  input: string,
  onAuth?: (url: string) => void
): Promise<Account> {
  const pointer = await parseBunkerInput(input.trim());
  if (!pointer) throw new Error('This is not a bunker address');
  const connection: Connection = { ...pointer, client: toHex(generateSecretKey()) };
  const bunker = bunkerOf(connection, onAuth);
  try {
    await bunker.connect();
    const pubkey = await bunker.getPublicKey();
    return { pubkey, via: 'bunker', connection: JSON.stringify(connection) };
  } finally {
    await bunker.close();
  }
}

/**
 * `onAuth` opens the page where the bunker asks the user to approve (`https:` URLs only). One
 * connection per account's connection: a reconnect (`Accounts.add` with a new one) is used at
 * once, and a removed account's is closed (`forget`)
 */
export function bunkerBackend(onAuth?: (url: string) => void): AccountBackend {
  const open = new Map<string, BunkerSigner>();
  // How often each connection was forgotten: a signer handed out before stops signing
  const forgotten = new Map<string, number>();
  const bunker = (connection: string, since: number): BunkerSigner => {
    if ((forgotten.get(connection) ?? 0) !== since) throw new Error('This account was removed');
    const known = open.get(connection);
    if (known) return known;
    const started = bunkerOf(JSON.parse(connection) as Connection, onAuth);
    open.set(connection, started);
    return started;
  };
  return {
    id: 'bunker',
    ready: (account) => !!account.connection,
    signer: (account): AccountSigner => {
      const connection = account.connection ?? '{}';
      const since = forgotten.get(connection) ?? 0;
      const at = () => bunker(connection, since);
      return {
        getPublicKey: async () => account.pubkey,
        signEvent: async (event) => (await at().signEvent(event)) as unknown as SignedEvent,
        nip44: {
          encrypt: (pubkey, text) => at().nip44Encrypt(pubkey, text),
          decrypt: (pubkey, text) => at().nip44Decrypt(pubkey, text),
        },
      };
    },
    forget: ({ connection = '{}' }) => {
      forgotten.set(connection, (forgotten.get(connection) ?? 0) + 1);
      const known = open.get(connection);
      open.delete(connection);
      void known?.close().catch(() => undefined);
    },
  };
}
