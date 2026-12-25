/** Times (Unix seconds) as lists show them: the clock, "Today", "Yesterday" or the date */

export const clock = (seconds: number): string =>
  new Date(seconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

const startOfDay = (date: Date): number =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

const DAY_MS = 24 * 60 * 60 * 1000;

/** "Today", "Yesterday", or the date */
export const dayName = (seconds: number, names: { today: string; yesterday: string }): string => {
  const date = new Date(seconds * 1000);
  const days = Math.round((startOfDay(new Date()) - startOfDay(date)) / DAY_MS);
  if (days === 0) return names.today;
  return days === 1 ? names.yesterday : date.toLocaleDateString([], { dateStyle: 'medium' });
};

/** The clock for today, else the day */
export const shortTime = (seconds: number, names: { today: string; yesterday: string }): string =>
  startOfDay(new Date(seconds * 1000)) === startOfDay(new Date())
    ? clock(seconds)
    : dayName(seconds, names);
