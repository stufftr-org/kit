/**
 * @stufftr/render - Loading a post shown by its address (#698), as `StrPost` in view mode does:
 * its versions (a domain's kind reader's, e.g. every author's version of a wiki page; else the
 * address's), the one shown (the reader's pick, else the newest), its post type (`StrPost`'s
 * `postType`, else `postTypeFor`) and its values (given, the reader's, else read with the post type).
 */

import type { Spec } from '@json-render/core';
import type { ActionOutput } from '@stufftr/manifest/actionTypes';
import { kindPostType } from '@stufftr/manifest/kindPostTypes';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { readerForKind } from '@stufftr/plugins/kindReaders';
import type { SignedEvent } from '@stufftr/signer';
import { loadManifestAt } from './byAddress';
import { loadPostAt, newestVersion, type PostView, postTypeFor, postView } from './postAt';

/** A post shown by its address: its post type's body and its view */
export interface PostPage {
  spec: Spec;
  post?: NostrPostManifest;
  output?: ActionOutput;
  view: PostView;
  /** Its versions, and the one shown */
  events: SignedEvent[];
  shown: SignedEvent;
  /** Its values were read from the shown event with its post type (not given, not a reader's) */
  read: boolean;
}

export interface PostPageInput {
  address?: string;
  /** Its versions as the app has them (instead of loading `address`) */
  events?: SignedEvent[];
  /** The version shown */
  shown?: SignedEvent;
  /** Its values, when the app reads its kind itself */
  values?: Record<string, unknown>;
  postType?: string;
  relays?: string[];
}

/** A post's versions: given, a domain reader's for its kind, else the address's */
async function versionsOf(input: PostPageInput, kind: number | undefined): Promise<SignedEvent[]> {
  if (input.events) return input.events;
  const reader = kind === undefined ? undefined : readerForKind(kind);
  const address = input.address ?? '';
  if (!reader?.versions) return loadPostAt(address, input.relays);
  return (await reader.versions(address, input.relays).catch(() => [])) as SignedEvent[];
}

/**
 * The post type it is drawn with: `postType`, else the one it names. A kind 1 post whose own isn't
 * found (no longer published, or in a format from before this one) is still text to read: a note.
 */
async function typeOf(input: PostPageInput, shown: SignedEvent | undefined) {
  const load = (ref: string) => loadManifestAt(ref, input.relays).catch(() => undefined);
  const ref = input.postType ?? (shown && postTypeFor(shown));
  const loaded = ref ? await load(ref) : undefined;
  if (loaded?.spec || input.postType || shown?.kind !== 1) return loaded;
  return load(kindPostType(1).id);
}

/** Loads a post's page; null when it or its post type couldn't be loaded */
export async function loadPostPage(input: PostPageInput): Promise<PostPage | null> {
  const kind = Number((input.address ?? '').split(':')[0]) || input.events?.[0]?.kind;
  const reader = kind === undefined ? undefined : readerForKind(kind);
  const events = await versionsOf(input, kind);
  const shown =
    input.shown ?? (reader?.pick?.(events) as SignedEvent | undefined) ?? newestVersion(events);
  const loaded = await typeOf(input, shown);
  if (!shown || !loaded?.post || !loaded.spec) return null;
  const values = input.values ?? reader?.values?.(shown, loaded.post);
  const view = postView(events, loaded.post, { shown, ...(values ? { values } : {}) });
  if (!view) return null;
  const { spec, post, output } = loaded;
  return { spec, post, output, view, events, shown, read: !values };
}
