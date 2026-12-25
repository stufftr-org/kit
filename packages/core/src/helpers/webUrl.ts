/**
 * @stufftr/core/helpers/webUrl - Web addresses in content, which is anyone's (#759): only `http(s)`
 * ones may become links, not `javascript:` or `data:`
 */

/** Whether a value is an `http://` or `https://` address */
export const isWebUrl = (value: unknown): value is string =>
  typeof value === 'string' && /^https?:\/\/\S/i.test(value);
