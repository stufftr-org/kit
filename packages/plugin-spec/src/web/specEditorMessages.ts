/**
 * User-facing text of <str-spec-editor> (#697), with English defaults. Apps override any of it
 * with its `messages` property (e.g. translations).
 */

import type { EditCode } from '@stufftr/render/specEdit';

export interface SpecEditorMessages {
  elements: string;
  /** The element's id and type in the tree */
  element: (id: string, type: string) => string;
  add: string;
  addTo: (id: string) => string;
  type: string;
  slot: string;
  newId: string;
  remove: string;
  up: string;
  down: string;
  props: string;
  /** `visible`, `repeat`, `on` */
  keys: Record<'visible' | 'repeat' | 'on', string>;
  keysHint: string;
  /** Labels of props by key, e.g. translations (UI finding 5 on #691); else the contract's `title` */
  propLabels: Readonly<Record<string, string>>;
  noElement: string;
  inherited: string;
  changed: string;
  added: string;
  badJson: (problem: string) => string;
  editError: Record<EditCode, (id: string) => string>;
  warnings: Record<'drops-inherited' | 'dots-ignored', (path: string, ids?: string[]) => string>;
  preview: string;
  modes: Record<'compose' | 'edit' | 'view', string>;
}

export const DEFAULT_SPEC_EDITOR_MESSAGES: SpecEditorMessages = {
  elements: 'Elements',
  element: (id, type) => `${id} (${type})`,
  add: 'Add',
  addTo: (id) => `Add an element to ${id}`,
  type: 'Type',
  slot: 'Where',
  newId: 'Id',
  remove: 'Remove',
  up: 'Move up',
  down: 'Move down',
  props: 'Properties',
  keys: { visible: 'Shown when', repeat: 'Repeat', on: 'On events' },
  keysHint: 'JSON, as json-render writes it',
  propLabels: {},
  noElement: 'Pick an element to edit it.',
  inherited: 'inherited',
  changed: 'changed',
  added: 'added',
  badJson: (problem) => `Not JSON: ${problem}`,
  editError: {
    'bad-id': (id) => `"${id}" isn't a usable id: a letter, then letters, digits, _ or -`,
    'duplicate-id': (id) => `"${id}" is already used`,
    'unknown-element': (id) => `There's no element "${id}"`,
    'unknown-parent': (id) => `There's no element "${id}" to add to`,
    cycle: (id) => `"${id}" can't go inside itself`,
    root: (id) => `"${id}" is the manifest's outermost element`,
  },
  warnings: {
    'drops-inherited': (path, ids) =>
      `${path} leaves out the parent's ${ids?.join(', ')}: add "..." to keep them`,
    'dots-ignored': (path) => `${path}: "..." keeps the parent's items only in children and slots`,
  },
  preview: 'Preview',
  modes: { compose: 'New post', edit: 'Editing', view: 'Viewing' },
};
