/** User-facing text of <str-kept-place>, with English defaults */

export interface KeptPlaceMessages {
  /** The indicator's label */
  sharedWith: string;
  /** Where values stay without a group space */
  privateSpace: string;
  onlyDevice: string;
}

export const DEFAULT_KEPT_PLACE_MESSAGES: KeptPlaceMessages = {
  sharedWith: 'Shared with',
  privateSpace: 'Your private space',
  onlyDevice: 'Only on this device',
};
