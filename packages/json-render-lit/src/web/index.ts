/**
 * @stufftr/json-render-lit/web - `<json-render>` (importing this registers it) and the drawing it
 * is built on, for an element of your own
 */

export type {
  ComponentLookup,
  DrawnComponent,
  JsonRenderComponent,
  PropertiesContext,
} from './components';
export {
  createDrawing,
  type Drawing,
  type DrawingOptions,
  type DrawnAt,
  MAX_DEPTH,
  type StateScope,
} from './drawing';
export { DEFAULT_DRAWING_MESSAGES, type DrawingMessages } from './drawingMessages';
export {
  DEFAULT_GESTURES,
  HOST_PATH,
  JsonRender,
  type StateChangeDetail,
} from './jsonRenderElement';
