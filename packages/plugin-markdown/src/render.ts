/**
 * Markdown as HTML, safe for text from anyone (posts and articles are written by strangers):
 * raw HTML in the text is shown as text, links with script schemes (`javascript:`, `vbscript:`,
 * `file:`, non-image `data:`) aren't links, and links open in a new tab without the page as
 * opener or referrer. CommonMark with tables, strikethrough, bare URLs as links and line
 * breaks kept (as Nostr text is written). No DOM dependencies.
 */

import { type CustomEmoji, splitCustomEmoji } from '@stufftr/core/nostr/customEmoji';
import MarkdownIt from 'markdown-it';

const md = new MarkdownIt({ html: false, linkify: true, breaks: true });

const defaultLinkOpen =
  md.renderer.rules.link_open ??
  ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  const token = tokens[idx];
  token?.attrSet('target', '_blank');
  token?.attrSet('rel', 'noopener noreferrer nofollow');
  return defaultLinkOpen(tokens, idx, options, env, self);
};

const defaultImage =
  md.renderer.rules.image ??
  ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

md.renderer.rules.image = (tokens, idx, options, env, self) => {
  const token = tokens[idx];
  if ((env as RenderMarkdownOptions | undefined)?.images === false) {
    const src = md.utils.escapeHtml(String(token?.attrGet('src') ?? ''));
    const text = md.utils.escapeHtml(token?.content ?? '') || src;
    return `<a href="${src}" target="_blank" rel="noopener noreferrer nofollow">${text}</a>`;
  }
  token?.attrSet('loading', 'lazy');
  token?.attrSet('referrerpolicy', 'no-referrer');
  return defaultImage(tokens, idx, options, env, self);
};

const customEmojiHtml = ({ shortcode, image }: CustomEmoji): string =>
  `<img class="str-custom-emoji" src="${md.utils.escapeHtml(image)}" alt=":${shortcode}:" title=":${shortcode}:" loading="lazy" referrerpolicy="no-referrer">`;

md.renderer.rules.text = (tokens, idx, _options, env) =>
  splitCustomEmoji(
    tokens[idx]?.content ?? '',
    (env as RenderMarkdownOptions | undefined)?.emoji ?? []
  )
    .map((part) => (typeof part === 'string' ? md.utils.escapeHtml(part) : customEmojiHtml(part)))
    .join('');

export interface RenderMarkdownOptions {
  /** false: images become links, so reading the text loads nothing (private messages) */
  images?: boolean;
  /** Custom emoji (NIP-30): their `:shortcode:` shows as the picture */
  emoji?: readonly CustomEmoji[];
}

/** The text's Markdown as safe HTML (see the module's comment); empty for no text */
export const renderMarkdown = (text: string, options: RenderMarkdownOptions = {}): string =>
  text ? md.render(text, { ...options }) : '';
