/**
 * The menu's "New" (`<str-app-nav>`): one search for what isn't in the menu yet, by the components
 * with entries in it (the chats find people) and by the page's searches (manifests)
 */

import type { MenuSearch } from '@stufftr/plugins/menu';
import '@stufftr/ui/web/dialog-button';
import type { StrDialogButton } from '@stufftr/ui/web/dialog-button';
import '@stufftr/ui/web/search-box';
import type { BoxSearch, SearchPick } from '@stufftr/ui/web/search-box';
import { html, nothing, type TemplateResult } from 'lit';

/** A search, and what opens or starts something it found */
export interface NewSearch {
  search: MenuSearch & Pick<BoxSearch, 'near' | 'exact'>;
  pick: (result: SearchPick['result']) => void;
}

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
        (e.currentTarget as HTMLElement).closest<StrDialogButton>('str-dialog-button')?.close();
        const { search, result } = e.detail;
        searches.find((s) => s.search.id === search)?.pick(result);
      }}
    ></str-search-box>
  </str-dialog-button>`;
}
