/**
 * @stufftr/calendar - What a form's (or a file's) values say differently than an event
 *
 * Before an event is added: is one already there another event, or does the user have better data
 * for it? Field by field, both sides as text. What the values don't say isn't a difference: the
 * event's performers or picture stay out. No DOM dependencies.
 */

import { sameValue } from '@stufftr/core/helpers/json';
import { webUrl } from '@stufftr/core/helpers/url';
import { isEmptyValue } from '@stufftr/core/helpers/values';
import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { altValue } from '@stufftr/manifest/altValue';
import { fieldLabel } from '@stufftr/manifest/manifest';
import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';
import { type DateValue, isDateValue, wallToUnix } from '@stufftr/plugin-date';
import { getField } from '@stufftr/plugins/fields';
import { valuesFromEvents } from '@stufftr/posts';
import type { CalendarEventLike } from './agenda';
import { sameUrl, withoutEndingLink } from './imported';

/** An event as its fields are read (a signed one fits) */
export type ReadableEvent = CalendarEventLike & { content?: string };

export interface EventDifference {
  /** The field's id and label */
  id: string;
  label: string;
  /** What the event says, as text; empty when it says nothing */
  theirs: string;
  /** What the values say */
  ours: string;
}

/** The post's values an event has, without the unset ones */
export const eventValues = (
  post: NostrPostManifest,
  event: ReadableEvent
): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(
      valuesFromEvents(post, [{ ...event, content: event.content ?? '' } as DisplayableEvent])
    ).filter(([, value]) => !isEmptyValue(value))
  );

/** A moment to compare: the same one in any time zone; a date as it is */
const moment = (wall: string | undefined, tzid: string | undefined): unknown =>
  wall?.includes('T') && tzid ? (wallToUnix(wall, tzid) ?? wall) : wall;

const comparable = (value: unknown): unknown => {
  if (isDateValue(value)) {
    const { start, end, tzid } = value as DateValue;
    return [moment(start, tzid), moment(end || start, tzid)];
  }
  if (typeof value !== 'string') return value;
  return webUrl(value) ? sameUrl(value) : value.replace(/\s+/g, ' ').trim();
};

/** Whether two values of a field say the same: spaces, a time zone or `www.` aside */
export const saysSame = (a: unknown, b: unknown): boolean =>
  sameValue(comparable(a), comparable(b));

const textOf = (field: PostField, value: unknown): string => {
  if (isEmptyValue(value)) return '';
  const own = getField(field.uiPlugin)?.formatValue?.(value, field);
  // A text whole: `altValue` cuts long ones
  return own || (typeof value === 'string' ? value : altValue(field, value));
};

/** The fields the values fill in and the event says differently, in the form's order */
export function eventDifferences(
  post: NostrPostManifest,
  values: Readonly<Record<string, unknown>>,
  event: ReadableEvent
): EventDifference[] {
  const theirs = eventValues(post, event);
  // Several fields can share a tag (the link and the source are both `r`): any may hold a link
  const links = event.tags.flatMap(([name, url]) =>
    name === 'r' || name === 'proxy' ? (webUrl(url) ?? []) : []
  );
  const isLinked = (value: unknown) => {
    const url = webUrl(value);
    return !!url && links.some((link) => sameUrl(link) === sameUrl(url));
  };
  // A link the event has may be at the end of its text too
  const isSaid = (ours: unknown, text: unknown) =>
    saysSame(ours, text) ||
    (typeof text === 'string' &&
      links.some((link) => saysSame(ours, withoutEndingLink(text, link))));
  return post.fields.flatMap((field) => {
    const { id } = field;
    const ours = values[id];
    if (isEmptyValue(ours) || isSaid(ours, theirs[id]) || isLinked(ours)) return [];
    const label = fieldLabel(field);
    return [{ id, label, theirs: textOf(field, theirs[id]), ours: textOf(field, ours) }];
  });
}
