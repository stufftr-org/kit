/** What is said under the gig's form: gigs that may be the same one, and artist pages to add to */

import type { FormJsonSuggestion } from '@stufftr/plugins/types';
import { useEffect, useState } from 'react';
import { addressOf, type Duplicate, findDuplicates } from '../lib/draft';
import { artistEditLink, artistLink, eventLink } from '../lib/routes';

/** How long the form rests before relays are asked */
const REST_MS = 1200;

/** Gigs that may be this one: RSVP there instead of adding it again */
export function Duplicates({ values }: { values: Record<string, unknown> }) {
  const [duplicates, setDuplicates] = useState<Duplicate[]>([]);
  // Asked again only when what they're found by changed
  const { title, when, link, source } = values;
  const asked = JSON.stringify({ title, when, link, source });
  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      void findDuplicates(JSON.parse(asked)).then((found) => current && setDuplicates(found));
    }, REST_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [asked]);
  if (!duplicates.length) return null;
  const samePage = duplicates.some((d) => d.samePage);
  return (
    <div className="str-message str-warning" role="status">
      {samePage ? 'Already on Nostr from the same page: ' : 'Maybe already on Nostr: '}
      {duplicates.map(({ event }, i) => {
        const address = addressOf(event) ?? '';
        const name = event.tags.find((t) => t[0] === 'title')?.[1] ?? address;
        return (
          <span key={address}>
            {i > 0 && ', '}
            <a href={eventLink(address)}>{name}</a>
          </span>
        );
      })}
      . RSVP there instead of adding it again?
    </div>
  );
}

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
