/**
 * <str-app-nav>: an app's menu (#718), made from the manifests of its pages (`pages`): each page
 * is an entry, its sections (`StrSection`) the entries in it. A section that places a component
 * with entries of its own (`registerMenuEntries` of `@stufftr/plugins/menu`) shows those, e.g. the
 * chats where the chat list is. The search box filters it all, and offers the searches registered
 * with `registerMenuSearch`. Fires `str-menu-open` (`NavTarget`: `{ page, section?, item? }`, the
 * app opens it and sets `selected`), `str-menu-found` (`{ search, result }`), `str-menu-pin`
 * (`{ pinned }`), `str-menu-fold` (`{ folded }`) and `str-menu-action` (`{ page, action }`): the
 * app keeps the pins and folds where it keeps its settings. Slots: `start` and `end` beside the
 * search box. Parts: `header`, `input`, `content`, `button`, `item`, `badge`,
 * `message`.
 */

import { fetchManifestAt } from '@stufftr/manifest/lookup';
import {
  getMenuEntries,
  listMenuEntries,
  listMenuSearches,
  loadMenuEntries,
  type MenuEntries,
  type MenuResult,
  type MenuSearch,
  onMenuChange,
} from '@stufftr/plugins/menu';
import { type PageMenu, type PageMenuSection, pageMenu } from '@stufftr/render/pageMenu';
import { strExportParts } from '@stufftr/ui';
import { iconOrText, StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/menu-button';
import type { TreeItem } from '@stufftr/ui/web/tree';
import '@stufftr/ui/web/tree';
import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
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
} from './appNavItems';
import { type AppNavMessages, DEFAULT_APP_NAV_MESSAGES } from './appNavMessages';
import { appNavStyles } from './appNavStyles';

export { type NavPage, type NavTarget, navKey } from './appNavItems';
export { type AppNavMessages, DEFAULT_APP_NAV_MESSAGES } from './appNavMessages';

const NO_MENU: PageMenu = { entries: [], sections: [] };

/** Fewer characters than this search nothing beyond the menu */
const MIN_QUERY = 2;

type Found =
  { status: 'searching' | 'failed' } | { status: 'done'; results: readonly MenuResult[] };

@customElement('str-app-nav')
export class StrAppNav extends StrElement {
  static override styles = [...strStyles, appNavStyles];

  @property({ attribute: false }) pages: readonly NavPage[] = [];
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
  /** What the searches found, by their id, for the query as it is */
  @state() _found: ReadonlyMap<string, Found> = new Map();
  /** What components' own entries count, by their place (`navKey`) */
  @state() _counts: ReadonlyMap<string, number> = new Map();
  /** Components' elements, by where they are: kept, so they don't load again with each drawing */
  _elements = new Map<string, HTMLElement>();
  /** What each page's menu was read from */
  _read = new Map<string, Pick<NavPage, 'manifest' | 'src'> & { key: string }>();
  _loads = 0;
  _stop?: () => void;

  get _m(): AppNavMessages {
    return { ...DEFAULT_APP_NAV_MESSAGES, ...this.messages };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this._stop = onMenuChange(() => void this._load());
    if (this.hasUpdated) void this._load();
  }

  override disconnectedCallback(): void {
    this._stop?.();
    super.disconnectedCallback();
  }

  override willUpdate(changed: PropertyValues): void {
    if (changed.has('pages') || changed.has('relays')) void this._load();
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
    const resolve = (ref: string) => fetchManifestAt(ref, this.relays);
    const read = async ({ manifest, src }: NavPage): Promise<PageMenu | undefined> => {
      const found = manifest ?? (src ? await resolve(src) : undefined);
      return found ? pageMenu(found, { withEntries, resolve }) : undefined;
    };
    await Promise.all(
      this.pages.map(async (page) => {
        if (isKnown(page)) return;
        // A page that can't be read keeps its line, with the name the app gave it
        const menu = await read(page).catch(() => undefined);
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
      this._tell('str-menu-action', { page: navTarget(key)?.page, action });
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
    return this.pages.map((page) => ({
      page,
      menu: flattened(withOpenSections(this._menus.get(page.id) ?? NO_MENU, page.sections)),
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

  /**
   * An element of a component's own entries, made once for its place in the menu; what the user
   * picks in it opens there. Its properties are set with each drawing
   */
  _element(
    { page, section }: NavTarget,
    own: MenuEntries,
    tagName: string,
    set: Record<string, unknown> = {}
  ): HTMLElement {
    const place = `${navKey(page, section)} ${own.id} ${tagName}`;
    const known = this._elements.get(place);
    const element = known ?? document.createElement(tagName);
    if (!known) {
      this._elements.set(place, element);
      element.setAttribute('exportparts', strExportParts);
      element.addEventListener(own.event, (e) => {
        const item = getMenuEntries(own.id)?.picked((e as CustomEvent).detail);
        if (item) this._open({ page, ...(section ? { section } : {}), item });
      });
      const { count } = own;
      if (count && tagName === own.tagName) {
        element.addEventListener(count.event, (e) => {
          const counted = count.read((e as CustomEvent).detail);
          this._counts = new Map(this._counts).set(place, counted);
        });
      }
    }
    return Object.assign(element, this.entryProps[own.id], set);
  }

  /** What is counted in a folded line: a page's own entries and those of its sections */
  _count({ page, section }: NavTarget): number {
    return [...this._counts].reduce((all, [place, count]) => {
      // `place` starts with its `navKey`
      const isIn = section
        ? place.startsWith(`${navKey(page, section)} `)
        : place.startsWith(navKey(page).slice(0, -1));
      return isIn ? all + count : all;
    }, 0);
  }

  _rows(at: NavTarget, own: MenuEntries): TemplateResult {
    const { selected } = this;
    const item = selected?.page === at.page ? (selected.item ?? '') : '';
    return html`${own.above ? this._element(at, own, own.above) : nothing}
    ${this._element(at, own, own.tagName, { query: this._query, selected: item })}`;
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
    const count = folded ? this._count(target) : 0;
    const isPlain = (s: PageMenuSection) =>
      !hasEntries({ entries: s.entries, sections: s.children });
    const pin = { id: PIN_ACTION, label: this.pinned.includes(key) ? m.unpin : m.pin };
    return html`<section aria-label=${at.label}>
      <div class="line">
        <button
          type="button"
          class="str-icon-button"
          part="button"
          aria-expanded=${folded ? 'false' : 'true'}
          aria-label=${folded ? m.show(at.label) : m.hide(at.label)}
          @click=${() => this._fold(key, !folded)}
        >
          <span aria-hidden="true">${folded ? '▸' : '▾'}</span>
        </button>
        <button
          type="button"
          class="str-button str-text name"
          part="item"
          @click=${() => this._open(target)}
        >
          ${at.icon ? html`<span aria-hidden="true">${iconOrText(at.icon)}</span>` : nothing}
          <span class="label">${at.label}</span>
          ${
            count > 0
              ? html`<span class="str-badge str-primary" part="badge" role="img" aria-label=${m.count(count)}>${count}</span>`
              : nothing
          }
        </button>
        ${owns.map((own) => (own.header ? this._element(target, own, own.header) : nothing))}
        <str-menu-button
          exportparts="button, menu"
          .items=${[pin, ...(at.id ? [] : (page.actions ?? []))]}
          @str-select=${(e: CustomEvent<{ selected: string }>) => {
            e.stopPropagation();
            this._act(key, e.detail.selected);
          }}
        ></str-menu-button>
      </div>
      <!-- Folded, its elements stay: they go on counting -->
      <div ?hidden=${folded}>
        ${owns.map((own) => this._rows(target, own))}
        ${this._tree(
          at.children.filter(isPlain).map((s) => sectionItem(page.id, s, this._context)),
          at.label
        )}
        ${at.children.filter((s) => !isPlain(s)).map((s) => this._group(page, s))}
      </div>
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

  _type(query: string): void {
    this._query = query;
    this._found = new Map();
  }

  async _search({ id, search }: MenuSearch): Promise<void> {
    const query = this._query.trim();
    const set = (found: Found) => {
      // The user typed on meanwhile
      if (query === this._query.trim()) this._found = new Map(this._found).set(id, found);
    };
    set({ status: 'searching' });
    try {
      set({ status: 'done', results: await search(query) });
    } catch {
      set({ status: 'failed' });
    }
  }

  _results({ id, label }: MenuSearch): TemplateResult | typeof nothing {
    const m = this._m;
    const found = this._found.get(id);
    if (!found) return nothing;
    if (found.status !== 'done') {
      const text = found.status === 'searching' ? m.searching : m.searchFailed(label);
      return html`<p class="str-hint line" part="message" role="status">${text}</p>`;
    }
    if (found.results.length === 0) {
      return html`<p class="str-hint line" part="message" role="status">${m.nothingFound(label)}</p>`;
    }
    return html`<h3>${label}</h3>
      ${found.results.map(
        (result) => html`<button
          type="button"
          class="str-list-item"
          part="item"
          @click=${() => this._tell('str-menu-found', { search: id, result })}
        >
          <span class="found">
            <span>${result.label}</span>
            ${result.note ? html`<span class="str-hint">${result.note}</span>` : nothing}
          </span>
        </button>`
      )}`;
  }

  /** The searches beyond the menu: each runs when pressed, as what is typed then leaves the device */
  _searches(): TemplateResult | typeof nothing {
    const searches = listMenuSearches();
    if (this._query.trim().length < MIN_QUERY || searches.length === 0) return nothing;
    return html`<div class="searches">
        ${searches.map(
          (search) => html`<button
            type="button"
            class="str-button str-tonal str-small"
            part="button"
            @click=${() => void this._search(search)}
          >
            ${this._m.searchIn(search.label)}
          </button>`
        )}
      </div>
      ${searches.map((search) => this._results(search))}`;
  }

  override render() {
    const m = this._m;
    const entries = this._entries();
    const pins = this._tree(pinnedItems(this.pinned, entries, this._context), m.pinned);
    return html`<div class="top" part="header">
        <slot name="start"></slot>
        <input
          class="str-input grow"
          part="input"
          type="search"
          aria-label=${m.search}
          placeholder=${m.search}
          .value=${this._query}
          @input=${(e: Event) => this._type((e.target as HTMLInputElement).value)}
        />
        <slot name="end"></slot>
      </div>
      <nav class="content" part="content" aria-label=${m.label}>
        ${pins === nothing ? nothing : html`<h3>${m.pinned}</h3>${pins}`} ${this._pages(entries)}
        ${this._searches()}
      </nav>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-app-nav': StrAppNav;
  }
}
