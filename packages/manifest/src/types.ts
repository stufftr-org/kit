/**
 * @stufftr/manifest - Type definitions for the manifest and event coordination system
 *
 * This module defines the types that power the stufftr headless UI engine.
 * It follows strict functional programming principles and immutable data structures.
 */

import type { Result } from '@stufftr/core/helpers/result';
import type { UnsignedNostrEvent } from '@stufftr/core/nostr/event';

/**
 * Defines where and how a field's data is stored in the Nostr event ecosystem.
 *
 * @property kind - The Nostr event kind (e.g., 1 for notes, 30078 for NIP-78 app data)
 * @property target - Where the data lives:
 *   - 'tag'     → Nostr event tags array (relay-filterable, e.g. 't', 'a', 'i', 'title')
 *   - 'content' → plain prose in the event content string
 *   - 'table'   → a row in a structured Djot table inside content (wiki kind:30818 only;
 *                 **not handled by the core coordinator** — use `@stufftr/wiki`'s
 *                 `manifestToWikiEvent` for this target)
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
   * Chosen by itself when all files of `field` are photos or videos (`media`), for `portrait`
   * only portrait ones (taller than wide), e.g. a short video. The composer picks the format
   * that fits (a portrait one before others, else the first), until the user picks one; the
   * field's plugin tells what its files are (`describeMedia`)
   */
  select?: { field: string; media: 'image' | 'video'; portrait?: boolean };
}

/**
 * Supported field types for the manifest system.
 * Each type corresponds to a validation schema and UI plugin interface.
 */
export type FieldType =
  | 'string'
  | 'number'
  | 'boolean'
  | 'enum'
  | 'geo'
  | 'ref'
  | 'date'
  | 'profile'
  /** A plugin's structured value: an object or a list of them, checked by the plugin's `validate` */
  | 'object';

/**
 * Defines a single field in a post manifest.
 *
 * @property id - Unique identifier for the field within the manifest
 * @property type - The data type for validation and UI rendering
 * @property uiPlugin - ID of the UI plugin to use (e.g., "stars", "media", "markdown")
 * @property mapTo - Single source of truth: where this field's data lives in Nostr
 * @property required - Whether this field must be present (defaults to false)
 * @property options - For enum types, the allowed values
 * @property metadata - Additional plugin-specific configuration
 */
/**
 * Controls whether a field is shown in the composer (edit) and/or the viewer.
 * Defaults to visible everywhere when omitted.
 */
export interface FieldVisibility {
  /** Show in composer? 'visible' (default), 'hidden', or 'readonly' (shown but not editable). */
  edit?: 'visible' | 'hidden' | 'readonly';
  /** Show in viewer? Defaults to 'visible'. */
  view?: 'visible' | 'hidden';
}

/**
 * A field's descriptive metadata. Plugins add their own keys (e.g. the venue
 * field's `wikiEntity`, the picker's `entityManifest`); see MANIFEST.md.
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
  [key: string]: unknown;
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

export interface PostField {
  id: string;
  type: FieldType;
  uiPlugin: string;
  mapTo: NostrTarget | NostrTarget[];
  /** How to apply multiple mappings when more than one active kind matches. Defaults to 'first-active'. */
  mapBehavior?: FieldMapBehavior;
  required?: boolean;
  /** Allowed values of an `enum` field */
  options?: FieldOption[];
  metadata?: FieldMetadata;
  /** Default value to prefill in the composer. For hashtags: string[], for geo: geohash, etc. */
  defaultValue?: unknown;
  /** Controls field visibility in the composer and viewer. */
  visibility?: FieldVisibility;
  /**
   * Manifest field ID that this field attaches to.
   *
   * This is a field-to-field relationship inside the manifest, not a Nostr
   * storage target. The attached field may map to event content, a tag, or a
   * structured JSON path.
   *
   * When set the field does not render its own standalone UI element.
   * Instead it:
   *  - Calls enrichFormData using the attached field's value as input.
   *  - Registers action icons in the target field's toolbar (via getFieldActions).
   *  - Still runs extraTags / mapTo for final event tag emission.
   */
  attachTo?: string;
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
export interface NostrPostManifest {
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
  /**
   * Field ids in the order views show them (e.g. the rating above the text); fields not
   * listed follow in manifest order. Without it, views follow the manifest's field order.
   */
  viewOrder?: string[];
  /**
   * How views lay out the fields: `list` (default: each field a row with its label) or `cards`
   * (text fields such as Markdown first, without labels; the other plugin fields as one grid of
   * cards, e.g. a support page's ways to pay)
   */
  viewLayout?: 'list' | 'cards';
  /**
   * What the page of an event made with this manifest lists besides the event itself (a wiki
   * page, a calendar event's page): posts referencing it, filtered and shown each its way, e.g.
   * a venue's reviews, photos and upcoming events, an artist's gigs (`<str-post-sections>`)
   */
  sections?: PostSection[];
  metadata?: {
    name?: string;
    description?: string;
    author?: string;
    tags?: string[];
  };
}

/**
 * One section of a page (`sections`): which posts referencing the event it lists, how it shows
 * them, and an optional "Add". Merged by `id` (else `label`) when a manifest `extends` another.
 */
export interface PostSection {
  /** Stable key for `extends` (e.g. to translate the label) */
  id?: string;
  /** Heading, e.g. "Reviews" */
  label: string;
  /**
   * How it shows: `list` (default: short texts, wiki pages opening on demand), `gallery`
   * (photos and videos, `@stufftr/plugin-media`), `agenda` (calendar events,
   * `@stufftr/calendar`), or another view a package registers (`registerSectionView`)
   */
  view?: string;
  /**
   * Only these kinds; default any kind but reactions, deletions and other wiki pages (a beer's
   * label isn't a photo of its brewery)
   */
  kinds?: number[];
  /** Only posts made with these manifests (their ids, the `l` label), e.g. `venue-review-v1` */
  manifests?: string[];
  /** Only posts with these tag values, e.g. `{ t: ['punk'] }` */
  tags?: Record<string, string[]>;
  /** Also posts with one of the event's `i` links, e.g. gigs naming an artist's profiles */
  links?: boolean;
  /** The event itself counts too, e.g. a page's own photo in its gallery */
  self?: boolean;
  /** Addressable items of one type, by the end of their d-tag (e.g. wiki pages `-beer`) */
  dTagSuffix?: string;
  /** Wiki pages whose role row (this field id) links the page, e.g. beers brewed at a brewery */
  role?: string;
  /** Shown at first (default 20; galleries 12); "Show more" shows more */
  limit?: number;
  /** A count, and the average of a numeric tag: `{ tag: 'rating', max: 5 }` */
  stats?: { tag: string; max?: number };
  /**
   * "Add": the composer of this manifest (its id, a published manifest's `30078:` address, or
   * the manifest), with `field` linking the event where the page knows how (wiki pages).
   * `also`: fields of the page's or event's own manifest whose linked pages "Add" offers to
   * link too (`a` tags), ticked with `checked`, e.g. a gig's venue and performers, so one
   * photo shows in the gig's, the venue's and an artist's gallery
   */
  add?: {
    manifest: string | NostrPostManifest;
    field?: string;
    also?: { field: string; checked?: boolean }[];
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
 * Plugin interface for UI components.
 * Each plugin is a pure function that takes configuration and returns render metadata.
 *
 * @property id - Unique plugin identifier (e.g., "stars", "media")
 * @property type - The field type(s) this plugin supports
 * @property validate - Optional validation function for this plugin's data
 */
export interface NostrUIPlugin {
  id: string;
  type: FieldType | FieldType[];
  validate?: (value: unknown, field: PostField) => Result<void, ValidationError>;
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
      mapTo: { kind: 1, target: 'content' },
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
      mapTo: { kind: 1, target: 'content' },
      required: true,
      metadata: {
        label: 'Post',
        placeholder: 'Write something...',
      },
    },
    {
      id: 'media',
      type: 'string',
      uiPlugin: 'media',
      // Attaches to the content field: adds a media toolbar icon + handles paste/drop there.
      // Still maps uploaded image/video URLs to r tags on the event.
      attachTo: 'content',
      mapTo: { kind: 1, target: 'tag', tagName: 'r' },
      metadata: {
        label: 'Media',
        accept: ['image/*', 'video/*'],
        maxFiles: 4,
        expandable: true,
      },
    },
    {
      id: 'refs',
      type: 'string',
      uiPlugin: 'reference',
      // Attaches to content field for enrichment and optional manual URL entry.
      // Extracts all http(s) URLs + nostr identifiers and emits r/p/q/a tags.
      attachTo: 'content',
      mapTo: { kind: 1, target: 'tag', tagName: 'r' },
      visibility: { view: 'hidden' },
      metadata: {
        label: 'Links',
        expandable: true,
      },
    },
    {
      id: 'mentions',
      type: 'profile',
      uiPlugin: 'profile',
      // Attaches to content field: typing @name suggests profiles and inserts nostr:npub…
      // (NIP-27); the people mentioned get p tags. The text shows them, so the view doesn't.
      attachTo: 'content',
      mapTo: { kind: 1, target: 'tag', tagName: 'p' },
      visibility: { view: 'hidden' },
      metadata: { label: 'Mentions' },
    },
    {
      id: 'tags',
      type: 'string',
      uiPlugin: 'hashtag',
      // Attaches to content field: toolbar shows # icon, extracts #hashtags on submit.
      attachTo: 'content',
      mapTo: { kind: 1, target: 'tag', tagName: 't' },
      metadata: {
        label: 'Tags',
        expandable: true,
      },
    },
  ],
  metadata: {
    name: 'Standard Kind 1 Post',
    description:
      'Standard kind 1 post/comment with text, media attachments, @mentions and hashtags.',
    tags: ['kind1', 'standard', 'comment', 'reply'],
  },
};
