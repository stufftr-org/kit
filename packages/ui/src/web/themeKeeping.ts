/**
 * @stufftr/ui/web - Where `<str-theme-editor keep="…">` keeps its theme: a driver the page
 * connects (`setThemeKeeping`), e.g. `@stufftr/local/web/keep` when it loads, which keeps through
 * the user's choices. Without one, an editor's `keep` saves nothing: the theme still applies, and
 * `str-theme-change` tells the page. `ui` depends on nothing of ours, so it only holds the slot.
 */

import type { StrTheme } from '../theme';
import type { ThemePreset } from '../themeLooks';

/** How a theme is read back, kept and shared ("Use for all apps") */
export interface ThemeKeeping {
  /** The theme kept for `key` in `target` (waiting for its keeper); none: nothing kept */
  read: (target: string, key: string) => Promise<{ theme?: StrTheme } | { error: Error }>;
  /**
   * Keeps the theme there, asking the user first where needed; `quiet` asks nothing (the editor
   * left the page): a theme not placed yet stays on this device
   */
  write: (
    target: string,
    key: string,
    theme: StrTheme,
    label: string,
    options?: { quiet?: boolean }
  ) => Promise<Error | undefined>;
  /** Whether the target is written only on request, so the editor offers "Use for all apps" */
  explicit: (target: string) => boolean;
  /** "Use for all apps": where it went, everywhere or only on this device */
  share: (
    target: string,
    key: string,
    theme: StrTheme,
    label: string
  ) => Promise<{ where: 'all' | 'here' } | { error: Error }>;
  /** The theme others published at an address (a preset's `src`); none: nothing readable there */
  published?: (src: string) => Promise<ThemePreset | undefined>;
}

let keeping: ThemeKeeping | undefined;
const listeners = new Set<() => void>();

/** Connects the driver (none: editors keep nothing); editors waiting for one read their theme */
export function setThemeKeeping(next: ThemeKeeping | undefined): void {
  keeping = next;
  for (const listener of [...listeners]) listener();
}

/** The connected driver, if any */
export const themeKeeping = (): ThemeKeeping | undefined => keeping;

/** Called when a driver is connected or taken out; returns the unsubscribe */
export function onThemeKeepingChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
