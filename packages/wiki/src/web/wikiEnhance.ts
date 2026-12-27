/**
 * <str-wiki-enhance> (#509): "Enhance with AI" on a wiki page's card (`event-header`), where the
 * app has AI fill (`@stufftr/ai/web`): opens the page to edit in a dialog, with AI fill over it.
 * That looks at other people's versions first, then an AI suggests what is missing or thin; the
 * user checks the form and publishes their own version, which the page then shows. Props: `target`
 * (the shown version's address), `manifest` (its post type). Parts: `button`, `dialog`, `header`.
 */

import type { NostrPostManifest } from '@stufftr/manifest/types';
import { type Action, actionsAt } from '@stufftr/plugins/actions';
import type { SignedEvent } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/dialog';
import { openComposerItem } from '@stufftr/web';
import { html, nothing } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { wikiEventToManifestData } from '../nip54';
import type { WikiEvent } from '../resolver';
import { forgetWikiPages, wikiPageAt } from '../wikiPageAt';
import { DEFAULT_WIKI_PAGE_MESSAGES, type WikiPageMessages } from './wikiPageMessages';
import { type PostAround, postsAround } from './wikiPostContext';

const AI_FILL = 'ai-fill';

/** The page's `StrPost`: the versions it shows */
type PagePost = PostAround & { events?: SignedEvent[]; shown?: SignedEvent; postType?: string };

@customElement('str-wiki-enhance')
export class StrWikiEnhance extends StrElement {
  static override styles = [...strStyles];

  @property() target?: string;
  @property({ attribute: false }) manifest?: NostrPostManifest;
  @property({ type: Array }) relays?: string[];
  @property({ attribute: false }) messages?: Partial<WikiPageMessages>;

  /** The version being enhanced, while the dialog is open */
  @state() _event?: WikiEvent;
  @state() _events: readonly WikiEvent[] = [];
  @query('str-post') _post?: HTMLElement;

  get _m(): WikiPageMessages {
    return { ...DEFAULT_WIKI_PAGE_MESSAGES, ...this.messages };
  }

  /** The `StrPost` showing the page: the outermost, which the app or `<str-wiki-page>` placed */
  get _page(): PagePost | undefined {
    return postsAround(this).slice(-1)[0];
  }

  async _open(): Promise<void> {
    if (!this.target) return;
    const page = await wikiPageAt(this.target, this.relays).catch(() => undefined);
    this._events = page?.events ?? [];
    this._event = page?.shown;
    await this.updateComplete;
    if (this._post) await openComposerItem(this._post, AI_FILL, { improve: true });
  }

  /** Published: the page around shows the new version, before the relays give it */
  _published(e: CustomEvent<{ events?: SignedEvent[] } | undefined>): void {
    e.stopPropagation();
    const [event] = e.detail?.events ?? [];
    const page = this._page;
    const older = this._events.filter((other) => other.pubkey !== event?.pubkey) as SignedEvent[];
    this._event = undefined;
    forgetWikiPages();
    if (!event || !page) return;
    page.events = [event, ...older];
    page.shown = event;
  }

  override render() {
    const { manifest, _event: event } = this;
    const hasAi = actionsAt('composer-menu').some((action: Action) => action.id === AI_FILL);
    // The page's card has it too: once is enough
    const root = this.getRootNode();
    const isInHeading = root instanceof ShadowRoot && root.host.localName === 'str-wiki-header';
    if (!manifest || !hasAi || isInHeading) return nothing;
    return html`<button
        type="button"
        class="str-button str-small"
        part="button"
        @click=${() => void this._open()}
      >
        ${this._m.enhance}
      </button>
      <str-dialog
        exportparts="dialog, header, button"
        heading=${this._m.enhanceHeading}
        .open=${!!event}
        @close=${(e: Event) => {
          // Not a dialog's inside the form
          if (e.target === e.currentTarget) this._event = undefined;
        }}
      >
        ${
          event
            ? html`<str-post
                mode="edit"
                .postType=${this._page?.postType}
                .event=${event}
                .values=${wikiEventToManifestData(event, manifest)}
                @str-post-published=${this._published}
              ></str-post>`
            : nothing
        }
      </str-dialog>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-wiki-enhance': StrWikiEnhance;
  }
}
