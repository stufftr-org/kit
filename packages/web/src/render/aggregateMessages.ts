/** User-facing text of <str-aggregate>, with English defaults; apps override it with `messages` */

export interface AggregateMessages {
  loading: string;
  /** A result's label: its `as`, unless the app names it */
  label: (as: string) => string;
  /** A count when `maxEvents` was reached */
  atLeast: (count: string) => string;
  /** Under the numbers when `maxEvents` was reached */
  capped: (max: number) => string;
  /** A result with no value (no numbers to compute it from) */
  none: string;
  failed: string;
}

export const DEFAULT_AGGREGATE_MESSAGES: AggregateMessages = {
  loading: 'Counting…',
  label: (as) => as,
  atLeast: (count) => `${count}+`,
  capped: (max) => `Of the newest ${max} posts`,
  none: '–',
  failed: 'The numbers couldn’t be loaded',
};
