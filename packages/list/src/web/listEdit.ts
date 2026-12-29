/**
 * @stufftr/list - Editing one's lists in <str-list-view> (#1038): a new list, its title, and what to
 * put on it: found by name with the input of the field that finds such things (people, venues; where
 * its plugin is registered), or by a pasted address. Templates only; the element keeps the state.
 */

import { getField, loadField } from '@stufftr/plugins/fields';
import type { PostField } from '@stufftr/plugins/types';
import { html, nothing } from 'lit';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';
import { itemFromText, itemsFromField, LIST_TYPES, type ListTypeName } from '../listTypes';
import type { ListItem } from '../types';
import type { ListMessages } from './listMessages';

const FIELD_TYPES = { profile: 'profile', venue: 'geo' } as const;

/** The input that finds things for such a list by name, once it is there */
function fieldSearch(name: ListTypeName, onItems: (items: ListItem[]) => void) {
  const { field: id } = LIST_TYPES[name];
  const plugin = id && getField(id);
  if (!id || !plugin?.inputTagName || !customElements.get(plugin.inputTagName)) return nothing;
  const field: PostField = { id: 'item', type: FIELD_TYPES[id], uiPlugin: id, mapTo: [] };
  const element = unsafeStatic(plugin.inputTagName);
  return staticHtml`<${element}
    .field=${field}
    .searchOnly=${true}
    @str-value-changed=${(e: CustomEvent<{ value?: unknown }>) => {
      e.stopPropagation();
      const items = itemsFromField(e.detail.value, name, plugin.ids?.of);
      if (items.length > 0) onItems(items);
    }}
  ></${element}>`;
}

/** Loads the input `fieldSearch` shows */
export const loadFieldSearch = async (name: ListTypeName): Promise<void> => {
  const { field } = LIST_TYPES[name];
  if (field) await loadField(field);
};

/** One line of text and its button; `onText` says whether it took it, so what it didn't stays */
export function lineForm(options: {
  label: string;
  submit: string;
  value?: string;
  busy: boolean;
  onText: (text: string) => boolean;
  onCancel?: () => void;
  cancel?: string;
}) {
  const { label, submit, value = '', busy, onText, onCancel, cancel } = options;
  return html`<form
    class="new-list str-toolbar"
    @submit=${(e: Event) => {
      e.preventDefault();
      const input = (e.target as HTMLFormElement).querySelector('input');
      const text = input?.value.trim();
      if (input && text && onText(text)) input.value = '';
    }}
  >
    <input class="str-input" part="input" .value=${value} placeholder=${label} aria-label=${label} />
    <button type="submit" class="str-button str-small" part="button" ?disabled=${busy}>${submit}</button>
    ${
      onCancel
        ? html`<button type="button" class="str-button str-text str-small" part="button" @click=${onCancel}>${cancel}</button>`
        : nothing
    }
  </form>`;
}

/** What to put on a list: by name, or a pasted address */
export function addForm(options: {
  type: ListTypeName;
  busy: boolean;
  m: ListMessages;
  onItems: (items: ListItem[]) => void;
  /** The pasted text names nothing such a list takes */
  onUnknown: () => void;
  onClose: () => void;
}) {
  const { type, busy, m, onItems, onUnknown, onClose } = options;
  return html`<div class="add-items">
    ${fieldSearch(type, onItems)}
    ${lineForm({
      label: m.pasteItem[type],
      submit: m.addItem,
      busy,
      onText: (text) => {
        const item = itemFromText(text, type);
        if (item) onItems([item]);
        else onUnknown();
        return !!item;
      },
      onCancel: onClose,
      cancel: m.close,
    })}
  </div>`;
}

/** A new list: what it holds, and its title */
export function createForm(options: {
  types: readonly ListTypeName[];
  type: ListTypeName;
  busy: boolean;
  m: ListMessages;
  onType: (type: ListTypeName) => void;
  onTitle: (title: string) => void;
}) {
  const { types, type, busy, m, onType, onTitle } = options;
  return html`<div class="create">
    ${
      types.length > 1
        ? html`<select
            class="str-input"
            part="input"
            aria-label=${m.listHolds}
            @change=${(e: Event) => onType((e.target as HTMLSelectElement).value as ListTypeName)}
          >
            ${types.map((name) => html`<option value=${name} ?selected=${name === type}>${m.typeNames[name]}</option>`)}
          </select>`
        : nothing
    }
    ${lineForm({
      label: m.newListPlaceholder,
      submit: m.createList,
      busy,
      onText: (title) => {
        onTitle(title);
        return true;
      },
    })}
  </div>`;
}
