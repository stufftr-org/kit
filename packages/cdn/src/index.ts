/**
 * @stufftr/cdn — Single-file CDN bundle (everything)
 *
 * The split build (`dist/split/`) has the same as one module per part: `base.js`, `plugins.js`,
 * `wiki.js`, `calendar.js`, `article.js`, `list.js`, `map.js`, `dashboard.js`, `dashboard-editor.js`, `pwa.js`, sharing their code, with field plugins
 * loaded on demand. Use either this file or the split files on a page, not both.
 *
 * Importing this file:
 *   1. Registers every stufftr web component (<str-post>, <str-post-feed>, <str-post-address>)
 *   2. Registers every plugin's custom elements and its field
 *      (`registerField` of `@stufftr/plugins/fields`)
 *   3. Re-exports core utilities for programmatic use
 *
 * Usage (like nostr-login — no npm, no bundler):
 *   <script type="module" src="https://stufftr.org/kit/stufftr.js"></script>
 *   <str-post mode="compose"></str-post>
 */

// ── All plugins (side-effect: defines custom elements + registers plugins) ──
import '@stufftr/plugin-stars/web';
import '@stufftr/plugin-geo/web';
import '@stufftr/plugin-date/web';
import '@stufftr/plugin-profile/web';
import '@stufftr/plugin-links/web';
import '@stufftr/plugin-venue/web';
import '@stufftr/plugin-media/web';
import '@stufftr/plugin-reference/web';
import '@stufftr/plugin-markdown/web';
import '@stufftr/plugin-hashtag/web';
import '@stufftr/plugin-group/web';

// ── The parts, each listing its exports (the split build's entries) ─────────
// The bundle is their sum, so it re-exports them whole instead of listing every name twice
export * from './base';
export * from './plugins';
export * from './wiki';
export * from './calendar';
export * from './article';
export * from './list';
export * from './map';
export * from './dashboard';
export * from './dashboardEditor';
export * from './pwa';
