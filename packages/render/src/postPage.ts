/**
 * @stufftr/render - Loading a post shown by its address (#698), as `StrPost` in view mode does:
 * its versions (a domain's kind reader's, e.g. every author's version of a wiki page; else the
 * address's), the one shown (the reader's pick, else the newest), its post type (`StrPost`'s
 * `postType`, else the event's, `loadEventPostType`: its kind's when the one it names isn't found)
 * and its values (given, the reader's, else read with the post type).
 */

import type { Spec } from '@json-render/core';
import { parseAddress } from '@stufftr/core/nostr/address';
import type { ActionOutput } from '@stufftr/manifest/actionTypes';
import { withHints } from '@stufftr/manifest/naddrHints';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { readerForKind } from '@stufftr/plugins/kindReaders';
import type { SignedEvent } from '@stufftr/signer';
import { loadEventPostType, loadManifestAt } from './byAddress';
import type { LoadedRender } from './load';
import { loadPostAt, newestVersion, type PostView, postView } from './postAt';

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
  /** The post type the event names, not found: it is drawn with its kind's (#691) */
  missingType?: string;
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
  if (!reader?.versions) return loadPostAt(address, withHints(address, input.relays));
  return (await reader.versions(address, input.relays).catch(() => [])) as SignedEvent[];
}

/** Loads a post's page; null when it or its post type couldn't be loaded */
export async function loadPostPage(input: PostPageInput): Promise<PostPage | null> {
  // `naddr1…` too (#705)
  const kind = parseAddress(input.address ?? '')?.kind ?? input.events?.[0]?.kind;
  const reader = kind === undefined ? undefined : readerForKind(kind);
  const events = await versionsOf(input, kind);
  const shown =
    input.shown ?? (reader?.pick?.(events) as SignedEvent | undefined) ?? newestVersion(events);
  if (!shown) return null;
  let loaded: LoadedRender | undefined;
  let missingType: string | undefined;
  if (input.postType) {
    loaded = await loadManifestAt(input.postType, input.relays).catch(() => undefined);
  } else {
    const found = await loadEventPostType(shown, input.relays).catch(() => undefined);
    loaded = found?.loaded;
    missingType = found?.missing;
  }
  if (!loaded?.post || !loaded.spec) return null;
  const values = input.values ?? reader?.values?.(shown, loaded.post);
  const view = postView(events, loaded.post, { shown, ...(values ? { values } : {}) });
  if (!view) return null;
  const { spec, post, output } = loaded;
  return {
    spec,
    post,
    output,
    view,
    events,
    shown,
    read: !values,
    ...(missingType ? { missingType } : {}),
  };
}
