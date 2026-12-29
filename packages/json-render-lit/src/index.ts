/**
 * @stufftr/json-render-lit - json-render specs drawn with custom elements. This entry has no UI
 * framework: a spec's state and actions, and what an element is now. `<json-render>` and the
 * drawing are in `/web`.
 */

export { isShown, type Placed, type ResolvedElement, resolveElement } from './resolve';
export {
  ACTION_REFUSED,
  type Confirmation,
  createRuntime,
  isAtHost,
  MAX_PROPAGATION,
  type RepeatScope,
  type RuntimeOptions,
  resolvePushed,
  type SpecRuntime,
  type StateChange,
  startState,
} from './runtime';
