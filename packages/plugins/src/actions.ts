/**
 * @stufftr/plugins/actions - Actions: behaviour, offered at a place or run by a trigger (#598)
 *
 * An action is an operation that may produce events (ADR-0009): zap, like, follow, create a
 * venue page; some produce none (AI fill fills a draft). What it takes and may produce is its
 * contract (`input`: JSON Schema; `output`: the events it may make, checked before signing).
 * Chosen by the user at a `place`, or run automatically by a `trigger`.
 *
 * A manifest declares the actions it uses (`actions`, ADR-0020). A **field action**
 * (`field: '<plugin id>'`) works for every field of that plugin without a declaration: reading
 * hashtags from the text the field is attached to, a mention's completion, a pasted photo's
 * upload, its toolbar buttons, a picked entity's new page.
 */

import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import { createRegistry } from '@stufftr/core/helpers/registry';
import type { DisplayableEvent, NostrTag, UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import type {
  ActionOutput,
  ActionPlace,
  ActionTrigger,
  ManifestAction,
  NostrPostManifest,
  PostField,
} from '@stufftr/manifest/types';
import type {
  FieldAction,
  FormJsonSuggestion,
  PublishedEvent,
  TextareaEventContext,
  TextCompletion,
} from './types';

export type { ActionOutput, ActionPlace, ActionTrigger, ManifestAction };

/** What running an action may involve, for the user to agree to (ADR-0020) */
export type ActionConsent = 'sign-events' | 'third-party' | 'paid';

export interface ActionNeeds {
  /**
   * `sign-events`: it publishes events of its own; offered at every publish, the last choice
   * remembered. `third-party`, `paid`: it sends data elsewhere or costs money; explained once
   */
  consent?: ActionConsent[];
  /** Keys it needs (names, never values: those come from the app or a group's settings) */
  keys?: string[];
}

export interface Action {
  /** A later action with the same id replaces it */
  id: string;
  /** Its name in menus, dialogs and the publish summary */
  label?: string;
  place?: ActionPlace;
  trigger?: ActionTrigger;
  /** A field action: works for every field of this field plugin (its `uiPlugin` id) */
  field?: string;
  /** What it takes (JSON Schema): a manifest's declared `input` is checked against it */
  input?: JsonSchema;
  /** The events it may produce; an action that publishes without one publishes nothing */
  output?: ActionOutput;
  needs?: ActionNeeds;
  /** For actions offered with events: whether it applies to events made with this manifest */
  matches?: (manifest: NostrPostManifest) => boolean;
  /**
   * Its custom element: a control, a dialog's content, or for a publish step its summary next to
   * the publish button (`.field`, `.value`, `.input`, `.enabled` in; `str-value-changed` out)
   */
  tagName?: string;
  /**
   * At `event-header`: its element also takes a thing that has no event, by its `i` value as
   * `.target` (a place without a page, `osm:node:1`; `.url` the page about it, `.others` its other ids), e.g. Save to lists. Else it isn't offered there
   */
  takesIds?: boolean;
  /** Attributes set on the element */
  attributes?: Readonly<Record<string, string>>;
  /** A number shown after the label when it isn't 0, e.g. how many posts wait */
  count?: () => Promise<number>;
  /** At a post's `event-menu`: said after the label, asked each time the menu opens, e.g. "Saved" */
  note?: (event: DisplayableEvent) => Promise<string | undefined>;
  /**
   * At `event-menu`: only for a published post anyone can read, as it names the post in public;
   * not for a private one, nor in a composer's menu
   */
  publicOnly?: boolean;
  /** At a post's `event-menu`: whether it's offered, asked each time the menu opens */
  offered?: (context: MenuActionContext) => boolean;
  /** Runs it; each trigger has its own context (`ExtractAction`, `PublishStepAction`, …) */
  run?: (context: never) => unknown;
  /** Loads it (its element) when first used */
  load?: () => Promise<unknown>;
}

/** What an item of a post's "⋯" menu gets */
export interface MenuActionContext {
  event: DisplayableEvent;
  /** The menu's element, to find what is around it (the post's card) */
  menu: Element;
}

/**
 * `place: 'event-menu'` with `run` instead of an element: does something at once, e.g. a download.
 * What it throws is shown to the user
 */
export interface MenuAction extends Action {
  place: 'event-menu';
  run: (context: MenuActionContext) => unknown;
}

/** What an action gets to publish an event: checked against its output, then signed */
export type PublishEvent = (
  event: UnsignedNostrEvent,
  relays?: string[]
) => Promise<PublishedEvent>;

/** `trigger: 'input'`: changes the form data as the user types (hashtags from the text) */
export interface ExtractAction extends Action {
  trigger: 'input';
  /** The values to merge in; `from` is the text field the field is attached to, if any */
  run: (context: {
    field: PostField;
    formData: Record<string, unknown>;
    from?: string;
  }) => Record<string, unknown>;
}

/** What a publish step gets: one field's value (field actions, or a declaration's `field`) */
export interface PublishStepContext {
  manifest: NostrPostManifest;
  formData: Record<string, unknown>;
  pubkey: string;
  /** The declared input (`{ field, default, required }` of `create-venue-page`); `{}` for none */
  input: Record<string, unknown>;
  field?: PostField;
  /** One item of the field's value (a list runs the step per item) */
  value?: unknown;
  /** The user's choice for a step that signs events; undefined when nobody was asked */
  enabled?: boolean;
  /** `afterPublish`: the post's events (none for a format without kinds) */
  events?: PublishedEvent[];
  publish: PublishEvent;
}

/** `beforePublish` / `afterPublish`: a step of publishing, e.g. the venue's page */
export interface PublishStepAction extends Action {
  trigger: 'beforePublish' | 'afterPublish';
  /** `tags`: added to every event of the post (before only); `value`: the item, e.g. linked */
  run: (context: PublishStepContext) => Promise<{ tags?: NostrTag[]; value?: unknown } | undefined>;
}

/** `trigger: 'resolve'`: turns a value read from JSON (an AI's answer) into the field's value */
export interface ResolveAction extends Action {
  trigger: 'resolve';
  run: (context: {
    value: unknown;
    field: PostField;
  }) => Promise<{ value?: unknown; suggestions?: FormJsonSuggestion[] }>;
}

/** `trigger: 'completion'`: completions after `prefix` in the text the field is attached to */
export interface CompletionAction extends Action {
  trigger: 'completion';
  prefix: string;
  run: (context: { query: string; field: PostField }) => Promise<TextCompletion[]>;
}

/** `trigger: 'paste' | 'drop'` on the text the field is attached to, e.g. a photo's upload */
export interface TextEventAction extends Action {
  trigger: 'paste' | 'drop';
  run: (
    context: TextareaEventContext & { event: ClipboardEvent | DragEvent; text: PostField }
  ) => Promise<void>;
}

/** `place: 'field-toolbar'`: buttons in the toolbar of the text the field is attached to */
export interface ToolbarAction extends Action {
  place: 'field-toolbar';
  buttons: (field: PostField) => FieldAction[];
}

/**
 * `place: 'field-below'`: an element under the text the field is attached to, while it is written,
 * e.g. the photos linked in it. It gets the text (`.text`) and the attached field (`.field`), and
 * changes the text with `str-text` (detail: the new text)
 */
export interface BelowTextAction extends Action {
  place: 'field-below';
  tagName: string;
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

/** Calls `listener` whenever actions are registered or removed */
export const onActionsChange = (listener: () => void): (() => void) => actions.onChange(listener);

/** Every registered action */
export const listActions = (): readonly Action[] => actions.list();

/** The actions offered at a place, in the order they registered (field actions aside) */
export const actionsAt = (place: ActionPlace): Action[] =>
  actions.list().filter((action) => action.place === place && !action.field);

/** The actions offered at a place for events made with `manifest` */
export const actionsFor = (place: ActionPlace, manifest: NostrPostManifest): Action[] =>
  actionsAt(place).filter((action) => action.matches?.(manifest) ?? true);

/** A field plugin's field actions with a trigger, or at a place */
export function fieldActions<T extends Action = Action>(
  pluginId: string,
  when: { trigger: ActionTrigger } | { place: ActionPlace }
): T[] {
  return actions
    .list()
    .filter(
      (action) =>
        action.field === pluginId &&
        ('trigger' in when ? action.trigger === when.trigger : action.place === when.place)
    ) as T[];
}
