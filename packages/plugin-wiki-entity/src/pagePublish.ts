/**
 * @stufftr/plugin-wiki-entity - <str-wiki-entity-publish>: next to the publish button
 * (publishSummaryTagName), a checkbox per picked entity without a page: create its page when the
 * post is published (`createPage`, see `createEntityPage`). Ticked for entities with links; one
 * known only by its name is left for the user to tick; one filled in in the picker's dialog is ticked.
 * Unticked, a post names it with its ids (ADR-0032). Pages found automatically and not checked
 * yet are listed too (`match`), to check in the picker's preview.
 */

import { refIds } from '@stufftr/manifest/refValues';
import type { PostField } from '@stufftr/plugins/types';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { namesWithoutPage, pickedEntities, type WikiEntityData } from './core';
import { isUnconfirmed } from './entityMatch';
import { createsPage } from './entityPage';
import { DEFAULT_WIKI_ENTITY_MESSAGES, type WikiEntityMessages } from './pickerMessages';

@customElement('str-wiki-entity-publish')
export class StrWikiEntityPublish extends StrElement {
  static override styles = [
    ...strStyles,
    css`
    :host { display: block; margin: 0.75rem 0; font-size: var(--str-text-md); }
    .pages {
      gap: 0;
    }
    label { display: flex; align-items: center; gap: 0.4rem; font-weight: 500; }
    .hint { margin: 0.15rem 0 0.5rem 1.4rem; color: var(--str-color-on-surface-variant); }
    .check { margin-bottom: 0.4rem; color: var(--str-color-warning); }

  `,
  ];

  /** The picker's value: its list of entities (a single one is read as one) */
  @property({ attribute: false }) value: WikiEntityData | WikiEntityData[] | null = null;
  @property({ attribute: false }) field: PostField | null = null;
  /** Overrides for the user-facing text */
  @property({ attribute: false }) messages?: Partial<WikiEntityMessages>;

  private _toggle(entity: WikiEntityData, createPage: boolean): void {
    const update = (e: WikiEntityData) => (e === entity ? { ...e, createPage } : e);
    const value = Array.isArray(this.value) ? this.value.map(update) : update(entity);
    this.dispatchEvent(
      new CustomEvent('str-value-changed', { detail: { value }, bubbles: true, composed: true })
    );
  }

  override render() {
    const m = { ...DEFAULT_WIKI_ENTITY_MESSAGES, ...this.messages };
    const picked = pickedEntities(this.value);
    // A wiki page can't name an entity without a page: one filled in there always gets it
    const optional = namesWithoutPage(this.field ?? undefined);
    const withoutPage = picked.filter(
      (e) => e.unlinked && e.displayName && (optional || !e.filled)
    );
    const unconfirmed = picked.filter(isUnconfirmed);
    if (!withoutPage.length && !unconfirmed.length) return nothing;
    return html`<div class="pages str-card" part="card">
      ${unconfirmed.map(
        (entity) =>
          html`<div class="check">${m.checkFound(entity.displayName ?? entity.dTag)}</div>`
      )}
      ${withoutPage.map(
        (entity) => html`<label>
            <input
              type="checkbox"
              .checked=${createsPage(entity)}
              @change=${(e: Event) => this._toggle(entity, (e.target as HTMLInputElement).checked)}
            />
            ${m.createOnPublish(entity.displayName ?? '')}
          </label>
          ${refIds(entity).length || entity.filled ? nothing : html`<div class="hint">${m.nameOnly}</div>`}`
      )}
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-wiki-entity-publish': StrWikiEntityPublish;
  }
}
