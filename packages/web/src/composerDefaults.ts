/**
 * What every composed `StrPost` of the page offers from the outbox (@stufftr/local),
 * also those packages open themselves (e.g. a section's "Add" dialog). Drafts are on (#980), the
 * others off: a page that doesn't turn them on never queues anything.
 */

/** What composers offer from the outbox, unless their own attributes say otherwise */
export interface ComposerOutboxDefaults {
  /** "Save draft": on unless turned off */
  drafts?: boolean;
  /** "Publish at" */
  schedule?: boolean;
  /** "Upload later, on wifi" in media fields */
  uploadLater?: boolean;
  /** Any page with a post sends what waits in the outbox: on unless turned off */
  sendWaiting?: boolean;
}

// Module state: the page's choice, read when a composer is created
let defaults: ComposerOutboxDefaults = {};

/**
 * Turns outbox features on (or off) for every composer the page creates from now on, also
 * those packages open themselves (e.g. a section's "Add" dialog); a composer's own attributes
 * still decide for it. All but drafts are off by default: a page without them queues nothing
 */
export function setComposerDefaults(next: ComposerOutboxDefaults): void {
  defaults = { ...defaults, ...next };
}

export const composerDefaults = (): ComposerOutboxDefaults => defaults;
