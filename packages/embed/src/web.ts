import { registerAction } from '@stufftr/plugins/actions';
/**
 * @stufftr/embed/web - "Embed / Share" in posts' "⋯" menu. The generator itself
 * (<str-post-embed>) loads when it's opened; a page that places it calls `loadEmbed()`.
 */

/** Loads and defines <str-post-embed> */
export const loadEmbed = () => import('./web/embedElement');

registerAction({
  place: 'event-menu',
  id: 'embed',
  label: 'Embed / Share',
  tagName: 'str-post-embed',
  load: loadEmbed,
});

export { DEFAULT_EMBED_MESSAGES, type EmbedMessages } from './web/embedMessages';
export type { NostrPostEmbed } from './web/embedElement';
