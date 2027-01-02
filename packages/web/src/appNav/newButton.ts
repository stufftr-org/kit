/**
 * The menu's "New" (`<str-app-nav>`): one search for what isn't in the menu yet, by the components
 * with entries in it (the chats find people) and by the page's searches (manifests)
 */

import {
  listMenuSearches,
  MANIFEST_SEARCH,
  type MenuEntries,
  type MenuResult,
  type MenuSearch,
  type MenuSource,
} from '@stufftr/plugins/menu';
import '@stufftr/ui/web/dialog-button';
import type { StrDialogButton } from '@stufftr/ui/web/dialog-button';
import '@stufftr/ui/web/search-box';
import type { BoxSearch, SearchPick } from '@stufftr/ui/web/search-box';
import { html, nothing, type TemplateResult } from 'lit';
import { entryPlaces } from './entries';
import type { NavEntry, NavTarget } from './items';
import type { AppNavMessages } from './messages';

/** A search, and what opens or starts something it found */
export interface NewSearch {
  search: MenuSearch & Pick<BoxSearch, 'near' | 'exact'>;
  pick: (result: SearchPick['result']) => void;
  /** What else can be started, without finding something first */
  other?: { label: string; start: () => void };
  /** Opens the composer for something as JSON or a file, a manifest above all (#942) */
  openJson?: { label: string; saved: (address: string) => void };
}

/** The components' own searches, each once: their `header` starts what is picked */
const ownSearches = (
  places: ReadonlyArray<{ at: NavTarget; own: MenuEntries }>,
  sourceOf: (at: NavTarget, own: MenuEntries) => MenuSource,
  headerOf: (at: NavTarget, own: MenuEntries) => unknown
): NewSearch[] =>
  places
    .flatMap(({ at, own }) => {
      const source = sourceOf(at, own);
      const search = own.header ? source.search?.() : undefined;
      if (!search) return [];
      const starter = headerOf(at, own) as { show?: (result?: MenuResult) => void };
      const label = source.starts?.();
      return [
        {
          search,
          pick: (result: MenuResult) => starter.show?.(result),
          ...(label ? { other: { label, start: () => starter.show?.() } } : {}),
        },
      ];
    })
    .filter(({ search }, i, all) => all.findIndex((o) => o.search.id === search.id) === i);

/** Opens a manifest in the app, by its address */
const opened = (tell: (name: string, detail: unknown) => void) => (address: string) =>
  tell('str-menu-select', { chat: '', manifest: address, section: '', space: '', post: '' });

/** The page's searches (`registerMenuSearch`): the page hears what was picked, a manifest opens */
const pageSearches = (
  tell: (name: string, detail: unknown) => void,
  openJson: string
): NewSearch[] =>
  listMenuSearches().map((search) => ({
    search,
    ...(search.id === MANIFEST_SEARCH
      ? { openJson: { label: openJson, saved: opened(tell) } }
      : {}),
    pick: (result) => {
      tell('str-menu-found', { search: search.id, result });
      if (search.id === MANIFEST_SEARCH) opened(tell)(result.id);
    },
  }));

/** The menu, as its searches need it */
interface SearchedMenu {
  readonly _m: AppNavMessages;
  _source: (at: NavTarget, own: MenuEntries) => MenuSource;
  _header: (at: NavTarget, own: MenuEntries) => unknown;
  _tell: (name: string, detail: unknown) => void;
}

/** What "New" finds: the components' own first, each once, then the page's searches */
export function newSearches(menu: SearchedMenu, entries: readonly NavEntry[]): NewSearch[] {
  const own = ownSearches(
    entries.flatMap(({ item, menu: of }) => entryPlaces(item.id, of)),
    (at, component) => menu._source(at, component),
    (at, component) => menu._header(at, component)
  );
  return [...own, ...pageSearches((name, detail) => menu._tell(name, detail), menu._m.openJson)];
}

const close = (e: Event) =>
  (e.currentTarget as HTMLElement).closest<StrDialogButton>('str-dialog-button')?.close();

/** An empty composer in place of the one that has what was saved */
const startAgain = (button: StrDialogButton): void => {
  const old = button.querySelector('str-post');
  // With the same attributes, but nothing it holds
  if (old) old.replaceWith(old.cloneNode());
};

/** The composer as JSON in a dialog of its own; a manifest saved there as a draft opens (#942) */
const jsonButton = ({ label, saved }: NonNullable<NewSearch['openJson']>): TemplateResult =>
  html`<str-dialog-button
    label=${label}
    @click=${() => void import('../render/postElement')}
    @str-manifest-draft=${(e: CustomEvent<{ address: string }>) => {
      e.stopPropagation();
      const own = e.currentTarget as StrDialogButton;
      own.close();
      startAgain(own);
      own.parentElement?.closest<StrDialogButton>('str-dialog-button')?.close();
      saved(e.detail.address);
    }}
  >
    <str-post starts-as-json drafts></str-post>
  </str-dialog-button>`;

export function newButton(
  label: string,
  searches: readonly NewSearch[]
): TemplateResult | typeof nothing {
  if (searches.length === 0) return nothing;
  return html`<str-dialog-button class="new-button" label=${label}>
    <str-search-box
      .searches=${searches.map(({ search }) => search)}
      exportparts="input, menu, avatar"
      @str-search-pick=${(e: CustomEvent<SearchPick>) => {
        e.stopPropagation();
        close(e);
        const { search, result } = e.detail;
        searches.find((s) => s.search.id === search)?.pick(result);
      }}
    ></str-search-box>
    ${searches.map(({ other }) =>
      other
        ? html`<button
            type="button"
            class="str-button str-text"
            part="button"
            @click=${(e: Event) => {
              close(e);
              other.start();
            }}
          >
            ${other.label}
          </button>`
        : nothing
    )}
    ${searches.map(({ openJson }) => (openJson ? jsonButton(openJson) : nothing))}
  </str-dialog-button>`;
}
