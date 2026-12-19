/**
 * The post `StrPost` shows in view mode (#698): its post type's body drawn with its values inside
 * its card (<str-post-card>), the update comments applied; with `thread`, the post's own page
 * (`<str-post-address thread>`: the post drawn this way, then its comments and reactions).
 */

import type { NostrPostManifest } from '@stufftr/manifest/types';
import { withUpdateComments } from '@stufftr/render/pageUpdates';
import type { PostPage } from '@stufftr/render/postPage';
import type { SignedEvent } from '@stufftr/signer';
import { html, nothing, type TemplateResult } from 'lit';
import type { PostMenuMessages } from '../postMenuMessages';
import './postCard';
import type { PostCardMessages } from './postCard';
import type { PostMessages } from './postMessages';

/** What the page part reads of `StrPost` */
export interface PagePost extends HTMLElement {
  _page?: PostPage | null;
  _accepted: ReadonlySet<string>;
  _m: PostMessages;
  address?: string;
  event?: SignedEvent;
  relays?: string[];
  thread: boolean;
  editable: boolean;
  hideFields?: string[];
  interactionEvents?: SignedEvent[];
  trustedEditors?: string[];
  linkedEvents?: SignedEvent[];
  showTags: boolean;
  showKind: boolean;
  hideMenu: boolean;
  menuMessages?: Partial<PostMenuMessages>;
  messages: Partial<PostMessages & PostCardMessages>;
}

/** The post's page with its comments and reactions: the thread draws the post itself */
function threadPart(post: PagePost): TemplateResult | typeof nothing {
  const address = post.address ?? post._page?.view.event.address;
  if (!address) return nothing;
  void import('../addressView');
  return html`<str-post-address
    thread
    .address=${address}
    .relays=${post.relays}
    .manifest=${post._page?.post as NostrPostManifest | undefined}
    .excludeFields=${post.hideFields}
    ?editable=${post.editable}
  ></str-post-address>`;
}

export function renderPagePart(post: PagePost): TemplateResult | typeof nothing {
  if (post.thread) return threadPart(post);
  const loaded = post._page;
  if (loaded === null)
    return html`<p class="str-message str-error" part="error">${post._m.postNotLoaded}</p>`;
  if (!loaded) return html`<p class="str-hint">${post._m.loading}</p>`;
  const page = withUpdateComments(loaded, {
    interactionEvents: post.interactionEvents,
    trustedEditors: post.trustedEditors,
    accepted: post._accepted,
  });
  return html`<str-post-card
    exportparts="card, header, avatar, badge, content"
    .event=${page.shown}
    .original=${loaded.shown}
    .post=${page.post}
    .linkedEvents=${post.linkedEvents}
    .interactionEvents=${post.interactionEvents}
    .trustedEditors=${post.trustedEditors}
    .accepted=${post._accepted}
    .messages=${post.messages}
    .menuMessages=${post.menuMessages}
    ?editable=${post.editable}
    .showTags=${post.showTags}
    .showKind=${post.showKind}
    .hideMenu=${post.hideMenu}
    @str-post-suggestions=${(e: CustomEvent<{ accepted: ReadonlySet<string> }>) => {
      post._accepted = e.detail.accepted;
    }}
  >
    <str-compose-linked .relays=${post.relays}>
      <str-render
        .spec=${page.spec}
        .post=${page.post}
        .output=${page.output}
        .host=${{ mode: 'view', event: page.view.event }}
        .state=${{ post: page.view.values }}
      ></str-render>
    </str-compose-linked>
  </str-post-card>`;
}
