/**
 * @stufftr/local/private - Events only a group can read: wrapping them, the group's keys, and
 * private spaces to publish to. `/evolu` syncs them between the members.
 */

export {
  type CommunityKeeperOptions,
  communityKeeper,
  KEPT_VALUE_KIND,
  type KeptValueTemplate,
  keptValueLabels,
  keptValueTag,
  spaceKeySigner,
} from './private/communityKeeper';
export {
  type GroupRows,
  type GroupStore,
  type GroupStoreOptions,
  groupStore,
  memoryRows,
} from './private/groupStore';
export {
  currentSecret,
  deriveKey,
  type GenerationKeys,
  type GenerationSecret,
  generationKey,
  generationKeys,
  isGenerationSecret,
  type KeyRing,
  mergeRings,
  type SpaceKeyProvider,
} from './private/keys';
export { countsInGeneration, replacedAt } from './private/oldGenerations';
export {
  isSavedPost,
  OWN_SPACE,
  type OwnStore,
  openOwnSpace,
  ownSpace,
  ownStore,
  removeSavedPost,
  savedPost,
  savePost,
} from './private/ownSpace';
export { isProtected } from './private/protected';
export {
  addSpace,
  destinationOf,
  fetchSpaceEvents,
  makePublic,
  onSpaceEventsChange,
  onSpacesChange,
  openSpaceIds,
  publishBeside,
  publishToSpace,
  type ReadPlace,
  type Space,
  spaceById,
  spaceOf,
  spaceSender,
  spaces,
} from './private/spaces';
export { unwrapEvent, WRAPPER_KIND, type WrapOptions, wrapEvent } from './private/wrap';
