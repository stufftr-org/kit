/**
 * @stufftr/plugin-wiki-entity - A picked entity's chip in <str-entity>
 *
 * A picked entity shows its name and slug; an unlinked one (no page yet, e.g. a performer read
 * from a post) shows its name with "Create page", which opens the create dialog with its name
 * and links filled in; one filled in there already says its page is published with the post, with
 * "Edit page" (#668). One whose page was found automatically says how, to check it in its
 * preview, where "It's them" / "Not them" confirm or drop the page (`renderMatchActions`).
 */

import { html, nothing, type TemplateResult } from 'lit';
import type { WikiEntityData } from './core';
import { isUnconfirmed } from './entityMatch';
import { createsPage } from './entityPage';
import type { WikiEntityMessages } from './pickerMessages';

export interface PickedChipActions {
  messages: WikiEntityMessages;
  onRemove: () => void;
  /** Creates the page of an unlinked entity, or edits the one filled in */
  /** Not given when the entity type isn't known: there is no form */
  onCreate?: () => void;
  /** The preview button of a picked entity */
  preview: (dTag: string) => unknown;
}

/** Whether the chip shows: an unlinked value without a name only keeps an event's links */
export const isShown = (entity: WikiEntityData): boolean =>
  !entity.unlinked || Boolean(entity.displayName);

export const renderPickedChip = (
  entity: WikiEntityData,
  { messages: m, onRemove, onCreate, preview }: PickedChipActions
): TemplateResult => html`
  <div
    class="selected ${entity.unlinked ? 'unlinked' : ''} ${isUnconfirmed(entity) ? 'unconfirmed' : ''}"
  >
    <span class="selected-name">${entity.displayName ?? entity.dTag}</span>
    ${
      entity.unlinked
        ? html`<span class="selected-slug">${entity.filled && createsPage(entity) ? m.pageWithPost : m.noPage}</span>
            ${onCreate ? html`<button type="button" class="chip-create str-button str-text str-small" part="button" @click=${onCreate}>${entity.filled ? m.editPage : m.createPage}</button>` : nothing}`
        : html`<span class="selected-slug"
              >${entity.match ? m.foundBy(entity.match.by) : entity.dTag}</span
            >${preview(entity.dTag)}`
    }
    <button type="button" class="clear-btn str-icon-button" part="button" @click=${onRemove} aria-label=${m.remove}>×</button>
  </div>
`;

export interface MatchActions {
  messages: WikiEntityMessages;
  onConfirm: () => void;
  onReject: () => void;
}

/** Under the preview of a page found automatically: is it this entity's? */
export const renderMatchActions = (
  entity: WikiEntityData | undefined,
  { messages: m, onConfirm, onReject }: MatchActions
): TemplateResult | typeof nothing =>
  entity && isUnconfirmed(entity)
    ? html`<div class="match-actions str-toolbar" part="actions">
        <button type="button" class="match-confirm str-button str-filled str-small" part="button primary" @click=${onConfirm}>${m.itsThem}</button>
        <button type="button" class="match-reject str-button str-small" part="button" @click=${onReject}>${m.notThem}</button>
      </div>`
    : nothing;
