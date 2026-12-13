/**
 * @stufftr/plugins/actions - Actions: behaviour, offered at a place or run by a trigger (#598)
 *
 * An action is an operation that may produce events (ADR-0009): zap, like, follow, create a
 * venue page; some produce none (AI fill fills a draft). What it takes and may produce is its
 * contract (`input`, `output`, JSON Schema). Chosen by the user at a `place`, or run
 * automatically by a `trigger`.
 */

import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import { createRegistry } from '@stufftr/core/helpers/registry';
import type { NostrPostManifest } from '@stufftr/manifest/types';

/** Where the user chooses an action */
export type ActionPlace =
  | 'field-toolbar'
  | 'event-header'
  | 'event-menu'
  | 'composer-menu'
  | 'message-menu'
  | 'entity-create';

/** When an action runs by itself */
export type ActionTrigger =
  | 'beforePublish'
  | 'afterPublish'
  | 'input'
  | 'paste'
  | 'drop'
  | 'completion'
  | 'resolve';

export interface Action {
  /** A later action with the same id replaces it */
  id: string;
  /** Its name in menus and dialogs */
  label?: string;
  place?: ActionPlace;
  trigger?: ActionTrigger;
  /** What it takes (JSON Schema) */
  input?: JsonSchema;
  /** What it may produce (JSON Schema), e.g. the kinds and tags of its events */
  output?: JsonSchema;
  /** Its options, set where it's declared (JSON Schema) */
  settings?: JsonSchema;
  /** For actions offered with events: whether it applies to events made with this manifest */
  matches?: (manifest: NostrPostManifest) => boolean;
  /** Its custom element (a control, or a dialog's content) */
  tagName?: string;
  /** Attributes set on the element */
  attributes?: Readonly<Record<string, string>>;
  /** A number shown after the label when it isn't 0, e.g. how many posts wait */
  count?: () => Promise<number>;
  /** Runs it */
  run?: (context: never) => unknown;
  /** Loads it (its element) when first used */
  load?: () => Promise<unknown>;
}

// Module state: the actions registered on this page
const actions = createRegistry<Action>();

/** Registers an action; a place may ask for more keys (`MessageAction`). Returns its unregister */
export const registerAction = <T extends Action>(action: T): (() => void) =>
  actions.register(action);

/** The action registered under `id` */
export const getAction = (id: string): Action | undefined => actions.get(id);

/** Runs the action's `load` once (e.g. its element's module) */
export const loadAction = (id: string): Promise<Action | undefined> => actions.load(id);

/** The actions offered at a place, in the order they registered */
export const actionsAt = (place: ActionPlace): Action[] =>
  actions.list().filter((action) => action.place === place);

/** The actions offered at a place for events made with `manifest` */
export const actionsFor = (place: ActionPlace, manifest: NostrPostManifest): Action[] =>
  actionsAt(place).filter((action) => action.matches?.(manifest) ?? true);
