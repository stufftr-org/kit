/**
 * Note text in `StrPost`'s card: links, images, videos, #hashtags and `nostr:`
 * references in place, the way other Nostr clients show a kind 1 note.
 */

import { shortUrl } from '@stufftr/core/helpers/url';
import { blossomFallbacks, blossomHash } from '@stufftr/core/nostr/blossom';
import { kindOfAddress } from '@stufftr/core/nostr/comments';
import { decodeNaddr } from '@stufftr/core/nostr/nip19';
import type { NoteToken } from '@stufftr/core/nostr/noteContent';
import { viewForKind, viewForLink } from '@stufftr/plugins/views';
import { loadShownUrl, shownUrl } from '@stufftr/posts/browser';
import { fetchBlossomServers, type NostrProfile } from '@stufftr/signer';
import { html, nothing, type TemplateResult } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { until } from 'lit/directives/until.js';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';

/** Where `nostr:` references link to by default (a NIP-19 entity is appended) */
export const DEFAULT_NOSTR_LINK_BASE = 'https://njump.me/';

const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** Light markdown (bold, italic, code, headings) over already-escaped text */
const formatMarkdown = (escaped: string): string =>
  escaped
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code class="note-code">$1</code>')
    .replace(/^### (.*?)$/gm, '<h4 class="note-heading">$1</h4>')
    .replace(/^## (.*?)$/gm, '<h3 class="note-heading">$1</h3>')
    .replace(/^# (.*?)$/gm, '<h2 class="note-heading">$1</h2>')
    .replace(/\n/g, '<br>');

/** `npub1abcdef…` → `npub1abc…wxyz` */
const shortNostrId = (id: string): string =>
  id.length > 20 ? `${id.slice(0, 12)}…${id.slice(-6)}` : id;

export type NoteContentOptions = {
  /** Where `nostr:` references link to; the NIP-19 entity is appended */
  nostrLinkBase?: string;
  /** Profiles of mentioned pubkeys, shown as `@name` */
  profiles?: ReadonlyMap<string, NostrProfile>;
  /** The post's author: their Blossom servers are tried when an image fails to load */
  author?: string;
  /** Opens an image large; without it, and in a new tab or window, its link does */
  openImage?: (image: Element) => void;
};

/** `@name` for a mentioned profile, else the short NIP-19 id */
const nostrLabel = (
  token: Extract<NoteToken, { type: 'nostr' }>,
  profiles: ReadonlyMap<string, NostrProfile> | undefined
): string => {
  const profile = token.pubkey ? profiles?.get(token.pubkey) : undefined;
  const name = profile?.display_name || profile?.name;
  return name ? `@${name}` : shortNostrId(token.id);
};

/**
 * An image that failed: the same file (by its Blossom hash) on the author's other servers
 * (their kind 10063 list), one after another
 */
const tryOtherServers = async (e: Event, author: string | undefined): Promise<void> => {
  const img = e.target as HTMLImageElement;
  const original = img.dataset.original ?? img.getAttribute('src') ?? '';
  if (!author || !blossomHash(original)) return;
  img.dataset.original = original;
  const tried = Number(img.dataset.tried ?? 0);
  const servers = await fetchBlossomServers(author).catch(() => []);
  const next = blossomFallbacks(original, servers)[tried];
  if (!next) return;
  img.dataset.tried = String(tried + 1);
  img.src = next;
};

/** Where a photo or video is drawn from: its URL, or once loaded (kept on the device in test mode) */
const shownSrc = (url: string, author: string | undefined) =>
  shownUrl(url) ?? until(loadShownUrl(url, author), nothing);

/** A plain click opens it large; Ctrl, Shift or the middle button stay the link's */
const openLarge = (e: MouseEvent, { openImage }: NoteContentOptions): void => {
  if (!openImage || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  openImage(e.currentTarget as Element);
};

const renderToken = (token: NoteToken, options: NoteContentOptions): TemplateResult => {
  switch (token.type) {
    case 'text':
      return html`${unsafeHTML(formatMarkdown(escapeHtml(token.text)))}`;
    case 'url':
      if (token.media === 'image') {
        const src = shownSrc(token.url, options.author);
        return html`<a
          class="note-media"
          href=${src}
          target="_blank"
          rel="noopener noreferrer"
          @click=${(e: MouseEvent) => openLarge(e, options)}
          ><img
            part="media"
            src=${src}
            alt=""
            loading="lazy"
            referrerpolicy="no-referrer"
            @error=${(e: Event) => void tryOtherServers(e, options.author)}
        /></a>`;
      }
      if (token.media === 'video') {
        return html`<video class="note-media" part="media" src=${shownSrc(token.url, options.author)} controls preload="metadata"></video>`;
      }
      return renderLink(token.url);
    case 'hashtag':
      return html`<span class="note-hashtag">#${token.tag}</span>`;
    case 'nostr': {
      // An event a domain package shows (calendar event, list, wiki page): its view, not a link
      const address = token.id.startsWith('naddr1') ? decodeNaddr(token.id) : undefined;
      const view = address ? viewForKind(kindOfAddress(address) ?? 0) : undefined;
      if (address && view?.tagName) {
        const tag = unsafeStatic(view.tagName);
        return staticHtml`<${tag} class="note-embed" .address=${address}></${tag}>`;
      }
      return html`<a
        class="note-link"
        href=${`${options.nostrLinkBase ?? DEFAULT_NOSTR_LINK_BASE}${token.id}`}
        target="_blank"
        rel="noopener noreferrer"
        title=${token.id}
        >${nostrLabel(token, options.profiles)}</a
      >`;
    }
  }
};

/** A link: the view a plugin registered for it (e.g. a YouTube player), else the link */
const renderLink = (url: string): TemplateResult => {
  const view = viewForLink(url);
  if (view?.tagName) {
    const tag = unsafeStatic(view.tagName);
    return staticHtml`<${tag} class="note-embed" .url=${url}></${tag}>`;
  }
  return html`<a class="note-link" href=${url} target="_blank" rel="noopener noreferrer"
    >${shortUrl(url)}</a
  >`;
};

export const renderNoteContent = (
  tokens: readonly NoteToken[],
  options: NoteContentOptions = {}
): TemplateResult =>
  html`<div class="note-text">${tokens.map((t) => renderToken(t, options))}</div>`;
