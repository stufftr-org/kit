/**
 * @stufftr/manifest - Type definitions for the manifest and event coordination system
 *
 * This module defines the types that power the stufftr headless UI engine.
 * It follows strict functional programming principles and immutable data structures.
 */

import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import type { UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import type { ManifestAction } from './actionTypes';
import type { Rule } from './rules';
import type { ManifestView } from './viewTypes';

export type {
  ActionOutput,
  ActionPlace,
  ActionTrigger,
  CustomPlace,
  EventContract,
  KnownPlace,
  ManifestAction,
} from './actionTypes';
export type { AggregateOp, Aggregation, ManifestView, PostSection } from './viewTypes';

/**
 * Defines where and how a field's data is stored in the Nostr event ecosystem.
 *
 * @property kind - The Nostr event kind (e.g., 1 for notes, 30078 for NIP-78 app data)
 * @property target - Where the data lives:
 *   - 'tag'     → Nostr event tags array (relay-filterable, e.g. 't', 'a', 'i', 'title')
 *   - 'content' → plain prose in the event content string
 *   - 'table'   → in the content, as a table: a group (`uiPlugin: "group"`) as a table of its own,
 *                 a row per item (`groupTable`), in any kind with plain text; any other field as a
 *                 row of a wiki page's infobox (kind 30818 only, written by `@stufftr/wiki`'s
 *                 `manifestToWikiEvent`, not by the coordinator)
 * @property tagName - Required when target is 'tag' (e.g., "t" for topic, "a" for reference)
 * @property path - JSON path for structured data in NIP-78 events (e.g., "venue.address.city")
 */
export type NostrTarget = {
  kind: number;
  target: 'content' | 'tag' | 'table';
  tagName?: string;
  path?: string;
  /**
   * Fixed elements written after the value in the tag, e.g. `['web']` for NIP-48's
   * `["proxy", <url>, "web"]`. Reading takes the value (the tag's second element) as usual
   */
  tagExtra?: string[];
};

export type FieldMapBehavior = 'first-active' | 'all-active';

export interface PublishFormat {
  id: string;
  label: string;
  description?: string;
  /** Event kinds to publish; `[]`: none of its own, only what plugins' publish hooks do */
  kinds: number[];
  default?: boolean;
  userSelectable?: boolean;
  /**
   * The `alt` text (NIP-31) of its events, a template like `titleTemplate` (`{fieldId}`); without
   * it the manifest's `alt`, else generated
   */
  alt?: string;
  /**
   * Chosen by itself when all files of `field` are photos or videos (`media`), for `portrait`
   * only portrait ones (taller than wide), e.g. a short video. The composer picks the format
   * that fits (a portrait one before others, else the first), until the user picks one; the
   * field's plugin tells what its files are (`describeMedia`)
   */
  select?: { field: string; media: 'image' | 'video'; portrait?: boolean };
}

/**
 * The type of one value. `object` is a plugin's structured value, checked by the plugin's
 * `validate`.
 */
export type BaseFieldType =
  | 'string'
  | 'number'
  | 'boolean'
  | 'enum'
  | 'geo'
  | 'ref'
  | 'date'
  | 'profile'
  | 'object';

/**
 * A field's type: one value (`string`), or a list of them (`string[]`, #651), whose length the
 * value schema limits (`maxItems`; `maxItems: 1` for a list plugin holding one). Each type
 * expands to a value schema (`valueSchema`).
 */
export type FieldType = BaseFieldType | `${BaseFieldType}[]`;

/** Every base type, in the order the format lists them */
export const BASE_FIELD_TYPES: readonly BaseFieldType[] = [
  'string',
  'number',
  'boolean',
  'enum',
  'geo',
  'ref',
  'date',
  'profile',
  'object',
];

/** A JSON Logic rule as a visibility: shown while it's true (`{ "==": [{ "var": "type" }, "gig"] }`) */
export type VisibilityRule = Readonly<Record<string, unknown>>;

/**
 * Controls whether a field is shown in the composer (edit) and/or the viewer.
 * Defaults to visible everywhere when omitted. A rule (#558) reads the values by field id and
 * `constants`; in a group's field its row's values first (`@stufftr/manifest/visibility`).
 */
export interface FieldVisibility {
  /**
   * Show in composer? 'visible' (default), 'hidden', 'readonly' (shown but not editable), or a
   * rule: while it's false the field is hidden and has no value (not published, not required)
   */
  edit?: 'visible' | 'hidden' | 'readonly' | VisibilityRule;
  /** Show in viewer? Defaults to 'visible'. */
  view?: 'visible' | 'hidden' | VisibilityRule;
}

/**
 * A field's human text. The plugin's options are its `input` (`FieldInput`).
 */
export interface FieldMetadata {
  /** Label shown in composers and views (default: the field id) */
  label?: string;
  /** Example input shown in an empty input */
  placeholder?: string;
  /**
   * What the field means and where its value comes from, for people filling in
   * or reading it: help text in composers, a tooltip on labels in views
   */
  description?: string;
  /**
   * What shared into the app goes in this field (a share from another app, a post preset):
   * `text` (the shared text) or `url` (the shared link). Without it, text goes to `content`
   */
  share?: 'text' | 'url';
}

/**
 * A field's input (#651): what its plugin's elements receive. `value` is the one input that comes
 * from the user, with its contract as JSON Schema (`value.schema`); every other key is static input
 * to the plugin (`showNumber` of a stars field), checked against the plugin's `input` contract.
 * Limits the schema holds (a rating's `maximum`) are read from it, not repeated here.
 */
export interface FieldInput {
  /** The value's contract; the short form `type` (and `options`) expand into it */
  value?: { schema?: JsonSchema };
  /** Allowed values of an `enum` field (the select's options); the schema's `enum` comes from them */
  options?: FieldOption[];
  /**
   * The fields of a group (`uiPlugin: "group"`, #558), each like a manifest's field. Their `mapTo`
   * may be left out: the group's says where the values are; a tag target there adds a tag per row
   */
  fields?: GroupedField[];
  [key: string]: unknown;
}

/** A field in a group (`FieldInput.fields`) */
export type GroupedField = Omit<PostField, 'mapTo' | 'attachTo'> & { mapTo?: NostrTarget[] };

/** A rule (#557 item 16): a JSON Logic check over the values by field id and `constants` */
export interface ManifestRule {
  /** Unique within the manifest */
  id: string;
  /** JSON Logic (`@stufftr/manifest/rules`); publishing waits while it's false */
  check: Rule;
  /** The field it belongs to: set by the loader for a field's own `rules`, shown at that field */
  field?: string;
  metadata?: { message?: string };
}

/**
 * One allowed value of an `enum` field, with display text. A plain string is
 * an option whose value and label are the same. Further string keys are data
 * that isn't published, e.g. a code in an external list (`code: "21A"`);
 * wiki link templates read them as `{fieldId.key}`.
 */
export interface EnumOption {
  /** Published value, e.g. `american-ipa` */
  value: string;
  /** Shown in selects and views (default: the value) */
  label?: string;
  /** What the option means: shown as a tooltip */
  description?: string;
  /** Heading the option is listed under, e.g. a style category */
  group?: string;
  [key: string]: string | undefined;
}

export type FieldOption = string | EnumOption;

/**
 * One field of a manifest
 *
 * - `id`: unique within the manifest; values, rules and `mapTo` refer to it
 * - `type`: the short form of the value's contract (`input.value.schema`); a JSON Schema type or
 *   one of ours (`geo`, `ref`, `date`, `profile`), filled in by the loader from the schema
 * - `uiPlugin`: the field plugin showing it ("stars", "media"); it must take the `type`
 * - `input`: what the plugin's elements receive (the value's schema, options)
 * - `mapTo`: where the value lives in the events, the short form of the publish action's mapping
 * - `metadata`: human text (label, description, placeholder)
 */
export interface PostField {
  id: string;
  type: FieldType;
  uiPlugin: string;
  input?: FieldInput;
  mapTo: NostrTarget[];
  /** How to apply multiple mappings when more than one active kind matches. Defaults to 'first-active'. */
  mapBehavior?: FieldMapBehavior;
  required?: boolean;
  metadata?: FieldMetadata;
  /** The field's invariants beyond its schema (conditions on other fields, constants) */
  rules?: ManifestRule[];
  /** Controls field visibility in the composer and viewer. */
  visibility?: FieldVisibility;
  /**
   * The text field this field attaches to (#557): data on the field, read by its plugin's
   * extraction (`input` field actions, #598); nothing is expanded when the manifest loads. The
   * field shows no input of its own; its plugin's field actions read the text (hashtags, links,
   * mentions), offer completion, paste, drop and toolbar buttons there, and its value is mapped
   * as usual. `null` in a child manifest clears the attachment it `extends`.
   */
  attachTo?: string | null;
}

/**
 * The manifest defines how complex content is split across Nostr events.
 *
 * This is the "blueprint" that tells the EventCoordinator:
 * - Which Nostr event kinds to produce
 * - How to map form fields to event content/tags
 * - Which UI plugins to use for each field
 *
 * @property id - Unique manifest identifier (e.g., "restaurant-review-v1")
 * @property version - Semantic version for backward compatibility
 * @property fields - The field definitions that make up the post structure
 * @property metadata - Optional manifest-level metadata (author, description, etc.)
 */
/** The manifest format's version this code reads (#651) */
export const MANIFEST_FORMAT = 2;

export interface NostrPostManifest {
  /** The manifest format's version: `2` (a published manifest without it isn't read) */
  format?: typeof MANIFEST_FORMAT;
  id: string;
  version: string;
  publishFormats?: PublishFormat[];
  fields: PostField[];
  /**
   * Parent manifest(s) to inherit from.
   *
   * A single string inherits from one parent. An array inherits from multiple
   * parents — they are merged left-to-right (rightmost wins on conflict), then
   * the child is applied on top.
   *
   * Each entry is either a full NIP-78 a-tag (`"30078:<pubkey>:stufftr:<id>"`)
   * or a bare manifest ID (author-agnostic d-tag lookup).
   */
  extends?: string | string[];
  /**
   * Whether to embed an `a` tag referencing this manifest in published events.
   * When true (default), viewers can auto-fetch the manifest to render posts correctly.
   * Set to false for manifests that only provide a predefined editing experience
   * (e.g., preset tags/hashtags) without requiring a custom view.
   */
  linkManifest?: boolean;
  /**
   * Lists people save events made with this manifest to (e.g. a venue type's "Want to go",
   * a movie review's "Watchlist"), offered first by the list plugin
   */
  lists?: ManifestList[];
  /**
   * The type part of the lists' d-tags (`stufftr:<listType>:<id>`); default the
   * manifest's id. Set it so later versions and manifests extending this one share the
   * user's lists (e.g. `venue` for `venue-entity-v1`).
   */
  listType?: string;
  /** How views show its events */
  view?: ManifestView;
  /** Checks across fields (JSON Logic); fields' own `rules` are collected here when it loads */
  rules?: ManifestRule[];
  /** Named values rules and formulas read (`{ "var": "constants.maxScore" }`) */
  constants?: Record<string, unknown>;
  /** The default `alt` template (NIP-31) of every kind it publishes; see `PublishFormat.alt` */
  alt?: string;
  /**
   * Behaviour next to the data (#598): registered actions it runs or offers, e.g. creating the
   * venue's page after publishing. Fields' `attachTo` are added here when it loads
   */
  actions?: ManifestAction[];
  metadata?: {
    name?: string;
    description?: string;
    author?: string;
    tags?: string[];
  };
}

/** A list for a manifest's events (`lists`) */
export interface ManifestList {
  /** Short, e.g. `visited`: the user's list is `stufftr:<listType>:<id>` */
  id: string;
  /** The list's title when it's created */
  label: string;
  /** A fixed d-tag instead, to share one list across manifests (e.g. `stufftr:favourites`) */
  dTag?: string;
}

/**
 * Form data submitted by the user, keyed by field ID.
 * Values can be any JSON-serializable type.
 */
export type FormData = Record<string, unknown>;

/**
 * A bundle of related Nostr events produced from a single manifest + form data.
 * Events may reference each other via tags (e.g., 'e' tags for replies).
 *
 * @property events - Array of unsigned events ready for signing
 * @property manifest - The manifest used to produce these events
 * @property metadata - Additional context about the bundle
 */
export interface EventBundle {
  events: UnsignedNostrEvent[];
  manifest: NostrPostManifest;
  metadata?: {
    createdAt: number;
    sourceForm: FormData;
    addressableDTag?: string;
  };
}

/**
 * Validation error with field-level details.
 */
export interface ValidationError {
  field: string;
  message: string;
  code: string;
}

/**
 * Default Kind 1 (note) manifest for simple text posts.
 * Use this when you just need a basic text composer without custom fields.
 */
export const DEFAULT_KIND1_MANIFEST: NostrPostManifest = {
  id: 'kind1-note',
  version: '1.0.0',
  publishFormats: [
    {
      id: 'kind1',
      label: 'Kind 1',
      kinds: [1],
      default: true,
      userSelectable: true,
    },
  ],
  fields: [
    {
      id: 'content',
      type: 'string',
      uiPlugin: 'textarea',
      mapTo: [{ kind: 1, target: 'content' }],
      required: true,
    },
  ],
};

/**
 * Standard kind 1 post manifest with the common out-of-box field set.
 * This is suitable for regular notes and comments when you want text,
 * media attachments, and hashtags backed by the composer system.
 */
export const STANDARD_KIND1_POST_MANIFEST: NostrPostManifest = {
  id: 'kind1-standard-post',
  version: '1.0.0',
  publishFormats: [
    {
      id: 'kind1',
      label: 'Kind 1',
      kinds: [1],
      default: true,
      userSelectable: true,
    },
  ],
  // Only presets the editor for plain notes: no manifest tags on them
  linkManifest: false,
  fields: [
    {
      id: 'content',
      type: 'string',
      uiPlugin: 'textarea',
      mapTo: [{ kind: 1, target: 'content' }],
      required: true,
      metadata: {
        label: 'Post',
        placeholder: 'Write something...',
      },
    },
    {
      id: 'media',
      type: 'string[]',
      uiPlugin: 'media',
      input: {
        value: { schema: { maxItems: 4 } },
        accept: ['image/*', 'video/*'],
        expandable: true,
      },
      // Attaches to the content field: adds a media toolbar icon + handles paste/drop there.
      // Still maps uploaded image/video URLs to r tags on the event.
      attachTo: 'content',
      mapTo: [{ kind: 1, target: 'tag', tagName: 'r' }],
      metadata: { label: 'Media' },
    },
    {
      id: 'refs',
      type: 'string[]',
      uiPlugin: 'reference',
      input: { expandable: true },
      // Attaches to content field for enrichment and optional manual URL entry.
      // Extracts all http(s) URLs + nostr identifiers and emits r/p/q/a tags.
      attachTo: 'content',
      mapTo: [{ kind: 1, target: 'tag', tagName: 'r' }],
      visibility: { view: 'hidden' },
      metadata: { label: 'Links' },
    },
    {
      id: 'mentions',
      type: 'profile[]',
      uiPlugin: 'profile',
      // Attaches to content field: typing @name suggests profiles and inserts nostr:npub…
      // (NIP-27); the people mentioned get p tags. The text shows them, so the view doesn't.
      attachTo: 'content',
      mapTo: [{ kind: 1, target: 'tag', tagName: 'p' }],
      visibility: { view: 'hidden' },
      metadata: { label: 'Mentions' },
    },
    {
      id: 'tags',
      type: 'string[]',
      uiPlugin: 'hashtag',
      input: { expandable: true },
      // Attaches to content field: toolbar shows # icon, extracts #hashtags on submit.
      attachTo: 'content',
      mapTo: [{ kind: 1, target: 'tag', tagName: 't' }],
      metadata: { label: 'Tags' },
    },
  ],
  metadata: {
    name: 'Standard Kind 1 Post',
    description:
      'Standard kind 1 post/comment with text, media attachments, @mentions and hashtags.',
    tags: ['kind1', 'standard', 'comment', 'reply'],
  },
};
