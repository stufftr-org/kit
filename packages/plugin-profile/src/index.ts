/**
 * @stufftr/plugin-profile - Core entrypoint
 *
 * Import this for headless usage (people values, `p` tags, finding people: known, follows, search by name).
 * Import '@stufftr/plugin-profile/web' for the input and view components.
 */
export {
  fieldRoles,
  mentionCompletion,
  mentionsIn,
  type Person,
  peopleFromTags,
  peopleOf,
  personFromText,
  personTag,
  mentionsFromText,
  profileActions,
  profilePlugin,
  withoutPerson,
  withPerson,
} from './core';
export { peopleMenuSearch } from './menuSearch';
export {
  fetchFollows,
  findPeople,
  followsOf,
  matchRank,
  mergePeople,
  nearPeople,
  type PeopleSources,
  rankPeople,
} from './people';
export {
  DEFAULT_SEARCH_RELAYS,
  type FoundProfile,
  personDetail,
  profileName,
  searchProfiles,
  shortNpub,
} from './search';
export { profileConsent, searchRelaysConsent } from './consent';
