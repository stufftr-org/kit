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

import { isEnvelope } from '@stufftr/manifest/envelope';
import { getManifest, registerManifest, resolveManifestRef } from '@stufftr/manifest/registered';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import './entityView';
import './pagePublish';
import { DEFAULT_WIKI_RELAYS, defaultResolver, entityCreatorFor } from '@stufftr/wiki';
import type { CreatedEntity, WikiEvent } from '@stufftr/wiki';
import { html, nothing } from 'lit';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { customElement, property, state } from 'lit/decorators.js';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';
import '@stufftr/wiki/web';
import '@stufftr/web/post';
import type { Publisher } from '@stufftr/web/render';
import {
  type EntityTypeAffixes,
  type WikiEntityData,
  type WikiEntityPickerConfig,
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
import {
  DEFAULT_WIKI_ENTITY_PICKER_MESSAGES,
  type WikiEntityPickerMessages,
} from './pickerMessages';
import { needsPageLinks, withPageLinks } from './eventLinks';
import { renderModal } from './modal';
import {
  entityFromPageForm,
  type PageForm,
  pageTags,
  plannedEntities,
  withEntity,
} from './pageDraft';
import { renderPlanned, renderResult } from './pickerResults';
import { confirmMatch, rejectMatch } from './entityMatch';
import { isShown, renderMatchActions, renderPickedChip } from './pickedChip';
import { type EntitySearchResult, searchEntities } from './search';
import type { PostField } from '@stufftr/plugins/types';
import { pickerStyles } from './webStyles';
import { registerAction } from '@stufftr/plugins/actions';
import { registerField } from '@stufftr/plugins/fields';
import { wikiEntityActions } from './entityActions';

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
  messages?: Partial<WikiEntityPickerMessages>;

  @state() private _query = '';
  /** Resolved version of each matching entity and how many versions were found */
  @state() private _results: EntitySearchResult[] = [];
  /** d-tag of the entity shown in the preview overlay */
  @state() private _previewDTag?: string;
  @state() private _searching = false;
  /** Entity being created in the dialog */
  @state() private _creating?: {
    manifest: NostrPostManifest;
    /** Its post type for `StrPost`: the picker's `entityManifest` (an id or address) */
    postType?: string;
    prefill: Record<string, unknown>;
    /** A plugin's create form for this type (e.g. venues from OpenStreetMap) */
    creatorTag?: string;
    /** The unlinked entity whose page this is: the created one takes its place */
    replaces?: WikiEntityData;
  };
  private _debounceTimer?: ReturnType<typeof setTimeout>;

  private _searchId = 0;

  private get _m(): WikiEntityPickerMessages {
    return { ...DEFAULT_WIKI_ENTITY_PICKER_MESSAGES, ...this.messages };
  }

  private get _config(): WikiEntityPickerConfig {
    return (this.field?.input as WikiEntityPickerConfig | undefined) ?? {};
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
    clearTimeout(this._debounceTimer);

    if (this._query.length < this._minLen) {
      this._searchId++;
      this._searching = false;
      this._results = [];
      return;
    }

    // Show "Searching…" during the debounce so "No entities found" doesn't
    // flash before the query has even been sent.
    this._searching = true;
    this._debounceTimer = setTimeout(() => {
      void this._search();
    }, 300);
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
      void resolveManifestRef(ref).then((manifest) => manifest && this.requestUpdate());
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this._debounceTimer);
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
    const manifest = getManifest(this._config.entityManifest);
    if (!manifest) return;
    this._creating = {
      manifest,
      postType: this._entityPostType(),
      prefill: entity.prefill ?? entityPrefill(manifest, entity.displayName ?? ''),
      creatorTag: entityCreatorFor(manifest)?.tagName,
      replaces: entity,
    };
  }

  private _renderPicked(entity: WikiEntityData) {
    return renderPickedChip(entity, {
      messages: this._m,
      onRemove: () => this._remove(entity),
      onCreate: () => this._createFor(entity),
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
    const manifest = getManifest(this._config.entityManifest);
    if (manifest) {
      this._creating = {
        manifest,
        postType: this._entityPostType(),
        prefill: entityPrefill(manifest, this._query),
        creatorTag: entityCreatorFor(manifest)?.tagName,
      };
    }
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
      this._results.map((r) => r.event.tags.find((t) => t[0] === 'd')?.[1] ?? ''),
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
      <button class="create-btn" type="button" @click=${this._onCreateRequest}>
        ${exists ? m.createAnother(this._query) : m.create(this._query)}
        ${exists ? html`<span class="create-dtag">${m.distinctSlug}</span>` : this._createDTagHint()}
      </button>
    `;
  }

  /** Select the entity a plugin's create form created or found */
  private _onEntityCreated(e: CustomEvent<CreatedEntity>): void {
    const { dTag, pubkey, displayName } = e.detail;
    const tags = [['d', dTag], ...(displayName ? [['title', displayName]] : [])];
    // Selected while _creating still says which unlinked entity it replaces
    this._onSelect({ kind: 30818, pubkey, tags, content: '', created_at: 0, id: '', sig: '' });
    this._creating = undefined;
  }

  /** The entity type as `StrPost` draws it: its id or address, an inline envelope registered */
  private _entityPostType(): string | undefined {
    const ref = this._config.entityManifest;
    if (typeof ref === 'string') return ref;
    if (ref && isEnvelope(ref)) {
      registerManifest(ref);
      return ref.id;
    }
    return undefined;
  }

  /** The dialog's `StrPost` "publishes" by handing its page to the picker (Q20 on #698) */
  private readonly _fillPage: Publisher = async ({ post, values }) => {
    this._onPageFilled({ event: { tags: pageTags(post, values) }, formData: values });
    return { events: [], afterPublishErrors: [] };
  };

  /** The dialog's page, to publish with the post (`entityFromPageForm`): picked in its place */
  private _onPageFilled(form: PageForm): void {
    const creating = this._creating;
    if (!creating) return;
    const entity = entityFromPageForm(creating.manifest, form, creating.replaces);
    // Picked: the search that offered "+ Create" is done (#668)
    this._results = [];
    this._query = '';
    this._emit(
      takesSeveral(this.field) ? withEntity(this._picked, entity, creating.replaces) : entity
    );
    this._creating = undefined;
  }

  /** Overlay shared by the create dialog and the preview */
  private _renderModal(title: string, body: unknown, onClose: () => void) {
    return renderModal({ title, body, closeLabel: this._m.close, onClose });
  }

  private _renderCreateDialog() {
    const creating = this._creating;
    if (!creating) return nothing;
    return this._renderModal(
      this._m.createDialogTitle(creating.manifest.metadata?.name),
      creating.creatorTag
        ? staticHtml`<${unsafeStatic(creating.creatorTag)}
            .manifest=${creating.manifest}
            .query=${this._query}
            .relays=${this._relays}
            @wiki-entity-created=${(e: CustomEvent<CreatedEntity>) => this._onEntityCreated(e)}
          ></${unsafeStatic(creating.creatorTag)}>`
        : html`
        <str-post-form
          mode="compose"
          .postType=${creating.postType}
          .values=${creating.prefill}
          .relays=${this._relays}
          .drafts=${false}
          .schedule=${false}
          .hideParts=${['menu']}
          .messages=${{ publish: this._m.addWithPost }}
          .publisher=${this._fillPage}
        ></str-post-form>
      `,
      () => {
        this._creating = undefined;
      }
    );
  }

  /** Read-only view of an entity; articles of unknown type show their text */
  private _renderPreview() {
    const dTag = this._previewDTag;
    if (!dTag) return nothing;
    // Unknown types: <str-wiki-view> shows the article text (STANDARD_WIKI_MANIFEST)
    const manifest = getManifest(this._config.entityManifest);
    // A picked entity whose page was found automatically: the user says whether it's theirs
    const found = this._picked.find((e) => !e.unlinked && e.dTag === dTag);
    return this._renderModal(
      dTag,
      html`
        <str-wiki-view
          .manifest=${manifest}
          .entityId=${dTag}
          .relays=${this._relays}
        ></str-wiki-view>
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
        ${this._renderPreview()}`;
    }

    const showDropdown =
      this._searching ||
      this._results.length > 0 ||
      (this._query.length >= this._minLen && !this._searching);

    return html`
      <div class="picker">
        ${picked.filter(isShown).map((entity) => this._renderPicked(entity))}
        <input
          class="str-input" part="input"
          type="search"
          placeholder=${this._m.searchPlaceholder}
          .value=${this._query}
          @input=${this._onInput}
          aria-label=${this._m.searchLabel}
          autocomplete="off"
        />
        ${
          showDropdown
            ? html`
              <div class="dropdown str-menu" part="menu" role="listbox">
                ${this._searching ? html`<div class="status-row">${this._m.searching}</div>` : nothing}
                ${renderPlanned(this._planned, this._m, (e) => this._pickPlanned(e))}
                ${this._results.map((r) =>
                  renderResult(
                    r,
                    this._m,
                    () => this._onSelect(r.event),
                    (d) => this._previewButton(d)
                  )
                )}
                ${
                  !this._searching && this._query.length >= this._minLen
                    ? this._renderCreateOption()
                    : nothing
                }
              </div>
            `
            : nothing
        }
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
