import { newestFirst } from '@stufftr/core/helpers/compare';
import { queryRelays } from '@stufftr/local/quorum';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { fetchEvents } from '@stufftr/signer';
import { entityDTagFor } from './disambiguation';
import { DEFAULT_WIKI_RELAYS, WIKI_KIND } from './nip54';
import type { WikiEvent } from './resolver';

/**
 * Every published version of an entity (all pubkeys), newest first. Waits for
 * all relays (5 s timeout each), so the newest version isn't missed.
 */
export async function fetchEntityVersions(
  dTag: string,
  relays: string[] = DEFAULT_WIKI_RELAYS
): Promise<WikiEvent[]> {
  const events = (await fetchEvents(
    { kinds: [WIKI_KIND], '#d': [dTag], limit: 50 } as never,
    relays,
    { waitForAll: true, complete: true, relayTimeoutMs: 5000 }
  )) as unknown as WikiEvent[];
  return [...events].sort(newestFirst);
}

/** Whether a d-tag is used by an entity; `unknown` when too few relays answered to tell */
export type DTagAvailability = 'taken' | 'free' | 'unknown';

/**
 * Whether any entity (any pubkey) already uses `dTag`, by the kit's quorum rule (`queryRelays` of
 * `@stufftr/local/quorum`, #717): "taken" when a relay has a version (the exact client-side filter
 * on the d-tag drops what relays match loosely), "free" when at least `MIN_EMPTY_ANSWERS` relays
 * answered and none has one (2 of the 3 default wiki relays), else "unknown", since a missed
 * answer could let a new entity overwrite another. 10 s: a cold connection can take several
 * seconds. No `limit: 1`: relays that match `#d` loosely would return one wrong event.
 */
export async function checkEntityDTag(
  dTag: string,
  relays: string[] = DEFAULT_WIKI_RELAYS
): Promise<DTagAvailability> {
  const found = await queryRelays([{ kinds: [WIKI_KIND], '#d': [dTag], limit: 50 }], relays, {
    maxMs: 10000,
  });
  if (found === null) return 'unknown';
  return found.length > 0 ? 'taken' : 'free';
}

/**
 * Whether a new entity's slug is free, with `qualifier` added to its name; when it's taken
 * and `candidates` are given, the first candidate qualifier whose slug is free (checked one
 * after another), e.g. the entity's profile handle, then its genre.
 */
export async function checkEntitySlug(
  manifest: NostrPostManifest,
  formData: Record<string, unknown>,
  options: { qualifier?: string; candidates?: string[]; relays?: string[] } = {}
): Promise<{ status: DTagAvailability; qualifier: string }> {
  const qualifier = options.qualifier ?? '';
  const check = (q: string) => {
    const dTag = entityDTagFor(manifest, formData, q);
    return dTag ? checkEntityDTag(dTag, options.relays) : Promise.resolve('unknown' as const);
  };
  const status = await check(qualifier);
  if (status !== 'taken') return { status, qualifier };
  for (const candidate of options.candidates ?? []) {
    if ((await check(candidate)) === 'free') return { status: 'free', qualifier: candidate };
  }
  return { status, qualifier };
}
