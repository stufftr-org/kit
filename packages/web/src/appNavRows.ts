/** How <str-app-nav> draws components' own entries: those with children as trees, others as rows */

import { shortTime } from '@stufftr/core/helpers/dayTime';
import type { MenuEntry, MenuEntryAction } from '@stufftr/plugins/menu';
import { strExportParts } from '@stufftr/ui';
import { avatar, iconOrText } from '@stufftr/ui/web';
import '@stufftr/ui/web/menu-button';
import '@stufftr/ui/web/tree';
import { html, nothing, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { entryItem, holdsEntry } from './appNavEntries';
import type { AppNavMessages } from './appNavMessages';

export interface RowsContext {
  messages: AppNavMessages;
  /** The entry marked as open */
  selected: string;
  open: (id: string) => void;
  act: (id: string, action: string) => void;
  fold: (id: string, folded: boolean) => void;
}

const countBadge = ({ count = 0, marked }: MenuEntry, m: AppNavMessages) =>
  count > 0 || marked
    ? html`<span
        class="str-badge str-primary"
        part="badge"
        role="img"
        aria-label=${count > 0 ? m.count(count) : (marked ?? '')}
        >${count > 0 ? count : '•'}</span
      >`
    : nothing;

const row = (entry: MenuEntry, context: RowsContext): TemplateResult => {
  const { messages: m, selected, open, act } = context;
  const { id, label, note, icon, picture, detail, time, about, badges = [], actions } = entry;
  const isOpen = id === selected;
  const isNew = (entry.count ?? 0) > 0 || !!entry.marked;
  return html`<div class="entry">
    <button
      type="button"
      class="str-list-item ${isOpen ? 'str-active' : ''} ${isNew ? 'new' : ''}"
      part="card"
      aria-current=${isOpen ? 'true' : 'false'}
      @click=${() => open(id)}
    >
      ${picture === undefined ? nothing : avatar(label, picture)}
      ${icon ? html`<span aria-hidden="true">${iconOrText(icon)}</span>` : nothing}
      <div class="text">
        <div class="title">${label}</div>
        ${detail === undefined ? nothing : html`<div class="detail">${detail}</div>`}
      </div>
      <div class="side">
        ${note ? html`<span>${note}</span>` : nothing}
        <span title=${about ?? nothing}
          >${badges.map((badge) => `${badge.text} `)}${time === undefined ? '' : shortTime(time, m)}</span
        >
        ${countBadge(entry, m)}
      </div>
    </button>
    ${
      actions?.length
        ? html`<str-menu-button
            exportparts="button, menu"
            label=${m.actionsOf(label)}
            .items=${actions}
            @str-select=${(e: CustomEvent<{ selected: string }>) => {
              e.stopPropagation();
              act(id, e.detail.selected);
            }}
          ></str-menu-button>`
        : nothing
    }
  </div>`;
};

const tree = (entry: MenuEntry, context: RowsContext): TemplateResult => {
  const { messages: m, selected, open, act, fold } = context;
  return html`<str-tree
    exportparts=${strExportParts}
    required
    .label=${entry.label}
    .items=${[entryItem(entry)]}
    .selected=${holdsEntry(entry, selected) ? selected : ''}
    .messages=${{ count: m.count, actionsOf: m.actionsOf }}
    @str-tree-action=${(e: CustomEvent<{ id: string; action: string }>) => {
      e.stopPropagation();
      act(e.detail.id, e.detail.action);
    }}
    @str-select=${(e: CustomEvent<{ selected: string }>) => {
      e.stopPropagation();
      if (e.detail.selected) open(e.detail.selected);
    }}
    @str-fold=${(e: CustomEvent<{ id: string; folded: boolean }>) => {
      e.stopPropagation();
      fold(e.detail.id, e.detail.folded);
    }}
  ></str-tree>`;
};

export const entryRows = (entries: readonly MenuEntry[], context: RowsContext) =>
  html`${repeat(
    entries,
    // A pinned entry is a row also where its own place is a tree
    (entry) => `${entry.children ? 'tree' : 'row'} ${entry.id}`,
    (entry) => (entry.children ? tree(entry, context) : row(entry, context))
  )}`;

export const noEntries = (lines: readonly string[]) =>
  html`<div class="str-empty">
    ${lines.map((line, i) => (i === 0 ? line : html`<br />${line}`))}
  </div>`;

interface GroupLine {
  label: string;
  icon: string | undefined;
  folded: boolean;
  /** Of what is in it, while it is folded */
  count: number;
  messages: AppNavMessages;
  /** Elements of the components in it, e.g. "New chat" */
  header: unknown;
  actions: readonly MenuEntryAction[];
  fold: () => void;
  open: () => void;
  act: (action: string) => void;
}

/** The line of a page or section that holds components' own entries */
export const groupLine = (line: GroupLine): TemplateResult => {
  const { label, icon, folded, count, messages: m, header, actions, fold, open, act } = line;
  return html`<div class="line">
    <button
      type="button"
      class="str-icon-button"
      part="button"
      aria-expanded=${folded ? 'false' : 'true'}
      aria-label=${folded ? m.show(label) : m.hide(label)}
      @click=${fold}
    >
      <span aria-hidden="true">${folded ? '▸' : '▾'}</span>
    </button>
    <button type="button" class="str-button str-text name" part="item" @click=${open}>
      ${icon ? html`<span aria-hidden="true">${iconOrText(icon)}</span>` : nothing}
      <span class="label">${label}</span>
      ${countBadge({ id: '', label, count }, m)}
    </button>
    ${header}
    <str-menu-button
      exportparts="button, menu"
      label=${m.actionsOf(label)}
      .items=${actions}
      @str-select=${(e: CustomEvent<{ selected: string }>) => {
        e.stopPropagation();
        act(e.detail.selected);
      }}
    ></str-menu-button>
  </div>`;
};
