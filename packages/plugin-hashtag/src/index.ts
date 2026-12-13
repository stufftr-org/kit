/**
 * @stufftr/plugin-hashtag - Core entrypoint
 *
 * Import this for headless usage (validation, serialization).
 * Import '@stufftr/plugin-hashtag/web' for Lit web components.
 */
export {
  hashtagPlugin,
  normalizeTag,
  extractHashtags,
  type HashtagPluginConfig,
  maxTags,
} from './core';
