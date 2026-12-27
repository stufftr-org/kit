/**
 * The menu's "New" (`<str-app-nav>`): one search for what isn't in the menu yet, by the components
 * with entries in it (the chats find people) and by the page's searches (manifests)
 */

import {
  listMenuSearches,
  MANIFEST_SEARCH,
  type MenuResult,
  type MenuSearch,
  type MenuSource,
} from '@stufftr/plugins/menu';
import '@stufftr/ui/web/dialog-button';
import type { StrDialogButton } from '@stufftr/ui/web/dialog-button';
import '@stufftr/ui/web/search-box';
import type { BoxSearch, SearchPick } from '@stufftr/ui/web/search-box';
import { html, nothing, type TemplateResult } from 'lit';

/** A search, and what opens or starts something it found */
export interface NewSearch {
  search: MenuSearch & Pick<BoxSearch, 'near' | 'exact'>;
  pick: (result: SearchPick['result']) => void;
  /** What else can be started, without finding something first */
  other?: { label: string; start: () => void };
}

/** The element that starts something new for a component, e.g. a chat with who was found */
export type Starter = HTMLElement & { show?: (result?: MenuResult) => void };

/** The searches of components with entries in the menu, each once */
export const ownSearches = (
  places: readonly { source: MenuSource; hasHeader: boolean; starter: () => Starter }[]
): NewSearch[] =>
  places
    .flatMap(({ source, hasHeader, starter: starterOf }) => {
      const search = hasHeader ? source.search?.() : undefined;
      if (!search) return [];
      const starter = starterOf();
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

/** The page's searches (`registerMenuSearch`): the page hears what was picked, a manifest opens */
export const pageSearches = (tell: (name: string, detail: unknown) => void): NewSearch[] =>
  listMenuSearches().map((search) => ({
    search,
    pick: (result) => {
      tell('str-menu-found', { search: search.id, result });
      if (search.id === MANIFEST_SEARCH)
        tell('str-menu-select', { chat: '', manifest: result.id, section: '' });
    },
  }));

const close = (e: Event) =>
  (e.currentTarget as HTMLElement).closest<StrDialogButton>('str-dialog-button')?.close();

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
  </str-dialog-button>`;
}
