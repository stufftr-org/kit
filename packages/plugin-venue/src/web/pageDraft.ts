/**
 * <str-venue-page-draft> (#509): "Draft its page with AI" for a place without a wiki page, where
 * the app has AI fill (`@stufftr/ai/web`): the page as it would be created from OpenStreetMap,
 * opened to edit in a dialog with AI fill over it. The user checks the form and publishes the page;
 * a place that got a page meanwhile is never overwritten. Dispatches `wiki-entity-created` with
 * `{ dTag, pubkey, displayName }`. Parts: `button`, `dialog`, `header`.
 */

import { type ManifestReference, resolveManifestRef } from '@stufftr/manifest/registered';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { contractPublish } from '@stufftr/plugins/publish';
import { publishEvent, type SignedEvent } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/dialog';
import { hasComposerItem, openComposerItem } from '@stufftr/web';
import type { Publisher } from '@stufftr/web/render';
import { type CreatedEntity, wikiEventToManifestData } from '@stufftr/wiki';
import { html, nothing } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import type { VenueData } from '../core';
import { asWikiEvent, placePage } from '../placeDetail';
import { CREATE_VENUE_PAGE, createVenuePageAction } from '../venueActions';
import { venuePageField } from '../wikiEntity';
import { syncVenueEntity } from '../wikiSync';
import { DEFAULT_VENUE_DRAFT_MESSAGES, type VenueDraftMessages } from './venueMessages';

const AI_FILL = 'ai-fill';

/** Whether the app can draft a page: it has AI fill */
export const canDraftPages = (): boolean => hasComposerItem(AI_FILL);

/** The page being drafted */
interface Draft {
  venue: VenueData;
  manifest: NostrPostManifest;
  values: Record<string, unknown>;
}

@customElement('str-venue-page-draft')
export class StrVenuePageDraft extends StrElement {
  static override styles = [...strStyles];

  @property({ attribute: false }) place?: VenueData;
  /** The entity type of its page: its manifest, or the id or address of one */
  @property({ attribute: false }) reference?: ManifestReference;
  @property({ attribute: false }) relays?: string[];
  @property({ attribute: false }) messages?: Partial<VenueDraftMessages>;

  @state() _draft?: Draft;
  @state() _busy = false;
  @state() _error?: string;
  @query('str-post') _post?: HTMLElement;

  get _m(): VenueDraftMessages {
    return { ...DEFAULT_VENUE_DRAFT_MESSAGES, ...this.messages };
  }

  _created({ pubkey, dTag }: { pubkey: string; dTag: string }): void {
    const displayName = this.place?.name?.split(',')[0]?.trim() || undefined;
    this.dispatchEvent(
      new CustomEvent<CreatedEntity>('wiki-entity-created', {
        detail: { pubkey, dTag, displayName },
        bubbles: true,
        composed: true,
      })
    );
  }

  async _open(): Promise<void> {
    if (!this.place) return;
    this._busy = true;
    this._error = undefined;
    try {
      const manifest = await resolveManifestRef(this.reference, this.relays);
      if (!manifest) throw new Error(this._m.noType);
      const page = await placePage(this.place, { manifest, relays: this.relays });
      if (page?.kind !== 'draft') throw new Error(this._m.exists);
      const values = wikiEventToManifestData(asWikiEvent(page.event), manifest);
      this._draft = { venue: page.venue, manifest, values };
      await this.updateComplete;
      if (this._post) await openComposerItem(this._post, AI_FILL, { improve: true });
    } catch (error) {
      this._error = error instanceof Error ? error.message : String(error);
    } finally {
      this._busy = false;
    }
  }

  /** Publishes the form as the venue's page, with the tags it is found by */
  _publisher: Publisher = async ({ values, dTag, eventTitle, aiDraft }) => {
    const { venue, manifest } = this._draft as Draft;
    const events: SignedEvent[] = [];
    // The user asked for the page: published within `create-venue-page`'s output contract
    const publish = contractPublish(
      createVenuePageAction.output,
      createVenuePageAction.label ?? CREATE_VENUE_PAGE,
      async (event, relays) => {
        const signed = await publishEvent(event, relays);
        events.push(signed);
        return signed;
      }
    );
    await syncVenueEntity(venue, venuePageField(this.reference ?? manifest), {
      sync: true,
      publish,
      relays: this.relays,
      written: { values, dTag, title: eventTitle, aiDraft },
    });
    if (events.length === 0) return { refused: { errors: {}, message: this._m.exists } };
    return { events, afterPublishErrors: [] };
  };

  _published(e: CustomEvent<{ events?: SignedEvent[] } | undefined>): void {
    e.stopPropagation();
    const [event] = e.detail?.events ?? [];
    const dTag = event?.tags.find((tag) => tag[0] === 'd')?.[1];
    this._draft = undefined;
    if (event && dTag) this._created({ pubkey: event.pubkey, dTag });
  }

  override render() {
    if (!this.place || !canDraftPages()) return nothing;
    const { reference, _draft: draft, _m: m } = this;
    return html`<button
        type="button"
        class="str-button str-small"
        part="button"
        ?disabled=${this._busy}
        @click=${() => void this._open()}
      >
        ${this._busy ? m.drafting : m.draft}
      </button>
      ${this._error ? html`<div class="str-message str-error" part="error">${this._error}</div>` : nothing}
      <str-dialog
        exportparts="dialog, header, button"
        heading=${m.draftHeading}
        .open=${!!draft}
        @close=${(e: Event) => {
          // Not a dialog's inside the form
          if (e.target === e.currentTarget) this._draft = undefined;
        }}
      >
        ${
          draft
            ? html`<str-post
                mode="compose"
                .postType=${typeof reference === 'string' ? reference : draft.manifest.id}
                .values=${draft.values}
                .space=${''}
                .publisher=${this._publisher}
                @str-post-published=${this._published}
              ></str-post>`
            : nothing
        }
      </str-dialog>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-venue-page-draft': StrVenuePageDraft;
  }
}
