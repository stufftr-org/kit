/**
 * The upload requests of @stufftr/plugin-media, in the browser: the NIP-96 upload (nostr.build)
 * and signing through the browser's signer (`window.nostr`). Sending, retries and the Blossom
 * upload are `@stufftr/signer`'s, shared with other packages.
 */

import { sha256Hex } from '@stufftr/core/helpers/hex';
import { nostrAuthorization } from '@stufftr/core/nostr/blossom';
import {
  type UploadOptions as SharedOptions,
  type RetryOptions as SharedRetryOptions,
  sendUpload,
  UPLOAD_STALL_MS,
  uploadFailure,
  withRetries,
} from '@stufftr/signer';
import { NOSTR_BUILD_UPLOAD, nip96Result, nip98AuthEvent } from '../uploadServers';

export {
  sendUpload,
  type UploadFailure,
  uploadBlossom,
  uploadFailureKind,
  withRetries,
} from '@stufftr/signer';
export { NOSTR_BUILD_UPLOAD };

export interface UploadOptions extends SharedOptions {
  /** Default nostr.build */
  uploadUrl?: string;
  /** The file's SHA-256 (hex), if known; else it is worked out for the authorization */
  sha256?: string;
}

export interface RetryOptions extends SharedRetryOptions {
  /** Default nostr.build */
  uploadUrl?: string;
}

type BrowserSigner = {
  getPublicKey(): Promise<string>;
  signEvent(e: unknown): Promise<unknown>;
};

const browserSigner = (): BrowserSigner | undefined =>
  (window as unknown as { nostr?: BrowserSigner }).nostr;

const hasSigner = (): boolean => Boolean(browserSigner());

const cancelled = () => uploadFailure('cancelled', 'Upload cancelled');

/** Resolves undefined when `promise` doesn't settle within `ms` (a signer that doesn't answer) */
const within = <T>(promise: Promise<T>, ms: number): Promise<T | undefined> =>
  Promise.race([
    promise.catch(() => undefined),
    new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), ms)),
  ]);

/** The signed-in user's pubkey via the browser's signer; undefined without one or in time */
export const signerPubkey = (ms = UPLOAD_STALL_MS): Promise<string | undefined> => {
  const signer = browserSigner();
  return signer ? within(signer.getPublicKey(), ms) : Promise.resolve(undefined);
};

/** `template` signed by the browser's signer; undefined without one, refused or not in time */
export const signWithBrowser = async (
  template: unknown,
  ms = UPLOAD_STALL_MS
): Promise<unknown | undefined> => {
  const signer = browserSigner();
  if (!signer) return undefined;
  const pubkey = await within(signer.getPublicKey(), ms);
  return pubkey ? within(signer.signEvent({ ...(template as object), pubkey }), ms) : undefined;
};

/**
 * Build a NIP-98 HTTP Auth token for the given request.
 * Returns null (and logs a warning) when window.nostr is unavailable or signing fails.
 * `payload`: the SHA-256 (hex) of the file it is for, so it allows no other one (#779).
 */
export async function createNip98AuthToken(
  url: string,
  method: string,
  payload?: string
): Promise<string | null> {
  if (!hasSigner()) return null;
  const signed = await signWithBrowser(nip98AuthEvent(url, method, undefined, payload));
  if (!signed) {
    console.warn('NIP-98 auth failed');
    return null;
  }
  return nostrAuthorization(signed).slice('Nostr '.length);
}

/**
 * Upload a single file to nostr.build (or another NIP-96 endpoint) once, with NIP-98 auth.
 * Returns the hosted URL; throws an UploadFailure, also when no progress arrives for `stallMs`.
 */
export async function uploadWithProgress(file: File, options: UploadOptions = {}): Promise<string> {
  return (await uploadNip96(file, options)).url;
}

/** The file's SHA-256 for the authorization; undefined when nobody is there to sign it */
const hashToSign = async (file: File, ms: number): Promise<string | undefined> =>
  (await signerPubkey(ms)) ? sha256Hex(file) : undefined;

/** uploadWithProgress, with what the server says about the file (type, hash, size, dimensions) */
export async function uploadNip96(file: File, options: UploadOptions = {}) {
  const { uploadUrl = NOSTR_BUILD_UPLOAD, signal, stallMs = UPLOAD_STALL_MS } = options;
  if (signal?.aborted) throw cancelled();
  // No signer at all: nothing to sign the upload's auth with (custom servers may not need it)
  if (!hasSigner() && uploadUrl === NOSTR_BUILD_UPLOAD) {
    throw uploadFailure('sign-in', 'Sign in to upload');
  }
  const sha256 = options.sha256 ?? (await hashToSign(file, stallMs));
  const token = await within(createNip98AuthToken(uploadUrl, 'POST', sha256), stallMs);
  if (signal?.aborted) throw cancelled();
  const body = new FormData();
  body.append('file', file);
  const headers: Record<string, string> = token ? { Authorization: `Nostr ${token}` } : {};
  const answer = await sendUpload({ method: 'POST', url: uploadUrl, body, headers }, options);
  const result = nip96Result(answer, Boolean(token));
  if (result instanceof Error) throw result;
  return result;
}

/**
 * uploadWithProgress, tried again after connection and server failures (stalled included).
 * Each try signs a new NIP-98 token, since servers accept only recent ones.
 */
export function uploadWithRetry(file: File, options: RetryOptions = {}): Promise<string> {
  return withRetries(() => uploadWithProgress(file, options), options);
}

/** Upload a single file to nostr.build (or a custom endpoint); returns the hosted URL */
export function uploadToNostrBuild(file: File, uploadUrl = NOSTR_BUILD_UPLOAD): Promise<string> {
  return uploadWithProgress(file, { uploadUrl });
}
