/**
 * @stufftr/ui - Calendar dates as text (`YYYY-MM-DD`), the value of <str-date-picker>: a day, not
 * a moment, so no time zone moves it
 */

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** The day at local midnight, as date inputs want it; undefined if the text isn't a date */
export const dayToDate = (day: string | undefined): Date | undefined => {
  const [, y, m, d] = day?.trim().match(ISO_DATE) ?? [];
  if (!y || !m || !d) return undefined;
  const date = new Date(Number(y), Number(m) - 1, Number(d));
  date.setFullYear(Number(y));
  return date.getMonth() === Number(m) - 1 && date.getDate() === Number(d) ? date : undefined;
};

/** A local date's day; `''` for none */
export const dateToDay = (date: Date | null | undefined): string => {
  if (!date || Number.isNaN(date.getTime())) return '';
  const two = (n: number) => String(n).padStart(2, '0');
  return `${String(date.getFullYear()).padStart(4, '0')}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
};
