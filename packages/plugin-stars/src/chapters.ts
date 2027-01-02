/**
 * @stufftr/plugin-stars - Chapter ratings (#1045)
 *
 * A review whose text rates several things: each chapter is a `##` heading with its points on a
 * line of their own (`9/10`). The points are read from the text the field is attached to
 * (`attachTo`) and published as `["rating", "0.900", "louche"]`, a fraction named by the
 * chapter's `value`, with their average. No DOM dependencies.
 */

import { isObject } from '@stufftr/core/helpers/json';
import { fromScale, toScale } from '@stufftr/manifest/ratingScale';
import type { ExtractAction } from '@stufftr/plugins/actions';
import { checked } from '@stufftr/plugins/checks';
import type { FieldPlugin, PostField } from '@stufftr/plugins/types';
import { AVERAGE, chapterRatingsInput } from './input';

/** A chapter of the review: `value` is published and compared by, `label` is its heading */
export interface RatedChapter {
  value: string;
  label: string;
  max: number;
}

/** The points of each chapter that has some, by its `value` */
export type ChapterPoints = Record<string, number>;

/** Why a chapter has no rating (`missing`: its heading), or that only its first points count */
export type ChapterProblem = 'missing' | 'noPoints' | 'outOfRange' | 'twice';

/** What the text says about a chapter */
export interface ReadChapter {
  chapter: RatedChapter;
  points?: number;
  problem?: ChapterProblem;
}

/** The field's chapters, those that are complete */
export const chaptersOf = (field?: PostField | null): RatedChapter[] => {
  const chapters = field?.input?.chapters;
  return (Array.isArray(chapters) ? chapters : []).filter(
    (c): c is RatedChapter =>
      isObject(c) && typeof c.value === 'string' && typeof c.label === 'string' && Number(c.max) > 0
  );
};

const sameHeading = (heading: string): string =>
  heading.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();

const HEADING = /^#{1,2}\s+(.+?)(?:\s+#+)?\s*$/;
/**
 * Points on a line of their own: `9/10`, `8,5 / 10`; `/10` is a place left for them. A rich editor
 * may end the line with Markdown's line break (`\\`)
 */
const POINTS = /^\s*(\d+(?:[.,]\d+)?)\s*\/\s*(\d+)\s*\\?$/;

/** The parts of the text under a heading: the heading, and the first points in it */
function parts(text: string): { heading: string; points?: [given: number, of: number] }[] {
  const found: { heading: string; points?: [number, number] }[] = [];
  for (const line of text.split(/\r?\n/)) {
    const heading = line.match(HEADING)?.[1];
    if (heading) found.push({ heading });
    const [, given, of] = line.match(POINTS) ?? [];
    const last = found.at(-1);
    if (last && !last.points && given && of)
      last.points = [Number(given.replace(',', '.')), Number(of)];
  }
  return found;
}

/** 0 points are a rating too: not rated is only a chapter without points */
const inRange = ([given, of]: [number, number], max: number): boolean =>
  of === max && given >= 0 && given <= max;

/**
 * What a review's text says about each chapter, and the headings that are none of them (a heading
 * changed by hand, or in another language)
 */
export function readChapters(
  text: string,
  chapters: readonly RatedChapter[]
): { read: ReadChapter[]; unknown: string[] } {
  const all = parts(text);
  const read = chapters.map((chapter): ReadChapter => {
    const own = all.filter((part) => sameHeading(part.heading) === sameHeading(chapter.label));
    const points = own.find((part) => part.points)?.points;
    if (own.length === 0) return { chapter, problem: 'missing' };
    if (!points) return { chapter, problem: 'noPoints' };
    if (!inRange(points, chapter.max)) return { chapter, problem: 'outOfRange' };
    return { chapter, points: points[0], ...(own.length > 1 ? { problem: 'twice' } : {}) };
  });
  const known = new Set(chapters.map(({ label }) => sameHeading(label)));
  const unknown = all.map(({ heading }) => heading).filter((h) => !known.has(sameHeading(h)));
  return { read, unknown };
}

/** The points a text gives, by the chapters' values; undefined when it gives none */
export function pointsInText(
  text: string,
  chapters: readonly RatedChapter[]
): ChapterPoints | undefined {
  const points = readChapters(text, chapters).read.flatMap(({ chapter, points: given }) =>
    given === undefined ? [] : [[chapter.value, given] as const]
  );
  return points.length > 0 ? Object.fromEntries(points) : undefined;
}

/** The chapters that have points, in the field's order */
export const ratedChapters = (
  value: unknown,
  field?: PostField | null
): { chapter: RatedChapter; points: number }[] =>
  chaptersOf(field).flatMap((chapter) => {
    const points = isObject(value) ? value[chapter.value] : undefined;
    return typeof points === 'number' && points >= 0 ? [{ chapter, points }] : [];
  });

/** The average of the chapters, 0 to 1, each counting the same; undefined without any */
export function chapterAverage(value: unknown, field?: PostField | null): number | undefined {
  const rated = ratedChapters(value, field);
  if (rated.length === 0) return undefined;
  return rated.reduce((sum, { chapter, points }) => sum + points / chapter.max, 0) / rated.length;
}

/** A field whose full score is `max`, for `ratingScale` */
const outOf = (field: PostField, max: number): PostField => ({
  ...field,
  type: 'number',
  input: { value: { schema: { maximum: max } } },
});

/** Points from a published fraction, which has three decimals: whole or half ones where it can be */
function pointsOf(raw: string, field: PostField, max: number): number | undefined {
  const points = fromScale(raw, outOf(field, max), 'fraction', true);
  if (points === undefined) return undefined;
  const near = Math.round(points * 2) / 2;
  return Math.abs(near - points) <= max * 0.0005 + 0.005 ? near : Number(points.toFixed(1));
}

/** The field action of chapter ratings: the points are those of the text, whatever they were */
export const chapterActions: [ExtractAction] = [
  {
    id: 'chapter-ratings-extract',
    label: 'Points from the text',
    field: 'chapter-ratings',
    trigger: 'input',
    run: ({ formData, field, from }) => {
      const text = from ? formData[from] : undefined;
      if (typeof text !== 'string') return {};
      return { [field.id]: pointsInText(text, chaptersOf(field)) };
    },
  },
];

export const chapterRatingsPlugin: FieldPlugin = {
  input: chapterRatingsInput,
  id: 'chapter-ratings',
  type: 'object',

  check: checked((value: unknown, field: PostField) => {
    const wrong = chaptersOf(field).find(({ value: name, max }) => {
      const points = isObject(value) ? value[name] : undefined;
      return points !== undefined && !(typeof points === 'number' && points >= 0 && points <= max);
    });
    if (isObject(value) && !wrong) return { success: true, data: undefined };
    const message = wrong
      ? `${wrong.label} must be from 0 to ${wrong.max}`
      : 'Chapter ratings must be the points by chapter';
    return { success: false, error: { field: field.id, message, code: 'OUT_OF_RANGE' } };
  }),

  /** All its tags are `extraTags`: one value alone has none */
  serializeValue: () => '',

  extraTags: (value: unknown, field: PostField): [string, ...string[]][] => {
    const tagName = field.mapTo.find((target) => target.tagName)?.tagName ?? 'rating';
    const rated = ratedChapters(value, field);
    const tag = (score: number, max: number, name: string): [string, ...string[]][] => {
      const scaled = toScale(score, outOf(field, max), 'fraction', true);
      return scaled ? [[tagName, scaled, name]] : [];
    };
    const average = chapterAverage(value, field);
    return [
      ...(average === undefined ? [] : tag(average, 1, AVERAGE)),
      ...rated.flatMap(({ chapter, points }) => tag(points, chapter.max, chapter.value)),
    ];
  },

  resolveFromTags: (tags: string[][], field: PostField): ChapterPoints | null => {
    const tagName = field.mapTo.find((target) => target.tagName)?.tagName ?? 'rating';
    const points = chaptersOf(field).flatMap(({ value, max }) => {
      const raw = tags.find((tag) => tag[0] === tagName && tag[2] === value)?.[1];
      const given = raw === undefined ? undefined : pointsOf(raw, field, max);
      return given === undefined ? [] : [[value, given] as const];
    });
    return points.length > 0 ? Object.fromEntries(points) : null;
  },

  formatValue: (value: unknown, field?: PostField): string =>
    ratedChapters(value, field)
      .map(({ chapter, points }) => `${chapter.label} ${points}/${chapter.max}`)
      .join(', '),

  /** In the text, not a value of its own */
  jsonSchema: () => null,
};
