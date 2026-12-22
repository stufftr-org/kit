/**
 * The creator's own user-facing text (beside the messages of the elements it composes), in
 * English: what its Publish panel says about components changed since the manifest was written
 * (ADR-0024, Q32 on #698). The editor (the manifest form's spec field) has its own.
 */

import type { OutdatedComponent } from '@stufftr/render/outdatedComponents';

export const creatorMessages = {
  /** One component changed since the manifest was written */
  outdated: ({ type, recorded, current }: OutdatedComponent) =>
    `${type} has changed since this manifest was written (version ${recorded} → ${current}): check and test it before publishing.`,
  /** The confirmation before publishing while those components' elements are unchanged */
  outdatedHeading: 'Publish with the current versions?',
  publishAnyway: 'Publish',
};
