/**
 * @stufftr/plugins - Type definitions
 *
 * Types of field plugins. Each plugin package registers its fields (`registerField`).
 */

import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';

import type { NamedRef } from '@stufftr/manifest/refValues';
import type { FieldInput, FieldType, PostField } from '@stufftr/manifest/types';

// The manifest's own types, for plugins (one definition, in @stufftr/manifest)
export type {
  EnumOption,
  FieldInput,
  FieldMapBehavior,
  FieldMetadata,
  FieldOption,
  FieldType,
  FieldVisibility,
  NostrTarget,
  PostField,
} from '@stufftr/manifest/types';
/** JSON Schema, for contracts (`input`) */
export type { JsonSchema };

/** A completion offered while typing (a `completion` field action) */
export interface TextCompletion {
  /** What the list shows, e.g. a name */
  label: string;
  /** Shown after the label, e.g. a NIP-05 address */
  detail?: string;
  /** An image URL shown before the label, e.g. an avatar */
  image?: string;
  /** The text that replaces the trigger and the typed query, e.g. `nostr:npub1…` */
  insert: string;
  /**
   * What the editor shows in place of `insert`, e.g. `@Alice` for `nostr:npub1…`; the field's
   * value keeps `insert`. Without it the editor shows `insert`.
   */
  showAs?: string;
}

/** Context passed to FieldAction.onClick handlers. */
export interface FieldActionContext {
  /** The attached plugin's own field definition. */
  field: PostField;
  /** The field this plugin is attached to (e.g. the content textarea). */
  targetField: PostField;
  /** Composer form data when the action was clicked. */
  formData: Record<string, unknown>;
  /** The form data as it is now: actions that finish later (an upload) read it then */
  getFormData?: () => Record<string, unknown>;
  /** Callback to update any field value. */
  onUpdateField: (fieldId: string, value: unknown) => void;
  /** The post offers "On Wi-Fi only" (upload later): files may wait if the user chose it */
  uploadLater?: boolean;
  /** The post can go to a private space: files may wait to be encrypted if the user chose it */
  encryptFiles?: boolean;
}

/** A choice in a FieldAction's panel, e.g. the media plugin's photo quality */
export interface FieldActionSetting {
  /** Heading of the choice */
  label: string;
  /** Each option with what it means (`description`, shown under its label) */
  options: Array<{ value: string; label: string; description?: string }>;
  /** The selected value */
  value: string;
  onChange: (value: string) => void;
  /** Shown under the options, about all of them */
  hint?: string;
}

/**
 * A toolbar action contributed by a plugin that is attached to another field.
 * Rendered as an icon button in the target field's toolbar row.
 */
export interface FieldAction {
  id: string;
  /** The button's icon: a name of `@stufftr/ui`'s icons (`image`), or an emoji or short text. */
  icon: string;
  /** Accessible label and tooltip text. */
  label: string;
  onClick: (ctx: FieldActionContext) => void | Promise<void>;
  /**
   * A choice for the action. With one, the button opens a panel: a button running `onClick`
   * (`runLabel`), a drop zone with `onDropFiles`, and the choice with its options' descriptions.
   */
  setting?: FieldActionSetting;
  /** The panel's button that runs `onClick` (default: `label`) */
  runLabel?: string;
  /** Files dropped on the panel's drop zone (none without it) */
  onDropFiles?: (files: File[], ctx: FieldActionContext) => void | Promise<void>;
  /** The drop zone's text */
  dropLabel?: string;
  /**
   * Its files may wait for Wi-Fi (`ctx.uploadLater`): where the post offers it, the panel shows
   * the "On Wi-Fi only" switch above the choice, one setting with the post's ▾ menu
   * (`prefersUploadLater` of `@stufftr/local/browser`)
   */
  uploadLater?: { label: string; hint?: string };
  /** The same for encrypting files of a post for a private space (`prefersEncryptedFiles`, #790) */
  encryptFiles?: { label: string; hint?: string };
}

/** What a `paste` or `drop` field action gets */
export interface TextareaEventContext {
  /** Composer form data when the event happened */
  formData: Record<string, unknown>;
  /** The form data as it is now: handlers that finish later (an upload) read it then */
  getFormData?: () => Record<string, unknown>;
  onUpdateField: (fieldId: string, value: unknown) => void;
  /** The plugin's own field, attached to the text field (its settings) */
  attachedField?: PostField;
  /** The post offers "On Wi-Fi only" (upload later): files may wait if the user chose it */
  uploadLater?: boolean;
  /** The post can go to a private space: files may wait to be encrypted if the user chose it */
  encryptFiles?: boolean;
}

export interface ValidationError {
  field: string;
  message: string;
  code: string;
}

export type Result<T, E = Error> = { success: true; data: T } | { success: false; error: E };

/** An event published (the post's, or an action's own) */
export interface PublishedEvent {
  id: string;
  kind: number;
  pubkey: string;
  created_at: number;
  tags: string[][];
  content: string;
}

/** Something the user may do after a field's value was read from JSON (its `resolve` field action) */
export interface FormJsonSuggestion {
  /** What it is about, e.g. a name */
  label: string;
  /** `create` a page from `prefill`, or `update` the page at `address` with `prefill`'s values */
  action: 'create' | 'update';
  /** The page to update (`kind:pubkey:d-tag`) */
  address?: string;
  /** Form data for the page's composer, e.g. the name and links */
  prefill: Record<string, unknown>;
}

/**
 * A field plugin (`registerField`, `@stufftr/plugins/fields`): a field type, named by a field's
 * `uiPlugin`. Data (accepted types, validation, tags, reading values from tags and JSON) and UI
 * (`inputTagName`, `viewTagName`, set by its `/web` entry).
 *
 * To swap a field's UI (e.g. Google Maps instead of OSM for geo), register another field with
 * the same id: a later registration wins.
 *
 * Its behaviour (reading hashtags from a text, lookups, completion, paste and drop, toolbar
 * buttons, publish steps) are field actions (`registerAction` with `field`, #598).
 */
/**
 * A static input setting of a field plugin that sends data elsewhere or lowers privacy (#598). The
 * user ticks it (next to Publish, and at the field before first use when it sends data then);
 * unticked, the field works with `withheld`'s input.
 */
export interface ConsentSetting {
  /** Stable id, for messages and remembered choices (`upload-servers`) */
  id: string;
  /** Whether the field's input uses it (`blossomServers` set, `keepMetadata: true`, …) */
  uses: (input: FieldInput) => boolean;
  /** It sends data before Publish (on picking a file, on typing): asked at the field first */
  beforePublish: boolean;
  /**
   * The input while the user hasn't agreed: without the setting (uploads go to the user's own
   * servers, search uses the user's and the app's relays, the location is stripped);
   * `undefined` when nothing else works, and the field is disabled
   */
  withheld: (input: FieldInput) => FieldInput | undefined;
  /** What the user agrees to (the values a remembered choice is tied to) */
  values: (input: FieldInput) => unknown;
  /** English defaults: what happens and the risk; what unticked means; why the field is off */
  messages: { label: string; withheld: string; disabled?: string };
}

/** What a field's `check` found (#560): texts */
export interface FieldCheckResult {
  errors: readonly string[];
  warnings: readonly string[];
}

/** Something outside Nostr by its id: an `i` tag's value (NIP-73) and the page about it */
export interface ExternalId {
  id: string;
  url?: string;
  /** Its other ids: the same place on another map */
  others?: string[];
}

/** What a field knows about the ids its values have (`FieldPlugin.ids`) */
export interface FieldIds {
  /** The ids it knows, by what comes before the first `:` (`osm`); a stub names them too */
  schemes: readonly string[];
  /** The id a value is kept by, with its others; none when it has no id of its own */
  of?: (value: unknown) => ExternalId | undefined;
  /** What the ids are called, and a page to open for each; unknown ones are left out */
  describe?: (
    ids: readonly ExternalId[]
  ) => Promise<ReadonlyMap<string, { title?: string; url?: string }>>;
}

export interface FieldPlugin {
  id: string;
  type: FieldType | FieldType[];

  /**
   * Its contract (#559, #557 item 31): the JSON Schema of its input, an object whose `value`
   * is the values it accepts and whose other properties are its static input (options such as
   * a star field's `showNumber`)
   */
  input?: JsonSchema;

  /**
   * Its contract's version (default `"0.1"`, a string like `"0.2"`), raised by a breaking change to `input` (ADR-0024; as a
   * component's `version`: older props migrate with `registerPropsMigration`)
   */
  version?: string;

  /** A stub's loader: imports the module that registers the full field (its `/web` entry) */
  load?: () => Promise<unknown>;

  /** Its view is shown without the field's label, e.g. a page's article text (#698) */
  viewWithoutLabel?: boolean;

  /**
   * Its static input settings that send data elsewhere or lower privacy (a manifest's upload
   * servers, search relays, keeping a photo's location): the user agrees to each before it is
   * used (`@stufftr/plugins/consent`, #598)
   */
  consent?: readonly ConsentSetting[];

  /**
   * The field's one check (Q40 on #560), answered directly or with a Promise: `errors` block
   * publishing like a field error, `warnings` show under the field and Publish asks first. The
   * field frame runs it on each change (the latest wins); publishing uses what it answers directly
   * (`checkNow` of `@stufftr/plugins/checks`), with the field's `mapTo` narrowed to the selected
   * format's kinds. `values` are the post's values. `checked` writes one from a `Result` check.
   */
  check?: (
    value: unknown,
    field: PostField,
    context: { values: Readonly<Record<string, unknown>> }
  ) => FieldCheckResult | Promise<FieldCheckResult>;

  /** Format value for display as plain text, e.g. in a list's preview of the post */
  formatValue?: (value: unknown, field?: PostField) => string;

  /** Serialize complex value to string for Nostr tag storage */
  serializeValue?: (value: unknown, field?: PostField) => string;

  /** Deserialize string from Nostr tag back to typed value */
  deserializeValue?: (raw: string, field: PostField) => unknown;

  /**
   * One value as text for an update comment, when `serializeValue` isn't all of it: names and
   * links people can read (ADR-0030; `textOfItem` of `@stufftr/manifest/itemText`)
   */
  updateText?: (value: unknown, field: PostField) => string;

  /** Its value from that text; undefined when it is none. `current`: the value it replaces */
  readUpdateText?: (text: string, field: PostField, current?: unknown) => unknown;

  /**
   * A value in a role of a post (a field mapped to an `a` tag and the text, MANIFEST.md) that has no
   * wiki page, e.g. a venue where a beer was tasted
   */
  inRole?: {
    /** How the post's text names it: its name and web links, the links also with a page; undefined for no line */
    name: (value: unknown, field: PostField) => NamedRef | undefined;
    /**
     * The field's items from those its lines gave (`{ displayName, externalIds }`, or pages; the
     * line's links are `externalIds`) and the event's tags
     */
    read: (items: unknown[], tags: string[][]) => unknown[];
  };

  /** Its values' ids outside Nostr, for what keeps only the id, e.g. a list's item (ADR-0031) */
  ids?: FieldIds;

  /**
   * Imperative DOM render for input — used when plugins are loaded directly
   * (not as web components). Receives a context with the current value,
   * field definition, and an onChange callback.
   */
  renderInput?: (ctx: {
    value: unknown;
    field: PostField;
    onChange: (value: unknown) => void;
  }) => HTMLElement;

  /**
   * Imperative DOM render for view — used when plugins are loaded directly
   * (not as web components).
   */
  renderView?: (value: unknown, field?: PostField) => HTMLElement;

  /**
   * Custom element tag name for the input component.
   * Set automatically when the plugin's /web entrypoint is imported.
   * The element must accept .value and .field properties
   * and dispatch 'str-value-changed' CustomEvent with { detail: { value } }.
   * The composer also sets .manifest, .pubkey, .activeKinds (the kinds the
   * selected publish format writes) and .error (its error for the field, shown
   * under it), for inputs that need them.
   */
  inputTagName?: string;

  /**
   * Custom element tag name for the view component.
   * Set automatically when the plugin's /web entrypoint is imported.
   * The element must accept .value and .field properties.
   */
  viewTagName?: string;

  /**
   * Emit additional tags beyond the primary mapTo tag.
   * Called by the coordinator during event creation.
   * For example, a venue plugin maps to "g" (geohash) as the primary tag
   * but also emits NIP-73 "i" tags and a "location" tag.
   *
   * @returns Array of extra [tagName, ...values] tags to add
   */
  extraTags?: (value: unknown, field: PostField) => [string, ...string[]][];

  /**
   * The tags of a value that the field's actions add when publishing, not `extraTags` (a venue's
   * wiki page, `create-venue-page`): an update comment that changes the value changes them with it.
   */
  linkTags?: (value: unknown, field: PostField) => [string, ...string[]][];

  /**
   * Resolve a rich view value from all event tags.
   * Called by view components when rendering; allows plugins to reconstruct
   * a structured object from multiple related tags (e.g. geohash + venue ID + address).
   * When defined, takes priority over the default single-tag-value resolution.
   *
   * @param tags - All tags from the event
   * @param field - The field definition from the manifest
   * @returns The resolved value to pass to the view component's .value property
   */
  resolveFromTags?: (tags: string[][], field: PostField) => unknown;

  /**
   * The JSON Schema of this field's value, for filling a post in from JSON (e.g. an AI's
   * structured output; `formJsonSchema` in `@stufftr/plugins/formJson`). `null` leaves the
   * field out, `undefined` describes it by its type (`string`, `enum`, …). Without this hook the field is left out, as its value's shape is unknown.
   * Strict like structured outputs: objects list every property in `required` (optional ones
   * accept `null`) and set `additionalProperties: false`.
   */
  jsonSchema?: (field: PostField) => Record<string, unknown> | null | undefined;

  /**
   * Short texts a value gives that tell an entity apart from another with the same name, e.g.
   * a profile link's handle. A new wiki entity whose slug is taken tries them first as its
   * qualifier ("Doomsday (doomsdayband musician)"); fields without the hook offer their value.
   */
  qualifiers?: (value: unknown, field: PostField) => string[];

  /**
   * What a value's files are: a photo or a video each, and whether it's portrait (taller than
   * wide, when known). A publish format with `select` is chosen by them (e.g. a short video)
   */
  describeMedia?: (
    value: unknown,
    field: PostField
  ) => { media: 'image' | 'video'; portrait?: boolean }[];
}
