/**
 * User-facing text of <str-lightbox>, with English defaults. Apps override any of it with
 * its `messages` property (e.g. translations).
 */
export interface LightboxMessages {
  /** The dialog's name for screen readers */
  label: string;
  previous: string;
  next: string;
  /** "3 / 12" */
  position: (current: number, count: number) => string;
  zoomIn: string;
  zoomOut: string;
  fullScreen: string;
  close: string;
  loading: string;
  /** The photo or video couldn't be loaded */
  failed: string;
}

export const DEFAULT_LIGHTBOX_MESSAGES: LightboxMessages = {
  label: 'Photos and videos',
  previous: 'Previous',
  next: 'Next',
  position: (current, count) => `${current} / ${count}`,
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  fullScreen: 'Full screen',
  close: 'Close',
  loading: 'Loading…',
  failed: 'This could not be loaded',
};
