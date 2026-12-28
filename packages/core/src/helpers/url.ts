/**
 * @stufftr/core/helpers/url - Web addresses in content, which is anyone's (#759, #765): which text
 * is one, links as shown and as compared, and the links in a text. Only `http(s)` addresses may
 * become links, not `javascript:` or `data:`: an `href` or `src` from relay data goes through
 * `webUrl` (a picture's through `pictureUrl`)
 */

// The platform's parser (browsers, Node); core is typed without the DOM
declare const URL: { new (url: string): object };

/** Whether a value is an `http://` or `https://` address the browser can open */
export const isWebUrl = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^https?:\/\/[^\s/?#]/i.test(value)) return false;
  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
};

/** The value as an address for `href` or `src`; undefined when it isn't a web address */
export const webUrl = (value: unknown): string | undefined => {
  const text = typeof value === 'string' ? value.trim() : undefined;
  return isWebUrl(text) ? text : undefined;
};

/** A picture's address for `src`: a web address, or the picture itself (`data:image/…`) */
export const pictureUrl = (value: unknown): string | undefined =>
  webUrl(value) ?? (typeof value === 'string' && /^data:image\//i.test(value) ? value : undefined);

/**
 * An address as compared: `https://www.X.com/a/` and `http://x.com/a` are the same link. Without
 * the scheme, `www.` and slashes at the end, the host in lower case; a path may differ by case
 */
export const urlKey = (url: string): string => {
  const [, host = '', rest = ''] =
    /^(?:https?:\/\/)?(?:www\.)?([^/?#]*)(.*)$/is.exec(url.trim()) ?? [];
  return `${host.toLowerCase()}${rest.replace(/\/+$/, '')}`;
};

/** A character as an address has it: `(` → `%28` (`encodeURIComponent` leaves brackets) */
export const percentEncoded = (char: string): string =>
  `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`;

/** An address as shown: `https://www.example.com/a/` → `example.com/a` */
export const shortUrl = (url: string): string =>
  url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');

/** The site of a link, as people name it: `https://www.facebook.com/…` → `facebook.com` */
export const siteOf = (url: string): string =>
  /^[a-z][a-z0-9+.-]*:\/\/(?:[^/?#@]*@)?([^/?#:]+)/i.exec(url)?.[1]?.replace(/^www\./i, '') ?? url;

/** Without the punctuation of the sentence around it; a `)` stays when the address opened it */
const withoutPunctuation = (url: string): string => {
  let end = url.length;
  for (; end > 0; end--) {
    const last = url[end - 1] ?? '';
    if ('.,!?;:'.includes(last)) continue;
    const text = url.slice(0, end);
    const closesMore = text.split(')').length > text.split('(').length;
    if (last !== ')' || !closesMore) break;
  }
  return url.slice(0, end);
};

/** The web addresses in a text, in order, as written (an address may come twice) */
export const urlsInText = (text: string): string[] =>
  (text.match(/https?:\/\/[^\s<>"']+/gi) ?? []).map(withoutPunctuation).filter(isWebUrl);
