/**
 * @stufftr/manifest/actionTypes - Actions as a manifest declares them (#598, ADR-0020)
 *
 * The code of an action is registered in the app (`registerAction` of `@stufftr/plugins`); a
 * manifest names it, gives its fixed input and says when it runs or where it's offered.
 */

/** The places the kit's own elements render (`actionsAt` of `@stufftr/plugins/actions`) */
export const PLACES = [
  'field-toolbar',
  'field-below',
  'event-header',
  'event-menu',
  'composer-menu',
  'message-menu',
  'entity-create',
] as const;

export type KnownPlace = (typeof PLACES)[number];

/**
 * A place of a package's or app's own component, named `<prefix>:<name>` (`calendar:day`,
 * `list:item-menu`): the component that renders it owns it, so a dashboard's components (#645,
 * #458) add places without the kit listing them
 */
export type CustomPlace = `${string}:${string}`;

/**
 * Where the user chooses an action: a known place or a custom one. A place that nothing on the
 * page renders offers nothing; it isn't an error
 */
export type ActionPlace = KnownPlace | CustomPlace;

/** The form of a custom place: lower-case words and dashes, a prefix, then one or more `:` parts */
export const CUSTOM_PLACE_PATTERN = '^[a-z][a-z0-9-]*:[a-z0-9:-]*[a-z0-9]$';

/** Whether a string names a place: a known one, or a custom one in the `<prefix>:<name>` form */
export const isActionPlace = (place: string): place is ActionPlace =>
  (PLACES as readonly string[]).includes(place) || new RegExp(CUSTOM_PLACE_PATTERN).test(place);

/** When an action runs by itself */
export type ActionTrigger =
  'beforePublish' | 'afterPublish' | 'input' | 'paste' | 'drop' | 'completion' | 'resolve';

/** One sort of event an action may produce */
export interface EventContract {
  kind: number;
  /** Tags every event of this kind has (by name), e.g. `["d", "title"]` */
  requiredTags?: string[];
}

/** What an action may produce (its postcondition): events outside it are never signed */
export interface ActionOutput {
  events: EventContract[];
}

/**
 * An action a manifest declares (`actions`): `action` names the registered action, `id` this use
 * of it (the same action can be declared twice, e.g. for two venue fields; `extends` merges by
 * `id`). It has a `trigger` or a `place`, not both.
 */
export interface ManifestAction {
  id: string;
  /** The registered action's id, e.g. `create-venue-page` */
  action: string;
  trigger?: ActionTrigger;
  place?: ActionPlace;
  /** Fixed values, checked against the action's `input` contract */
  input?: Record<string, unknown>;
  /** Narrows the action's own `output` */
  output?: ActionOutput;
  metadata?: { label?: string; description?: string };
}
