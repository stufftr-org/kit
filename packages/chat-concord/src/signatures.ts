/**
 * The client checks each signature several times: when an event comes, and again whenever it reads
 * the event from its store. In a large community that was most of the time joining took, so what
 * was found valid is remembered.
 */

import { createCryptoBackend, setCryptoBackend } from '@applesauce/concord/helpers';
import { bytesToHex } from '@stufftr/core/helpers/hex';

type Verify = (signature: Uint8Array, message: Uint8Array, pubkey: Uint8Array) => boolean;

/** Enough for a large community; about 5 MB when full */
const REMEMBERED = 10_000;

/** `verify`, once for the same signature, message and key; an invalid one is checked again */
export function rememberValid(verify: Verify, max = REMEMBERED): Verify {
  const valid = new Set<string>();
  return (...signed) => {
    const key = signed.map(bytesToHex).join();
    if (valid.has(key)) return true;
    if (!verify(...signed)) return false;
    const [oldest] = valid;
    if (oldest !== undefined && valid.size >= max) valid.delete(oldest);
    valid.add(key);
    return true;
  };
}

let isInstalled = false;
/** For every Concord client in the page */
export function rememberSignatures(): void {
  if (isInstalled) return;
  isInstalled = true;
  const { schnorrVerify } = createCryptoBackend();
  setCryptoBackend(createCryptoBackend({ schnorrVerify: rememberValid(schnorrVerify) }));
}
