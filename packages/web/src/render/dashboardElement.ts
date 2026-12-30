/**
 * <str-dashboard>: a page of components (#696): a manifest whose body is a json-render spec, given
 * inline (`.manifest`, or JSON in the `manifest` attribute) or published (`src`: `30078:…` or
 * `naddr1…`). Drawn by `<str-render>` with its own state, and the host's context kept current
 * (`/host/user`, `/host/signedIn`, `/host/screen`; `host` adds to it, `space` puts it in a private space). `StrDashboard` in a spec
 * places one. `str-state-change` comes from it when the page's state changed. The state at the
 * manifest's `persist` pointers is kept between visits (#713), the app's `persist` over it, under
 * the page's address (`src`) or the manifest's id; the user is asked before anything leaves the
 * device. Sections (#696, Q35): `section` shows only those (one id or a list; empty: all),
 * `str-sections` (`{ sections, inView }`) tells which there are and which is in view (for an app's
 * own navigation, #718), and anchors open `#<id>` and keep the URL on the section in view (#654)
 * unless `anchors="false"`. `menu`: the manifest's "⋯", the one every post has (`<str-post-menu>`, #944; its text: `.menuMessages`). `.messages` (`DashboardMessages`) overrides its text. Parts:
 * `container`, `message`, `error`.
 */

import { COMMUNITY_KEEPER } from '@stufftr/local';
import { onSpacesChange, spaces } from '@stufftr/local/private';
import type { Envelope } from '@stufftr/manifest/envelope';
import { canonicalAddress, fetchManifestAt, onRegisteredAtChange } from '@stufftr/manifest/lookup';
import { loadManifestAt } from '@stufftr/render/byAddress';
import { type LoadedRender, loadForRender } from '@stufftr/render/load';
import { keptPageKey, mergePersist } from '@stufftr/render/persist';
import '@stufftr/local/web/kept-place';
import type { KeptPlaceChange } from '@stufftr/local/web/kept-place';
import { inlineParts } from '@stufftr/manifest/postTypePart';
import { isManifestDraft, knowOwnDraft } from '@stufftr/posts/browser';
import type { HostState } from '@stufftr/render/runtime';
import type { Spec } from '@stufftr/render/specTypes';
import type { SignedEvent } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { DEFAULT_POST_MENU_MESSAGES, type PostMenuMessages } from '../postMenuMessages';
import { isDrawnByManifest, pageHost, watchPageHost } from './dashboardHost';
import { type DashboardMessages, DEFAULT_DASHBOARD_MESSAGES } from './dashboardMessages';
import { loadListsAgain, showPublished } from './dashboardPublished';
import { type PageSection, sectionList, watchSections } from './dashboardSections';
import './renderElement';
import type { StrRender } from './renderElement';
import { linkRelaysPart } from './renderRelays';

/** `detail` of `str-sections`: the page's sections and the one in view */
export interface SectionsDetail {
  sections: PageSection[];
  inView?: string;
}

/** How many of a page's problems it names when it can't be drawn */
const SHOWN_ISSUES = 3;

const parsed = (value: string | null): unknown => {
  if (!value) return undefined;
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
};

@customElement('str-dashboard')
export class StrDashboard extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: block;
        min-width: 0;
      }
      .manifest-menu {
        display: flex;
        justify-content: flex-end;
      }
    `,
  ];

  /** A published page's address */
  @property() src = '';
  /** The page itself, as JSON (checked and loaded: `loadForRender`) */
  @property({ converter: parsed }) manifest?: unknown;
  @property({ type: Array }) relays?: string[];
  /** `false`: relays the page names aren't used (#705; `<str-render>`'s `manifestRelays`) */
  @property({ attribute: false }) manifestRelays?: boolean;
  /**
   * Where the page's state is kept, over the manifest's `persist`: a target by JSON Pointer
   * (any registered target), `null` keeps a pointer in the page only
   */
  @property({ attribute: false }) persist?: Readonly<Record<string, string | null>>;
  /**
   * The name a manifest's values are kept under, instead of its address or id: for one the user
   * saved, whose id another may have too. Unique in the app, and the same on the user's devices
   */
  @property({ attribute: 'keep-as' }) keepAs = '';
  /** Adds to or replaces the host's context the page gets */
  @property({ attribute: false }) host?: HostState;
  /** The private space it runs in, by its id: `/host/space`, while the space is open here */
  @property() space = '';
  @property({ attribute: false }) messages?: Partial<DashboardMessages>;
  /** Only these sections are shown (ids: a list, or one or more in the attribute); none: all */
  @property({ converter: (value: string | null) => sectionList(value) }) section:
    | string
    | readonly string[] = [];
  /** Anchors: `#<id>` opens a section and the URL follows the one in view; `false` turns them off */
  @property({ converter: (value: string | null) => value !== 'false' }) anchors = true;

  /** The app's own menu lists the page's sections: the page's `StrMenu` is left out */
  @property({ type: Boolean, attribute: 'no-nav' }) noNav = false;
  /** The manifest's "⋯", as every post has: Edit, copy its JSON, raw data, share, delete */
  @property({ type: Boolean }) menu = false;
  @property({ attribute: false }) menuMessages?: Partial<PostMenuMessages>;

  @state() _menu?: typeof import('./manifestPostMenu').manifestPostMenu;
  /** The manifest's event, for its menu: as published, or the one it would be */
  @state() _event?: SignedEvent;
  /** Its author deleted it from its menu */
  @state() _deleted = false;
  @state() _loaded?: LoadedRender;
  @state() _status: 'loading' | 'ready' | 'missing' = 'loading';
  @state() _host: HostState = pageHost();
  /** The group space the reader chose for the page's community values (`<str-kept-place>`) */
  @state() _keptPlace?: KeptPlaceChange;
  _keepPage?: { key: string; name?: string };
  _persist: Readonly<Record<string, string>> = {};
  _loads = 0;
  /** The forms written inline in the page */
  _postTypes: Record<string, Envelope> = {};
  _stop?: () => void;
  _stopDraft?: () => void;
  _stopSpaces?: () => void;
  _sections?: { stop: () => void; refresh: () => void };
  /** The `<str-render>` whose sections are followed */
  _sectionsOf?: Element;

  get _m(): DashboardMessages {
    return { ...DEFAULT_DASHBOARD_MESSAGES, ...this.messages };
  }

  /** The page's state now (its root scope's) */
  get state(): Record<string, unknown> {
    return this.shadowRoot?.querySelector<StrRender>('str-render')?.runtime?.state() ?? {};
  }

  /** The context now; a page inside another one is `embedded` in it, whatever it was given */
  _hostNow(): HostState {
    const given = pageHost(this.host);
    const space = spaces().find(({ id }) => id === this.space);
    const host = space ? { ...given, space: { id: space.id, name: space.name } } : given;
    return isDrawnByManifest(this) ? { ...host, embedded: true } : host;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this._host = this._hostNow();
    this._stop = watchPageHost(() => {
      this._host = this._hostNow();
      if (this.src && this._status === 'missing') void knowOwnDraft(this.src);
    });
    this._stopSpaces = onSpacesChange(() => {
      if (this.space) this._host = this._hostNow();
    });
    // The user's draft of it saved again, or known only now that they are signed in (#942)
    this._stopDraft = onRegisteredAtChange((address) => {
      if (this.manifest === undefined && this.src && address === canonicalAddress(this.src))
        void this._load();
    });
    // Back on the page: follow its sections again
    if (this.hasUpdated) this.requestUpdate();
  }

  override disconnectedCallback(): void {
    this._stop?.();
    this._stopDraft?.();
    this._stopSpaces?.();
    this._sections?.stop();
    this._sections = undefined;
    this._sectionsOf = undefined;
    super.disconnectedCallback();
  }

  override willUpdate(changed: PropertyValues): void {
    if (changed.has('host') || changed.has('space')) this._host = this._hostNow();
    // Another group's page: what the reader chose was for the one before
    if (changed.has('space')) this._keptPlace = undefined;
    if (this.menu && (changed.has('menu') || changed.has('_loaded'))) void this._loadMenu();
    // Relays given after `src`, or others: loaded again from them (review 6471440531); the
    // same relays in a new list load nothing
    const relaysChanged =
      changed.has('relays') &&
      JSON.stringify(this.relays) !== JSON.stringify(changed.get('relays'));
    if (changed.has('manifest') || changed.has('src') || relaysChanged) void this._load();
    if (changed.has('_loaded') || changed.has('persist') || changed.has('keepAs')) this._keeping();
  }

  override updated(changed: PropertyValues): void {
    const drawn = this.shadowRoot?.querySelector<StrRender>('str-render');
    if (drawn === this._sectionsOf) {
      if (changed.has('section') || changed.has('noNav')) this._sections?.refresh();
      return;
    }
    this._sections?.stop();
    this._sections = undefined;
    this._sectionsOf = drawn ?? undefined;
    if (drawn) void drawn.updateComplete.then(() => this._watchSections(drawn));
  }

  _watchSections(drawn: StrRender): void {
    const root = drawn.shadowRoot;
    if (!root || drawn !== this._sectionsOf) return;
    this._sections = watchSections(root, {
      sections: () => sectionList(this.section),
      anchors: () => this.anchors,
      noMenu: () => this.noNav,
      changed: (sections, inView) =>
        this.dispatchEvent(
          new CustomEvent<SectionsDetail>('str-sections', { detail: { sections, inView } })
        ),
    });
  }

  async _load(): Promise<void> {
    const load = ++this._loads;
    const { manifest, src, relays } = this;
    if (manifest === undefined && !src) {
      this._show(undefined);
      return;
    }
    this._status = 'loading';
    if (manifest === undefined) await knowOwnDraft(src);
    if (load !== this._loads) return;
    const found = await (manifest !== undefined
      ? loadForRender(manifest, { resolve: (ref) => fetchManifestAt(ref, relays) })
      : loadManifestAt(src, relays)
    ).catch(() => undefined);
    if (load === this._loads) this._show(found);
  }

  /** Its menu, and the event the menu is for: what is known at once, then as published */
  async _loadMenu(): Promise<void> {
    const loaded = this._loaded;
    if (!loaded?.spec) return;
    const { manifestPostMenu, manifestEvents } = await import('./manifestPostMenu');
    this._menu = manifestPostMenu;
    for await (const event of manifestEvents(this)) {
      if (this._loaded !== loaded) return;
      this._event = event;
    }
  }

  _show(loaded: LoadedRender | undefined): void {
    this._event = undefined;
    this._deleted = false;
    this._loaded = loaded;
    this._postTypes = loaded?.merged ? inlineParts(loaded.merged) : {};
    this._status = loaded?.spec ? 'ready' : 'missing';
  }

  /** What is kept, and for which page (`keptPageKey`) */
  _keeping(): void {
    const loaded = this._loaded;
    const key = this.keepAs || keptPageKey(this.src, loaded?.merged?.id);
    const name = loaded?.merged?.metadata?.name;
    this._keepPage = key ? { key, ...(name ? { name } : {}) } : undefined;
    this._persist = mergePersist(loaded?.persist, this.persist);
  }

  /** The host's context, with the group space the reader chose (Q37 on #713) */
  _pageHost(): HostState {
    const chosen = this._keptPlace;
    if (!chosen) return this._host;
    const { space: _given, ...rest } = this._host;
    return chosen.space ? { ...rest, space: chosen.space } : rest;
  }

  /**
   * Where the page's community values go, when it keeps any (`community`): "Shared with:
   * <group> ▾", the host's space preselected; the choice is the page's `/host/space`, so posts on
   * it default to the same group (Q37 on #713)
   */
  _keptPlaceTemplate() {
    if (!Object.values(this._persist).includes(COMMUNITY_KEEPER)) return nothing;
    return html`<str-kept-place
      part="kept-place"
      .value=${this._pageHost().space?.id ?? ''}
      @str-kept-place-change=${(e: CustomEvent<KeptPlaceChange>) => {
        this._keptPlace = e.detail;
      }}
    ></str-kept-place>`;
  }

  _problems() {
    const issues = (this._loaded?.issues ?? []).filter((issue) => issue.severity === 'fatal');
    if (issues.length === 0 || this._loaded?.issues.some((i) => i.code === 'not-found')) {
      return html`<p class="str-message" part="message">${this._m.notFound}</p>
        ${linkRelaysPart(this, [this.src], () => void this._load())}`;
    }
    return html`<div class="str-message str-error" part="error">
      ${this._m.cantShow}
      <ul>
        ${issues.slice(0, SHOWN_ISSUES).map((i) => html`<li>${i.path || '/'}: ${i.detail ?? i.code}</li>`)}
      </ul>
    </div>`;
  }

  override render() {
    if (this._status === 'loading') {
      return html`<div class="str-loading" role="status">${this._m.loading}</div>`;
    }
    const loaded = this._loaded;
    if (!loaded?.spec) return this._problems();
    if (this._deleted) {
      const { deleted } = { ...DEFAULT_POST_MENU_MESSAGES, ...this.menuMessages };
      return html`<p class="str-message str-info" part="message" role="status">${deleted}</p>`;
    }
    const isDraft = this.manifest === undefined && isManifestDraft(this.src);
    return html`${this.menu ? this._menu?.(this) : nothing}${isDraft ? html`<p class="str-message" part="message">${this._m.draft}</p>` : nothing}${this._keptPlaceTemplate()}<str-render
      part="container"
      .spec=${loaded.spec as Spec}
      .post=${loaded.post}
      .postTypes=${this._postTypes}
      .output=${loaded.output}
      .host=${this._pageHost()}
      .manifestRelays=${this.manifestRelays}
      .persist=${this._persist}
      .keepPage=${this._keepPage}
      @str-post-published=${showPublished}
      @str-post-queued=${showPublished}
      @str-list-change=${loadListsAgain}
    ></str-render>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-dashboard': StrDashboard;
  }
  interface HTMLElementEventMap {
    'str-sections': CustomEvent<SectionsDetail>;
  }
}
