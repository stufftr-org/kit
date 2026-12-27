/** What <str-ai-fill> works on: the composer it fills, and what waits for the user's ticks */

import type { PageVersion, SuggestedLink, Suggestion } from '../index';

/** The composer it fills (a composed `StrPost`'s menu gives this) */
export interface FillableComposer {
  manifest?: unknown;
  /** The form's values now */
  readonly values?: Record<string, unknown>;
  restart: (prefill?: Record<string, unknown>) => void;
  /** Puts files into the form's first field that takes them */
  addFiles?: (files: File[]) => Promise<boolean>;
  /** A picture in the form that isn't on a server yet */
  fileOf?: (url: string) => Blob | undefined;
  /** The publish format, e.g. a timed event */
  format?: string | undefined;
  /** Fields the user can't change here: not filled */
  readonly fixedFields?: string[];
  /** Set when an AI filled in parts: published with the label of ADR-0029 */
  aiDraft?: boolean | undefined;
  /** Other people's versions of the page being edited */
  otherVersions?: () => Promise<PageVersion[]>;
}

/** Suggestions with those the user ticked */
export interface Offered {
  suggestions: readonly Suggestion[];
  ticked: ReadonlySet<string>;
}

export const offer = (suggestions: readonly Suggestion[]): Offered | undefined =>
  suggestions.length ? { suggestions, ticked: new Set(suggestions.map((s) => s.id)) } : undefined;

/** An answer whose links wait for the user */
export interface Answer {
  text: string;
  links: SuggestedLink[];
  ticked: ReadonlySet<string>;
}

export const withTick = (
  ticked: ReadonlySet<string>,
  id: string,
  on: boolean
): ReadonlySet<string> => new Set(on ? [...ticked, id] : [...ticked].filter((t) => t !== id));

export const inputValue = (e: Event): string => (e.target as HTMLInputElement).value;
