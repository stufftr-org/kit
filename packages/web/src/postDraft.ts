/**
 * <str-post-draft>: a draft among a list's posts (#980): marked as only the reader's, the post as
 * it will look or what it still needs, and its "⋯": edit, publish (to everyone or an open private
 * space), delete. Editing and publishing use the post's own form, with all its checks and
 * questions. `.draft` is a `DraftPost` of `@stufftr/posts/browser`. Parts: `header`, `badge`.
 */

import { spaces } from '@stufftr/local/private';
import { isEnvelope } from '@stufftr/manifest/envelope';
import type { OpenedDraft } from '@stufftr/posts';
import { type DraftPost, openDraft } from '@stufftr/posts/browser';
import { strExportParts } from '@stufftr/ui';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/confirm-dialog';
import '@stufftr/ui/web/menu-button';
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { composerDrawn } from './composerFiles';
import { removeDraft } from './composerOutbox';
import { DEFAULT_POST_DRAFT_MESSAGES, type PostDraftMessages } from './postDraftMessages';
import './render/postElement';

@customElement('str-post-draft')
export class StrPostDraft extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: block;
      }
      .head {
        display: flex;
        align-items: center;
        gap: var(--str-space-2);
      }
      .head .note {
        flex: 1;
      }
    `,
  ];

  @property({ attribute: false }) draft?: DraftPost;
  /** Overrides of DEFAULT_POST_DRAFT_MESSAGES (e.g. translations) */
  @property({ attribute: false }) messages: Partial<PostDraftMessages> = {};

  /** The draft opened in its form, and the private space chosen for it */
  @state() _opened?: OpenedDraft;
  @state() _asking = false;

  get _m(): PostDraftMessages {
    return { ...DEFAULT_POST_DRAFT_MESSAGES, ...this.messages };
  }

  override willUpdate(changed: Map<string, unknown>): void {
    const before = changed.get('draft') as DraftPost | undefined;
    // Another draft, or this one was saved from its form
    if (before && before !== this.draft) this._opened = undefined;
  }

  /** Opens its form; with `space` it is published there at once, unless the form has a question */
  async _open(space?: string): Promise<void> {
    if (!this.draft) return;
    const opened = await openDraft(this.draft.item);
    this._opened = { ...opened, ...(space !== undefined ? { space } : {}) };
    if (space === undefined) return;
    await this.updateComplete;
    const form = this.renderRoot.querySelector<HTMLElement>('str-post.form');
    if (form) (await composerDrawn(form, opened.prefill))?._submit();
  }

  _menu() {
    const m = this._m;
    const item = (label: string, run: () => void) =>
      html`<button type="button" class="str-menu-item" role="menuitem" @click=${run}>${label}</button>`;
    const isFinished = !!this.draft?.event;
    const open = spaces().filter((space) => !space.readonly);
    return html`<str-menu-button exportparts="button, menu" label=${m.menu}>
      ${item(m.edit, () => void this._open())}
      ${isFinished ? item(m.publishToEveryone, () => void this._open('')) : nothing}
      ${isFinished ? open.map(({ id, name }) => item(m.publishTo(name), () => void this._open(id))) : nothing}
      ${item(m.delete, () => {
        this._asking = true;
      })}
    </str-menu-button>`;
  }

  _form({ prefill, manifest, manifestRef, ...opened }: OpenedDraft) {
    return html`<str-post
        class="form"
        exportparts=${strExportParts}
        .mode=${'compose'}
        .postType=${manifestRef}
        .manifest=${isEnvelope(manifest) ? manifest : undefined}
        .values=${prefill}
        .dTag=${opened.dTag}
        .space=${opened.space}
        .aiDraft=${opened.aiDraft}
        .replyTo=${opened.replyTo}
        .format=${opened.format}
        .extraTags=${opened.extraTags}
        .draftId=${opened.draftId}
        .drafts=${true}
      ></str-post>
      <button type="button" class="str-button str-text" part="button" @click=${() => {
        this._opened = undefined;
      }}>${this._m.close}</button>`;
  }

  _post({ event, item, linked }: DraftPost) {
    if (!event) return html`<p>${item.title || this._m.untitled}</p>`;
    const { manifest } = item.draft ?? {};
    return html`<str-post
      exportparts=${strExportParts}
      .mode=${'view'}
      .postType=${typeof manifest === 'string' ? manifest : undefined}
      .manifest=${isEnvelope(manifest) ? manifest : undefined}
      .event=${event}
      .linkedEvents=${linked}
      .hideParts=${['menu', 'actions', 'updates', 'suggestions']}
    ></str-post>`;
  }

  override render() {
    const { draft, _opened: opened, _m: m } = this;
    if (!draft) return nothing;
    return html`<div class="head" part="header">
        <span class="str-badge str-primary" part="badge">${m.draft}</span>
        <span class="note str-hint">${draft.event ? m.onlyYou : m.unfinished(draft.problems)}</span>
        ${this._menu()}
      </div>
      ${opened ? this._form(opened) : this._post(draft)}
      <str-confirm-dialog
        exportparts="dialog, header, button"
        .open=${this._asking}
        heading=${m.deleteHeading}
        message=${m.deleteMessage}
        confirm-label=${m.delete}
        cancel-label=${m.cancel}
        variant="danger"
        @str-confirm=${() => {
          this._asking = false;
          void removeDraft(draft.item.id);
        }}
        @str-cancel=${() => {
          this._asking = false;
        }}
      ></str-confirm-dialog>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-post-draft': StrPostDraft;
  }
}
