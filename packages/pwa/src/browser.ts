/**
 * @stufftr/pwa/browser - The installable app in the page, without UI (no Lit, no elements):
 * registering the service worker and its update flow, installing, taking shares. For any UI (the
 * `/web` elements, React, a native wrapper's page). Import it early: the browser offers installing
 * once, soon after the page loads.
 */

export {
  type InstallState,
  installState,
  isStandalone,
  onInstallChange,
  promptInstall,
} from './browser/install';
export {
  followShareActions,
  lastShareActionId,
  rememberShareAction,
  runShareAction,
} from './browser/shareActions';
export { onShare, SHARE_EVENT, shareIntoPage, takeSharedPayload } from './browser/shares';
export {
  type PwaUpdates,
  pwaUpdates,
  type RegisterOptions,
  registerServiceWorker,
  type UpdateState,
} from './browser/updates';
