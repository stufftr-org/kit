/**
 * @stufftr/plugin-venue/web
 *
 * Importing this module:
 * 1. Defines <str-venue-input> and <str-venue-view> custom elements
 * 2. Registers the venue plugin (with tag names) in the shared PluginRegistry
 *
 * Usage:
 *   import '@stufftr/plugin-venue/web';
 *   // Now venue plugin is available in composer/view automatically
 */

import { venuePlugin } from './core';

// Import web components (side-effect: defines custom elements)
import './web/input';
import './web/view';
import './web/wikiPublish';
import './web/entityCreate';
import './web/venueList';
import { registerAction } from '@stufftr/plugins/actions';
import { registerField } from '@stufftr/plugins/fields';

// Register the plugin with its web component tag names
registerField({
  ...venuePlugin,
  inputTagName: 'str-venue-input',
  viewTagName: 'str-venue-view',
  publishSummaryTagName: 'str-venue-wiki-publish',
});

// The picker's "+ Create" for venue pages (entity types whose fields come from OSM)
registerAction({
  id: 'str-venue-entity-create',
  place: 'entity-create',
  tagName: 'str-venue-entity-create',
  matches: (manifest) =>
    manifest.fields.some((f) => {
      const sources = f.metadata?.sources as { osm?: unknown } | undefined;
      return sources?.osm !== undefined;
    }),
});

// Re-export components for direct usage
export { StrVenueInput } from './web/input';
export { StrVenueView } from './web/view';
export { venuePlugin } from './core';

// App-wide settings, e.g. the Google Maps Embed API key for the place card
export { configureVenuePlugin, type VenuePluginSettings } from './googleEmbed';
