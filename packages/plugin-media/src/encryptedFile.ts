/**
 * Files for private messages: encrypted on the device, so servers keep only bytes they can't
 * read. The key, nonce and hashes go into the encrypted message (NIP-17 kind 15), never to the
 * server.
 */

import { bytesToHex, hexToBytes, isHex, sha256Hex } from '@stufftr/core/helpers/hex';

/** What a message needs to say so the recipient can open the file */
export interface FileSecret {
  algorithm: 'aes-gcm';
  /** Hex */
  key: string;
  /** Hex */
  nonce: string;
  /** SHA-256 of the encrypted file: what the server has */
  x: string;
  /** SHA-256 of the file itself */
  ox: string;
}

const importKey = (key: Uint8Array<ArrayBuffer>, use: 'encrypt' | 'decrypt') =>
  crypto.subtle.importKey('raw', key, 'AES-GCM', false, [use]);

/** The file encrypted with a key of its own */
export async function encryptFile(
  data: Uint8Array
): Promise<{ encrypted: Uint8Array; secret: FileSecret }> {
  const key = crypto.getRandomValues(new Uint8Array(32));
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: nonce },
      await importKey(key, 'encrypt'),
      data as Uint8Array<ArrayBuffer>
    )
  );
  const [x, ox] = await Promise.all([sha256Hex(encrypted), sha256Hex(data)]);
  return {
    encrypted,
    secret: { algorithm: 'aes-gcm', key: bytesToHex(key), nonce: bytesToHex(nonce), x, ox },
  };
}

/** The file again; throws when it was changed, or the key is wrong or isn't hex */
export async function decryptFile(encrypted: Uint8Array, secret: FileSecret): Promise<Uint8Array> {
  if (secret.x && (await sha256Hex(encrypted)) !== secret.x)
    throw new Error('The file was changed');
  const [key, nonce] = [hexToBytes(secret.key), hexToBytes(secret.nonce)];
  if (!key || !nonce) throw new Error('The key of the file is damaged');
  return new Uint8Array(
    await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: nonce },
      await importKey(key, 'decrypt'),
      encrypted as Uint8Array<ArrayBuffer>
    )
  );
}

/** The secret as tags of a NIP-17 file message */
export const fileSecretTags = (secret: FileSecret): string[][] => [
  ['encryption-algorithm', secret.algorithm],
  ['decryption-key', secret.key],
  ['decryption-nonce', secret.nonce],
  ['x', secret.x],
  ['ox', secret.ox],
];

/** The secret from a file message's tags; undefined when it isn't one we can open */
export function fileSecretOf(tags: readonly string[][]): FileSecret | undefined {
  const tag = (name: string) => tags.find((t) => t[0] === name)?.[1] ?? '';
  const [key, nonce] = [tag('decryption-key'), tag('decryption-nonce')];
  if (tag('encryption-algorithm') !== 'aes-gcm' || !isHex(key) || !isHex(nonce)) return undefined;
  return { algorithm: 'aes-gcm', key, nonce, x: tag('x'), ox: tag('ox') };
}
