/**
 * Files for private messages and posts: encrypted on the device, so servers keep only bytes they
 * can't read. The key and nonce go where only the readers see them, never to the server: into tags of
 * an encrypted message (NIP-17 kind 15), or, in a private space's post, behind the file's URL
 * (`encryptedFileUrl`, #790). A browser doesn't send what follows the `#`, and the key is wherever
 * the post has the URL: a tag, its text or its JSON.
 */

import { bytesToHex, hexToBytes, isHex, sha256Hex } from '../helpers/hex';
import { blossomHash } from './blossom';

/** What this uses of Web Crypto (browsers and Node 20+); core has no DOM types */
interface Aes {
  getRandomValues: (bytes: Uint8Array<ArrayBuffer>) => Uint8Array<ArrayBuffer>;
  subtle: {
    importKey: (
      format: 'raw',
      key: Uint8Array<ArrayBuffer>,
      algorithm: 'AES-GCM',
      extractable: false,
      uses: ('encrypt' | 'decrypt')[]
    ) => Promise<object>;
    encrypt: AesRun;
    decrypt: AesRun;
  };
}
type AesRun = (
  algorithm: { name: 'AES-GCM'; iv: Uint8Array<ArrayBuffer> },
  key: object,
  data: Uint8Array<ArrayBuffer>
) => Promise<ArrayBuffer>;
declare const crypto: Aes;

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

/** A file's URL with its key, `<url>#aes-gcm.<key>.<nonce>.<extension>`: for a post only readers get */
export const encryptedFileUrl = (
  url: string,
  { algorithm, key, nonce }: Pick<FileSecret, 'algorithm' | 'key' | 'nonce'>,
  extension = 'bin'
): string => `${url.split('#')[0]}#${algorithm}.${key}.${nonce}.${extension}`;

const ENCRYPTED_URL =
  /^(https?:\/\/[^\s#]+)#aes-gcm\.([0-9a-f]{64})\.([0-9a-f]{24})\.([a-z0-9]{1,8})$/i;

/** An encrypted file's address, what opens it and its extension; undefined for other URLs */
export function readEncryptedFileUrl(
  value: string
): { url: string; secret: FileSecret; extension: string } | undefined {
  const [, url, key, nonce, extension] = ENCRYPTED_URL.exec(value) ?? [];
  if (!url || !key || !nonce || !extension) return undefined;
  const secret: FileSecret = {
    algorithm: 'aes-gcm',
    key,
    nonce,
    x: blossomHash(url) ?? '',
    ox: '',
  };
  return { url, secret, extension: extension.toLowerCase() };
}
