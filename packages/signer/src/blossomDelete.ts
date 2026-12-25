/**
 * Asking a Blossom server to delete a file (BUD-12 `DELETE /<sha256>`). It is a request: only who
 * uploaded the file may ask, a server keeps it while someone else uploaded it too, and copies on
 * other servers or devices stay.
 */

import { blossomDeleteAuth, blossomHash, nostrAuthorization } from '@stufftr/core/nostr/blossom';
import type { NostrTag } from '@stufftr/core/nostr/event';
import { isPublicHttpsUrl } from '@stufftr/core/nostr/relays';
import { isDryRun } from './dryRun';
import { getPublicKey, signEvent } from './index';

const AUTH_SECONDS = 5 * 60;
const TIMEOUT_MS = 20_000;

/** `deleted`, `kept` (accepted, but the server still gives the file out), or `refused` with why */
export type DeleteFileResult = { state: 'deleted' | 'kept' } | { state: 'refused'; reason: string };

/** The server of a Blossom URL (`https://<server>/<sha256>`); nostr.build's pictures aren't one */
const serverOf = (url: string): string | undefined => {
  if (!blossomHash(url) || !isPublicHttpsUrl(url)) return undefined;
  const { origin, hostname, pathname } = new URL(url);
  const atRoot = pathname.lastIndexOf('/') === 0;
  return atRoot && !/(^|\.)nostr\.build$/i.test(hostname) ? origin : undefined;
};

/** Whether the file's server can be asked to delete it; whether it does is the server's to decide */
export const canAskToDelete = (url: string): boolean => serverOf(url) !== undefined;

const request = (url: string, init: RequestInit) =>
  fetch(url, {
    ...init,
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => undefined);

/**
 * Asks the file's server to delete it, signed by the user, and looks whether it is gone. In dry-run
 * (test) mode nothing is asked
 */
export async function deleteFile(url: string): Promise<DeleteFileResult> {
  const server = serverOf(url);
  const sha256 = blossomHash(url);
  if (!server || !sha256) return { state: 'refused', reason: 'This server can’t be asked' };
  if (isDryRun()) return { state: 'refused', reason: 'Test mode: nothing is deleted' };
  const expiration = Math.floor(Date.now() / 1000) + AUTH_SECONDS;
  const template = blossomDeleteAuth({ sha256, server, expiration });
  const auth = await signEvent({
    ...template,
    tags: template.tags as NostrTag[],
    pubkey: await getPublicKey(),
  });
  const file = `${server}/${sha256}`;
  const answer = await request(file, {
    method: 'DELETE',
    headers: { Authorization: nostrAuthorization(auth) },
  });
  if (!answer) return { state: 'refused', reason: 'No answer' };
  // 404: gone already, or not this user's to delete; asking for the file tells which
  if (!answer.ok && answer.status !== 404) {
    return { state: 'refused', reason: answer.headers.get('X-Reason') ?? `HTTP ${answer.status}` };
  }
  const still = (await request(file, { method: 'HEAD' }))?.ok === true;
  if (!still) return { state: 'deleted' };
  if (answer.ok) return { state: 'kept' };
  return { state: 'refused', reason: answer.headers.get('X-Reason') ?? 'HTTP 404' };
}
