/** Manifests as a search box finds them: the app's search (`registerMenuSearch`), or a pasted address */

import { listMenuSearches, MANIFEST_SEARCH } from '@stufftr/plugins/menu';
import type { BoxSearch } from '@stufftr/ui/web/search-box';
import { isManifestAddress } from '../chatManifest';

export function manifestSearch(label: string): BoxSearch {
  const manifests = listMenuSearches().find(({ id }) => id === MANIFEST_SEARCH);
  return {
    id: MANIFEST_SEARCH,
    label,
    search: async (query) => (await manifests?.search(query)) ?? [],
    exact: (query) => {
      const id = query.trim();
      return isManifestAddress(id) ? { id, label: id } : undefined;
    },
  };
}
