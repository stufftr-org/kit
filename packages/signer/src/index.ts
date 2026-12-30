/**
 * @stufftr/signer - NIP-07 Signing and Relay utilities
 *
 * Shared signing/publishing code for @stufftr/web and @stufftr/react
 */

import type { UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import { isDryRun, logDryRunEvent } from './dryRun';
import { uploadDryRunFilesOf } from './dryRunUpload';
import { dryRunFilesIn } from './dryRunFiles';
import { captured, type PublishOptions, publishToRelay } from './publishRelay';
import { withCaptureTags } from './publishSigned';
import { DEFAULT_RELAYS } from './fetch';
import { setKnownPublicKey } from './knownPubkey';
import { getPublishRelays } from './relays';
import { keepEvent } from './readSources';

/** Signed Nostr event with id and sig */
export interface SignedEvent extends UnsignedNostrEvent {
  id: string;
  sig: string;
}

/** NIP-07 window.nostr interface */
export interface Nip07Provider {
  getPublicKey(): Promise<string>;
  signEvent(event: UnsignedNostrEvent): Promise<SignedEvent>;
  getRelays?(): Promise<Record<string, { read: boolean; write: boolean }>>;
}

declare global {
  interface Window {
    nostr?: Nip07Provider;
  }
}

/** Window event fired when signEvent starts or stops waiting for the signer */
export const SIGNING_EVENT = 'stufftr:signing';

export interface SigningDetail {
  /** Signatures the signer hasn't returned yet; 0 when it's done */
  pending: number;
  /** Kind of the event that started waiting */
  kind?: number;
}

declare global {
  interface WindowEventMap {
    'stufftr:signing': CustomEvent<SigningDetail>;
  }
}

let pendingSignatures = 0;

const notifySigning = (kind?: number): void => {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  window.dispatchEvent(
    new CustomEvent<SigningDetail>(SIGNING_EVENT, { detail: { pending: pendingSignatures, kind } })
  );
};

/**
 * Sign an event using NIP-07 (window.nostr). While the signer works (e.g. waits for
 * the user to approve), `window` gets SIGNING_EVENT, so UIs can say what they wait for.
 * `exact`: without the tags a capture adds (chat messages aren't part of a post).
 */
export async function signEvent(
  event: UnsignedNostrEvent,
  { exact = false } = {}
): Promise<SignedEvent> {
  if (!window.nostr) {
    throw new Error(
      'No Nostr signer available. Please install a browser extension like Alby or use nostr-login.'
    );
  }
  pendingSignatures += 1;
  notifySigning(event.kind);
  try {
    return await window.nostr.signEvent(exact ? event : withCaptureTags(event));
  } finally {
    pendingSignatures -= 1;
    notifySigning();
  }
}

/** The signer's answer to getPublicKey, asked once per signer */
let pubkeyRequest: { provider: Nip07Provider; promise: Promise<string> } | undefined;

const NO_PUBKEY = 'The signer gave no public key. Sign in, then try again.';
const NO_ANSWER =
  "Your signer didn't answer. Open or unlock it (e.g. Amber, or the browser's Alby extension), then try again. If it stays stuck, copy what you wrote, restart it, and reload this page.";

/**
 * How long getPublicKey waits for the signer (ms). A remote signer whose connection dropped
 * (e.g. Amber after the phone slept) never answers: the request is then forgotten, so the next
 * one asks again instead of waiting for it forever.
 */
export const PUBKEY_TIMEOUT_MS = 30_000;

/** The `code` of getPublicKey's error when the signer didn't answer in time */
export const SIGNER_TIMEOUT = 'signer-timeout';

/** Whether an error is the signer not answering in time (not: no one signed in) */
export const isSignerTimeout = (error: unknown): boolean =>
  (error as { code?: unknown } | null)?.code === SIGNER_TIMEOUT;

// nostr-login keeps one window.nostr across sign-ins: forget the pubkey when the user changes
if (typeof document !== 'undefined') {
  document.addEventListener('nlAuth', (e) => {
    clearPublicKeyCache();
    const detail = (e as CustomEvent<{ type?: string; pubkey?: unknown } | undefined>).detail;
    if (detail?.type === 'logout') setKnownPublicKey(undefined);
    else if (typeof detail?.pubkey === 'string') setKnownPublicKey(detail.pubkey);
  });
  // nostr-shard-signer: signed in or out, or switched to another identity
  globalThis.window?.addEventListener?.('nostr-bridge:auth', (e) => {
    clearPublicKeyCache();
    const { pubkey } = (e as CustomEvent<{ pubkey: string | null }>).detail;
    setKnownPublicKey(pubkey ?? undefined);
  });
}

/**
 * Get the current user's public key. The signer is asked once (also when several
 * components ask at the same time): signers that handle one request at a time, or ask
 * the user, would otherwise queue every caller. A failed request, or one not answered within
 * PUBKEY_TIMEOUT_MS, is asked again next time; call clearPublicKeyCache when the user signs in
 * or out.
 */
export async function getPublicKey(): Promise<string> {
  const provider = window.nostr;
  if (!provider) {
    throw new Error('No Nostr signer available.');
  }
  if (pubkeyRequest?.provider !== provider) {
    // Some signers answer nothing while no one is signed in (e.g. nostr-login): not a pubkey to keep
    let timer: ReturnType<typeof setTimeout> | undefined;
    const noAnswer = new Promise<never>((_, reject) => {
      const error = Object.assign(new Error(NO_ANSWER), { code: SIGNER_TIMEOUT });
      timer = setTimeout(() => reject(error), PUBKEY_TIMEOUT_MS);
    });
    const answer = provider.getPublicKey().then((pubkey) => {
      if (typeof pubkey !== 'string' || !pubkey) throw new Error(NO_PUBKEY);
      setKnownPublicKey(pubkey);
      return pubkey;
    });
    const promise = Promise.race([answer, noAnswer]).finally(() => clearTimeout(timer));
    pubkeyRequest = { provider, promise };
    promise.catch(() => {
      if (pubkeyRequest?.promise === promise) pubkeyRequest = undefined;
    });
  }
  return pubkeyRequest.promise;
}

/** Forget the signer's pubkey (after signing in or out, or a request that never answered) */
export function clearPublicKeyCache(): void {
  pubkeyRequest = undefined;
}

/**
 * Check if a signer is available
 */
export function hasNostrSigner(): boolean {
  return typeof window !== 'undefined' && !!window.nostr;
}

export interface PublishResults {
  success: number;
  failed: number;
  results: Array<{ relay: string; ok: boolean; error?: string }>;
  /**
   * Every relay's results, once all answered. publishToRelays returns when the first relay
   * accepted the event; the others keep going (see RELAYS_PENDING_EVENT).
   */
  all?: Promise<PublishResults>;
}

/** Window event fired while events are being sent to relays, and when the last send ends */
export const RELAYS_PENDING_EVENT = 'stufftr:relays-pending';

export interface RelaysPendingDetail {
  /** Relay sends still running, of all events; 0 when every relay answered */
  pending: number;
  /** Sends that ended since `pending` was last 0: accepted ones */
  sent: number;
  /** …and ones that failed (rejected, unreachable, timed out) */
  failed: number;
}

declare global {
  interface WindowEventMap {
    'stufftr:relays-pending': CustomEvent<RelaysPendingDetail>;
  }
}

let relaySends: RelaysPendingDetail = { pending: 0, sent: 0, failed: 0 };

const notifyRelays = (next: RelaysPendingDetail): void => {
  relaySends = next;
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  window.dispatchEvent(
    new CustomEvent<RelaysPendingDetail>(RELAYS_PENDING_EVENT, { detail: relaySends })
  );
};

/** Relay sends now running, and how the ones since the last idle moment ended */
export function getRelaysPending(): RelaysPendingDetail {
  return relaySends;
}

/**
 * Publish a signed event to multiple relays. Resolves as soon as one relay accepted it
 * (or all failed), with the answers so far; `all` resolves with every relay's answer.
 * Meanwhile `window` gets RELAYS_PENDING_EVENT, so UIs can show the sends still running.
 * In dry-run mode the event is only logged, and every relay reports success. Files kept in dry-run
 * mode that the event links are uploaded before it; rejects when one couldn't be.
 */
export async function publishToRelays(
  event: SignedEvent,
  relays: string[] = DEFAULT_RELAYS,
  options: PublishOptions = {}
): Promise<PublishResults> {
  const capturing = captured(event, relays, options);
  if (capturing || (isDryRun() && !options.ignoreDryRun)) {
    if (!capturing) logDryRunEvent(event, relays);
    const targets = relays.length > 0 ? relays : ['dry-run'];
    const results = {
      success: targets.length,
      failed: 0,
      results: targets.map((relay) => ({ relay, ok: true })),
    };
    return { ...results, all: Promise.resolve(results) };
  }
  if (dryRunFilesIn(event).length > 0) await uploadDryRunFilesOf(event);
  const answered: PublishResults['results'] = [];
  const summary = (): PublishResults => ({
    success: answered.filter((r) => r.ok).length,
    failed: answered.filter((r) => !r.ok).length,
    results: [...answered],
  });
  if (relays.length > 0) {
    const reset = relaySends.pending === 0;
    notifyRelays({
      pending: relaySends.pending + relays.length,
      sent: reset ? 0 : relaySends.sent,
      failed: reset ? 0 : relaySends.failed,
    });
  }
  let accepted: () => void = () => {};
  const firstAccepted = new Promise<void>((resolve) => {
    accepted = resolve;
  });
  const sends = relays.map(async (relay) => {
    let result: PublishResults['results'][number];
    try {
      await publishToRelay(event, relay, options);
      result = { relay, ok: true };
    } catch (error) {
      result = { relay, ok: false, error: (error as Error).message };
    }
    answered.push(result);
    notifyRelays({
      pending: relaySends.pending - 1,
      sent: relaySends.sent + (result.ok ? 1 : 0),
      failed: relaySends.failed + (result.ok ? 0 : 1),
    });
    if (result.ok) accepted();
  });
  const all = Promise.all(sends).then(summary);
  await Promise.race([firstAccepted, all]);
  const sent = summary();
  // The read sources keep what the user published (an offline cache, own events)
  if (sent.success > 0) keepEvent(event, 'publish');
  return { ...sent, all };
}

/**
 * Sign and publish an event in one step. Without `relays`, publishes to the
 * signer's relays (see getPublishRelays).
 */
export async function signAndPublish(
  event: UnsignedNostrEvent,
  relays?: string[]
): Promise<{
  signedEvent: SignedEvent;
  publishResults: PublishResults;
}> {
  const signedEvent = await signEvent(event);
  const publishResults = await publishToRelays(
    signedEvent,
    relays ?? (await getPublishRelays(signedEvent.pubkey))
  );
  return { signedEvent, publishResults };
}

/**
 * Sign an event and publish it to the user's write relays plus `relays` (`getPublishRelays`);
 * rejects when no relay took it. The `publish` composers give actions (#598)
 */
export async function publishEvent(
  event: UnsignedNostrEvent,
  relays?: string[]
): Promise<SignedEvent> {
  const signedEvent = await signEvent(event);
  const results = await publishToRelays(
    signedEvent,
    await getPublishRelays(signedEvent.pubkey, relays)
  );
  if (results.success === 0) throw new Error('No relay accepted the event');
  return signedEvent;
}

export interface FetchFilter {
  ids?: string[];
  kinds?: number[];
  authors?: string[];
  search?: string;
  limit?: number;
  since?: number;
  until?: number;
  '#e'?: string[];
  '#p'?: string[];
  '#d'?: string[];
  '#t'?: string[];
  [tagFilter: `#${string}`]: string[] | number[] | undefined;
}

/**
 * Fetch events from a single relay
 */
export {
  type Account,
  type AccountBackend,
  type Accounts,
  type AccountSigner,
  type AccountStorage,
  createAccounts,
  followPageSigner,
  pageBackend,
} from './accounts';
export { clearListCache as clearRelayListCache } from './newestList';
export { pageSigner, pageSignerEncrypts } from './pageSigner';
export { fetchBlossomServers, newestBlossomServers } from './blossomServers';
export { canAskToDelete, type DeleteFileResult, deleteFile } from './blossomDelete';
export {
  type BlobFile,
  type SignTemplate,
  serverHasBlob,
  type UploadedBlob,
  uploadBlobs,
} from './blossomUpload';
export { sha256Hex } from '@stufftr/core/helpers/hex';
export {
  blossomResult,
  blossomUploadUrl,
  isRetryableUpload,
  parseAnswer,
  type RetryOptions,
  sendUpload,
  statusFailure,
  UPLOAD_RETRY_DELAYS_MS,
  UPLOAD_STALL_MS,
  type UploadAnswer,
  type UploadFailure,
  type UploadFailureKind,
  type UploadOptions,
  uploadBlossom,
  uploadFailure,
  uploadFailureKind,
  withRetries,
} from './upload';
export { cachedEvents, clearEventCache } from './eventCache';
export { moveLegacyKeys, renamedKey } from './legacyStorage';
export {
  addReadSource,
  keepEvent,
  querySources,
  type ReadSource,
  readSources,
  sourcesFoundIn,
} from './readSources';
export { type PublishOptions, publishToRelay } from './publishRelay';
export type { RelayLogin } from './relayLogin';
export { type SubscriptionHandlers, subscribe as subscribeToRelay } from './relayConnections';
export {
  KNOWN_PUBKEY_EVENT,
  knownPublicKey,
  onKnownPublicKeyChange,
  setKnownPublicKey,
} from './knownPubkey';
export {
  DEFAULT_RELAYS,
  fetchEvents,
  fetchEventsFromRelay,
  matchesFilter,
  relaysSeenOn,
} from './fetch';

export {
  type DryRunChangeDetail,
  type DryRunEntry,
  DRY_RUN_CHANGE_EVENT,
  clearDryRunEntries,
  getDryRunEntries,
  isDryRun,
  removeDryRunEntries,
  setDryRun,
} from './dryRun';
export { type DryRunFile, dryRunFile, dryRunFilesIn, isDryRunFile } from './dryRunFiles';
export { uploadDryRunFilesOf } from './dryRunUpload';
export { fetchBlob } from './fetchBlob';
export {
  addressOf,
  type DryRunPublishResult,
  dryRunBundle,
  dryRunEvents,
  newerOnRelays,
  publishDryRunEntries,
} from './dryRunPublish';
export {
  type PublishCapture,
  type PublishCaptureOptions,
  type PublishSignedOptions,
  publishCapture,
  publishSignedEvents,
  type SignedEntry,
  type SignedPublishResult,
  setPublishCapture,
} from './publishSigned';

export {
  type ListOptions,
  type ListTag,
  listAddressOf,
  MAX_LIST_VALUES,
  resolveLists,
} from './nostrLists';
export {
  needsResolving,
  type PeopleSource,
  parsePeople,
  resolvePeople,
  toPubkey,
} from './people';
export {
  INDEXER_RELAYS,
  fetchUserRelays,
  getPublishRelays,
  relayListUrls,
  publishRelayListUrls,
} from './relays';
export {
  type NostrProfile,
  type ProfileOptions,
  clearProfileCache,
  fetchProfile,
  fetchProfiles,
  getCachedProfile,
  newestProfiles,
  allowedRelayHints,
  setRelayHintFilter,
} from './profiles';
