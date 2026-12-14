/**
 * @stufftr/manifest/actionTypes - Actions as a manifest declares them (#598, ADR-0020)
 *
 * The code of an action is registered in the app (`registerAction` of `@stufftr/plugins`); a
 * manifest names it, gives its fixed input and says when it runs or where it's offered.
 */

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
  /** Set by the loader on an action expanded from a field's short form (`attachTo`) */
  field?: string;
  metadata?: { label?: string; description?: string };
}
