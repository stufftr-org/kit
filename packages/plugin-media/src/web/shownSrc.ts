/** A file's address for a `src`: its own, or once loaded, for one that isn't readable there */

import { loadShownUrl, shownUrl } from '@stufftr/posts/browser';
import { nothing } from 'lit';
import type { DirectiveResult } from 'lit/directive.js';
import { until } from 'lit/directives/until.js';

export const shownSrc = (url: string, author?: string): string | DirectiveResult =>
  shownUrl(url) ?? until(loadShownUrl(url, author), nothing);

/** The same for a `<str-lightbox>` slide, loaded when it is shown */
export const slideUrl = (url: string, author?: string): string | (() => Promise<string>) =>
  shownUrl(url) ?? (() => loadShownUrl(url, author));
