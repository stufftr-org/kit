import { fieldDescription, fieldLabel } from '@stufftr/manifest/manifest';
import { inputFields } from '@stufftr/manifest/manifestActions';
import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';
import { visibleManifest } from '@stufftr/manifest/visibility';
import { getField } from '@stufftr/plugins/fields';
import { SIGNING_EVENT, type SigningDetail } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';
import {
  distinguishingFieldLabels,
  distinguishingSuggestions,
  entityDTagFor,
  entityTitleFor,
} from '../disambiguation';
import { checkEntitySlug, fetchEntityVersions } from '../fetch';
import { addToFormData } from '../formMerge';
import {
  DEFAULT_WIKI_RELAYS,
  manifestToWikiEvent,
  WIKI_KIND,
  wikiEventToManifestData,
} from '../nip54';
import { normalizeDTag } from '../normalizeDTag';
import { publishWikiPage } from '../publishPage';
import type { WikiEvent, WikiResolverFunction } from '../resolver';
import { defaultResolver } from '../resolver';
import type { WikiManifest } from '../types';
import { validateWikiForm } from '../validate';
import { type WikiConsent, wikiConsent } from './publishSummaries';
import { renderNativeControl } from './wikiComposerControls';
import { DEFAULT_WIKI_COMPOSER_MESSAGES, type WikiComposerMessages } from './wikiComposerMessages';
import { renderSlugCheck, type SlugStatus } from './wikiComposerSlug';
import { composerStyles } from './wikiComposerStyles';

@customElement('str-wiki-composer')
export class NostrWikiComposer extends StrElement {
  static override styles = [...strStyles, composerStyles];
  @property({ type: String, attribute: 'entity-id' })
  entityId?: string;

  @property({ type: Object })
  manifest?: NostrPostManifest;

  @property({ attribute: false })
  resolver: WikiResolverFunction = defaultResolver;

  /** Relays to load entities from and publish to; publishing also adds the author's own relays */
  @property({ type: Array })
  relays: string[] = DEFAULT_WIKI_RELAYS;

  @property({ type: Boolean, attribute: 'auto-publish' })
  autoPublish = false;

  /** Edit from this version instead of the newest one (e.g. an older or another author's) */
  @property({ attribute: false })
  baseEvent?: WikiEvent;

  /** Overrides for the composer's user-facing text (e.g. translations) */
  @property({ attribute: false })
  messages?: Partial<WikiComposerMessages>;

  /** The published manifest's address (`30078:<pubkey>:stufftr:<id>`), linked from the page */
  @property({ type: String, attribute: 'manifest-ref' })
  manifestRef?: string;

  /** Initial form values for a new entity (used when no existing version is loaded) */
  @property({ attribute: false })
  prefill?: Record<string, unknown>;

  /**
   * Values to add to the loaded version (`addToFormData`): lists get the new items, empty fields
   * the value, e.g. a musician's links a post has and their page doesn't
   */
  @property({ attribute: false })
  additions?: Record<string, unknown>;

  @state() private _loading = false;
  @state() private _publishing = false;
  /** The signer is working on a signature (e.g. waiting for the user to approve) */
  @state() private _signing = false;
  @state() private _error?: string;
  @state() private _formData: Record<string, unknown> = {};
  /** The author's choices for actions that sign events (`str-action-choice`) */
  @state() private _picked: Record<string, boolean> = {};
  @state() private _baseEvent?: WikiEvent;
  @state() private _published = false;
  /** Text added to a new entity's name to make its d-tag distinct */
  @state() private _qualifier = '';
  /** The user chose the qualifier: no longer picked for them */
  private _qualifierChosen = false;
  /** Whether a new entity's d-tag is already used by another entity */
  @state() private _dTagStatus: SlugStatus = 'idle';
  private _checkTimer?: ReturnType<typeof setTimeout>;
  private _checkId = 0;

  private _fetchId = 0;
  /** Identity of the last load; manifest edits that keep it don't discard input. */
  private _loadedKey?: string;

  private get _wikiConfig() {
    return (this.manifest as WikiManifest | undefined)?.wikiConfig;
  }

  /** The qualifier, if this is a new entity whose slug needed one */
  private get _activeQualifier(): string {
    return this._isNew ? this._qualifier.trim() : '';
  }

  private get _previewTitle(): string | undefined {
    if (!this.manifest) return undefined;
    return entityTitleFor(this.manifest, this._formData, this._activeQualifier);
  }

  private get _m(): WikiComposerMessages {
    return { ...DEFAULT_WIKI_COMPOSER_MESSAGES, ...this.messages };
  }

  /** Creating a new entity (no existing version loaded) */
  private get _isNew(): boolean {
    return !this._baseEvent && !this.entityId;
  }

  /** The d-tag it publishes to: the edited entity's, else the one its data gives */
  private get _previewDTag(): string | undefined {
    if (this.entityId?.trim()) return this.entityId.trim();
    if (!this.manifest) return undefined;
    return entityDTagFor(this.manifest, this._formData, this._activeQualifier);
  }

  private readonly _onSigning = (e: CustomEvent<SigningDetail>) => {
    this._signing = e.detail.pending > 0;
  };

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener(SIGNING_EVENT, this._onSigning);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener(SIGNING_EVENT, this._onSigning);
    clearTimeout(this._checkTimer);
  }

  /** Re-check (debounced) whether a new entity's d-tag is taken by another entity */
  private _scheduleDTagCheck(): void {
    clearTimeout(this._checkTimer);
    const checkId = ++this._checkId;
    const dTag = this.manifest && entityDTagFor(this.manifest, this._formData);
    if (!this._isNew || !dTag) {
      this._dTagStatus = 'idle';
      return;
    }
    this._dTagStatus = 'checking';
    this._checkTimer = setTimeout(async () => {
      const manifest = this.manifest as NostrPostManifest;
      // A taken slug gets the first free suggestion (a profile handle, a genre, …) as qualifier
      const chosen = this._qualifierChosen;
      const { status, qualifier } = await checkEntitySlug(manifest, this._formData, {
        // Until the user picks one, the name alone first, then the suggestions
        qualifier: chosen ? this._activeQualifier : '',
        candidates: chosen ? [] : this._suggestions(),
        relays: this.relays,
      }).catch(() => ({ status: 'unknown' as const, qualifier: this._qualifier }));
      if (checkId !== this._checkId) return;
      this._qualifier = qualifier;
      this._dTagStatus = status;
    }, 400);
  }

  private _setQualifier(qualifier: string): void {
    this._qualifier = qualifier;
    this._qualifierChosen = true;
    this._scheduleDTagCheck();
  }

  /** Qualifiers that could tell this entity apart: its fields' plugin qualifiers first */
  private _suggestions(): string[] {
    if (!this.manifest) return [];
    return distinguishingSuggestions(this.manifest, this._formData, (field, value) =>
      getField(field.uiPlugin)?.qualifiers?.(value, field)
    );
  }

  // First fetch happens in the initial updated() call, which reports every
  // property set before the first render — no separate connectedCallback fetch.
  override updated(changed: Map<string, unknown>): void {
    if (!changed.has('entityId') && !changed.has('manifest') && !changed.has('baseEvent')) return;
    // A new manifest object with the same id/version (e.g. a React parent
    // re-rendering an inline manifest) must not wipe what the user typed.
    const key = this.manifest
      ? `${this.manifest.id}@${this.manifest.version}|${this.entityId ?? ''}|${this.baseEvent?.id ?? ''}`
      : undefined;
    if (key === this._loadedKey) return;
    this._loadedKey = key;
    void this._fetch();
  }

  private _titleFieldId(): string | undefined {
    return this.manifest?.fields.find((f) => {
      const targets = f.mapTo;
      return targets.some(
        (t) => t.kind === WIKI_KIND && t.target === 'tag' && t.tagName === 'title'
      );
    })?.id;
  }

  private async _fetch(): Promise<void> {
    const fetchId = ++this._fetchId;

    if (!this.manifest || !this.entityId) {
      this._formData = { ...this.prefill };
      this._baseEvent = undefined;
      this._loading = false;
      this._error = undefined;
      this._published = false;
      this._qualifier = '';
      this._qualifierChosen = false;
      this._scheduleDTagCheck();
      return;
    }

    this._loading = true;
    this._error = undefined;
    this._published = false;

    try {
      // Prefill from the chosen version, else the newest across all relays
      const winner =
        this.baseEvent ?? this.resolver(await fetchEntityVersions(this.entityId, this.relays));
      if (fetchId !== this._fetchId) return;
      if (winner) {
        this._baseEvent = winner;
        this._formData = addToFormData(
          wikiEventToManifestData(winner, this.manifest),
          this.additions
        );
      } else {
        this._baseEvent = undefined;
        this._formData = { ...this.prefill };
      }
    } catch (err) {
      if (fetchId !== this._fetchId) return;
      this._error = err instanceof Error ? err.message : String(err);
    } finally {
      if (fetchId === this._fetchId) this._loading = false;
    }
  }

  private _onFieldChange(fieldId: string, value: unknown): void {
    this._formData = { ...this._formData, [fieldId]: value };
    this._scheduleDTagCheck();
    this.dispatchEvent(
      new CustomEvent('str-wiki-field-change', {
        detail: { fieldId, value, formData: this._formData },
        bubbles: true,
        composed: true,
      })
    );
  }

  /** The event to publish and its d-tag: the edited entity's, a distinguished new one, or the template's */
  private _buildEvent(manifest: NostrPostManifest, formData = this._formData) {
    const titleFieldId = this._titleFieldId();
    const titleValue = titleFieldId ? (formData[titleFieldId] as string | undefined) : undefined;
    const qualified = !!this._activeQualifier;
    const explicitDTag = this.entityId?.trim() || (qualified ? this._previewDTag : undefined);
    const unsignedEvent = manifestToWikiEvent(manifest, formData, {
      dTag: explicitDTag,
      title: qualified ? this._previewTitle : undefined,
      manifestRef: this.manifestRef,
    });
    const dTag =
      explicitDTag ||
      unsignedEvent.tags.find((tag) => tag[0] === 'd')?.[1] ||
      normalizeDTag(titleValue || manifest.id);
    return { unsignedEvent, dTag };
  }

  private async _onSave(): Promise<void> {
    if (!this.manifest) return;
    const validationError = validateWikiForm(this.manifest, this._formData) ?? this._dTagError();
    if (validationError) {
      this._error = validationError;
      return;
    }
    this._publishing = true;
    this._error = undefined;

    // What the author agreed to: unticked settings withheld
    const { manifest, choices } = this._consent;
    try {
      const { unsignedEvent, dTag } = this._buildEvent(manifest);

      if (this.autoPublish) {
        const published = await publishWikiPage({
          manifest,
          formData: this._formData,
          build: (formData) => this._buildEvent(manifest, formData),
          relays: this.relays,
          publishFailed: this._m.publishFailed,
          choices,
        });
        const { signedEvent, publishResults, afterPublishErrors: errors } = published;
        if (errors.length > 0)
          this._error = this._m.afterPublishFailed(errors.map((e) => e.message));
        this._emit('str-wiki-published', {
          event: published.unsignedEvent,
          results: { signedEvent, publishResults },
          dTag: published.dTag,
        });
        this._published = true;
      } else {
        // formData + manifest let the app run the publish actions itself (runBeforePublish)
        const formData = { ...this._formData };
        this._emit('str-wiki-submit', { event: unsignedEvent, dTag, formData, manifest });
      }
    } catch (err) {
      this._error = err instanceof Error ? err.message : String(err);
      this._emit('str-wiki-error', { error: err });
    } finally {
      this._publishing = false;
    }
  }

  /** Why a new entity can't be published under its d-tag yet, if it can't */
  private _dTagError(): string | undefined {
    if (!this._isNew) return undefined;
    if (this._dTagStatus === 'taken') return this._m.slugTaken(this._previewDTag ?? '');
    if (this._dTagStatus === 'checking') return this._m.checkingSlug;
    return undefined;
  }

  /** For a new entity: whether its slug is free, and a way to make it distinct */
  private _renderDisambiguation() {
    if (!this._isNew || !this.manifest) return nothing;
    return renderSlugCheck({
      status: this._dTagStatus,
      dTag: this._previewDTag ?? '',
      qualifier: this._qualifier,
      suggestions: this._suggestions(),
      placeholder: this._m.distinguishPlaceholder(distinguishingFieldLabels(this.manifest)),
      messages: this._m,
      onQualifier: (qualifier) => this._setQualifier(qualifier),
      onCheckAgain: () => this._scheduleDTagCheck(),
    });
  }

  override render() {
    const m = this._m;
    if (!this.manifest) return html`<p>${m.noManifest}</p>`;
    if (this._loading) return html`<slot name="loading"><p>${m.loading}</p></slot>`;
    if (this._published) {
      const error = this._error ? html`<p class="wiki-composer-error">${this._error}</p>` : nothing;
      return html`<slot name="success"><p>${m.published}</p></slot>${error}`;
    }
    const consent = this._consent;

    return html`
      <form novalidate class="str-wiki-composer str-card str-outlined" part="container" @submit=${(
        e: Event
      ) => {
        e.preventDefault();
        void this._onSave();
      }}>
        <header class="wiki-composer-header" part="header">
          <h3>${this._baseEvent ? m.editEntity(this._headerTitle()) : m.newEntity}</h3>
          ${this._baseEvent ? html`<small>${m.forkingFrom(this._baseEvent.pubkey.slice(0, 8))}</small>` : nothing}
          ${
            this._wikiConfig
              ? html`
            <div class="wiki-identity-preview str-message str-info">
              <span class="preview-item">
                <span class="preview-label">${m.titleLabel}</span>
                <span class="preview-value">${this._previewTitle ?? html`<em>—</em>`}</span>
              </span>
              <span class="preview-item">
                <span class="preview-label">${m.dTagLabel}</span>
                <code class="preview-dtag">${this._previewDTag ?? html`<em>—</em>`}</code>
              </span>
            </div>
          `
              : nothing
          }
        </header>

        ${this._renderDisambiguation()}

        <div class="wiki-fields">
          ${inputFields(visibleManifest(consent.manifest, this._formData)).map(
            (f) =>
              html`${consent.atField(f.id)}${consent.off(f.id) ? nothing : this._renderField(f)}`
          )}
        </div>

        ${this._error ? html`<p class="wiki-error str-message str-error" part="error" role="alert">${this._error}</p>` : nothing}

        ${consent.atPublish((id, value) => this._onFieldChange(id, value))}

        <div class="wiki-composer-actions" part="actions">
          <button
            type="submit"
            class="str-button str-filled"
            part="button primary"
            ?disabled=${this._publishing || !!this._dTagError()}>
            ${this._publishing ? m.publishing : m.publish}
          </button>
          ${
            this._publishing && this._signing
              ? html`<span class="wiki-signing str-hint">${m.waitingForSigner}</span>`
              : nothing
          }
        </div>
      </form>
    `;
  }

  private _emit(name: string, detail: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  /** The consent of the form as it is (`@stufftr/plugins/consent`) */
  private get _consent(): WikiConsent {
    const state = { manifestRef: this.manifestRef, picked: this._picked };
    return wikiConsent(this.manifest as NostrPostManifest, this._formData, state, (picked) => {
      this._picked = picked;
    });
  }

  private _headerTitle(): string {
    const titleFieldId = this._titleFieldId();
    const fromField = titleFieldId ? this._formData[titleFieldId] : undefined;
    return String(this._previewTitle ?? fromField ?? this.entityId ?? '');
  }

  private _renderField(f: PostField) {
    const value = this._formData[f.id];
    const label = fieldLabel(f);
    const description = fieldDescription(f);
    const help = description ? html`<div class="str-hint">${description}</div>` : nothing;

    if (f.visibility?.edit === 'readonly') {
      return html`
        <div class="wiki-field str-field">
          <label class="str-label">${label}</label>
          <span>${String(value ?? '')}</span>
        </div>
      `;
    }

    // Plugin web components aren't labelable elements, so their label has no `for`.
    const plugin = getField(f.uiPlugin);
    const control = plugin?.inputTagName
      ? this._renderPluginControl(f, value, plugin.inputTagName)
      : renderNativeControl(f, value, (v) => this._onFieldChange(f.id, v), this._m);
    return html`
      <div class="wiki-field str-field">
        <label
          class="str-label ${f.required ? 'str-required' : ''}"
          for=${ifDefined(plugin?.inputTagName ? undefined : `field-${f.id}`)}>
          ${label}
        </label>
        ${help} ${control}
      </div>
    `;
  }

  /** Plugin web component (stars, wiki-entity-picker, …). */
  private _renderPluginControl(f: PostField, value: unknown, tagName: string) {
    const tag = unsafeStatic(tagName);
    return staticHtml`<${tag}
      id=${`field-${f.id}`}
      .value=${value}
      .field=${f}
      .manifest=${this.manifest}
      .formData=${this._formData}
      @str-value-changed=${(e: CustomEvent) => this._onFieldChange(f.id, e.detail.value)}
    ></${tag}>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-wiki-composer': NostrWikiComposer;
  }
}
