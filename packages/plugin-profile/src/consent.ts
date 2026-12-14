/**
 * @stufftr/plugin-profile/consent - The profile field's settings the user agrees to first (#598)
 *
 * A manifest's search relays (`searchRelays`) get what the user types while searching for people,
 * so the composer asks at the field before first use (`@stufftr/plugins/consent`). Unticked,
 * search uses the user's and the app's relays.
 */

import type { ConsentSetting } from '@stufftr/plugins/types';

const relaysOf = (input: Record<string, unknown>): string[] =>
  Array.isArray(input.searchRelays) ? (input.searchRelays as string[]) : [];

/** The manifest's search relays */
export const searchRelaysConsent: ConsentSetting = {
  id: 'search-relays',
  uses: (input) => relaysOf(input).length > 0,
  beforePublish: true,
  withheld: (input) => {
    const { searchRelays: _relays, ...rest } = input;
    return rest;
  },
  values: relaysOf,
  messages: {
    label: 'Search for people on the relays this form names. They see what you type.',
    withheld: "Search uses your relays and the app's.",
  },
};

export const profileConsent: readonly ConsentSetting[] = [searchRelaysConsent];
