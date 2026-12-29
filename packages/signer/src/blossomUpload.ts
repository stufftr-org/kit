/**
 * Uploading files to Blossom servers (BUD-02) without any UI: one signature covers all the files,
 * and a server that already has a file isn't sent it again. Photos in posts go
 * through `@stufftr/plugin-media`; both send files with `uploadBlossom` (`upload.ts`).
 */

import { sha256Hex } from '@stufftr/core/helpers/hex';
import { asError, type Result } from '@stufftr/core/helpers/result';
import { blossomUploadAuth, normalizeServer } from '@stufftr/core/nostr/blossom';
import type { NostrTag, UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import { isDryRun } from './dryRun';
import type { SignedEvent } from './index';
import { uploadBlossom, withRetries } from './upload';

export interface BlobFile {
  data: Uint8Array;
  /** Its media type, e.g. `text/html` */
  type: string;
}

/** Signs an event; the app's signer (NIP-07) or any other (NIP-46, a key) */
export type SignTemplate = (template: Omit<UnsignedNostrEvent, 'pubkey'>) => Promise<SignedEvent>;

export interface UploadedBlob {
  sha256: string;
  /** The servers that have it now */
  servers: string[];
}

const AUTH_SECONDS = 10 * 60;

/** Whether the server has the file (BUD-01 `HEAD /<sha256>`) */
export const serverHasBlob = (server: string, sha256: string): Promise<boolean> =>
  fetch(`${normalizeServer(server)}/${sha256}`, {
    method: 'HEAD',
    signal: AbortSignal.timeout(10_000),
  }).then(
    (response) => response.ok,
    () => false
  );

const blobOf = ({ data, type }: BlobFile): Blob =>
  new Blob([data as Uint8Array<ArrayBuffer>], { type });

/** Uploads a file to one server; whether it has it now */
const put = (
  file: BlobFile,
  sha256: string,
  server: string,
  auth: SignedEvent,
  retry: boolean
): Promise<boolean> => {
  const once = () => uploadBlossom(blobOf(file), server, sha256, auth);
  return (retry ? withRetries(once) : once()).then(
    () => true,
    () => false
  );
};

/** The upload permission for these files: one signature, whatever their number */
const authTemplate = (hashes: readonly string[]): Omit<UnsignedNostrEvent, 'pubkey'> => {
  const [first = '', ...rest] = new Set(hashes);
  const now = Math.floor(Date.now() / 1000);
  const template = blossomUploadAuth({
    sha256: first,
    expiration: now + AUTH_SECONDS,
    now,
    content: 'Upload a page',
  });
  const tags = [...template.tags, ...rest.map((sha256) => ['x', sha256])] as NostrTag[];
  return { ...template, tags };
};

/**
 * The servers that have the file after uploading it where it's missing. Tried again only when no
 * server took it, so one broken server doesn't hold up the others.
 */
const spread = async (
  file: BlobFile,
  sha256: string,
  servers: readonly string[],
  has: readonly boolean[],
  auth: SignedEvent,
  fallback: readonly string[]
): Promise<string[]> => {
  const all = (retry: boolean) =>
    Promise.all(servers.map((server, i) => has[i] || put(file, sha256, server, auth, retry)));
  const first = await all(false);
  if (!first.includes(true)) {
    for (const server of fallback.filter((s) => !servers.includes(s))) {
      if (await put(file, sha256, server, auth, false)) return [server];
    }
  }
  const on = first.includes(true) ? first : await all(true);
  return servers.filter((_, i) => on[i]);
};

/** Test mode: every file kept on the device, for the first server (`uploadBlossom` keeps it) */
const keep = async (
  files: readonly BlobFile[],
  hashes: readonly string[],
  servers: readonly string[],
  fallback: readonly string[]
): Promise<UploadedBlob[]> => {
  const server = servers[0] ?? fallback[0] ?? '';
  await Promise.all(
    files.map((file, i) => uploadBlossom(blobOf(file), server, hashes[i] ?? '', undefined))
  );
  return hashes.map((sha256) => ({ sha256, servers: [server] }));
};

/**
 * Puts the files on the servers. Asks for a signature only when a server misses a file; fails
 * when a file is on no server in the end. The result is in the files' order. `fallback`: servers
 * for a file none of `servers` takes (many take only photos and videos), tried one by one. In dry-run
 * (test) mode no server is asked: the files are kept on the device, for the first server.
 */
export async function uploadBlobs(
  files: readonly BlobFile[],
  servers: readonly string[],
  sign: SignTemplate,
  fallback: readonly string[] = []
): Promise<Result<UploadedBlob[]>> {
  const hashes = await Promise.all(files.map((file) => sha256Hex(file.data)));
  if (isDryRun()) return { success: true, data: await keep(files, hashes, servers, fallback) };
  const has = await Promise.all(
    hashes.map((sha256) => Promise.all(servers.map((server) => serverHasBlob(server, sha256))))
  );
  const missing = hashes.filter((_, i) => has[i]?.includes(false));
  let on = has.map((found) => servers.filter((_, i) => found[i]));
  if (missing.length > 0) {
    try {
      const auth = await sign(authTemplate(missing));
      on = await Promise.all(
        files.map((file, i) =>
          spread(file, hashes[i] as string, servers, has[i] ?? [], auth, fallback)
        )
      );
    } catch (error) {
      return { success: false, error: asError(error) };
    }
  }
  return on.some((found) => found.length === 0)
    ? { success: false, error: new Error('No media server accepted the files') }
    : { success: true, data: hashes.map((sha256, i) => ({ sha256, servers: on[i] ?? [] })) };
}
