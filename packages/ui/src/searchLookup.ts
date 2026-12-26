/**
 * @stufftr/ui - Asking several searches at once as the user types, without a UI
 * (`<str-search-box>` draws it): what each found so far, in their order. No DOM.
 */

/** Something a search found */
export interface SearchResult {
  /** Unique in its search */
  id: string;
  label: string;
  /** Tells it apart from others of the same name */
  note?: string;
  picture?: string;
  /** Said at the row's end, instead of the search's label (e.g. "Following") */
  mark?: string;
}

export interface BoxSearch<Found extends SearchResult = SearchResult> {
  id: string;
  /** What it finds, e.g. "People" */
  label: string;
  /** Asked once typing pauses, from 2 characters on; `show`: what it found so far */
  search: (query: string, show?: (found: readonly Found[]) => void) => Promise<readonly Found[]>;
  /** What the reader has already, asked at once, also with nothing typed */
  near?: (query: string) => Promise<readonly Found[]>;
  /** The one thing `query` names (e.g. a pasted key) */
  exact?: (query: string) => Found | undefined;
}

/** A result, and the id of the search that found it */
export interface SearchPick {
  search: string;
  result: SearchResult;
}

/** By the search's id */
type Results = Readonly<Record<string, readonly SearchResult[]>>;

export interface SearchState {
  near: Results;
  found: Results;
  /** How many searches haven't answered yet */
  waiting: number;
  /** Why the last one that failed did; the others' results still show */
  error?: string;
}

export const NOTHING_SEARCHED: SearchState = { near: {}, found: {}, waiting: 0 };

/** Wait this long after typing before asking the searches */
const SEARCH_DELAY_MS = 350;
const SHOWN = 12;
/** Of each search, when there are several */
const SHOWN_OF_EACH = 6;

/** Whether `query` is long enough to ask the searches for */
export const isSearched = (query: string): boolean => query.trim().length >= 2;

/** The one thing `query` names, by the first search that knows it */
export const exactPick = (
  searches: readonly BoxSearch[],
  query: string
): SearchPick | undefined => {
  for (const { id, exact } of searches) {
    const result = exact?.(query);
    if (result) return { search: id, result };
  }
  return undefined;
};

/** What to list: each search's near results, then found ones, each once, with what is said of it */
export const searchRows = (
  searches: readonly BoxSearch[],
  { near, found }: SearchState
): readonly (SearchPick & { mark: string })[] => {
  const several = searches.length > 1;
  return searches.flatMap(({ id: search, label }) => {
    const all = [...(near[search] ?? []), ...(found[search] ?? [])];
    return all
      .filter(({ id }, i) => all.findIndex((other) => other.id === id) === i)
      .slice(0, several ? SHOWN_OF_EACH : SHOWN)
      .map((result) => ({ search, result, mark: result.mark ?? (several ? label : '') }));
  });
};

/**
 * Looks things up: a new lookup replaces the one before, whose late answers are dropped. `onChange`
 * gets the state after each answer
 */
export function searchLookup(onChange: (state: SearchState) => void): {
  lookUp: (searches: readonly BoxSearch[], query: string) => void;
  stop: () => void;
} {
  let lookups = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let state = NOTHING_SEARCHED;
  const lookUp = (searches: readonly BoxSearch[], query: string): void => {
    const lookup = ++lookups;
    /** Changes the state, unless a newer lookup runs */
    const update = (change: (now: SearchState) => Partial<SearchState>): void => {
      if (lookup !== lookups) return;
      state = { ...state, ...change(state) };
      onChange(state);
    };
    const ask = async ({ id, search }: BoxSearch): Promise<void> => {
      const show = (found: readonly SearchResult[]) =>
        update((now) => ({ found: { ...now.found, [id]: found } }));
      try {
        show(await search(query, show));
      } catch (error) {
        update(() => ({ error: error instanceof Error ? error.message : String(error) }));
      }
      update((now) => ({ waiting: now.waiting - 1 }));
    };
    clearTimeout(timer);
    const asks = isSearched(query);
    // What was near stays until the new answer, so the list doesn't jump
    state = { near: state.near, found: {}, waiting: asks ? searches.length : 0 };
    onChange(state);
    if (asks)
      timer = setTimeout(() => {
        for (const search of searches) void ask(search);
      }, SEARCH_DELAY_MS);
    for (const { id, near } of searches) {
      void near?.(query)
        .catch(() => [])
        .then((found) => update((now) => ({ near: { ...now.near, [id]: found } })));
    }
  };
  const stop = (): void => {
    lookups += 1;
    clearTimeout(timer);
  };
  return { lookUp, stop };
}
