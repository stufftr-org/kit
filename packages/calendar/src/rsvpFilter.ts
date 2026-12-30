/**
 * @stufftr/calendar - The events somebody answered ("I'm going", "maybe"), as a filter of an agenda
 * (#1028): `{ "rsvp": { "authors": "<pubkey>", "status": ["accepted", "tentative"] } }`, of one
 * person, several, or a list of people. Answers are public; each person's newest to an event counts.
 */

import { listRefsOf, type PostFilter, strings } from '@stufftr/manifest/listFilters';
import { type ListOptions, resolvePeople } from '@stufftr/signer';
import { answersByAddress, type RsvpStatus } from './rsvp';
import { fetchRsvpsBy } from './rsvpRelays';

export interface RsvpFilter {
  /** Pubkeys, or lists of people */
  authors?: PostFilter['authors'];
  /** Default: going or maybe */
  status?: RsvpStatus | readonly RsvpStatus[];
}

const GOING: readonly RsvpStatus[] = ['accepted', 'tentative'];

/** The addresses of the events these people answered so; several: any of them */
export async function readRsvpFilter(value: unknown, options: ListOptions = {}): Promise<string[]> {
  if (Array.isArray(value)) {
    const each = await Promise.all(value.map((one) => readRsvpFilter(one, options)));
    return [...new Set(each.flat())];
  }
  const { authors, status = GOING } = (value ?? {}) as RsvpFilter;
  const people = await resolvePeople([...strings(authors), ...listRefsOf(authors)], options);
  if (people.length === 0) return [];
  const wanted = [status].flat();
  const answers = await fetchRsvpsBy(people, options.relays ? { relays: options.relays } : {});
  const found = people.flatMap((person) =>
    [...answersByAddress(answers.filter((answer) => answer.pubkey === person))]
      .filter(([, answered]) => wanted.includes(answered))
      .map(([address]) => address)
  );
  return [...new Set(found)];
}
