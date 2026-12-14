/**
 * @stufftr/pwa - Making an app installable (#450): its web app manifest, from the design
 * tokens; shares from other apps (links, text, images), as one shape whatever brought them; the
 * app shell kept for offline. Framework-free; the service worker's parts are in `/sw`, the page's
 * helpers and elements in `/web`, the build plugin in `/vite`.
 */

export {
  appColors,
  buildWebManifest,
  DEFAULT_SHARE_ACTION,
  SHARE_FIELDS,
  type ShareTargetOptions,
  shareTargetEntry,
  themeColorMeta,
  type WebManifestIcon,
  type WebManifestOptions,
} from './manifest';
export {
  cachePrefix,
  PWA_MESSAGE,
  type PrecachePlan,
  precachePlan,
  shellFiles,
} from './precache';
export {
  isEmptyShare,
  parseSharedForm,
  type SharedFile,
  type SharedPayload,
  sharedLinks,
  sharedText,
} from './share';
export {
  clearShareActions,
  registerShareAction,
  type ShareAction,
  shareActionsFor,
} from './shareActions';
