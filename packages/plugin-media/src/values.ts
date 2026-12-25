import { isWebUrl } from '@stufftr/core/helpers/webUrl';

/**
 * Whether a value is a file's address: a web URL, or a picture, video or sound in a `data:` URL. A
 * post's tags may hold anything, e.g. `javascript:…` (#759)
 */
export const isMediaUrl = (url: string): boolean =>
  isWebUrl(url) || /^data:(image|video|audio)\//i.test(url);

/** Normalize value to a string array */
export const toArray = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === 'string');
  if (typeof value === 'string' && value.length > 0) return [value];
  return [];
};
