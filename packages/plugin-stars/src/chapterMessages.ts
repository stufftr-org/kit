/** What `<str-chapter-ratings-view>` says */
export interface ChapterRatingsMessages {
  /** The calculated rating */
  average: string;
  /** Why a chapter has no points; `max` is the most it can get */
  missing: string;
  noPoints: (max: number) => string;
  outOfRange: (max: number) => string;
  /** The heading is there more than once */
  twice: string;
  /** Headings that are no chapter of the post type */
  unknown: (headings: string[]) => string;
}

export const DEFAULT_CHAPTER_RATINGS_MESSAGES: ChapterRatingsMessages = {
  average: 'Average of the chapters',
  missing: 'No such heading in the text',
  noPoints: (max) => `No line like 1/${max} yet`,
  outOfRange: (max) => `Not counted: more than 0 and at most ${max}/${max}`,
  twice: 'This heading is there twice: the first points count',
  unknown: (headings) => `Not rated, as this post type has no such chapter: ${headings.join(', ')}`,
};
