/**
 * Drafts of manifests (#942): a manifest saved before it is published is a draft of the outbox
 * like any other, its form data the manifest itself. While followed, the signed-in user's are known
 * on this device at the address they will have (`registerManifestAt`), so a menu, a page and a post
 * use them as they use published ones; a draft of one that is published already wins over it, for
 * its author only.
 */

import { addressParts } from '@stufftr/core/nostr/address';
import type { OutboxItem } from '@stufftr/local';
import { browserOutbox } from '@stufftr/local/browser';
import { type Envelope, isEnvelope } from '@stufftr/manifest/envelope';
import { canonicalAddress, registerManifestAt } from '@stufftr/manifest/lookup';
import { MANIFEST_D_TAG_PREFIX, NIP78_KIND } from '@stufftr/manifest/nip78';
import { knownPublicKey, onKnownPublicKeyChange } from '@stufftr/signer';
import { saveDraftItem } from './drafts';

/** The post type of such a draft (`OutboxDraft.manifest`): the manifest editor opens it */
export const MANIFEST_DRAFT = 'stufftr-manifest';

export interface ManifestDraft {
  /** The address it will have once published */
  address: string;
  manifest: Envelope;
  /** The outbox's draft it is in: saving it again replaces that one */
  draftId: string;
}

/** The manifest a draft holds, when it is a draft of one that has an id */
export function manifestDraftOf(
  item: Pick<OutboxItem, 'id' | 'draft' | 'pubkey'>
): ManifestDraft | undefined {
  const manifest = item.draft?.manifest === MANIFEST_DRAFT ? item.draft.formData : undefined;
  if (!isEnvelope(manifest) || typeof manifest.id !== 'string' || !manifest.id.trim()) return;
  const address = `${NIP78_KIND}:${item.pubkey}:${MANIFEST_D_TAG_PREFIX}${manifest.id.trim()}`;
  return { address, manifest, draftId: item.id };
}

// Module state: the drafts known on this page, by address, and the read that follows them
const known = new Map<string, { draft: ManifestDraft; json: string; forget: () => void }>();
let following: Promise<void> | undefined;
let reads = 0;

async function read(): Promise<void> {
  const call = ++reads;
  const pubkey = knownPublicKey();
  // The newest first: of two drafts of one manifest that one is used
  const items = pubkey ? await browserOutbox().list(pubkey) : [];
  if (call !== reads) return;
  const drafts = new Map<string, ManifestDraft>();
  for (const item of [...items].sort((a, b) => b.updatedAt - a.updatedAt)) {
    const draft = manifestDraftOf(item);
    if (draft && !drafts.has(draft.address)) drafts.set(draft.address, draft);
  }
  for (const [address, { forget }] of known) {
    if (drafts.has(address)) continue;
    known.delete(address);
    forget();
  }
  for (const [address, draft] of drafts) {
    const json = JSON.stringify(draft.manifest);
    if (known.get(address)?.json === json) continue;
    known.set(address, { draft, json, forget: registerManifestAt(address, draft.manifest) });
  }
}

/** Follows the signed-in user's drafts of manifests from now on; resolves once they are known */
export function followManifestDrafts(): Promise<void> {
  if (!following) {
    const again = () => {
      following = read().catch(() => undefined);
    };
    browserOutbox().subscribe(again);
    onKnownPublicKeyChange(again);
    again();
  }
  return following ?? Promise.resolve();
}

/** The drafts of manifests known now (`followManifestDrafts`) */
export const manifestDrafts = (): ManifestDraft[] => [...known.values()].map(({ draft }) => draft);

/** Whether what is known at this address is the user's draft */
export const isManifestDraft = (address: string): boolean => known.has(canonicalAddress(address));

/**
 * Before a manifest is read by its address: when it is the signed-in user's own, a draft of it is
 * known first. Anybody else's costs nothing: no outbox is opened for it
 */
export async function knowOwnDraft(address: string): Promise<void> {
  const author = addressParts(canonicalAddress(address))?.pubkey;
  if (author && author === knownPublicKey()) await followManifestDrafts();
}

/**
 * Keeps a manifest as a draft of whoever is signed in, e.g. one a link brought; its address, or
 * undefined while no one is or it has no id
 */
export async function saveManifestDraft(manifest: Envelope): Promise<string | undefined> {
  const pubkey = knownPublicKey();
  if (!pubkey) return undefined;
  const title = manifest.metadata?.name ?? manifest.id;
  const draft = { pubkey, manifest: MANIFEST_DRAFT, formData: { ...manifest }, title };
  if (!manifestDraftOf({ id: '', pubkey, draft })) return undefined;
  const saved = manifestDraftOf(await saveDraftItem(browserOutbox(), draft));
  await followManifestDrafts();
  await following;
  return saved?.address;
}
