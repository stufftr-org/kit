/**
 * @stufftr/web - <str-note-text>: plain text as Nostr clients show a note's (#698): links, images,
 * videos, #hashtags and `nostr:` references in place, mentioned people by name. The view of the
 * built-in `textarea` field, so a kind 1 note drawn from its post type reads as it did in the card.
 * A click on an image opens it in `<str-lightbox>`, with the text's other images and videos.
 */

import {
  mentionedPubkeys,
  mentionRelayHints,
  tokenizeNoteContent,
} from '@stufftr/core/nostr/noteContent';
import type { NostrProfile } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import type { LightboxSlide, StrLightbox } from '@stufftr/ui/web/lightbox';
import { html, nothing } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
// The device's setting for relays named in content (its mentions' hints)
import '@stufftr/local/browser';
import { noteTextStyles } from './noteTextStyles';
import { fetchProfiles } from './signer';
import { DEFAULT_NOSTR_LINK_BASE, renderNoteContent } from './viewContent';

/** An image or video as it is drawn: one that failed may come from another server by now */
const slideOf = (drawn: Element): LightboxSlide => {
  const media = drawn instanceof HTMLVideoElement ? 'video' : 'image';
  const shown = media === 'video' ? drawn : drawn.querySelector('img');
  return { url: shown?.getAttribute('src') ?? '', media };
};

@customElement('str-note-text')
export class StrNoteText extends StrElement {
  static override styles = [...strStyles, noteTextStyles];

  /** The text */
  @property({ attribute: false }) value: unknown;
  /** Its author: their Blossom servers are tried when an image fails to load */
  @property() author?: string;
  /** Where `nostr:` references link to; the NIP-19 entity is appended */
  @property({ attribute: 'nostr-link-base' }) nostrLinkBase = DEFAULT_NOSTR_LINK_BASE;

  @state() _profiles: ReadonlyMap<string, NostrProfile> = new Map();
  /** The lightbox is there once an image was opened */
  @state() _hasOpened = false;
  @query('str-lightbox') _lightbox?: StrLightbox;

  get _text(): string {
    return typeof this.value === 'string' ? this.value : '';
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('value')) void this._loadProfiles();
  }

  /** The names of the people the text mentions (`nostr:npub…`) */
  async _loadProfiles(): Promise<void> {
    const text = this._text;
    const tokens = tokenizeNoteContent(text);
    const pubkeys = mentionedPubkeys(tokens);
    if (pubkeys.length === 0) return;
    const profiles = await fetchProfiles(pubkeys, { hints: mentionRelayHints(tokens) });
    if (this._text === text) this._profiles = profiles;
  }

  async _openImage(image: Element): Promise<void> {
    await import('@stufftr/ui/web/lightbox');
    this._hasOpened = true;
    await this.updateComplete;
    const drawn = [...this.renderRoot.querySelectorAll('.note-media')];
    if (!this._lightbox) return;
    this._lightbox.slides = drawn.map(slideOf);
    await this._lightbox.open(drawn.indexOf(image));
  }

  override render() {
    const text = this._text;
    if (!text) return nothing;
    const content = renderNoteContent(tokenizeNoteContent(text), {
      openImage: (image) => void this._openImage(image),
      nostrLinkBase: this.nostrLinkBase,
      profiles: this._profiles,
      ...(this.author ? { author: this.author } : {}),
    });
    return html`${content}${
      this._hasOpened
        ? html`<str-lightbox exportparts="dialog, button, media"></str-lightbox>`
        : nothing
    }`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-note-text': StrNoteText;
  }
}
