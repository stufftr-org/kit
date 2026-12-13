import { type EventManifest, fetchManifestForEvent } from '@stufftr/manifest/lookup';
import { fieldDescription, fieldLabel } from '@stufftr/manifest/manifest';
import { getManifest, resolveManifestRef } from '@stufftr/manifest/registered';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { actionsFor } from '@stufftr/plugins/actions';
import { loadFieldsFor } from '@stufftr/plugins/fields';
import { fetchEvents } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';
import { entityLinks } from '../externalIds';
import { fetchEntityVersions } from '../fetch';
import { manifestLinks, shownUrls, urlKey } from '../links';
import {
  DEFAULT_WIKI_RELAYS,
  STANDARD_WIKI_MANIFEST,
  unmappedTableRows,
  WIKI_KIND,
  wikiEventToManifestData,
} from '../nip54';
import type { WikiEvent, WikiResolverFunction } from '../resolver';
import { countContributors, defaultResolver, selectNewestEntity } from '../resolver';
import { renderFieldValue } from './wikiFieldValue';
import { DEFAULT_WIKI_VIEW_MESSAGES, type WikiViewMessages } from './wikiViewMessages';
import { renderWikiSections } from './wikiViewSections';
import { viewStyles } from './wikiViewStyles';

/** Resolving the newest version needs every relay's versions, not the first answer */
const ALL_RELAYS = { waitForAll: true, relayTimeoutMs: 5000 };

@customElement('str-wiki-view')
export class NostrWikiView extends StrElement {
  static override styles = [...strStyles, viewStyles];
  @property({ type: String, attribute: 'entity-id' })
  entityId?: string;

  @property({ type: String, attribute: 'entity-i-id' })
  entityIId?: string;

  /** An entity's address (`30818:<pubkey>:<d-tag>`, e.g. a post's link): its d-tag as `entity-id` */
  @property({ type: String })
  address?: string;

  @property({ type: Object })
  manifest?: NostrPostManifest;

  @property({ attribute: false })
  resolver: WikiResolverFunction = defaultResolver;

  @property({ type: Array })
  relays: string[] = DEFAULT_WIKI_RELAYS;

  /** Show this version instead of fetching and resolving the entity */
  @property({ attribute: false })
  event?: WikiEvent;

  /** Overrides for the view's user-facing text (e.g. translations) */
  @property({ attribute: false })
  messages?: Partial<WikiViewMessages>;

  /** Don't show the sections the manifest defines (`sections`: reviews, photos, gigs…) */
  @property({ type: Boolean, attribute: 'hide-sections' })
  hideSections = false;

  /** Leaves out the "⋯" menu */
  @property({ type: Boolean, attribute: 'hide-menu' })
  hideMenu = false;

  @state() private _loading = false;
  @state() private _error?: string;
  @state() private _formData?: Record<string, unknown>;
  @state() private _winningEvent?: WikiEvent;
  @state() private _allEvents: WikiEvent[] = [];
  /** The given manifest with its `extends` resolved, when it has one */
  @state() private _givenResolved?: NostrPostManifest;
  /** Without a given manifest: the one the page was made with (see fetchManifestForEvent) */
  @state() private _found?: EventManifest;
  private _fetchId = 0;
  private _manifestLookup?: string;
  /** The manifest whose plugins were asked for */
  private _pluginsFor?: NostrPostManifest;

  // First fetch happens in the initial updated() call, which reports every
  // property set before the first render — no separate connectedCallback fetch.
  override willUpdate(changed: Map<string, unknown>): void {
    // The wiki shows the entity, whichever author's version the address names
    if (changed.has('address') && this.address) {
      this.entityId = this.address.split(':').slice(2).join(':') || this.entityId;
    }
  }

  override updated(changed: Map<string, unknown>): void {
    if (changed.has('manifest')) this._resolveGiven();
    if (['_winningEvent', 'manifest', '_found', '_givenResolved'].some((k) => changed.has(k))) {
      this._loadPlugins();
    }
    if (changed.has('_winningEvent') || changed.has('manifest')) void this._findManifest();
    if (this.event && (changed.has('event') || changed.has('manifest'))) {
      this._showEvent(this.event);
    } else if (
      changed.has('entityId') ||
      changed.has('entityIId') ||
      changed.has('manifest') ||
      changed.has('event')
    ) {
      void this._fetch();
    }
  }

  private _showEvent(event: WikiEvent): void {
    this._fetchId++;
    this._loading = false;
    this._error = undefined;
    this._allEvents = [event];
    this._winningEvent = event;
    this._formData = wikiEventToManifestData(event, this._manifest);
  }

  private async _fetch(): Promise<void> {
    const fetchId = ++this._fetchId;
    if (!this.entityId && !this.entityIId) {
      this._loading = false;
      this._error = undefined;
      this._formData = undefined;
      this._winningEvent = undefined;
      this._allEvents = [];
      return;
    }

    this._loading = true;
    this._error = undefined;

    try {
      const events = await this._loadEvents(fetchId);
      if (events === null) return;
      const winner = this.resolver(events);
      this._allEvents = events;
      this._winningEvent = winner ?? undefined;
      this._formData = winner ? wikiEventToManifestData(winner, this._manifest) : undefined;
    } catch (err) {
      if (fetchId !== this._fetchId) return;
      this._error = err instanceof Error ? err.message : String(err);
    } finally {
      if (fetchId === this._fetchId) this._loading = false;
    }
  }

  /**
   * Fetches every version of the entity, by d-tag or by `i` tag. Returns null
   * when a newer fetch has superseded this one.
   */
  private async _loadEvents(fetchId: number): Promise<WikiEvent[] | null> {
    if (this.entityId) {
      const versions = await fetchEntityVersions(this.entityId, this.relays);
      return fetchId === this._fetchId ? versions : null;
    }
    const events = (await fetchEvents(
      { kinds: [WIKI_KIND], '#i': [this.entityIId], limit: 50 } as never,
      this.relays,
      ALL_RELAYS
    )) as unknown as WikiEvent[];
    if (fetchId !== this._fetchId) return null;
    if (events.length === 0) return events;
    return this._loadEntityVersions(events, fetchId);
  }

  /**
   * Several entities can share an `i` tag, but the resolver assumes a single
   * d-tag. Pick one entity (the d-tag whose resolved winner is newest) and load
   * every version of it. Returns null when a newer fetch has superseded this one.
   */
  private async _loadEntityVersions(
    events: WikiEvent[],
    fetchId: number
  ): Promise<WikiEvent[] | null> {
    const chosen = selectNewestEntity(events, this.resolver);
    if (!chosen) return [];
    const versions = await fetchEntityVersions(chosen, this.relays);
    if (fetchId !== this._fetchId) return null;
    const byId = new Map<string, WikiEvent>();
    for (const e of [...events, ...versions]) {
      if (e.tags.find((t) => t[0] === 'd')?.[1] === chosen) byId.set(e.id, e);
    }
    return [...byId.values()];
  }

  /**
   * The given manifest (its `extends` resolved), else the one the page names (its `a`
   * address or manifest label), else the standard one (article text)
   */
  private get _manifest(): NostrPostManifest {
    return this._givenResolved ?? this.manifest ?? this._found?.manifest ?? STANDARD_WIKI_MANIFEST;
  }

  /** A given manifest that extends others (e.g. an app's local extension): merge its parents */
  private _resolveGiven(): void {
    const given = this.manifest;
    this._givenResolved = undefined;
    if (!given?.extends) return;
    void resolveManifestRef(given).then((resolved) => {
      if (this.manifest !== given || !resolved) return;
      this._givenResolved = resolved;
      this._refreshData();
    });
  }

  /** Without a given manifest: look up the one the shown page was made with */
  private async _findManifest(): Promise<void> {
    const event = this._winningEvent;
    if (this.manifest || !event) return;
    if (this._manifestLookup === event.id) return;
    this._manifestLookup = event.id;
    const found = await fetchManifestForEvent(event, {
      relays: this.relays,
      registered: (id) => getManifest(id),
    }).catch(() => undefined);
    if (this._winningEvent !== event || this.manifest || !found) return;
    this._found = found;
    this._refreshData();
  }

  /**
   * The manifest's field plugins (where an app has `@stufftr/web`'s autoload): the page is read
   * again with them (their text formats, e.g. hashtags in the lead), and their views show it
   * (Markdown text, players)
   */
  private _loadPlugins(): void {
    const manifest = this._manifest;
    if (this._pluginsFor === manifest) return;
    this._pluginsFor = manifest;
    void loadFieldsFor(manifest).then(() => {
      if (this._manifest === manifest) this._refreshData();
    });
  }

  /** Read the shown page again with the manifest now in effect */
  private _refreshData(): void {
    if (this._winningEvent) {
      this._formData = wikiEventToManifestData(this._winningEvent, this._manifest);
    }
  }

  private get _m(): WikiViewMessages {
    return { ...DEFAULT_WIKI_VIEW_MESSAGES, ...this.messages };
  }

  /**
   * Links to the entity's external pages: `i` tags of known kinds, `r` URLs, manifest links;
   * not those a field shows already (e.g. "Listen" with its players)
   */
  private _renderLinks(event: WikiEvent) {
    const shown = shownUrls(this._formData);
    const links = [
      ...entityLinks(event.tags),
      ...manifestLinks(this._manifest, event.tags, this._formData ?? {}),
    ].filter((link) => !shown.has(urlKey(link.url)));
    if (links.length === 0) return nothing;
    return html`<div class="wiki-links">
      <span class="wiki-links-label">${this._m.links}</span>
      ${links.map(
        (link) =>
          html`<a href=${link.url} target="_blank" rel="noopener">${this._m.externalLink(link.provider)}</a>`
      )}
    </div>`;
  }

  /**
   * Everything the event contains, collapsed: infobox rows the manifest
   * doesn't read, all tags and the raw source, so nothing is hidden by the
   * clean, manifest-based rendering above.
   */
  private _renderAllData(event: WikiEvent) {
    const m = this._m;
    const unmapped = unmappedTableRows(event, this._manifest);
    return html`<details class="wiki-all-data">
      <summary>${m.allData}</summary>
      ${
        unmapped.length > 0
          ? html`<h4>${m.otherFields}</h4>
            <dl>${unmapped.map(([key, value]) => html`<dt>${key}</dt><dd>${value}</dd>`)}</dl>`
          : nothing
      }
      <h4>${m.tags}</h4>
      <ul>${event.tags.map((t) => html`<li><code>${t[0]}</code> ${t.slice(1).join(', ')}</li>`)}</ul>
      <h4>${m.source}</h4>
      <pre>${event.content}</pre>
    </details>`;
  }

  /** "© OpenStreetMap contributors"-style lines for the event's `source` tags */
  private _renderSources(event: WikiEvent) {
    const sources = event.tags.filter((t) => t[0] === 'source' && t[1]);
    if (sources.length === 0) return nothing;
    return html`<div class="wiki-sources">
      ${sources.map((t) =>
        t[2]?.startsWith('https://')
          ? html`<a href=${t[2]} target="_blank" rel="noopener">${this._m.sourceAttribution(t[1])}</a>`
          : html`<span>${this._m.sourceAttribution(t[1])}</span>`
      )}
    </div>`;
  }

  /**
   * The page's "⋯" menu, as posts have. The element is `@stufftr/web`'s, which this package
   * doesn't depend on: without it nothing shows
   */
  private _renderMenu(event: WikiEvent) {
    return this.hideMenu || !event.sig
      ? nothing
      : html`<str-post-menu .event=${event}></str-post-menu>`;
  }

  /** Plugins' controls for this entity type (actions at `event-header`), e.g. Save to a list */
  private _renderActions(manifest: NostrPostManifest) {
    const event = this._winningEvent;
    const dTag = event?.tags.find((t) => t[0] === 'd')?.[1];
    if (!event || !dTag) return nothing;
    const target = `${WIKI_KIND}:${event.pubkey}:${dTag}`;
    return actionsFor('event-header', manifest).flatMap((action) => {
      if (!action.tagName) return [];
      const tag = unsafeStatic(action.tagName);
      return staticHtml`<${tag} .target=${target} .manifest=${manifest}></${tag}>`;
    });
  }

  override render() {
    const m = this._m;
    if (this._loading) return html`<slot name="loading"><p>${m.loading}</p></slot>`;
    if (this._error) return html`<slot name="error"><p>${m.error(this._error)}</p></slot>`;
    if (!this._winningEvent || !this._formData) {
      return html`<slot name="empty"><p>${m.notFound}</p></slot>`;
    }

    const { _manifest: manifest, _formData: data, _allEvents } = this;

    const infoFields = manifest.fields
      .filter((f) => f.visibility?.view !== 'hidden' && !f.attachTo)
      .filter((f) => {
        const targets = Array.isArray(f.mapTo) ? f.mapTo : [f.mapTo];
        return targets.some((t) => {
          if (t.kind !== WIKI_KIND) return false;
          if (t.target === 'table') return true;
          if (t.target === 'tag') return t.tagName !== 'd' && t.tagName !== 'title';
          return false;
        });
      })
      .filter((f) => data[f.id] !== undefined);

    const titleField = manifest.fields.find((f) => {
      const targets = Array.isArray(f.mapTo) ? f.mapTo : [f.mapTo];
      return targets.some(
        (t) => t.kind === WIKI_KIND && t.target === 'tag' && t.tagName === 'title'
      );
    });
    const eventTitleTag = this._winningEvent.tags.find((tag) => tag[0] === 'title')?.[1];
    const titleValue = titleField
      ? String(data[titleField.id] ?? eventTitleTag ?? data.__dTag ?? '')
      : String(eventTitleTag ?? data.__dTag ?? '');

    return html`
      <div class="wiki-view" part="container">
        <header class="wiki-header" part="header">
          <h2>${titleValue}</h2>
          <span class="wiki-badge str-badge" part="badge">${
            this.event
              ? `${this.event.pubkey.slice(0, 8)}… · ${new Date(this.event.created_at * 1000).toLocaleString()}`
              : m.contributors(countContributors(_allEvents))
          }</span>
          ${this._renderActions(manifest)}
          ${this._renderMenu(this._winningEvent)}
        </header>

        ${
          infoFields.length > 0
            ? html`
          <dl class="wiki-infobox">
            ${infoFields.map((f) => {
              const value = data[f.id];
              const label = fieldLabel(f);
              const rendered = renderFieldValue(f, value);
              return html`
                <div class="wiki-field">
                  <dt title=${ifDefined(fieldDescription(f))}>${label}</dt>
                  <dd>${rendered}</dd>
                </div>
              `;
            })}
          </dl>
        `
            : nothing
        }

        ${this._renderProseField()}

        ${this._renderLinks(this._winningEvent)}
        ${this._renderSources(this._winningEvent)}
        ${
          this._found?.source === 'other' && !this.manifest
            ? html`<p class="wiki-sources">
                ${m.shownWithManifest(this._found.manifest.id, `${this._found.pubkey?.slice(0, 8) ?? ''}…`)}
              </p>`
            : nothing
        }
        ${
          this.hideSections
            ? nothing
            : renderWikiSections({
                sections: this._manifest.sections,
                page: this._winningEvent,
                versions: this._allEvents,
                relays: this.relays,
              })
        }
        ${this._renderAllData(this._winningEvent)}
        ${this.event ? nothing : this._renderVersionList()}
      </div>
    `;
  }

  private _renderVersionList() {
    const { _allEvents } = this;
    return html`
        <details class="wiki-contributors">
          <summary>${this._m.allVersions(_allEvents.length)}</summary>
          ${_allEvents.map(
            (e) => html`
            <div class="wiki-contributor">
              <span>${e.pubkey.slice(0, 8)}…</span>
              <span>${new Date(e.created_at * 1000).toLocaleDateString()}</span>
            </div>
          `
          )}
        </details>
    `;
  }

  private _renderProseField() {
    if (!this._formData) return nothing;
    const contentField = this._manifest.fields.find((f) => {
      const targets = Array.isArray(f.mapTo) ? f.mapTo : [f.mapTo];
      return targets.some((t) => t.kind === WIKI_KIND && t.target === 'content');
    });
    if (!contentField) return nothing;
    const value = this._formData[contentField.id];
    if (!value) return nothing;
    // Its plugin's view, e.g. Markdown formatted
    return html`<div class="wiki-prose">${renderFieldValue(contentField, value)}</div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-wiki-view': NostrWikiView;
  }
}
