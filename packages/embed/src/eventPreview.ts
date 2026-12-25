/** A shared event's link preview: its title, text and picture, from its tags or its content */

import { urlsInText, webUrl } from '@stufftr/core/helpers/url';

const IMAGE = /\.(?:jpe?g|png|webp|gif)(?:\?|$)/i;
const MAX_TITLE = 80;
const MAX_TEXT = 200;

const short = (text: string, max: number): string =>
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;

export function eventPreview(event: { content: string; tags: readonly (readonly string[])[] }): {
  title: string;
  description?: string;
  image?: string;
} {
  const tag = (...names: string[]) =>
    names.map((name) => event.tags.find((t) => t[0] === name)?.[1]).find(Boolean);
  const image = webUrl(
    tag('image', 'thumb', 'picture') ?? urlsInText(event.content).find((url) => IMAGE.test(url))
  );
  const isJson = /^\s*[{[]/.test(event.content);
  const text = isJson
    ? ''
    : event.content
        .replace(/https?:\/\/\S+/g, '')
        .replace(/\s+/g, ' ')
        .trim();
  const title = tag('title', 'name', 'subject') ?? (text || 'Post');
  const description = tag('summary', 'description') ?? text;
  return {
    title: short(title, MAX_TITLE),
    ...(description && description !== title ? { description: short(description, MAX_TEXT) } : {}),
    ...(image ? { image } : {}),
  };
}
