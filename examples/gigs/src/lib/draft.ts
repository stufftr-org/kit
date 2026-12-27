/** Gigs already on Nostr that may be the one being added */

import { agendaFilter, fromSource, importedFilter, similarEvents } from '@stufftr/calendar';
import { dTagOf } from '@stufftr/core/nostr/tags';
import type { DateValue } from '@stufftr/plugin-date';
import { fetchEvents, type SignedEvent } from '@stufftr/signer';

/** A gig that may be the draft's: from the same page (its source or link), or alike that day */
export interface Duplicate {
  event: SignedEvent;
  /** Imported from the draft's source page, or linking it: surely the same gig */
  samePage: boolean;
}

/** Gigs from the draft's page (`importedFilter`, `fromSource`) */
const fromSamePage = async (formData: Record<string, unknown>): Promise<SignedEvent[]> => {
  const urls = [formData.source, formData.link].flat();
  const filter = importedFilter(urls);
  if (!filter) return [];
  const events = await fetchEvents(filter).catch(() => []);
  const found = urls.flatMap((url) => (typeof url === 'string' ? fromSource(events, url) : []));
  return [...new Set(found)];
};

/** Gigs already on Nostr on the draft's days with an alike title */
const alikeThatDay = async (formData: Record<string, unknown>): Promise<SignedEvent[]> => {
  const when = formData.when as DateValue | undefined;
  const title = typeof formData.title === 'string' ? formData.title : '';
  const start = when?.start?.slice(0, 10);
  if (!when || !start || !title) return [];
  const events = await fetchEvents(agendaFilter({ from: start, days: 1, tzid: when.tzid })).catch(
    () => []
  );
  return similarEvents({ title, when }, events).map(({ event }) => event);
};

/** Gigs that may be the draft's: from the same page first, then alike ones that day */
export const findDuplicates = async (formData: Record<string, unknown>): Promise<Duplicate[]> => {
  const [samePage, alike] = await Promise.all([fromSamePage(formData), alikeThatDay(formData)]);
  const seen = new Set(samePage.map((e) => addressOf(e)));
  return [
    ...samePage.map((event) => ({ event, samePage: true })),
    ...alike.filter((e) => !seen.has(addressOf(e))).map((event) => ({ event, samePage: false })),
  ];
};

/** An event's address (`kind:pubkey:d-tag`), for addressable events */
export const addressOf = (event: { kind: number; pubkey: string; tags: string[][] }) => {
  const d = dTagOf(event);
  return d === undefined ? undefined : `${event.kind}:${event.pubkey}:${d}`;
};
