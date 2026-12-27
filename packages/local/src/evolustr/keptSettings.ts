/**
 * Kept settings in sync (#713, Q29): what components keep in `private` (the
 * keepers) are the sync's settings `kept:<key>`, in a built-in part "Kept settings" that is on by
 * default and listed in the sync settings, so the user can turn it off. While sync isn't active
 * they stay on this device; when it becomes active, the user is asked once whether those kept
 * meanwhile move to their private space (their answer is the part's choice).
 */

import { KEPT_SETTING_PREFIX } from '../keepers';
import { askKeep, type KeepAnswer } from '../keepQuestion';
import { isSavedPost } from '../private/ownSpace';
import type { SyncPart, SyncParts } from '../syncParts';

/** The name of the built-in part of kept settings */
export const KEPT_SYNC_PART = 'kept';

/** Its label, unless the app names one (`EvolustrSyncOptions.keptLabel`) */
export const KEPT_SYNC_LABEL = 'Kept settings (theme, page choices)';

/** Whether a setting is one a component keeps */
export const isKeptSetting = (name: string): boolean => name.startsWith(KEPT_SETTING_PREFIX);

/** The part of kept settings: on by default */
export const keptSyncPart = (label = KEPT_SYNC_LABEL): SyncPart => ({
  label,
  settings: isKeptSetting,
});

/** The name of the built-in part of saved posts, and its label unless the app names one (#943) */
const SAVED_SYNC_PART = 'saved';
const SAVED_SYNC_LABEL = 'Saved posts and manifests';

/** The app's parts with the saved posts' (an app's own part of that name wins) */
export const withSavedPart = (parts: SyncParts, label = SAVED_SYNC_LABEL): SyncParts => ({
  ...parts,
  [SAVED_SYNC_PART]: parts[SAVED_SYNC_PART] ?? { label, settings: isSavedPost },
});

/** The app's parts with the kept settings' (an app's own part of that name wins) */
export const withKeptPart = (parts: SyncParts, label?: string): SyncParts => ({
  ...parts,
  [KEPT_SYNC_PART]: parts[KEPT_SYNC_PART] ?? keptSyncPart(label),
});

/**
 * When sync became active: asks whether `count` kept settings (kept on this device meanwhile)
 * move to the private space; undefined: no answer
 */
export const askToMoveKept = (count: number): Promise<KeepAnswer | undefined> =>
  askKeep({ kind: 'move', target: 'private', reach: 'devices', count }).then((reply) =>
    typeof reply === 'string' ? reply : undefined
  );
