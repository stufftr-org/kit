/**
 * @stufftr/plugin-stars - Core entrypoint
 *
 * Import this for headless usage (validation, serialization).
 * Import '@stufftr/plugin-stars/web' for Lit web components.
 */
export { type ChapterRatingsMessages, DEFAULT_CHAPTER_RATINGS_MESSAGES } from './chapterMessages';
export {
  chapterActions,
  chapterAverage,
  type ChapterPoints,
  chapterRatingsPlugin,
  chaptersOf,
  type ChapterProblem,
  type RatedChapter,
  type ReadChapter,
  readChapters,
} from './chapters';
export { starsPlugin, type StarsPluginConfig, starsRange } from './core';
export { REVIEW_ENVELOPE } from './review';
