/**
 * A backup file of what an account keeps on this device (#499, #852), to load back later or in
 * another browser. Packages add what they keep (`registerBackupPart`). The file is encrypted with
 * a key of its own, and that key to the user (NIP-44) from a one-time key, as a gift wrap is: it
 * can be saved without the signer, e.g. after signing out, and only the account's signer opens it.
 * Anyone who knows the account could make such a file, so users load only their own.
 *
 * The file is one line of JSON (`BackupHeader`), then the encrypted JSON of the parts by id.
 */

import { isObject } from '@stufftr/core/helpers/json';
import { createRegistry } from '@stufftr/core/helpers/registry';
import { asError, fail, ok, type Result } from '@stufftr/core/helpers/result';
import { parseStored } from '@stufftr/core/helpers/storedJson';
import { decryptFile, encryptFile, type FileSecret } from '@stufftr/core/nostr/encryptedFile';
import type { AccountSigner } from '@stufftr/signer';

const FORMAT = 'stufftr-backup';
const VERSION = 1;
const NEW_LINE = 10;

interface BackupHeader {
  format: typeof FORMAT;
  version: number;
  /** Whose it is */
  pubkey: string;
  /** Unix seconds */
  createdAt: number;
  /** The one-time key's pubkey, for decrypting `key` */
  from: string;
  /** The file's key (`FileSecret`), encrypted to the user */
  key: string;
}

/** Something kept on this device that goes into the file, e.g. the chats */
export interface BackupPart {
  id: string;
  /** For the user, e.g. "Chats" */
  label: string;
  /** What the account has of it, as JSON; undefined: nothing */
  save: (pubkey: string) => Promise<unknown>;
  /** Adds what isn't here yet, and leaves what is; returns how many were added */
  restore: (pubkey: string, data: unknown) => Promise<number>;
}

const registry = createRegistry<BackupPart>();

/** Adds a part to the backups made on this page; again with the same `id` replaces it. Returns the undo */
export const registerBackupPart = (part: BackupPart): (() => void) =>
  registry.get(part.id) === part ? () => undefined : registry.register(part);

export const backupParts = (): readonly BackupPart[] => registry.list();

/** Calls `listener` when a part is added or removed; returns the stop */
export const onBackupPartsChange = (listener: () => void): (() => void) =>
  registry.onChange(listener);

/** The key encrypted to `pubkey` by a one-time key; nostr-tools loads with the first backup */
async function wrapKey(pubkey: string, secret: FileSecret) {
  const [nip44, { generateSecretKey, getPublicKey }] = await Promise.all([
    import('nostr-tools/nip44'),
    import('nostr-tools/pure'),
  ]);
  const once = generateSecretKey();
  const shared = nip44.getConversationKey(once, pubkey);
  return { from: getPublicKey(once), key: nip44.encrypt(JSON.stringify(secret), shared) };
}

/** The account's backup file, with these parts (default all) */
export async function saveBackup(
  pubkey: string,
  parts: readonly BackupPart[] = backupParts()
): Promise<Result<Uint8Array<ArrayBuffer>>> {
  try {
    const data: Record<string, unknown> = {};
    for (const part of parts) {
      const saved = await part.save(pubkey);
      if (saved !== undefined) data[part.id] = saved;
    }
    const { encrypted, secret } = await encryptFile(new TextEncoder().encode(JSON.stringify(data)));
    const header: BackupHeader = {
      format: FORMAT,
      version: VERSION,
      pubkey,
      createdAt: Math.floor(Date.now() / 1000),
      ...(await wrapKey(pubkey, secret)),
    };
    const line = new TextEncoder().encode(`${JSON.stringify(header)}\n`);
    const file = new Uint8Array(line.length + encrypted.length);
    file.set(line);
    file.set(encrypted, line.length);
    return ok(file);
  } catch (error) {
    return fail(asError(error));
  }
}

const headerOf = (line: Uint8Array): BackupHeader | undefined =>
  parseStored(
    new TextDecoder().decode(line),
    (value) =>
      isObject(value) &&
      value.format === FORMAT &&
      typeof value.key === 'string' &&
      typeof value.from === 'string'
        ? (value as unknown as BackupHeader)
        : undefined,
    undefined
  );

/** What loading a file did with a part */
export interface LoadedPart {
  id: string;
  added: number;
  /** Why it couldn't be loaded, or not all of it */
  error?: string;
}

/** Loads a file into the same account; asks the signer to decrypt its key. What is here stays */
export async function loadBackup(
  pubkey: string,
  signer: Pick<AccountSigner, 'nip44'>,
  file: Uint8Array,
  parts: readonly BackupPart[] = backupParts()
): Promise<Result<LoadedPart[]>> {
  const end = file.indexOf(NEW_LINE);
  const header = end < 0 ? undefined : headerOf(file.subarray(0, end));
  if (!header) return fail('This is not a backup file');
  if (header.version > VERSION) return fail('This file is from a newer version of the app');
  if (header.pubkey !== pubkey) return fail('This file is of another account');
  try {
    const secret = JSON.parse(await signer.nip44.decrypt(header.from, header.key)) as FileSecret;
    const json = new TextDecoder().decode(await decryptFile(file.slice(end + 1), secret));
    const data = JSON.parse(json) as Record<string, unknown>;
    const loaded: LoadedPart[] = [];
    for (const { id, restore } of parts) {
      if (data[id] === undefined) continue;
      loaded.push(
        await restore(pubkey, data[id]).then(
          (added) => ({ id, added }),
          (error: unknown) => ({ id, added: 0, error: asError(error).message })
        )
      );
    }
    return ok(loaded);
  } catch (error) {
    return fail(asError(error));
  }
}
