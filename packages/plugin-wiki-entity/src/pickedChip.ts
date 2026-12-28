/**
 * @stufftr/plugin-wiki-entity - A picked entity's chip in <str-entity>
 *
 * A picked entity shows its name and slug; an unlinked one (no page yet, e.g. a performer read
 * from a post) shows its name with "Create page", which opens the create dialog with its name
 * and links filled in; one filled in there already says its page is published with the post, with
 * "Edit page" (#668). In a post, a field below takes its links and ids (#982). One whose page was found automatically says how, to check it in its
 * preview, where "It's them" / "Not them" confirm or drop the page (`renderMatchActions`).
 */

import { shortUrl } from '@stufftr/core/helpers/url';
import { externalIdOfText } from '@stufftr/core/nostr/nip73';
import '@stufftr/ui/web/removable-chip';
import { html, nothing, type TemplateResult } from 'lit';
import type { WikiEntityData } from './core';
import { isUnconfirmed } from './entityMatch';
import type { WikiEntityMessages } from './pickerMessages';

export interface PickedChipActions {
  messages: WikiEntityMessages;
  onRemove: () => void;
  /** Creates the page of an unlinked entity, or edits the one filled in; not given when the type isn't known */
  onCreate?: () => void;
  /** Changes the links and ids of an entity without a page; not given where nothing would keep them */
  onIds?: (ids: string[]) => void;
  /** The preview button of a picked entity */
  preview: (dTag: string) => unknown;
}

/** Whether the chip shows: an unlinked value without a name only keeps an event's links */
export const isShown = (entity: WikiEntityData): boolean =>
  !entity.unlinked || Boolean(entity.displayName);

/** The links and ids of an entity without a page, and a field to add one: the post names it by them */
const idsRow = (
  { externalIds: ids }: WikiEntityData,
  m: WikiEntityMessages,
  onIds: (ids: string[]) => void
): TemplateResult => {
  const add = (e: Event) => {
    const input = e.target as HTMLInputElement;
    if (!input.value.trim()) return;
    const id = externalIdOfText(input.value);
    input.setCustomValidity(id ? '' : m.notAnId);
    if (!id) {
      input.reportValidity();
      return;
    }
    input.value = '';
    if (!ids.includes(id)) onIds([...ids, id]);
  };
  return html`<div class="ids">
    ${ids.map(
      (id) => html`<str-removable-chip
        label=${shortUrl(id)}
        @str-remove=${() => onIds(ids.filter((other) => other !== id))}
      ></str-removable-chip>`
    )}
    <input
      class="id-input str-input"
      part="input"
      placeholder=${m.addId}
      aria-label=${m.addId}
      autocomplete="off"
      @input=${(e: Event) => (e.target as HTMLInputElement).setCustomValidity('')}
      @change=${add}
    />
  </div>`;
};

export const renderPickedChip = (
  entity: WikiEntityData,
  { messages: m, onRemove, onCreate, onIds, preview }: PickedChipActions
): TemplateResult => html`
  <div
    class="selected ${entity.unlinked ? 'unlinked' : ''} ${isUnconfirmed(entity) ? 'unconfirmed' : ''}"
  >
    <span class="selected-name">${entity.displayName ?? entity.dTag}</span>
    ${
      entity.unlinked
        ? html`<span class="selected-slug">${entity.filled ? m.pageWithPost : m.noPage}</span>
            ${onCreate ? html`<button type="button" class="chip-create str-button str-text str-small" part="button" @click=${onCreate}>${entity.filled ? m.editPage : m.createPage}</button>` : nothing}`
        : html`<span class="selected-slug"
              >${entity.match ? m.foundBy(entity.match.by) : entity.dTag}</span
            >${preview(entity.dTag)}`
    }
    <button type="button" class="clear-btn str-icon-button" part="button" @click=${onRemove} aria-label=${m.remove}>×</button>
  </div>
  ${onIds && entity.unlinked && !entity.filled ? idsRow(entity, m, onIds) : nothing}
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
