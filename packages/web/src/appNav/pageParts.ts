/** How <str-app-nav> draws its pages: plain trees, and those that hold components' own entries */

import {
  getMenuEntries,
  loadMenuEntries,
  type MenuEntries,
  type MenuEntry,
} from '@stufftr/plugins/menu';
import type { PageMenuSection } from '@stufftr/render/pageMenu';
import type { TreeItem } from '@stufftr/ui/web/tree';
import { html, nothing, type TemplateResult } from 'lit';
import { countOf, entryPlaces } from './entries';
import type { EntryPage } from './entryPages';
import {
  hasEntries,
  type NavEntry,
  type NavItemsContext,
  type NavPage,
  type NavTarget,
  navKey,
  pageItem,
  pageLabel,
  sectionItem,
} from './items';
import type { AppNavMessages } from './messages';
import { isPinned, type NavPin, PIN_ACTION } from './pins';
import { groupLine } from './rows';

/** The menu, as drawing its pages needs it */
interface DrawnMenu {
  readonly _m: AppNavMessages;
  readonly _query: string;
  readonly _context: NavItemsContext;
  readonly pinned: readonly NavPin[];
  _isFolded(key: string, fallback: boolean): boolean;
  _fold(key: string, folded: boolean): void;
  _open(target: NavTarget): void;
  _act(key: string, action: string): void;
  _entryPageAt(at: NavTarget): EntryPage | undefined;
  _entriesAt(at: NavTarget, own: MenuEntries): readonly MenuEntry[];
  _header(at: NavTarget, own: MenuEntries): unknown;
  _above(at: NavTarget, own: MenuEntries): unknown;
  _rows(at: NavTarget, own: MenuEntries): TemplateResult;
  _tree(items: readonly TreeItem[], label: string): TemplateResult | typeof nothing;
}

/** A page or a section with components' own entries: a line of its own, and what is in it */
function groupPart(
  menu: DrawnMenu,
  page: NavPage,
  at: Pick<PageMenuSection, 'label' | 'icon' | 'entries' | 'children'> & { id?: string }
): TemplateResult {
  const m = menu._m;
  const target: NavTarget = { page: page.id, ...(at.id ? { section: at.id } : {}) };
  const key = navKey(page.id, at.id);
  // What is searched for must show
  const folded = !menu._query.trim() && menu._isFolded(key, false);
  const owns = at.entries.flatMap((id) => getMenuEntries(id) ?? []);
  for (const own of owns) void loadMenuEntries(own.id).catch(() => undefined);
  const inside = entryPlaces(page.id, { entries: at.entries, sections: at.children }, at.id);
  const count = folded
    ? inside.reduce((all, i) => all + countOf(menu._entriesAt(i.at, i.own)), 0)
    : 0;
  const isEntryPage = !!menu._entryPageAt(target);
  const rows = owns.map(
    (own) => html`${isEntryPage ? nothing : menu._above(target, own)}${menu._rows(target, own)}`
  );
  // An entry the page doesn't place itself comes after its sections
  const isLast = isEntryPage && !at.id;
  const isPlain = (s: PageMenuSection) => !hasEntries({ entries: s.entries, sections: s.children });
  const pin = { id: PIN_ACTION, label: isPinned(menu.pinned, key) ? m.unpin : m.pin };
  return html`<section aria-label=${at.label}>
    ${groupLine({
      label: at.label,
      icon: at.icon,
      folded,
      count,
      messages: m,
      header: isEntryPage ? [] : owns.map((own) => menu._header(target, own)),
      actions: [pin, ...(at.id ? [] : (page.actions ?? []))],
      fold: () => menu._fold(key, !folded),
      open: () => menu._open(target),
      act: (action) => menu._act(key, action),
    })}
    ${
      folded
        ? nothing
        : html`${isLast ? nothing : rows}
            ${menu._tree(
              at.children.filter(isPlain).map((s) => sectionItem(page.id, s, menu._context)),
              at.label
            )}
            ${at.children.filter((s) => !isPlain(s)).map((s) => groupPart(menu, page, s))}
            ${isLast ? rows : nothing}`
    }
  </section>`;
}

/** The pages in their order: those that are plain trees next to each other as one */
export function pageParts(menu: DrawnMenu, entries: readonly NavEntry[]): TemplateResult[] {
  const parts: TemplateResult[] = [];
  let plain: TreeItem[] = [];
  const flush = () => {
    const tree = menu._tree(plain, menu._m.label);
    if (tree !== nothing) parts.push(tree as TemplateResult);
    plain = [];
  };
  for (const entry of entries) {
    if (!hasEntries(entry.menu)) {
      plain.push(pageItem(entry, menu._context));
      continue;
    }
    flush();
    const { page, menu: of } = entry;
    parts.push(
      groupPart(menu, page, {
        label: pageLabel(entry),
        ...(page.icon ? { icon: page.icon } : {}),
        entries: of.entries,
        children: of.sections,
      })
    );
  }
  flush();
  return parts;
}
