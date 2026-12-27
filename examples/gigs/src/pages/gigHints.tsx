/** What is said under the gig's form: artist pages that lack links the AI found */

import type { FormJsonSuggestion } from '@stufftr/plugins/types';
import { artistEditLink, artistLink } from '../lib/routes';

/** Artist pages that lack links the AI found: each can get them */
export function PageUpdates({ suggestions }: { suggestions: readonly FormJsonSuggestion[] }) {
  const updates = suggestions.filter((s) => s.action === 'update');
  if (!updates.length) return null;
  return (
    <p className="str-hint">
      New links for{' '}
      {updates.map((s, i) => {
        const dTag = s.address?.split(':').slice(2).join(':') ?? '';
        return (
          <span key={s.address}>
            {i > 0 && '; '}
            <a href={artistLink(dTag)} target="_blank" rel="noreferrer">
              {s.label}
            </a>{' '}
            ({Object.values(s.prefill).flat().join(', ')}):{' '}
            <a href={artistEditLink(dTag, s.prefill)} target="_blank" rel="noreferrer">
              add them to the page
            </a>
          </span>
        );
      })}
    </p>
  );
}
