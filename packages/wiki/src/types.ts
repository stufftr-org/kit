import type { Template } from '@stufftr/manifest/template';
import type { NostrPostManifest } from '@stufftr/manifest/types';

/**
 * Template configuration for auto-generating the wiki event's title tag and
 * d-tag from form field values.
 *
 * Solves the NIP-54 namespace collision problem: a beer called "Bitcoin" and
 * a wiki article about Bitcoin would otherwise both produce d="bitcoin".
 * Using templates like `"{name}-(beer)"` the scoped d-tag becomes
 * "bitcoin-beer", which is unambiguous.
 *
 * Template syntax: `{fieldId}` is replaced with the field's current value.
 * Static text (prefixes, suffixes, parenthesised qualifiers) is preserved and
 * normalized alongside field values into the final d-tag.
 */

export interface WikiConfig {
  /**
   * Template for the `["title", ...]` tag.
   *
   * e.g. `{ pattern: "{name} (Beer)", mode: "raw" }` → title tag becomes "Bitcoin (Beer)"
   *
   * The {fieldId} tokens must match field IDs in the manifest. The raw value
   * the user types feeds this template; the rendered result is what is stored
   * on the Nostr event. When this is set, no field should have
   * `mapTo: { tagName: 'title' }` — the template is the sole source of the
   * title tag.
   */
  titleTemplate?: Template;

  /**
   * Template for the `["d", ...]` tag.
   *
   * e.g. `{ pattern: "{name}-(beer)", mode: "raw" }` → normalized to "bitcoin-beer"
   *
   * If omitted but `titleTemplate` is present, the d-tag is derived from the
   * computed title via normalizeDTag (so "Bitcoin (Beer)" → "bitcoin-beer").
   * If neither template is present the existing field-based / manifest-id
   * fallback applies.
   */
  dTagTemplate?: Template;

  /**
   * Links to external pages derived from the entity's data, shown next to the
   * links from its `i` tags. Derived when shown, never stored on the event.
   */
  links?: WikiLinkTemplate[];

  /**
   * Fields shown as readable lines before the infobox ("Genres: #punk", "Listen: https://…"),
   * for clients that only show the page's text, e.g. in a feed. Ids of fields mapped to tags
   * only; written each time from their values, and stripped when the page is read.
   */
  lead?: string[];
}

/**
 * A link derived from an entity, e.g. a venue's BTC Map page:
 * `{ label: 'BTC Map', url: { pattern: 'https://btcmap.org/merchant/{i:osm}', mode: 'raw' }, when: { field: 'bitcoin', equals: 'yes' } }`
 */
export interface WikiLinkTemplate {
  /**
   * Stable key for `extends`: a child manifest's link with the same id replaces this one,
   * e.g. to translate its label
   */
  id: string;
  /** Link text, e.g. the site's name */
  label: string;
  /**
   * URL template: `{i:<namespace>}` is the entity's `i` tag value without that
   * prefix (`i:osm` → `node:123`), `{fieldId}` a field's value, `{fieldId.key}`
   * a key of the option selected in an enum field (`{style.code}`). The link is
   * left out when a placeholder has no value. Values are URL-encoded; `raw` mode writes them as
   * stored, `text` readably (`@stufftr/manifest/templateFill`).
   */
  url: Template;
  /** Show only when this field's value equals `equals` (case-insensitive) */
  when?: { field: string; equals: string };
}

/**
 * A `NostrPostManifest` extended with wiki-specific identity generation config.
 *
 * Use this type instead of `NostrPostManifest` for kind:30818 entity manifests
 * that need scoped d-tags to prevent naming collisions across entity categories.
 */
export interface WikiManifest extends NostrPostManifest {
  wikiConfig?: WikiConfig;
}
