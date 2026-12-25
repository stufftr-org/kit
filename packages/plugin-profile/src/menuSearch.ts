/**
 * @stufftr/plugin-profile - Finding people from an app's menu (#718):
 * `registerMenuSearch(peopleMenuSearch())`
 */

import type { MenuSearch } from '@stufftr/plugins/menu';
import { personDetail, profileName, searchProfiles } from './search';

/** The search (`searchProfiles`); a result's id is the person's pubkey */
export const peopleMenuSearch = (
  options: { label?: string; relays?: string[]; limit?: number } = {}
): MenuSearch => ({
  id: 'people',
  label: options.label ?? 'People',
  search: async (query) =>
    (await searchProfiles(query, options)).map(({ pubkey, profile }) => ({
      id: pubkey,
      label: profileName(pubkey, profile),
      note: personDetail(pubkey, profile),
      picture: profile.picture ?? '',
    })),
});
