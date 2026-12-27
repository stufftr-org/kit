/**
 * Where a post in `StrPost`'s card comes from (NIP-48 `proxy` tag): "Imported from
 * facebook.com", linking the source, for events imported or bridged from elsewhere (a gig from
 * a venue's page, a note bridged from Mastodon).
 */

import { proxyOf, sourceUrl } from '@stufftr/core/helpers/proxy';
import { siteOf } from '@stufftr/core/helpers/url';
import { isAiDraft } from '@stufftr/core/nostr/aiDraft';
import { html, nothing } from 'lit';

/**
 * User-facing text of the source line. Apps can override it with `StrPost`'s
 * `messages` property (e.g. translations).
 */
export interface SourceMessages {
  /** Before the source's site, e.g. "Imported from facebook.com" */
  importedFrom: (site: string) => string;
  /** A post an AI filled in parts of (ADR-0029) */
  aiDraft: string;
}

export const DEFAULT_SOURCE_MESSAGES: SourceMessages = {
  importedFrom: (site) => `Imported from ${site}`,
  aiDraft: 'Drafted with AI, checked by the author',
};

/** The source line of a post with a proxy tag; nothing without one */
export const renderSource = (tags: string[][], messages: SourceMessages) => {
  const source = proxyOf(tags);
  if (!source) return nothing;
  const url = sourceUrl(source);
  const site = url ? siteOf(url) : source.protocol;
  return html`<div class="view-source str-hint" part="source">
    ${
      url
        ? html`<a href=${url} target="_blank" rel="noopener noreferrer">${messages.importedFrom(site)}</a>`
        : messages.importedFrom(site)
    }
  </div>`;
};

/** Says that a post was drafted with AI; nothing for others */
export const renderAiDraft = (tags: string[][], messages: SourceMessages) =>
  isAiDraft({ tags })
    ? html`<div class="view-source str-hint" part="source">${messages.aiDraft}</div>`
    : nothing;
