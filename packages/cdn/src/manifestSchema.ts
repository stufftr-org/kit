/**
 * @stufftr/cdn - The whole manifest format as one JSON Schema, with every component and field of
 * the kit. build.mjs runs this in Node and writes `dist/manifest.schema.json`; it isn't in the
 * bundle.
 */

import './fieldStubs';
import '@stufftr/ai/components';
import '@stufftr/article/components';
import '@stufftr/calendar/components';
import '@stufftr/plugin-profile/components';
import '@stufftr/chat/components';
import '@stufftr/list/components';
import '@stufftr/map/components';
import '@stufftr/plugin-payment/components';
import '@stufftr/web/components';
import '@stufftr/wiki/components';
import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import { listFieldPlugin } from '@stufftr/list';
import { datePlugin } from '@stufftr/plugin-date';
import { geoPlugin } from '@stufftr/plugin-geo';
import { groupPlugin } from '@stufftr/plugin-group';
import { hashtagPlugin } from '@stufftr/plugin-hashtag';
import { identifierPlugin } from '@stufftr/plugin-identifier';
import { linksPlugin } from '@stufftr/plugin-links';
import { markdownPlugin } from '@stufftr/plugin-markdown';
import { mediaPlugin } from '@stufftr/plugin-media';
import { paymentPlugin } from '@stufftr/plugin-payment';
import { profilePlugin } from '@stufftr/plugin-profile';
import { qrPlugin } from '@stufftr/plugin-qr';
import { referencePlugin } from '@stufftr/plugin-reference';
import { specPlugin } from '@stufftr/plugin-spec';
import { chapterRatingsPlugin, starsPlugin } from '@stufftr/plugin-stars';
import { venuePlugin } from '@stufftr/plugin-venue';
import { wikiEntityPickerPlugin } from '@stufftr/plugin-wiki-entity';
import { registerField } from '@stufftr/plugins/fields';
import { manifestJsonSchema } from '@stufftr/render/manifestSchema';
import { registeredCatalog } from '@stufftr/render/registry';
import { BUILT_IN_FIELDS } from '@stufftr/web/built-in-fields';
import { WIKI_ARTICLE_FIELD, wikiArticleInput } from '@stufftr/wiki';

const FIELDS = [
  ...BUILT_IN_FIELDS,
  chapterRatingsPlugin,
  datePlugin,
  geoPlugin,
  groupPlugin,
  hashtagPlugin,
  identifierPlugin,
  linksPlugin,
  listFieldPlugin,
  markdownPlugin,
  mediaPlugin,
  paymentPlugin,
  profilePlugin,
  qrPlugin,
  referencePlugin,
  specPlugin,
  starsPlugin,
  venuePlugin,
  wikiEntityPickerPlugin,
  { ...markdownPlugin, ...WIKI_ARTICLE_FIELD, input: wikiArticleInput(markdownPlugin.input) },
];

/** The schema, with the types it holds */
export function wholeManifestSchema(): { schema: JsonSchema; types: string[]; missing: string[] } {
  for (const field of FIELDS) registerField(field);
  const built = registeredCatalog();
  return {
    schema: manifestJsonSchema(built),
    types: [...built.entries.keys()],
    // Registered, but without a contract here: its package has to be imported above
    missing: [...built.stubs.keys()],
  };
}
