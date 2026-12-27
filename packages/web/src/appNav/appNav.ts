/**
 * <str-app-nav>: an app's menu (#718), made from the manifests of its pages (`pages`): each page
 * is an entry, its sections (`StrSection`) the entries in it. A section that places a component
 * with entries of its own (`registerMenuEntries` of `@stufftr/plugins/menu`) shows those, e.g. the
 * chats where the chat list is. The search box filters it all; "New" finds what isn't
 * in it yet (people, manifests). Fires `str-menu-open` (`NavTarget`: `{ page, section?, item? }`, the
 * app opens it and sets `selected`), `str-menu-select` (the same as values for a manifest's state:
 * `{ chat, manifest, section }`, also for a manifest found in New chat), `str-menu-pin`
 * (`{ pinned }`), `str-menu-fold` (`{ folded }`) and `str-menu-action` (`{ page, action }`): the
 * app keeps the pins and folds where it keeps its settings. Slots: `start` and `end` beside the
 * search box. Parts: `header`, `input`, `content`, `button`, `item`, `badge`,
 * `message`.
 */

import {
  getMenuEntries,
  listMenuEntries,
  loadMenuEntries,
  type MenuEntries,
  type MenuSource,
  onMenuChange,
} from '@stufftr/plugins/menu';
import type { PageMenu, PageMenuSection } from '@stufftr/render/pageMenu';
import { strExportParts } from '@stufftr/ui';
import { StrElement, strStyles } from '@stufftr/ui/web';
import type { TreeItem } from '@stufftr/ui/web/tree';
import '@stufftr/ui/web/tree';
import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { countOf, entryPlaces, matchingEntries, pinnedEntries, pinnedFirst } from './entries';
import {
  flattened,
  hasEntries,
  matchingItems,
  type NavEntry,
  type NavItemsContext,
  type NavPage,
  type NavTarget,
  navKey,
  navTarget,
  PIN_ACTION,
  pageItem,
  pageLabel,
  pinnedItems,
  sectionItem,
  withOpenSections,
} from './items';
import { selectedValues } from './manifest';
import { type AppNavMessages, DEFAULT_APP_NAV_MESSAGES } from './messages';
import { type NewSearch, newButton, ownSearches, pageSearches, type Starter } from './newButton';
import { entryRows, groupLine, noEntries, type RowsContext } from './rows';
import { foundPages, REMOVE_ACTION, SAVE_ACTION, withFound, withSavedPages } from './savedMerge';
import type { SavedPages } from './savedPages';
import { problemLine, searchField } from './searchField';
import { appNavStyles } from './styles';

export { type NavPage, type NavTarget, navKey } from './items';
export { type AppNavMessages, DEFAULT_APP_NAV_MESSAGES } from './messages';

/** A page without a manifest, or while it is read */
const plainMenu = ({ entries = [] }: NavPage): PageMenu => ({ entries, sections: [] });

@customElement('str-app-nav')
export class StrAppNav extends StrElement {
  static override styles = [...strStyles, appNavStyles];

  @property({ attribute: false }) pages: readonly NavPage[] = [];
  /**
   * One page as a plain list: its name, its entries' header and the slots in one line, the search
   * below it, nothing to fold or pin (`<str-chat-list>` is one)
   */
  @property({ type: Boolean }) flat = false;
  /** Also the manifests the user saved, and their groups share (`savedPages.ts`) */
  @property({ type: Boolean }) saved = false;
  /** What is open */
  @property({ attribute: false }) selected?: NavTarget;
  /** Pinned entries (`navKey(page, section?)`), in their order */
  @property({ attribute: false }) pinned: readonly string[] = [];
  /** Entries the user folded or opened, by `navKey` */
  @property({ attribute: false }) folded: Readonly<Record<string, boolean>> = {};
  /** Properties for components' own entries, by component id, e.g. `{ 'str-chat-list': { chat } }` */
  @property({ attribute: false }) entryProps: Readonly<Record<string, Record<string, unknown>>> =
    {};
  /** Where published pages (`src`) are read from */
  @property({ type: Array }) relays?: string[];
  @property({ attribute: false }) messages?: Partial<AppNavMessages>;

  @state() _menus: ReadonlyMap<string, PageMenu> = new Map();
  @state() _query = '';
  @state() _savedPages: readonly NavPage[] = [];
  /** Opened from "New" on this page: they stay until it is left, to be saved (a phone's Back closes them) */
  @state() _found: readonly NavPage[] = [];
  @state() _problem = '';
  _saving?: SavedPages;
  /** Raised when a component's entries changed */
  @state() _changes = 0;
  /** Where components' own entries come from, by their place */
  _sources = new Map<string, MenuSource>();
  /** The elements beside them, by their place: kept, so they don't load again with each drawing */
  _elements = new Map<string, HTMLElement>();
  /** The entry whose action its component's panel shows, by its place */
  @state() _shown: ReadonlyMap<string, { id: string; action: string }> = new Map();
  /** What each page's menu was read from */
  _read = new Map<string, Pick<NavPage, 'manifest' | 'src'> & { key: string }>();
  _loads = 0;
  _stop?: () => void;

  get _m(): AppNavMessages {
    return { ...DEFAULT_APP_NAV_MESSAGES, ...this.messages };
  }

  get _pagesNow(): readonly NavPage[] {
    if (!this.saved) return this.pages;
    const canSave = this._saving?.canSave() ?? false;
    return withSavedPages(withFound(this.pages, this._found), this._savedPages, {
      canSave,
      messages: this._m,
    });
  }

  /** Follows what is saved, while the menu shows it */
  async _follow(): Promise<void> {
    this._saving?.stop();
    this._saving = undefined;
    if (!this.saved || !this.isConnected) return;
    const { followSavedPages } = await import('./savedPages');
    if (!this.saved || !this.isConnected || this._saving) return;
    this._saving = followSavedPages((pages) => {
      this._savedPages = pages;
      void this._load();
    });
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this._stop = onMenuChange(() => {
      this.requestUpdate();
      void this._load();
    });
    if (!this.hasUpdated) return;
    void this._follow();
    void this._load();
    this.requestUpdate();
  }

  override disconnectedCallback(): void {
    this._stop?.();
    this._saving?.stop();
    this._saving = undefined;
    // Made again when it is back on the page
    for (const source of this._sources.values()) source.stop?.();
    this._sources.clear();
    super.disconnectedCallback();
  }

  override willUpdate(changed: PropertyValues): void {
    if (changed.has('saved')) void this._follow();
    if (changed.has('pages')) this._found = foundPages(this.pages, this._found);
    if (changed.has('pages') || changed.has('relays')) void this._load();
    if (changed.has('entryProps')) {
      for (const [place, source] of this._sources) {
        source.set(this.entryProps[place.slice(place.lastIndexOf(' ') + 1)] ?? {});
      }
    }
  }

  async _load(): Promise<void> {
    const load = ++this._loads;
    const withEntries = listMenuEntries().map((entries) => entries.id);
    // Pages given again as they were (e.g. with the open one's `sections`) aren't read again
    const isKnown = ({ id, manifest, src }: NavPage): boolean => {
      const last = this._read.get(id);
      const key = `${withEntries} ${this.relays}`;
      return !!last && last.manifest === manifest && last.src === src && last.key === key;
    };
    await Promise.all(
      this._pagesNow.map(async (page) => {
        if (isKnown(page) || (page.manifest === undefined && !page.src)) return;
        // A page that can't be read keeps its line, with the name the app gave it
        const menu = await import('./pages')
          .then(({ readPage }) => readPage(page, { withEntries, relays: this.relays }))
          .catch(() => undefined);
        // Each shows as soon as it is read: one from relays holds up no other
        if (load !== this._loads || !menu) return;
        this._menus = new Map(this._menus).set(page.id, menu);
        const { manifest, src } = page;
        this._read.set(page.id, { manifest, src, key: `${withEntries} ${this.relays}` });
      })
    );
  }

  _tell(name: string, detail: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  _open(target: NavTarget): void {
    this._tell('str-menu-open', target);
    this._tell('str-menu-select', selectedValues(target, this._pagesNow));
  }

  _isFolded(key: string, fallback: boolean): boolean {
    // The open page shows its sections
    const isOpen = key === navKey(this.selected?.page ?? '');
    return this.folded[key] ?? (isOpen ? false : fallback);
  }

  _fold(key: string, folded: boolean): void {
    this.folded = { ...this.folded, [key]: folded };
    this._tell('str-menu-fold', { folded: this.folded });
  }

  _act(key: string, action: string): void {
    if (action !== PIN_ACTION) {
      const page = navTarget(key)?.page;
      if (page && this._saving && [SAVE_ACTION, REMOVE_ACTION].includes(action)) {
        if (action === REMOVE_ACTION) this._found = this._found.filter(({ id }) => id !== page);
        void this._saving.change(page, action === SAVE_ACTION, this.relays).then((problem) => {
          this._problem = problem ?? '';
        });
      } else this._tell('str-menu-action', { page, action });
      return;
    }
    this.pinned = this.pinned.includes(key)
      ? this.pinned.filter((k) => k !== key)
      : [...this.pinned, key];
    this._tell('str-menu-pin', { pinned: this.pinned });
  }

  get _context(): NavItemsContext {
    return {
      isPinned: (key) => this.pinned.includes(key),
      isFolded: (key, fallback) => this._isFolded(key, fallback),
      pinLabel: this._m.pin,
      unpinLabel: this._m.unpin,
    };
  }

  _entries(): NavEntry[] {
    return this._pagesNow.map((page) => ({
      page,
      menu: flattened(withOpenSections(this._menus.get(page.id) ?? plainMenu(page), page.sections)),
    }));
  }

  _tree(items: readonly TreeItem[], label: string): TemplateResult | typeof nothing {
    const shown = matchingItems(items, this._query);
    if (shown.length === 0) return nothing;
    const { selected } = this;
    const at = selected && !selected.item ? navKey(selected.page, selected.section) : '';
    return html`<str-tree
      exportparts=${strExportParts}
      required
      .label=${label}
      .items=${shown}
      .selected=${at}
      @str-select=${(e: CustomEvent<{ selected: string }>) => {
        e.stopPropagation();
        const target = navTarget(e.detail.selected);
        if (target) this._open(target);
      }}
      @str-fold=${(e: CustomEvent<{ id: string; folded: boolean }>) => {
        e.stopPropagation();
        this._fold(e.detail.id, e.detail.folded);
      }}
      @str-tree-action=${(e: CustomEvent<{ id: string; action: string }>) => {
        e.stopPropagation();
        this._act(e.detail.id, e.detail.action);
      }}
    ></str-tree>`;
  }

  /** Where a component's entries come from, made once for its place in the menu */
  _source({ page, section }: NavTarget, own: MenuEntries): MenuSource {
    const place = `${navKey(page, section)} ${own.id}`;
    const known = this._sources.get(place);
    if (known) return known;
    const source = own.source();
    this._sources.set(place, source);
    source.set(this.entryProps[own.id] ?? {});
    source.subscribe(() => {
      this._changes += 1;
    });
    return source;
  }

  /** An element beside a component's entries, made once for its place; it may open an entry too */
  _element(at: NavTarget, own: MenuEntries, tagName: string, set: Record<string, unknown> = {}) {
    const place = `${navKey(at.page, at.section)} ${own.id} ${tagName}`;
    const known = this._elements.get(place);
    const element = known ?? document.createElement(tagName);
    if (!known) {
      this._elements.set(place, element);
      element.setAttribute('exportparts', strExportParts);
      const { opens } = own;
      if (opens) {
        element.addEventListener(opens.event, (e) => {
          const item = opens.id((e as CustomEvent).detail);
          if (item) this._open({ ...at, item });
        });
      }
    }
    return Object.assign(element, this.entryProps[own.id], set);
  }

  /** Beside its name; without its button where the menu's "New" stands for it */
  _header(at: NavTarget, own: MenuEntries) {
    if (!own.header) return nothing;
    const noButton = !this.flat && !!this._source(at, own).search;
    return this._element(at, own, own.header, { noButton });
  }

  _above(at: NavTarget, own: MenuEntries) {
    return own.above ? this._element(at, own, own.above) : nothing;
  }

  _panel(at: NavTarget, own: MenuEntries) {
    const action = this._shown.get(`${navKey(at.page, at.section)} ${own.id}`);
    return own.panel ? this._element(at, own, own.panel, { action }) : nothing;
  }

  _rowsContext(at: NavTarget, own: MenuEntries): RowsContext {
    const source = this._source(at, own);
    const { selected } = this;
    const item = selected?.page === at.page ? (selected.item ?? '') : '';
    return {
      messages: this._m,
      selected: item && (source.markedFor?.(item) ?? item),
      open: (id) => {
        source.open?.(id);
        this._open({ ...at, item: id });
      },
      act: (id, action) => {
        if (source.act?.(id, action)) return;
        const place = `${navKey(at.page, at.section)} ${own.id}`;
        this._shown = new Map(this._shown).set(place, { id, action });
      },
      fold: (id, folded) => source.fold?.(id, folded),
    };
  }

  /** A component's entries in their place; in a flat menu the pinned ones are first */
  _rows(at: NavTarget, own: MenuEntries): TemplateResult {
    const source = this._source(at, own);
    const found = matchingEntries(source.entries(), this._query);
    const shown = this.flat ? pinnedFirst(found) : found;
    return html`${entryRows(shown, this._rowsContext(at, own))}
    ${shown.length === 0 ? noEntries(source.empty?.() ?? []) : nothing}`;
  }

  /** A page or a section with components' own entries: a line of its own, and what is in it */
  _group(
    page: NavPage,
    at: Pick<PageMenuSection, 'label' | 'icon' | 'entries' | 'children'> & { id?: string }
  ): TemplateResult {
    const m = this._m;
    const target: NavTarget = { page: page.id, ...(at.id ? { section: at.id } : {}) };
    const key = navKey(page.id, at.id);
    // What is searched for must show
    const folded = !this._query.trim() && this._isFolded(key, false);
    const owns = at.entries.flatMap((id) => getMenuEntries(id) ?? []);
    for (const own of owns) void loadMenuEntries(own.id).catch(() => undefined);
    const inside = entryPlaces(page.id, { entries: at.entries, sections: at.children }, at.id);
    const count = folded
      ? inside.reduce((all, i) => all + countOf(this._source(i.at, i.own).entries()), 0)
      : 0;
    const isPlain = (s: PageMenuSection) =>
      !hasEntries({ entries: s.entries, sections: s.children });
    const pin = { id: PIN_ACTION, label: this.pinned.includes(key) ? m.unpin : m.pin };
    return html`<section aria-label=${at.label}>
      ${groupLine({
        label: at.label,
        icon: at.icon,
        folded,
        count,
        messages: m,
        header: owns.map((own) => this._header(target, own)),
        actions: [pin, ...(at.id ? [] : (page.actions ?? []))],
        fold: () => this._fold(key, !folded),
        open: () => this._open(target),
        act: (action) => this._act(key, action),
      })}
      ${
        folded
          ? nothing
          : html`${owns.map((own) => html`${this._above(target, own)}${this._rows(target, own)}`)}
              ${this._tree(
                at.children.filter(isPlain).map((s) => sectionItem(page.id, s, this._context)),
                at.label
              )}
              ${at.children.filter((s) => !isPlain(s)).map((s) => this._group(page, s))}`
      }
    </section>`;
  }

  /** The pages in their order: those that are plain trees next to each other as one */
  _pages(entries: readonly NavEntry[]): TemplateResult[] {
    const parts: TemplateResult[] = [];
    let plain: TreeItem[] = [];
    const flush = () => {
      const tree = this._tree(plain, this._m.label);
      if (tree !== nothing) parts.push(tree as TemplateResult);
      plain = [];
    };
    for (const entry of entries) {
      if (!hasEntries(entry.menu)) {
        plain.push(pageItem(entry, this._context));
        continue;
      }
      flush();
      const { page, menu } = entry;
      parts.push(
        this._group(page, {
          label: pageLabel(entry),
          ...(page.icon ? { icon: page.icon } : {}),
          entries: menu.entries,
          children: menu.sections,
        })
      );
    }
    flush();
    return parts;
  }

  /** What is pinned: pages and sections, then the components' own; found in its place on a search */
  _pinned(entries: readonly NavEntry[]): TemplateResult | typeof nothing {
    if (this._query.trim()) return nothing;
    const items = pinnedItems(this.pinned, entries, this._context);
    const own = entries
      .flatMap(({ page, menu }) => entryPlaces(page.id, menu))
      .map(({ at, own }) => ({ at, own, pins: pinnedEntries(this._source(at, own).entries()) }))
      .filter(({ pins }) => pins.length > 0);
    if (items.length + own.length === 0) return nothing;
    return html`<h3>${this._m.pinned}</h3>
      ${this._tree(items, this._m.pinned)}
      ${own.map(({ at, own, pins }) => entryRows(pins, this._rowsContext(at, own)))}`;
  }

  /** What "New" finds: the components' own first, each once, then the page's searches */
  _newSearches(entries: readonly NavEntry[]): NewSearch[] {
    const own = entries
      .flatMap(({ page, menu }) => entryPlaces(page.id, menu))
      .map(({ at, own }) => ({
        source: this._source(at, own),
        starter: () => (own.header ? this._header(at, own) : nothing) as Starter,
        hasHeader: !!own.header,
      }));
    return [...ownSearches(own), ...pageSearches((name, detail) => this._tell(name, detail))];
  }

  _searchBox(): TemplateResult {
    return searchField(this._m.search, this._query, (query) => {
      this._query = query;
    });
  }

  /** `flat`: the first page's entries as a plain list */
  _flat({ page, menu }: NavEntry): TemplateResult {
    const owns = menu.entries.flatMap((id) => getMenuEntries(id) ?? []);
    for (const own of owns) void loadMenuEntries(own.id).catch(() => undefined);
    const at = { page: page.id };
    return html`<div class="top" part="header">
        <slot name="start"></slot>
        <h2>${pageLabel({ page, menu })}</h2>
        ${owns.map((own) => this._header(at, own))}
        <slot name="end"></slot>
      </div>
      <div class="search">${this._searchBox()}</div>
      ${owns.map((own) => this._above(at, own))}
      <div class="content" part="content">
        ${owns.map((own) => this._rows(at, own))}
      </div>
      ${owns.map((own) => this._panel(at, own))}`;
  }

  override render() {
    const entries = this._entries();
    const [first] = entries;
    if (this.flat) return first ? this._flat(first) : nothing;
    return html`<div class="top" part="header">
        <slot name="start"></slot>
        ${this._searchBox()} ${newButton(this._m.new, this._newSearches(entries))}
        <slot name="end"></slot>
      </div>
      <nav class="content" part="content" aria-label=${this._m.label}>
        ${problemLine(this._problem && this._m.failed(this._problem))} ${this._pinned(entries)}
        ${this._pages(entries)}
      </nav>
      ${entries.flatMap(({ page, menu }) =>
        entryPlaces(page.id, menu).map(({ at, own }) => this._panel(at, own))
      )}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-app-nav': StrAppNav;
  }
}
