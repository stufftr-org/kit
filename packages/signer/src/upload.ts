/**
 * Uploading one file, for posts' photos and for pages: progress, cancelling, and coping with a bad
 * connection. A request with no progress for a while is aborted (mobile browsers can leave a
 * dropped request hanging for minutes) and tried again, after the connection is back.
 */

import {
  type BlobDescriptor,
  normalizeServer,
  nostrAuthorization,
  readBlobDescriptor,
} from '@stufftr/core/nostr/blossom';
import { isDryRun } from './dryRun';
import { keepDryRunFile } from './dryRunFiles';

/**
 * Why an upload failed: no connection (`network`), no progress for a while (`stalled`), the
 * server failed (`server`, HTTP 5xx), refused it or answered nonsense (`rejected`), or the
 * user stopped it (`cancelled`); `sign-in`: the server wants auth and no one is signed in
 */
export type UploadFailureKind =
  'network' | 'stalled' | 'server' | 'rejected' | 'sign-in' | 'cancelled';

/** An upload aborts when no progress arrives for this long (ms); once sent, twice as long */
export const UPLOAD_STALL_MS = 30_000;

/** Waits before trying a failed upload again (ms): two retries */
export const UPLOAD_RETRY_DELAYS_MS: readonly number[] = [3_000, 10_000];

/** Whether trying again may help: the connection or the server, not a refusal or the user */
export const isRetryableUpload = (kind: UploadFailureKind): boolean =>
  kind === 'network' || kind === 'stalled' || kind === 'server';

/** Where a Blossom upload is sent */
export const blossomUploadUrl = (server: string): string => `${normalizeServer(server)}/upload`;

/** An Error saying why an upload failed */
export type UploadFailure = Error & { kind: UploadFailureKind };

export const uploadFailure = (kind: UploadFailureKind, message: string): UploadFailure =>
  Object.assign(new Error(message), { kind });

/** Why an upload failed, if `error` is an upload failure */
export const uploadFailureKind = (error: unknown): UploadFailureKind | undefined =>
  error instanceof Error && 'kind' in error ? (error as UploadFailure).kind : undefined;

/** A finished request: its status, body and the server's reason (Blossom's `X-Reason`) */
export interface UploadAnswer {
  status: number;
  body: string;
  reason?: string;
}

/** The failure an HTTP status means, if it's not a success (`signedIn`: the request had auth) */
export const statusFailure = (
  { status, reason }: UploadAnswer,
  signedIn: boolean
): UploadFailure | undefined => {
  const why = reason ? `: ${reason}` : '';
  if (status >= 500) return uploadFailure('server', `Upload failed (HTTP ${status})${why}`);
  if (!signedIn && (status === 401 || status === 403)) {
    return uploadFailure('sign-in', 'Sign in to upload');
  }
  if (status < 200 || status >= 300) {
    return uploadFailure('rejected', `Upload failed (HTTP ${status})${why}`);
  }
  return undefined;
};

export const parseAnswer = (body: string): unknown => {
  try {
    return JSON.parse(body);
  } catch {
    return undefined;
  }
};

/**
 * The file a Blossom server stored, or why there's none; a server that stored something else
 * than the file sent (another hash) is refused: the post would link another file
 */
export const blossomResult = (
  answer: UploadAnswer,
  sha256: string,
  signedIn: boolean
): BlobDescriptor | UploadFailure => {
  const failed = statusFailure(answer, signedIn);
  if (failed) return failed;
  const descriptor = readBlobDescriptor(parseAnswer(answer.body));
  if (!descriptor) return uploadFailure('rejected', 'Invalid upload response');
  if (descriptor.sha256 !== sha256.toLowerCase()) {
    return uploadFailure('rejected', 'The server changed the file');
  }
  return descriptor;
};

const cancelled = () => uploadFailure('cancelled', 'Upload cancelled');

export interface UploadOptions {
  /** The part sent (0–1), as it goes */
  onProgress?: (fraction: number) => void;
  /** Aborting it cancels the upload */
  signal?: AbortSignal;
  /** Abort when no progress arrives for this long (ms); default UPLOAD_STALL_MS */
  stallMs?: number;
  /** Upload also in dry-run (test) mode, e.g. publishing a test post for real */
  ignoreDryRun?: boolean;
}

interface UploadRequest {
  method: 'POST' | 'PUT';
  url: string;
  body: Blob | FormData;
  headers: Record<string, string>;
}

/** Without XMLHttpRequest (Node, a worker): no progress, only a time limit */
const sendPlain = async (
  { url, method, body, headers }: UploadRequest,
  { signal, stallMs = UPLOAD_STALL_MS }: UploadOptions
): Promise<UploadAnswer> => {
  const limit = AbortSignal.timeout(stallMs * 2);
  try {
    const response = await fetch(url, {
      method,
      body,
      headers,
      signal: signal ? AbortSignal.any([signal, limit]) : limit,
    });
    const reason = response.headers.get('X-Reason') ?? undefined;
    return { status: response.status, body: await response.text(), reason };
  } catch {
    if (signal?.aborted) throw cancelled();
    throw limit.aborted
      ? uploadFailure('stalled', 'The server did not answer')
      : uploadFailure('network', 'Network error');
  }
};

/**
 * Send one request with progress; resolves with the server's answer, whatever its status.
 * Throws an UploadFailure without one: no connection, cancelled, or no progress for `stallMs`.
 * Every upload passes here, so in dry-run (test) mode nothing is sent (`uploadBlossom` keeps the file).
 */
export function sendUpload(
  request: UploadRequest,
  options: UploadOptions = {}
): Promise<UploadAnswer> {
  const { onProgress, signal, stallMs = UPLOAD_STALL_MS } = options;
  if (signal?.aborted) return Promise.reject(cancelled());
  if (isDryRun() && !options.ignoreDryRun) {
    return Promise.reject(uploadFailure('rejected', 'Test mode: files are not uploaded'));
  }
  if (typeof XMLHttpRequest === 'undefined') return sendPlain(request, options);
  return new Promise<UploadAnswer>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let stalled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const watch = (ms: number) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        stalled = true;
        xhr.abort();
      }, ms);
    };
    const onAbort = () => xhr.abort();
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    };
    signal?.addEventListener('abort', onAbort);
    xhr.upload.addEventListener('progress', (e) => {
      watch(stallMs);
      if (e.lengthComputable) onProgress?.(e.loaded / e.total);
    });
    // Sent: the server may take a while to store it
    xhr.upload.addEventListener('load', () => watch(stallMs * 2));
    xhr.addEventListener('load', () => {
      done();
      resolve({
        status: xhr.status,
        body: xhr.responseText,
        reason: xhr.getResponseHeader('X-Reason') ?? undefined,
      });
    });
    xhr.addEventListener('error', () => {
      done();
      reject(uploadFailure('network', 'Network error'));
    });
    xhr.addEventListener('abort', () => {
      done();
      reject(
        stalled
          ? uploadFailure('stalled', `No progress for ${Math.round(stallMs / 1000)} s`)
          : cancelled()
      );
    });
    xhr.open(request.method, request.url);
    for (const [name, value] of Object.entries(request.headers)) xhr.setRequestHeader(name, value);
    xhr.send(request.body);
    watch(stallMs);
  });
}

/**
 * Upload a file to a Blossom server once (BUD-02 `PUT /upload`), authorized by `auth` (a
 * signed kind 24242 event for its hash, or undefined without a signer). Returns the server's
 * descriptor of the file; throws an UploadFailure, also when it stored another file. In dry-run
 * (test) mode the file is kept on the device instead, under the URL it would have.
 */
export async function uploadBlossom(
  file: Blob,
  server: string,
  sha256: string,
  auth: unknown | undefined,
  options: UploadOptions = {}
): Promise<BlobDescriptor> {
  if (isDryRun() && !options.ignoreDryRun) return keepDryRunFile(file, server, sha256);
  const headers: Record<string, string> = {
    'Content-Type': file.type || 'application/octet-stream',
    'X-SHA-256': sha256,
  };
  if (auth) headers.Authorization = nostrAuthorization(auth);
  const answer = await sendUpload(
    { method: 'PUT', url: blossomUploadUrl(server), body: file, headers },
    options
  );
  const result = blossomResult(answer, sha256, Boolean(auth));
  if (result instanceof Error) throw result;
  return result;
}

/** Resolves after `ms`, or once the browser is online again if it's offline then */
const waitToRetry = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise<void>((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      clearTimeout(timer);
      globalThis.window?.removeEventListener('online', onOnline);
      signal?.removeEventListener('abort', onAbort);
    };
    const onOnline = () => {
      stop();
      resolve();
    };
    const onAbort = () => {
      stop();
      reject(cancelled());
    };
    timer = setTimeout(() => {
      if (globalThis.navigator?.onLine !== false) onOnline(); // Offline: wait for 'online'
    }, ms);
    globalThis.window?.addEventListener('online', onOnline);
    signal?.addEventListener('abort', onAbort);
  });

export interface RetryOptions extends UploadOptions {
  /** A try failed and the next waits: `offline` when the browser has no connection */
  onWait?: (offline: boolean) => void;
  /** The next try starts: `attempt` of `attempts` (2 of 3) */
  onRetry?: (attempt: number, attempts: number) => void;
}

/**
 * `attempt`, tried again after connection and server failures (stalled included): after
 * UPLOAD_RETRY_DELAYS_MS, or once the browser is back online
 */
export async function withRetries<T>(
  attempt: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const attempts = UPLOAD_RETRY_DELAYS_MS.length + 1;
  for (let n = 1; ; n++) {
    try {
      return await attempt();
    } catch (error) {
      const kind = uploadFailureKind(error);
      const delay = UPLOAD_RETRY_DELAYS_MS[n - 1];
      if (delay === undefined || !kind || !isRetryableUpload(kind) || options.signal?.aborted) {
        throw error;
      }
      options.onWait?.(globalThis.navigator?.onLine === false);
      await waitToRetry(delay, options.signal);
      options.onRetry?.(n + 1, attempts);
    }
  }
}
