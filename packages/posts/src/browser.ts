/**
 * @stufftr/posts/browser - What posts keep in the browser, without a UI: the device's advanced mode
 * (`advancedMode`) and drafts (`openDraft`), and what to draw a file from (`shownUrl`)
 */

export {
  ADVANCED_MODE_EVENT,
  advancedMode,
  onAdvancedModeChange,
  setAdvancedMode,
} from './advancedMode';
export { openDraft } from './openDraft';
export { loadShownUrl, shownUrl } from './shownFile';
