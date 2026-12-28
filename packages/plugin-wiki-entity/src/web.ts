/**
 * @stufftr/plugin-wiki-entity - Web Component
 *
 * <str-entity> — search-as-you-type selector for NIP-54 wiki entities.
 *
 * Flow:
 *   1. User types a query into the search box
 *   2. After minSearchLength chars, queries relays for matching 30818 events
 *   3. Results are displayed; user picks one
 *   4. On selection: runs resolver → creates WikiEntityData → dispatches 'str-value-changed'
 */

import { debounced } from '@stufftr/core/helpers/debounced';
import { dTagOf } from '@stufftr/core/nostr/tags';
import { drawnAs, getManifest, resolveManifestRef } from '@stufftr/manifest/registered';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import './entityView';
import './pagePublish';
import { DEFAULT_WIKI_RELAYS, defaultResolver } from '@stufftr/wiki';
import type { CreatedEntity, WikiEvent } from '@stufftr/wiki';
import { html, nothing } from 'lit';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/search-list';
import type { SearchListPick } from '@stufftr/ui/web/search-list';
import { customElement, property, state } from 'lit/decorators.js';
import '@stufftr/wiki/web';
import '@stufftr/web/post';
import { type Creating, creating, fillingPublisher, renderCreateBody } from './createDialog';
import {
  type EntityTypeAffixes,
  type WikiEntityData,
  type WikiEntityConfig,
  createTarget,
  entityDataOf,
  entityPrefill,
  entityTypeAffixes,
  entityTypeDTag,
  pickedEntities,
  pickerValue,
  takesSeveral,
  wikiEntityPickerPlugin,
} from './core';
import { DEFAULT_WIKI_ENTITY_MESSAGES, type WikiEntityMessages } from './pickerMessages';
import { needsPageLinks, withPageLinks } from './eventLinks';
import { renderModal } from './modal';
import { pageData } from './entityPage';
import { entityFromPageForm, type PageForm, plannedEntities, withEntity } from './pageDraft';
import { plannedHeading, plannedOption, resultOption } from './pickerResults';
import { confirmMatch, rejectMatch } from './entityMatch';
import { isShown, renderMatchActions, renderPickedChip } from './pickedChip';
import { type EntitySearchResult, searchEntities } from './search';
import type { PostField } from '@stufftr/plugins/types';
import { pickerStyles } from './webStyles';
import { registerAction } from '@stufftr/plugins/actions';
import { registerField } from '@stufftr/plugins/fields';
import { wikiEntityActions } from './entityActions';

export { StrWikiEntityView } from './entityView';

@customElement('str-entity')
export class StrEntity extends StrElement {
  static override styles = [...strStyles, pickerStyles];
  /** The field's entities (`ref[]`; a single one is read as one, `pickerValue`) */
  @property({ attribute: false })
  value?: WikiEntityData | WikiEntityData[];

  @property({ attribute: false })
  field?: { id: string; type?: string; required?: boolean; input?: Record<string, unknown> };

  /** The form's manifest and data (the composer's): pages filled in in other fields (#668) */
  @property({ attribute: false }) manifest?: NostrPostManifest;
  @property({ attribute: false }) formData?: Record<string, unknown>;

  /** Overrides for the picker's user-facing text (e.g. translations) */
  @property({ attribute: false })
  messages?: Partial<WikiEntityMessages>;

  @state() private _query = '';
  /** Resolved version of each matching entity and how many versions were found */
  @state() private _results: EntitySearchResult[] = [];
  /** d-tag of the entity shown in the preview overlay */
  @state() private _previewDTag?: string;
  @state() private _searching = false;
  /** The dropdown was closed with Escape; typing opens it again */
  @state() private _dismissed = false;
  /** Entity being created in the dialog */
  @state() private _creating?: Creating;
  private _searchSoon = debounced(() => void this._search(), 300);

  private _searchId = 0;

  private get _m(): WikiEntityMessages {
    return { ...DEFAULT_WIKI_ENTITY_MESSAGES, ...this.messages };
  }

  private get _config(): WikiEntityConfig {
    return (this.field?.input as WikiEntityConfig | undefined) ?? {};
  }

  private get _picked(): WikiEntityData[] {
    return pickedEntities(this.value);
  }

  private _emit(entities: WikiEntityData | WikiEntityData[] | undefined): void {
    const value = pickerValue(this.field, entities);
    this.value = value;
    this.dispatchEvent(
      new CustomEvent('str-value-changed', { detail: { value }, bubbles: true, composed: true })
    );
  }

  private get _minLen(): number {
    return this._config.minSearchLength ?? 2;
  }

  /** d-tag prefix/suffix of the picked entity type; empty if the manifest isn't known */
  private get _affixes(): EntityTypeAffixes {
    const manifest = getManifest(this._config.entityManifest);
    return manifest ? entityTypeAffixes(manifest) : { prefix: '', suffix: '' };
  }

  private get _relays(): string[] {
    return this._config.relays ?? DEFAULT_WIKI_RELAYS;
  }

  private _onInput(e: InputEvent): void {
    this._query = (e.target as HTMLInputElement).value;
    this._dismissed = false;
    this._searchSoon.cancel();

    if (this._query.length < this._minLen) {
      this._searchId++;
      this._searching = false;
      this._results = [];
      return;
    }

    // Show "Searching…" during the debounce so "No entities found" doesn't
    // flash before the query has even been sent.
    this._searching = true;
    this._searchSoon();
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('value')) void this._splitLinks();
  }

  /** An edited event's links back to their entities, so removing one removes its links */
  private async _splitLinks(): Promise<void> {
    const value = this.value;
    if (!Array.isArray(value) || !needsPageLinks(value)) return;
    const split = await withPageLinks(value, this._relays);
    if (this.value === value && split !== value) this._emit(split);
  }

  /** An entity manifest given by its published address: fetch it once, then re-render */
  override updated(changed: Map<string, unknown>): void {
    if (!changed.has('field')) return;
    const ref = this._config.entityManifest;
    if (ref && !getManifest(ref)) {
      // On the field's relays too (a wiki's, an app's own)
      void resolveManifestRef(ref, this._relays).then(
        (manifest) => manifest && this.requestUpdate()
      );
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._searchSoon.cancel();
    this._searchId++;
  }

  private async _search(): Promise<void> {
    const searchId = ++this._searchId;
    this._searching = true;
    try {
      const results = await searchEntities(this._query, {
        entityManifest: getManifest(this._config.entityManifest),
        relays: this._relays,
      });
      if (searchId !== this._searchId) return;
      this._results = results;
    } catch {
      if (searchId !== this._searchId) return;
      this._results = [];
    } finally {
      if (searchId === this._searchId) this._searching = false;
    }
  }

  private _onSelect(event: WikiEvent): void {
    const winner = defaultResolver([event]);
    if (!winner) return;

    const replaces = this._creating?.replaces;
    const picked = entityDataOf(winner);
    // A created page of an unlinked entity keeps the links the event had for it
    const entityData = replaces
      ? { ...picked, externalIds: [...new Set([...picked.externalIds, ...replaces.externalIds])] }
      : picked;

    this._results = [];
    this._query = '';
    if (!takesSeveral(this.field)) {
      this._emit(entityData);
      return;
    }
    const others = this._picked.filter(
      (e) => e !== replaces && (e.unlinked || e.dTag !== entityData.dTag)
    );
    this._emit([...others, entityData]);
  }

  /** Pages filled in in other fields of this type whose name has the query */
  private get _planned(): WikiEntityData[] {
    if (this._query.length < this._minLen || !this.field) return [];
    return plannedEntities(this.manifest, this.formData, this.field as PostField, this._query);
  }

  /** The same page as in the other field: created once, with the post */
  private _pickPlanned(entity: WikiEntityData): void {
    this._results = [];
    this._query = '';
    this._emit(takesSeveral(this.field) ? [...this._picked, entity] : entity);
  }

  /** The dropdown's option picked (Enter or a click): a planned page, else a found one */
  private _onPick(e: CustomEvent<SearchListPick>): void {
    const planned = this._planned;
    const { index } = e.detail;
    const entity = planned[index];
    const result = this._results[index - planned.length];
    if (entity) this._pickPlanned(entity);
    else if (result) this._onSelect(result.event);
  }

  /** Removes one picked entity (a list) or the selection */
  private _remove(entity: WikiEntityData): void {
    if (!takesSeveral(this.field)) {
      this._emit(undefined);
      return;
    }
    const rest = this._picked.filter((e) => e !== entity);
    this._emit(rest.length > 0 ? rest : undefined);
  }

  /** Opens the create dialog for an unlinked entity, with its name and links */
  private _createFor(entity: WikiEntityData): void {
    const prefill = (manifest: NostrPostManifest) => pageData(entity, manifest);
    this._creating = creating(this._config.entityManifest, prefill, entity) ?? this._creating;
  }

  private _renderPicked(entity: WikiEntityData) {
    return renderPickedChip(entity, {
      messages: this._m,
      onRemove: () => this._remove(entity),
      onCreate: getManifest(this._config.entityManifest) && (() => this._createFor(entity)),
      preview: (dTag) => this._previewButton(dTag),
    });
  }

  /**
   * Dispatches a cancelable `wiki-entity-create`; unless a host handles it
   * (preventDefault), opens a composer for the entity manifest, if known. If the
   * name's d-tag is taken, the composer asks for a distinguishing slug.
   */
  private _onCreateRequest(): void {
    const proceed = this.dispatchEvent(
      new CustomEvent('wiki-entity-create', {
        detail: { query: this._query, entityManifest: this._config.entityManifest },
        bubbles: true,
        composed: true,
        cancelable: true,
      })
    );
    if (!proceed) return;
    const prefill = (manifest: NostrPostManifest) => entityPrefill(manifest, this._query);
    this._creating = creating(this._config.entityManifest, prefill) ?? this._creating;
  }

  /** The d-tag "+ Create" will produce, when the type adds a prefix/suffix */
  private _createDTagHint() {
    const affixes = this._affixes;
    if (!affixes.prefix && !affixes.suffix) return nothing;
    return html`<span class="create-dtag">${entityTypeDTag(this._query, affixes)}</span>`;
  }

  /**
   * "+ Create" below the results, also when some entities matched (they may not
   * be the one the user wants). If the name's d-tag is taken, it offers to create
   * another entity with that name; the composer then asks for a distinct slug.
   */
  private _renderCreateOption() {
    const { dTag, exists } = createTarget(
      this._query,
      this._results.map((r) => dTagOf(r.event) ?? ''),
      this._affixes
    );
    const m = this._m;
    return html`
      ${
        this._results.length === 0
          ? html`<div class="status-row">${m.noResults(this._query)}</div>`
          : nothing
      }
      ${exists ? html`<div class="status-row">${m.alreadyExists(dTag)}</div>` : nothing}
      <button class="create-btn" type="button" @click=${() => this._onCreateRequest()}>
        ${exists ? m.createAnother(this._query) : m.create(this._query)}
        ${exists ? html`<span class="create-dtag">${m.distinctSlug}</span>` : this._createDTagHint()}
      </button>
    `;
  }

  /** Select the entity a plugin's create form created or found */
  private _onEntityCreated({ dTag, pubkey, displayName }: CreatedEntity): void {
    const tags = [['d', dTag], ...(displayName ? [['title', displayName]] : [])];
    // Selected while _creating still says which unlinked entity it replaces
    this._onSelect({ kind: 30818, pubkey, tags, content: '', created_at: 0, id: '', sig: '' });
    this._creating = undefined;
  }

  /** The dialog's `StrPost` "publishes" by handing its page to the picker (Q20 on #698) */
  private readonly _fillPage = fillingPublisher((form) => this._onPageFilled(form));

  /** The dialog's page, to publish with the post (`entityFromPageForm`): picked in its place */
  private _onPageFilled(form: PageForm): void {
    const dialog = this._creating;
    if (!dialog) return;
    const entity = entityFromPageForm(dialog.manifest, form, dialog.replaces, dialog.prefill);
    // Picked: the search that offered "+ Create" is done (#668)
    this._results = [];
    this._query = '';
    this._emit(
      takesSeveral(this.field) ? withEntity(this._picked, entity, dialog.replaces) : entity
    );
    this._creating = undefined;
  }

  /** Overlay shared by the create dialog and the preview */
  private _renderModal(title: string, body: unknown, onClose: () => void) {
    return renderModal({ title, body, closeLabel: this._m.close, onClose });
  }

  private _renderCreateDialog() {
    const dialog = this._creating;
    if (!dialog) return nothing;
    return this._renderModal(
      this._m.createDialogTitle(dialog.manifest.metadata?.name),
      renderCreateBody(dialog, {
        query: this._query,
        relays: this._relays,
        publishLabel: this._m.addWithPost,
        noBody: this._m.noBody(dialog.manifest.metadata?.name),
        publisher: this._fillPage,
        onCreated: (created) => this._onEntityCreated(created),
      }),
      () => {
        this._creating = undefined;
      }
    );
  }

  /** Read-only view of an entity; articles of unknown type show their text */
  private _renderPreview() {
    const dTag = this._previewDTag;
    if (!dTag) return nothing;
    // Unknown types: the page's own post type, else the standard wiki type (its article text)
    const ref = this._config.entityManifest;
    // Only one it can draw (`drawnAs`): a flat manifest's id would find nothing to draw
    const drawn = getManifest(ref) ? drawnAs(ref) : undefined;
    const postType = drawn && 'postType' in drawn ? drawn.postType : undefined;
    // A picked entity whose page was found automatically: the user says whether it's theirs
    const found = this._picked.find((e) => !e.unlinked && e.dTag === dTag);
    return this._renderModal(
      dTag,
      html`
        <str-wiki-page
          .postType=${postType}
          .entityId=${dTag}
          .relays=${this._relays}
        ></str-wiki-page>
        ${renderMatchActions(found, {
          messages: this._m,
          onConfirm: () => found && this._settleMatch(found, confirmMatch(found)),
          onReject: () => found && this._settleMatch(found, rejectMatch(found)),
        })}
      `,
      () => {
        this._previewDTag = undefined;
      }
    );
  }

  /** Replaces a found entity with the user's answer (it, confirmed; or its unlinked value) */
  private _settleMatch(entity: WikiEntityData, settled: WikiEntityData): void {
    this._previewDTag = undefined;
    this._emit(
      takesSeveral(this.field) ? this._picked.map((e) => (e === entity ? settled : e)) : settled
    );
  }

  /** Eye button that opens the preview without selecting the row */
  private _previewButton(dTag: string) {
    const open = (e: Event) => {
      e.stopPropagation();
      this._previewDTag = dTag;
    };
    return html`
      <button
        type="button"
        class="preview-btn str-icon-button" part="button"
        title=${this._m.preview}
        aria-label=${this._m.previewLabel(dTag)}
        @click=${open}
        @keydown=${(e: KeyboardEvent) => e.stopPropagation()}
      >👁</button>
    `;
  }

  override render() {
    const picked = this._picked;
    if (picked.length > 0 && !takesSeveral(this.field)) {
      return html`<div class="picked">${this._renderPicked(picked[0] as WikiEntityData)}</div>
        ${this._renderCreateDialog()} ${this._renderPreview()}`;
    }

    const showDropdown =
      !this._dismissed &&
      (this._searching ||
        this._results.length > 0 ||
        (this._query.length >= this._minLen && !this._searching));
    const planned = this._planned;

    return html`
      <div class="picker">
        ${picked.filter(isShown).map((entity) => this._renderPicked(entity))}
        <input
          class="str-input" part="input"
          id="search"
          type="search"
          placeholder=${this._m.searchPlaceholder}
          .value=${this._query}
          @input=${this._onInput}
          aria-label=${this._m.searchLabel}
          autocomplete="off"
        />
        <str-search-list
          class="dropdown str-menu"
          part="menu"
          for="search"
          option-class="result-item"
          ?open=${showDropdown}
          .items=${[
            ...planned.map((entity, i) => plannedOption(entity, i, this._m)),
            ...this._results.map((r) => resultOption(r, this._m, (d) => this._previewButton(d))),
          ]}
          .above=${html`${this._searching ? html`<div class="status-row">${this._m.searching}</div>` : nothing}
            ${plannedHeading(planned, this._m)}`}
          .below=${
            !this._searching && this._query.length >= this._minLen
              ? this._renderCreateOption()
              : nothing
          }
          @str-search-list-pick=${this._onPick}
          @str-search-list-close=${() => {
            this._dismissed = true;
          }}
        ></str-search-list>
        ${this._renderCreateDialog()}
        ${this._renderPreview()}
      </div>
    `;
  }
}

// Register the plugin (its contract included, over the stub) with its elements, and its field actions
registerField({
  ...wikiEntityPickerPlugin,
  inputTagName: 'str-entity',
  viewTagName: 'str-wiki-entity-view',
});
for (const action of wikiEntityActions) registerAction(action);

declare global {
  interface HTMLElementTagNameMap {
    'str-entity': StrEntity;
  }
}
