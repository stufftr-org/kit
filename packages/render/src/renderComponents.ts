/**
 * @stufftr/render/renderComponents - The contracts of the components the renderer itself places
 * (registered when the catalog is first read). Their elements are `@stufftr/web`'s: its
 * `/components` registers them again with how each loads (`load`), when a spec places it.
 *
 * `StrPost` (registry id `str-post`, #695): a post's scope. Its
 * field children hold the post's values (`/post/<id>`); in compose and edit mode it publishes
 * them (`submit` runs `publish`); in view mode it shows them, or the post at `address`. With
 * `postType` (a manifest's address) it loads that post type and draws its body. Other children
 * (lists of what links to an entity page) are drawn too, without values of the post.
 *
 * `StrDashboard` (`str-dashboard`, #696): another page (`src`, its address), drawn with its own
 * state. `StrAggregate` (`str-aggregate`): numbers over the posts of a source.
 */

import { FIXED_TAGS_SCHEMA } from '@stufftr/manifest/fieldProps';
import { D_TAG_TEMPLATE_SCHEMA, TEMPLATE_SCHEMA } from '@stufftr/manifest/template';
import { registerAction } from '@stufftr/plugins/actions';
import { registerComponent, strictInput } from '@stufftr/plugins/components';
import {
  flag,
  listSourceInput,
  manifestRelays,
  schemaObject as object,
  postType,
  text,
  texts,
} from '@stufftr/plugins/contractSchemas';
import { LIST_VERSION, registerListMigration } from '@stufftr/plugins/listMigration';
import { POST_PARTS } from './postParts';

const { filters, place, manifests, links, kinds } = listSourceInput;

const eventContract = object({ kind: { type: 'integer', minimum: 0 }, requiredTags: texts }, [
  'kind',
]);
const rule = object({ id: text, check: {}, message: text }, ['id', 'check']);

registerComponent({
  id: 'str-post',
  tagName: 'str-post',
  scope: 'post',
  // Its element id: a post type placed inline names itself `<dashboard address>#<id>` (#701)
  properties: (input, { id }) => ({ ...input, specId: id }),
  slots: ['default'],
  events: { submit: 'str-post-submit' },
  stores: {
    path: 'openPost',
    data: {
      open: {
        label: 'The open post',
        default: 'device',
        max: 'device',
        merge: 'newest',
        readers: ['StrAppNav'],
      },
    },
  },
  input: strictInput(
    {
      postType,
      address: {
        type: 'string',
        stores: 'open',
        description: 'One post by its address or id, shown in view mode',
      },
      // A post type placed inline in a dashboard: its name (`postTypePart`, #691)
      title: { ...text, description: "A post type placed inline in a page: the post type's name" },
      thread: { ...flag, description: "true: the post's comments and reactions under it" },
      // In view mode, leave out fields without a value (default true; Q13 on #698)
      hideEmpty: {
        ...flag,
        default: true,
        description: "Default true: in view mode, fields without a value aren't drawn",
      },
      // Field ids whose views aren't drawn; still published and in the values (Q12 on #698)
      hideFields: {
        ...texts,
        description: 'Field ids not drawn in any mode; still published with their value',
      },
      // What lists show of it in a small box, most important first (#801)
      preview: {
        ...texts,
        description:
          'Field ids in the order a list shows them in a small box (`itemHeight`); what does not fit is left out. Default: the order of its fields',
      },
      // Parts of the card and the composer left out (Q18, Q19 on #698); the page's list wins
      hideParts: {
        type: 'array',
        items: { enum: [...POST_PARTS] },
        description:
          "Parts of the post's card and form left out (`card`: the whole frame); the page's list wins",
      },
      relays: { ...texts, description: 'Relay URLs it reads the post and its post type from' },
      // false: the relays this page names aren't used, in it and inside it (#705)
      manifestRelays,
      // The post's contract (#691): names of the envelope's rules, or rules written here
      rules: {
        type: 'array',
        items: { anyOf: [text, rule] },
        description:
          "Names of the envelope's rules, or rules written whole: publishing waits while one is false",
      },
      output: {
        ...object({ events: { type: 'array', items: eventContract } }, ['events']),
        description:
          '`{ events: [{ kind, requiredTags }] }`: what publishing may produce, narrowing its kinds',
      },
      publishFormats: {
        type: 'array',
        items: { type: 'object' },
        description:
          "Choices of event kinds (`kinds`), the `default` one, and whether the author can pick (`userSelectable`); without it, kinds come from the fields' `mapTo`",
      },
      actions: {
        type: 'array',
        items: { type: 'object' },
        description: "What runs besides publishing the post, e.g. creating a venue's wiki page",
      },
      linkManifest: {
        ...flag,
        description: 'Default true: events made with it carry its label and address',
      },
      lists: {
        type: 'array',
        items: { type: 'object' },
        description:
          'Lists people save its events to (`@stufftr/list`); without it, no Save button',
      },
      listType: {
        ...text,
        description: "The type part of its lists' d-tags; default: the manifest's id",
      },
      // Checked by the package that owns it (`@stufftr/wiki`'s part of the format)
      wikiConfig: { type: 'object', description: 'Wiki entity types only (`@stufftr/wiki`)' },
      constants: {
        type: 'object',
        description: 'Named values rules and formulas read (`{ "var": "constants.maxScore" }`)',
      },
      // A template (#698): `{ "pattern": "${name} at ${venue}", "mode": "text" }`
      alt: {
        ...TEMPLATE_SCHEMA,
        description: 'The alt text (NIP-31) template of every kind it publishes',
      },
      // The title and d tags of its events, filled with its values (Q20 on #698)
      titleTemplate: {
        ...TEMPLATE_SCHEMA,
        description: "The `title` tag of its events, filled with the post's values",
      },
      dTagTemplate: {
        ...D_TAG_TEMPLATE_SCHEMA,
        description:
          'The `d` tag of its addressable events, filled and made a NIP-54 d-tag; with the mode `id` the ids of the things named, so a second post about one replaces the first',
      },
      fixedTags: {
        ...FIXED_TAGS_SCHEMA,
        description:
          'Tags each of its events of a kind has, e.g. `{ "kind": 34259, "tag": ["m", "place"] }`',
      },
    },
    {
      bindable: ['postType', 'address', 'thread', 'relays'],
      description:
        "A post: its field children hold the post's values; it publishes them in compose and edit mode and shows them in view mode",
    }
  ),
});

registerComponent({
  id: 'str-dashboard',
  tagName: 'str-dashboard',
  scope: 'dashboard',
  input: strictInput(
    {
      src: { type: 'string', stores: 'open', description: "A page's address (30078:…, naddr1…)" },
      section: {
        type: 'string',
        stores: 'open',
        description: 'Only this section of it (its id); default all',
      },
      space: {
        type: 'string',
        stores: 'open',
        description:
          "The private space it runs in, by its id: `/host/space` of the page, e.g. from `StrAppNav`'s `space`. Only one that is open here",
      },
      relays: { ...texts, description: 'Relay URLs it reads the page from' },
      menu: {
        ...flag,
        description: 'true: its "⋯" menu, as every post has: edit, copy its JSON, share, delete',
      },
      noNav: {
        ...flag,
        description: "true: its own `StrMenu` is left out, as the app's menu lists its sections",
      },
      manifestRelays,
    },
    { required: ['src'], description: 'Another page, drawn here with its own state' }
  ),
  stores: {
    path: 'dashboard',
    data: {
      open: {
        label: 'The open page',
        default: 'device',
        max: 'device',
        merge: 'newest',
        readers: ['StrAppNav'],
      },
    },
  },
});

const aggregation = {
  type: 'object',
  required: ['as'],
  properties: {
    as: text,
    op: { enum: ['count', 'sum', 'mean', 'median', 'min', 'max', 'distinct'] },
    field: text,
    groupBy: text,
    normalize: flag,
    formula: {},
  },
};

registerListMigration('StrAggregate');
registerComponent({
  id: 'str-aggregate',
  version: LIST_VERSION,
  tagName: 'str-aggregate',
  viewOnly: true,
  input: strictInput(
    {
      label: { ...text, description: "The numbers' heading" },
      postType,
      filters,
      place,
      manifests,
      links,
      kinds,
      maxEvents: {
        type: 'integer',
        minimum: 1,
        maximum: 5000,
        description: 'The most posts it reads (default 500); a count then shows as "500+"',
      },
      hideEmpty: { ...flag, description: 'true: nothing is drawn while there are no posts' },
      aggregate: {
        type: 'array',
        minItems: 1,
        items: aggregation,
        description:
          'The numbers: each an `op` (count, mean, …) over a `field`, or a `formula`, named `as`',
      },
      relays: { ...texts, description: 'Relay URLs it reads from' },
      // Where its result goes in state (`{ "$bindState": "/stats" }`), e.g. to hide a part
      result: {
        type: 'object',
        description:
          'Where its result goes in the state (`{ "$bindState": "/stats" }`), e.g. to hide a part',
      },
    },
    {
      description: 'Numbers over the posts of a source: counts, means, sums, grouped or by formula',
      required: ['aggregate'],
      bindable: [
        'label',
        'postType',
        'manifests',
        'links',
        'filters',
        'place',
        'kinds',
        'relays',
        'result',
      ],
    }
  ),
  output: object({ result: { type: 'object' } }),
  events: { result: 'str-aggregate-change' },
});

/**
 * "Add" beside a list on an entity page (#698): a post of another type linking the viewed page and
 * pages it links, format 2's section `add` with `also`. `<str-render>` dispatches it as
 * `str-compose-linked` with the page from `/host/event`; `<str-compose-linked>` opens that post
 * type's composer (`composeLinked` of this package)
 */
registerAction({
  id: 'composeLinked',
  label: 'Add',
  input: object(
    {
      manifest: { ...text, description: "The post type: its manifest's id or address" },
      links: {
        type: 'array',
        minItems: 1,
        description: 'The pages it links: the viewed page, or those a field of it links',
        items: object(
          {
            from: { ...text, description: '"page", or a field of the viewed post type' },
            to: { ...text, description: 'The new post’s field it fills; else an `a` tag' },
            checked: { type: 'boolean', description: 'Ticked to start with' },
          },
          ['from']
        ),
      },
      copy: {
        type: 'array',
        description: 'What the new post says after the viewed one, e.g. which version it is about',
        items: object(
          {
            from: {
              ...text,
              description: '"page.id" (the version viewed), or a field of its type',
            },
            to: { ...text, description: 'The new post’s field it fills' },
          },
          ['from', 'to']
        ),
      },
    },
    ['manifest', 'links']
  ),
});
