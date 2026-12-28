/**
 * The post `StrPost` shows in view mode (#698): its post type's body drawn with its values inside
 * its card (<str-post-card>), the update comments applied; with `thread`, the post's own page
 * (`<str-post-address thread>`: the post drawn this way, then its comments and reactions).
 */

import { addressOfEvent } from '@stufftr/core/nostr/address';
import { destinationOf } from '@stufftr/local/private';
import { isEnvelope } from '@stufftr/manifest/envelope';
import { manifestOfEvent } from '@stufftr/manifest/envelopeNostr';
import { hostEventOf } from '@stufftr/posts';
import { withUpdateComments } from '@stufftr/render/pageUpdates';
import type { PostPage, PostPageInput } from '@stufftr/render/postPage';
import type { HostState } from '@stufftr/render/runtime';
import type { SignedEvent } from '@stufftr/signer';
import { html, nothing, type TemplateResult } from 'lit';
import type { PostMenuMessages } from '../postMenuMessages';
import './postCard';
import type { PostCardMessages } from './postCard';
import { takeEdit, withEdits } from './postEdits';
import type { PostPublishedDetail } from './postEvents';
import { postHiddenParts } from './postHidden';
import { lastingPostType } from './postManifest';
import type { PostMessages } from './postMessages';
import { linkRelaysPart } from './renderRelays';

/**
 * The page's `/host/event`, marked `private` when the post is in a private space: what its type
 * computes from it then never goes to relays the type names (review on #705)
 */
const privateIf = (
  event: HostState['event'],
  shown: SignedEvent | undefined
): HostState['event'] =>
  event && shown && destinationOf(shown) !== '' ? { ...event, private: true } : event;

/** A post's versions as `/host/event`, `private` when it is in a private space */
export const viewedEvent = (versions: readonly SignedEvent[], shown: SignedEvent) =>
  privateIf(hostEventOf(versions), shown);

/** What the page part reads of `StrPost` */
export interface PagePost extends HTMLElement {
  _page?: PostPage | null;
  _accepted: ReadonlySet<string>;
  _showEdited(): void;
  _loadPage(): Promise<void>;
  _m: PostMessages;
  address?: string;
  event?: SignedEvent;
  relays?: string[];
  events?: SignedEvent[];
  shown?: SignedEvent;
  values?: Record<string, unknown>;
  linkValue?: unknown;
  isPrivate?: boolean;
  postType?: string;
  manifest?: unknown;
  manifestRelays?: boolean;
  thread: boolean;
  editable: boolean;
  hideFields?: string[];
  interactionEvents?: SignedEvent[];
  trustedEditors?: string[];
  linkedEvents?: SignedEvent[];
  showTags: boolean;
  showKind: boolean;
  hideParts?: string[];
  menuMessages?: Partial<PostMenuMessages>;
  messages: Partial<PostMessages & PostCardMessages>;
}

/** What the page is loaded from */
export const pageInput = (post: PagePost): PostPageInput => ({
  address: post.address,
  events: post.events ?? (post.event ? [post.event] : undefined),
  shown: post.shown ?? post.event,
  values: post.values,
  postType: post.postType,
  relays: post.relays,
});

/** Tells the page around the post whether it could be loaded, and with what it is drawn */
export const tellLoaded = (post: PagePost, page: PostPage | null): void => {
  const detail = { found: page !== null, manifest: page?.post, values: page?.view.values };
  post.dispatchEvent(new CustomEvent('str-post-loaded', { detail }));
};

/**
 * The host of its `<str-render>`: the post as the page, with its `linkValue`; `private` when the
 * post is, or when the app says only a private post tells of it (`isPrivate`)
 */
export function pageHost(
  post: Pick<PagePost, 'linkValue' | 'isPrivate'>,
  page: Pick<PostPage, 'view' | 'shown'>
): HostState {
  const told = privateIf(page.view.event, page.shown);
  const event = told && post.isPrivate ? { ...told, private: true } : told;
  const value = post.linkValue;
  return { mode: 'view', event: value === undefined ? event : { ...event, value } };
}

/** The post's page with its comments and reactions: the thread draws the post itself */
function threadPart(post: PagePost): TemplateResult | typeof nothing {
  // An event that isn't addressable: by its id (#705 review)
  const shown = post._page?.view.event;
  const address = post.address ?? shown?.address ?? shown?.id ?? post.event?.id;
  if (!address) return nothing;
  void import('../addressView');
  // Its `.manifest` as written, else its post type; not this page's own ref of the manifest (#705)
  const envelope = isEnvelope(post.manifest) ? post.manifest : undefined;
  return html`<str-post-address
    thread
    .address=${address}
    .relays=${post.relays}
    .postType=${envelope ? undefined : lastingPostType(post)}
    .envelope=${envelope}
    .excludeFields=${post.hideFields}
    ?editable=${post.editable}
    .showTags=${post.showTags}
    .showKind=${post.showKind}
    .trustedEditors=${post.trustedEditors}
    .manifestRelays=${post.manifestRelays}
    .menuMessages=${post.menuMessages}
  ></str-post-address>`;
}

/** The manifest's own `hideParts`: its post type's `StrPost` props */
const manifestHideParts = (page: PostPage | null | undefined): unknown =>
  page
    ? (page.spec.elements[page.spec.root]?.props as { hideParts?: unknown })?.hideParts
    : undefined;

/** The post type the post names wasn't found: it says so above the post drawn by its kind */
export const typeNote = (post: { _m: PostMessages }, missing: string | undefined) =>
  missing
    ? html`<p class="str-message type-note" part="hint" role="note">${post._m.typeNotFound(missing)}</p>`
    : nothing;

export function renderPagePart(post: PagePost): TemplateResult | typeof nothing {
  const hidden = postHiddenParts(post, manifestHideParts(post._page));
  if (post.thread && !hidden.has('comments')) return threadPart(post);
  const loaded = post._page;
  if (loaded === null)
    return html`<p class="str-message str-error" part="error">${post._m.postNotLoaded}</p>
      ${linkRelaysPart(post, [post.address, post.postType], () => void post._loadPage())}`;
  if (!loaded) return html`<p class="str-hint">${post._m.loading}</p>`;
  // With what an edit on its card published, before the app has it (#691 round 8)
  const interactionEvents = withEdits(post, post.interactionEvents);
  const page = withUpdateComments(loaded, {
    interactionEvents,
    trustedEditors: post.trustedEditors,
    accepted: post._accepted,
  });
  // A manifest's own post: what it is, not an app's data as a note
  const manifest = manifestOfEvent(page.shown);
  if (manifest) void import('../manifestCard');
  const body = manifest
    ? html`<str-manifest-card
        exportparts="card, button"
        .manifest=${manifest}
        .address=${addressOfEvent(page.shown) ?? ''}
      ></str-manifest-card>`
    : html`${typeNote(post, loaded.missingType)}<str-compose-linked .relays=${post.relays}>
    <str-render
      .spec=${page.spec}
      .post=${page.post}
      .output=${page.output}
      .host=${pageHost(post, page)}
      .manifestRelays=${post.manifestRelays}
      .state=${{ post: page.view.values }}
    ></str-render>
  </str-compose-linked>`;
  // Inside another page's layout: the post's body without its frame
  if (hidden.has('card')) return body;
  return html`<str-post-card
    exportparts="card, header, avatar, badge, content"
    .event=${page.shown}
    .original=${loaded.shown}
    .post=${page.post}
    .postType=${post.postType}
    .linkedEvents=${post.linkedEvents}
    .interactionEvents=${interactionEvents}
    .trustedEditors=${post.trustedEditors}
    .accepted=${post._accepted}
    .messages=${post.messages}
    .menuMessages=${post.menuMessages}
    ?editable=${post.editable}
    .showTags=${post.showTags}
    .showKind=${post.showKind}
    .hiddenParts=${hidden}
    @str-post-published=${(e: CustomEvent<PostPublishedDetail>) => {
      takeEdit(post, loaded.shown, e.detail);
    }}
    @str-post-suggestions=${(e: CustomEvent<{ accepted: ReadonlySet<string> }>) => {
      post._accepted = e.detail.accepted;
    }}
  >
    ${body}
  </str-post-card>`;
}
