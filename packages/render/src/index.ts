/**
 * @stufftr/render - Renders stufftr's manifests and dashboards, json-render specs (#691), with
 * stufftr's components. The main entry has no UI framework: the spec schema, the runtime (state,
 * the host's read-only context, actions, validation), state scopes, resolving an element, the
 * catalog built from the registered contracts and checking a spec against it, and the
 * components' description; `<str-render>` is in `/web`.
 */

export {
  type BuiltCatalog,
  buildCatalog,
  type CatalogEntry,
  type CatalogSource,
  componentEntry,
  fieldEntry,
  PUBLISH_ACTION,
} from './catalog';
export {
  type ComponentLookup,
  elementProperties,
  outputValue,
  type PropertyContext,
  type RenderComponent,
  type RenderMode,
  typeName,
} from './components';
export { fieldPath, type Placed, type ResolvedElement, resolveElement } from './resolve';
export {
  ACTION_REFUSED,
  type Confirmation,
  createRuntime,
  GESTURES,
  HOST_PATH,
  type HostState,
  initialState,
  isHostPath,
  MAX_PROPAGATION,
  type RenderRuntime,
  type RepeatScope,
  type RuntimeOptions,
  resolvePushed,
  type StateChange,
} from './runtime';
export {
  newElementProps,
  postFieldOf,
  registeredCatalog,
  registeredContracts,
  registryLookup,
} from './registry';
export { BUILT_IN_ACTIONS, RENDER_FORMAT, RENDER_VERSIONS, renderSchema } from './schema';
export {
  MAX_SPEC_DEPTH,
  MAX_SPEC_ELEMENTS,
  MAX_SPEC_TEXT,
  postFieldIds,
  postState,
} from './scopes';
export { hasExpression, loadSpecTypes, specTypes } from './specLoading';
// Checking a spec (loads Zod): where manifests are written and published, not when drawing (Q24)
export { type SpecIssue, specIssues } from './validate';
export { jsonRenderCatalog } from './catalogCheck';
export { checkManifest } from './checkManifest';
export {
  type LoadedRender,
  loadForRender,
  loadParents,
  RENDER_FORMATS,
  type RenderLoadOptions,
  specPointer,
} from './load';
export {
  catalogVersions,
  migrateEnvelope,
  recordComponentVersions,
  type VersionOf,
} from './componentVersions';
export {
  canMigrateComponent,
  migrateComponent,
  type OutdatedComponent,
  outdatedComponents,
  unchangedOutdated,
} from './outdatedComponents';
export { CHECK_TYPES, conditionIssues, conditionPaths, inPost } from './specChecks';
// A post's `rule` check; publishing a post is `@stufftr/posts`'s (`publishPost`)
export { ruleCheck } from './post';
export {
  COMPOSE_LINKED_EVENT,
  type ComposeLinkedRequest,
  composeLinkedPrefill,
  composeLinkedRequest,
} from './composeLinked';
export { POST_CONTRACT_PROPS } from './renderComponents';
export { addressParts, fetchManifestAt, loadManifestAt, registerManifestAt } from './byAddress';
// A post shown by its address, loaded as StrPost does it (#698)
export { loadPostPage, type PostPage, type PostPageInput } from './postPage';
// Empty fields in view mode (`hideEmpty`, #698)
export { hidesEmptyField, hidesField, isEmptyValue } from './hideEmpty';
// A post shown by its address, an entity page (#698)
export {
  loadPostAt,
  newestVersion,
  type PostView,
  postTypeFor,
  postTypeRefOf,
  postView,
} from './postAt';
export {
  type AggregateOutcome,
  type AggregateSource,
  aggregateFilter,
  aggregateFilters,
  aggregateOutcome,
  aggregateRows,
  DEFAULT_MAX_EVENTS,
  fetchAggregate,
  maxEventsOf,
} from './aggregateSource';
export {
  addElement,
  type EditCode,
  type EditError,
  type EditResult,
  ELEMENT_ID_PATTERN,
  ELEMENT_KEYS,
  type ElementKey,
  freeId,
  moveElement,
  type Place,
  placedIn,
  placeOf,
  removeElement,
  setElementKey,
  setProp,
  subtree,
} from './specEdit';
export {
  type ElementOrigin,
  elementOrigins,
  type InheritWarning,
  inheritWarnings,
  ownChanges,
  sameValue,
} from './specInherit';
export { addBody, contractsToFields, issuesByElement } from './specContracts';
export { type ControlKind, controlKind, controlText, parseControl } from './propControls';
export {
  formProps,
  PROPS_FORM_ROOT,
  type PropNode,
  type PropNodeKind,
  type PropProblem,
  type PropsForm,
  propsForm,
} from './propsForm';
export {
  type KeepStateOptions,
  keepState,
  mergePersist,
  PERSIST_DELAY_MS,
  type PersistKeeping,
  persistKey,
} from './persist';
