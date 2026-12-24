/**
 * @stufftr/web - <str-note-text>: plain text as Nostr clients show a note's (#698): links, images,
 * videos, #hashtags and `nostr:` references in place, mentioned people by name. The view of the
 * built-in `textarea` field, so a kind 1 note drawn from its post type reads as it did in the card.
 */

import {
  mentionedPubkeys,
  mentionRelayHints,
  tokenizeNoteContent,
} from '@stufftr/core/nostr/noteContent';
import type { NostrProfile } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
// The device's setting for relays named in content (its mentions' hints)
import '@stufftr/local/browser';
import { noteTextStyles } from './noteTextStyles';
import { fetchProfiles } from './signer';
import { DEFAULT_NOSTR_LINK_BASE, renderNoteContent } from './viewContent';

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

  override render() {
    const text = this._text;
    if (!text) return nothing;
    return renderNoteContent(tokenizeNoteContent(text), {
      nostrLinkBase: this.nostrLinkBase,
      profiles: this._profiles,
      ...(this.author ? { author: this.author } : {}),
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-note-text': StrNoteText;
  }
}
