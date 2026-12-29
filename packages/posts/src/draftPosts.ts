/**
 * The signed-in user's drafts as the posts they will be (#980): a list of posts shows them where
 * the published ones will be. Their events aren't signed and never leave the device: lists add
 * them when they draw (`draftsFor`), reads (`fetchEvents`) don't know them, so nothing is published
 * on top of a draft. One whose values can't be published yet has no event, but what is missing.
 */

import type { OutboxItem } from '@stufftr/local';
import { browserOutbox } from '@stufftr/local/browser';
import { getManifestAvailableKinds } from '@stufftr/manifest/manifestMappings';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import {
  type FetchFilter,
  knownPublicKey,
  matchesFilter,
  onKnownPublicKeyChange,
  type SignedEvent,
} from '@stufftr/signer';
import { draftForComposer, draftPublishOf } from './drafts';
import { MANIFEST_DRAFT } from './manifestDrafts';
import { buildPostEvents } from './postPublish';
import { withDraftFiles } from './shownFile';

export interface DraftPost {
  /** The outbox item it is kept in */
  item: OutboxItem;
  /** Its post type */
  post: NostrPostManifest;
  /** The post it will be: unsigned (`sig` is empty), its id only this device's; none: unfinished */
  event?: SignedEvent;
  /** The events published with it */
  linked: SignedEvent[];
  /** Why it can't be published yet, e.g. "Date is required" */
  problems: string[];
}

/** Loads a draft's post type (its address, or the manifest kept with it), with its plugins */
type LoadDraftType = (
  manifest: string | NostrPostManifest
) => Promise<NostrPostManifest | undefined>;

/** The draft as a post of `post`, dated when it was saved */
export function draftPostOf(item: OutboxItem, post: NostrPostManifest): DraftPost {
  const { draft, pubkey, updatedAt } = item;
  const { replyTo, format, extraTags } = draftPublishOf(item);
  const built = buildPostEvents(post, withDraftFiles(draft?.formData ?? {}), {
    pubkey,
    selectedFormatId: format ?? '',
    ...(typeof draft?.manifest === 'string' && draft.manifest.startsWith('30078:')
      ? { manifestRef: draft.manifest }
      : {}),
    ...(draft?.dTag ? { dTag: draft.dTag } : {}),
    ...(extraTags ? { extraTags } : {}),
    ...(draft?.aiDraft ? { aiDraft: true } : {}),
    ...replyTo,
  });
  if ('validationError' in built) {
    const error = built.validationError;
    const problems = [
      ...(error?.type === 'fields' ? Object.values(error.errors) : []),
      ...(error?.message ? [error.message] : []),
    ];
    return { item, post, linked: [], problems };
  }
  const [event, ...linked] = built.bundle.events.map(
    ({ kind, tags, content }, i): SignedEvent => ({
      id: `draft-${item.id}${i > 0 ? `-${i}` : ''}`,
      pubkey,
      created_at: updatedAt,
      kind,
      tags,
      content,
      sig: '',
    })
  );
  return { item, post, ...(event ? { event } : {}), linked, problems: [] };
}

/** Whether an unfinished draft would be among the posts asked for, as far as its type says */
function mayMatch({ item, post }: DraftPost, filter: FetchFilter): boolean {
  if (filter.ids) return false;
  if (
    filter.kinds &&
    !getManifestAvailableKinds(post).some((k) => (filter.kinds as number[]).includes(k))
  )
    return false;
  if (filter.authors && !filter.authors.includes(item.pubkey)) return false;
  const labels = (filter as Record<string, unknown>)['#l'] as string[] | undefined;
  return !labels || labels.includes(post.id);
}

/** The drafts that belong in a list of the posts asked for; a search is the relays' to answer */
export const draftsMatching = (
  drafts: readonly DraftPost[],
  filters: FetchFilter | readonly FetchFilter[]
): DraftPost[] => {
  const asked = [filters].flat().filter(({ search }) => !search) as FetchFilter[];
  return drafts.filter((draft) =>
    asked.some((filter) =>
      draft.event ? matchesFilter(draft.event, filter) : mayMatch(draft, filter)
    )
  );
};

// Module state: the drafts known on this page, each built once per version, and who hears changes
const built = new Map<string, DraftPost>();
let drafts: readonly DraftPost[] = [];
let isHidden = false;
let load: LoadDraftType | undefined;
let following: Promise<void> | undefined;
let reads = 0;
const listeners = new Set<() => void>();

const versionOf = ({ id, updatedAt, draft }: OutboxItem): string =>
  `${id} ${updatedAt} ${JSON.stringify(draft)}`;

/** One draft as the post it will be; undefined when its post type can't be loaded */
export async function draftPostFor(
  item: OutboxItem,
  loadType: LoadDraftType
): Promise<DraftPost | undefined> {
  const version = versionOf(item);
  const known = built.get(version);
  if (known) return known;
  const manifest = item.draft?.manifest as string | NostrPostManifest | undefined;
  const post = manifest && (await loadType(manifest).catch(() => undefined));
  if (!post) return undefined;
  // Its photos on this device can be drawn, and uploaded when it is published
  await draftForComposer(browserOutbox(), item);
  const draft = draftPostOf(item, post);
  built.set(version, draft);
  return draft;
}

async function read(): Promise<void> {
  const call = ++reads;
  const pubkey = knownPublicKey();
  const items = await browserOutbox().list(pubkey);
  const posts = items.filter(
    ({ state, draft }) =>
      state === 'draft' && draft && !draft.owner && draft.manifest !== MANIFEST_DRAFT
  );
  const own = pubkey ? posts : [];
  const found = (await Promise.all(own.map((item) => load && draftPostFor(item, load)))).flatMap(
    (draft) => draft ?? []
  );
  if (call !== reads) return;
  const versions = new Set(own.map(versionOf));
  for (const version of built.keys()) if (!versions.has(version)) built.delete(version);
  isHidden = !pubkey && posts.length > 0;
  drafts = found.sort((a, b) => b.item.updatedAt - a.item.updatedAt);
  for (const listener of listeners) listener();
}

/**
 * Follows the signed-in user's drafts from now on; `onChange` hears that they changed (also once
 * they are known). Returns the stop
 */
export function followDraftPosts(loadType: LoadDraftType, onChange: () => void): () => void {
  listeners.add(onChange);
  if (following) void following.then(() => listeners.has(onChange) && onChange());
  else {
    load = loadType;
    const again = () => {
      following = read().catch(() => undefined);
    };
    browserOutbox().subscribe(again);
    onKnownPublicKeyChange(again);
    again();
  }
  return () => listeners.delete(onChange);
}

/** Drafts are kept here, but whose isn't known yet: nobody is signed in, or the signer wasn't asked */
export const hasHiddenDrafts = (): boolean => isHidden;

/** The signed-in user's drafts (`followDraftPosts`) that belong in a list of the posts asked for */
export const draftsFor = (filters: FetchFilter | readonly FetchFilter[]): DraftPost[] =>
  draftsMatching(drafts, filters);

/** The draft an event stands for, if it is one */
export const draftOfEvent = (id: string | undefined): DraftPost | undefined =>
  id?.startsWith('draft-') ? drafts.find(({ event }) => event?.id === id) : undefined;
