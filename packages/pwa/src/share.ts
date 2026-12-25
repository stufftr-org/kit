/**
 * Something shared into the app from another app: a link, text, files. The same shape whatever
 * brought it: the service worker's share target, a native wrapper (Android or iOS app), or the
 * page itself (paste). Pure functions; `/web` hands shares to the page.
 */

import { urlsInText } from '@stufftr/core/helpers/url';
import { SHARE_FIELDS } from './manifest';

export interface SharedFile {
  name: string;
  type: string;
  /** The file itself (a `File` is a `Blob`) */
  blob: Blob;
}

export interface SharedPayload {
  title?: string;
  text?: string;
  url?: string;
  files: SharedFile[];
}

const field = (form: FormData, name: string): string | undefined => {
  const value = form.get(name);
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
};

const isFile = (value: unknown): value is File =>
  typeof value === 'object' && value !== null && 'size' in value && 'type' in value;

/** A share from the share target's posted form */
export function parseSharedForm(form: FormData): SharedPayload {
  const files = form
    .getAll(SHARE_FIELDS.files)
    .filter(isFile)
    .filter((file) => file.size > 0)
    .map((file) => ({ name: file.name || 'shared', type: file.type, blob: file }));
  return {
    title: field(form, SHARE_FIELDS.title),
    text: field(form, SHARE_FIELDS.text),
    url: field(form, SHARE_FIELDS.url),
    files,
  };
}

/** The links in a share: its `url`, then those in its text (apps often put the link there) */
export function sharedLinks(payload: SharedPayload): string[] {
  return [...new Set([payload.url, payload.text].flatMap((text) => urlsInText(text ?? '')))];
}

/**
 * The share as one text for a post or an input: title, text and the link (once, if the text
 * doesn't already hold it)
 */
export function sharedText(payload: SharedPayload): string {
  const text = payload.text ?? '';
  const parts = [
    payload.title && !text.includes(payload.title) ? payload.title : '',
    text,
    payload.url && !text.includes(payload.url) ? payload.url : '',
  ];
  return parts.filter(Boolean).join('\n');
}

export const isEmptyShare = (payload: SharedPayload): boolean =>
  !payload.title && !payload.text && !payload.url && payload.files.length === 0;
