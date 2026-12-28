/**
 * @stufftr/cdn - pwa: making a page an installable app (@stufftr/pwa): <str-post-install>,
 * <str-post-update>, <str-post-offline>, registering the service worker, shares from other
 * apps, the web app manifest. The service worker itself is `pwa-sw.js` (a classic script for
 * `importScripts`).
 */

import '@stufftr/pwa/web';

export {
  buildWebManifest,
  isEmptyShare,
  registerShareAction,
  type ShareAction,
  type SharedFile,
  type SharedPayload,
  sharedLinks,
  sharedText,
  shareTargetEntry,
  themeColorMeta,
  type WebManifestOptions,
} from '@stufftr/pwa';
export {
  installState,
  isStandalone,
  onShare,
  promptInstall,
  pwaUpdates,
  registerServiceWorker,
  SHARE_EVENT,
  shareIntoPage,
  takeSharedPayload,
} from '@stufftr/pwa/browser';
export {
  DEFAULT_INSTALL_MESSAGES,
  DEFAULT_OFFLINE_MESSAGES,
  DEFAULT_UPDATE_MESSAGES,
} from '@stufftr/pwa/web';
