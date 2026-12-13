# Plugins

A **plugin** is anything a package or an app registers with `@stufftr/plugins`, by id. There are
four sorts:

| Sort | What it is | Register | Find |
| --- | --- | --- | --- |
| **field** | A field type: its value, tags and JSON, its input and view (`uiPlugin` in a manifest) | `registerField` (`/fields`) | `getField(id)`, `loadField(id)`, `loadFieldsFor(manifest)` |
| **view** | How something shows: events of kinds, links, a page section's items, typed chat messages | `registerView` (`/views`) | `viewForKind`, `viewForLink`, `viewForSection`, `viewForMessage` |
| **action** | Behaviour, chosen by the user at a **place** or run by a **trigger** (ADR-0009) | `registerAction` (`/actions`) | `getAction(id)`, `actionsAt(place)`, `actionsFor(place, manifest)` |
| **component** | An element a dashboard places by registry id (ADR-0010) | `registerComponent` (`/components`) | `getComponent(id)`, `loadComponent(id)` |

A **package** is the npm package a plugin comes in (`@stufftr/plugin-stars`, `@stufftr/list`).
Packages add sorts of their own on the same registry (`registerPaymentMethod` of
`@stufftr/plugin-payment`, `registerOutboxJobs` of `@stufftr/local/browser`).

## Registering

Every sort is built on `createRegistry` (`@stufftr/core/helpers/registry`), so all behave alike:

- `register(item)` returns the function that removes it; removing a registration brings back the
  one it replaced.
- A later registration with the same id wins, so an app can replace a package's plugin (see
  [Overriding a built-in plugin](#overriding-a-built-in-plugin)). `{ first: true }` registers below
  the others, e.g. a default.
- An item may be **lazy**: a stub with `load` (`{ id, …, load: () => import('./web') }`). `load(id)`
  runs it once, and the full registration it makes then wins.
- `onChange(listener)` tells when items are registered or removed (`onFieldsChange` for fields).

`registerAll(list)` (`/registerAll`) takes plugins **as data**, `{ sort, id, … }`, and passes each
to its sort's function; a package that adds a sort makes it known with `addSort(sort, register)`.
Plugins of a sort not loaded are skipped.

```ts
import { registerAll } from "@stufftr/plugins/registerAll";

const stop = registerAll([
  { sort: "field", id: "color", type: "string", load: () => import("./color/web") },
  { sort: "view", id: "my-agenda", target: { section: "agenda" }, tagName: "my-agenda" },
  { sort: "action", id: "share", place: "event-menu", label: "Share", tagName: "my-share" },
]);
```

### Stubs: loading by id

A package registers small **stubs** from its `/stub` entry; the code behind them (its `/web` entry)
loads when something asks for the id. A field's stub:

```ts
// src/stub.ts
import { registerField } from "@stufftr/plugins/fields";

registerField({ id: "my-plugin", type: "string", load: () => import("./web") });
```

The composer, view and sections load the fields a manifest uses (`loadFieldsFor(manifest)`) before
they show it; a field without a stub (and not registered otherwise) stays as plain text. Who
registers which stubs:

- `@stufftr/web` those of the standard kind-1 manifest's fields (`media`, `reference`, `profile`,
  `hashtag`), so notes work without more;
- a domain package's `/web` those of its own manifests (`@stufftr/calendar/web`: `date`, `venue`;
  `@stufftr/article/web`: `date`, `markdown`; `@stufftr/wiki/web`: `markdown`);
- the CDN bundle every built-in field;
- an app the stubs of the other fields its manifests use (`import "@stufftr/plugin-stars/stub"`),
  and its own plugins' stubs.

### Contracts

Each plugin declares what it takes and gives as JSON Schema (#559): a field its `input`, an object
whose `value` is the values it accepts and whose other properties are its static input (options
such as a star field's `showNumber`); an action its `input`, `output` and `settings`; a component
its `input` (attributes) and `output`. The built-in fields declare theirs in their `src/input.ts`.

## Creating a field plugin

Each field plugin is a **separate npm package** with three entry points:

| Entry point | Purpose | Dependencies |
| --- | --- | --- |
| Main (`.`) | The field's logic: validate, serialise, tags, JSON. No DOM. | `@stufftr/plugins` |
| `/stub` | Registers the field as a stub, so it loads by id | `@stufftr/plugins` |
| `/web` | Lit elements for input and view; registers the whole field | `@stufftr/plugins`, `@stufftr/ui`, `lit` |

This split lets you:

- Use different UI implementations for the same data type (e.g. Leaflet vs Google Maps for `geo`)
- Run the logic server-side (validation, serialisation) without DOM dependencies
- Load the UI only when a manifest uses the field

### 1. Create the package

```
packages/plugin-{name}/
  package.json
  tsconfig.json        # type-checks src/, tests included
  tsconfig.build.json  # builds dist/, tests left out
  src/
    core.ts         # validation + serialisation (no DOM)
    input.ts        # the field's contract (JSON Schema)
    index.ts        # the main entry: named exports of core
    stub.ts         # registers the stub
    web.ts          # imports the elements + registers the field
    web/
      input.ts      # <str-{name}-input> Lit element
      view.ts       # <str-{name}-view> Lit element
```

### 2. Define core logic (`src/core.ts`)

```ts
import type {
  FieldPlugin,
  PostField,
  ValidationError,
} from "@stufftr/plugins/types";

// Export any config/value interfaces so web components can import them
export interface MyPluginConfig {
  maxLength?: number;
}

export const myPlugin: FieldPlugin = {
  id: "my-plugin", // Must match uiPlugin in manifests
  type: "string", // or 'number', 'geo', 'boolean', 'enum', 'ref', 'date', or an array
  // Its contract: the value and the options (a field's `input`) it reads
  input: {
    type: "object",
    properties: { value: { type: "string" }, minHeight: { type: "integer" } },
  },

  validate(value: unknown, field: PostField) {
    if (typeof value !== "string") {
      return {
        success: false,
        error: {
          field: field.id,
          message: "Must be a string",
          code: "INVALID_TYPE",
        },
      };
    }
    return { success: true, data: undefined };
  },

  // Plain text representation for non-plugin views
  formatValue(value: unknown) {
    return String(value);
  },

  // Convert typed value → string for Nostr tag storage
  serializeValue(value: unknown) {
    return String(value);
  },

  // Convert string from Nostr tag → typed value
  deserializeValue(raw: string, _field: PostField) {
    return raw;
  },
};
```

### 3. The main entry (`src/index.ts`)

Named exports, no `export *` (AGENTS.md):

```ts
export { type MyPluginConfig, myPlugin } from "./core";
```

### 4. Create the input web component (`src/web/input.ts`)

The input element **must**:

- Accept `.value` and `.field` properties
- Dispatch `str-value-changed` CustomEvent with `{ detail: { value } }`

```ts
import type { PostField } from "@stufftr/plugins/types";
import { StrElement, strStyles } from "@stufftr/ui/web";
import { css, html } from "lit";
import { customElement, property } from "lit/decorators.js";

@customElement("str-my-plugin-input")
export class StrMyPluginInput extends StrElement {
  // The shared look first (tokens, str-button, str-input, …), then the plugin's own layout
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: block;
      }
    `,
  ];

  @property({ type: String })
  value = "";

  @property({ type: Object })
  field: PostField | null = null;

  private handleInput(e: Event) {
    const val = (e.target as HTMLInputElement).value;
    this.dispatchEvent(
      new CustomEvent("str-value-changed", {
        detail: { value: val },
        bubbles: true,
        composed: true,
      }),
    );
  }

  render() {
    const label = (this.field?.metadata?.placeholder as string) || "";
    return html`<input
      class="str-input"
      part="input"
      .value=${this.value}
      placeholder=${label}
      @input=${this.handleInput}
    />`;
  }
}
```

### 5. Create the view web component (`src/web/view.ts`)

The view element **must** accept `.value` and `.field` properties.

```ts
import type { PostField } from "@stufftr/plugins/types";
import { StrElement, strStyles } from "@stufftr/ui/web";
import { css, html } from "lit";
import { customElement, property } from "lit/decorators.js";

@customElement("str-my-plugin-view")
export class StrMyPluginView extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: inline;
      }
    `,
  ];

  @property({ type: String })
  value = "";

  @property({ type: Object })
  field: PostField | null = null;

  render() {
    return html`<span>${this.value}</span>`;
  }
}
```

**Styling:** extend `StrElement` and put `strStyles` first, so the plugin looks like every other
component and follows the page's tokens, dark theme and `registerStyles` overrides. Use the
shared primitives (`str-button`, `str-input`, `str-chip`, `str-message`, …) and `--str-*` tokens for
colors, sizes and radii instead of your own; expose `part`s with the shared names. See
[packages/ui](packages/ui/README.md). The plugin's package depends on `@stufftr/ui`.

### 6. Register the field (`src/web.ts`, `src/stub.ts`)

```ts
// src/web.ts
import { registerField } from "@stufftr/plugins/fields";
import { myPlugin } from "./core";

// Side-effect: import web components to register custom elements
import "./web/input";
import "./web/view";

// The whole field, with its elements: replaces the stub
registerField({
  ...myPlugin,
  inputTagName: "str-my-plugin-input",
  viewTagName: "str-my-plugin-view",
});
```

```ts
// src/stub.ts
import { registerField } from "@stufftr/plugins/fields";

registerField({ id: "my-plugin", type: "string", load: () => import("./web") });
```

### 7. Package configuration

**`package.json`**:

```json
{
  "name": "@stufftr/plugin-my-plugin",
  "version": "0.1.0",
  "type": "module",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js"
    },
    "./stub": {
      "types": "./dist/stub.d.ts",
      "import": "./dist/stub.js"
    },
    "./web": {
      "types": "./dist/web.d.ts",
      "import": "./dist/web.js"
    }
  },
  "dependencies": {
    "@stufftr/plugins": "workspace:*",
    "lit": "^3.2.1"
  }
}
```

**`tsconfig.json`**:

```json
{
  "extends": "../../tsconfig.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src",
    "experimentalDecorators": true,
    "useDefineForClassFields": false,
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "paths": {
      "@stufftr/plugins/*": ["../plugins/dist/*.d.ts"]
    }
  },
  "include": ["src/**/*"]
}
```

**`tsconfig.build.json`** (the `build` script runs `tsc -p tsconfig.build.json`, `typecheck`
runs `tsc --noEmit`, so tests are type-checked but not published):

```json
{
  "extends": "./tsconfig.json",
  "exclude": ["node_modules", "dist", "src/**/*.test.ts"]
}
```

## Using a field plugin

Import its `/stub` entry **once** in your app: the field then loads when a manifest uses it. Import
`/web` instead to load it at start.

```ts
// In your app entry point
import "@stufftr/plugin-my-plugin/stub";
```

Then reference it in your manifest:

```json
{
  "fields": [
    {
      "id": "myField",
      "type": "string",
      "uiPlugin": "my-plugin",
      "mapTo": [{ "kind": 1, "target": "tag", "tagName": "my-tag" }]
    }
  ]
}
```

### Using `attachTo` for enrichment plugins

If your plugin auto-extracts data from another field (like hashtags from a content field), set `attachTo` on the field to specify the source:

```json
{
  "fields": [
    {
      "id": "content",
      "type": "string",
      "uiPlugin": "textarea",
      "mapTo": [{ "kind": 1, "target": "content" }]
    },
    {
      "id": "tags",
      "type": "string",
      "uiPlugin": "hashtag",
      "attachTo": "content",
      "mapTo": [{ "kind": 1, "target": "tag", "tagName": "t" }]
    }
  ]
}
```

`attachTo` must reference an existing field ID in the same manifest. When set:

- The plugin's `enrichFormData` reads from that field's value to auto-extract data
- The plugin's toolbar button (from `getFieldActions`) appears in the target field's composer toolbar
  (these hooks become actions with triggers and the place `field-toolbar` in #598)
- The plugin's editor is shown inline under the target field when toggled

The `media`, `hashtag`, and `reference` plugins all use `attachTo` for this behaviour.

## Background Work

Work that runs on after a click, like an upload, can show in `<str-activity>` (from
`@stufftr/web`, added to the page by itself) through `@stufftr/plugins/activity`, which
has no UI of its own:

```typescript
import { startActivity } from '@stufftr/plugins/activity';

const activity = startActivity('Uploading photo.jpg');
activity.update({ progress: 0.4, detail: '4.2 MB → 610 KB' });
activity.done('photo.jpg added'); // or activity.fail('HTTP 500')
```

Finished activities disappear after a few seconds; failed ones stay until the user closes them.
Options (`startActivity(label, { … })`): `detail`; `blocksPublish`, for work that adds to the form
(an upload whose link goes into the text): the composer waits for it before publishing and stops
when it failed; `warnOnLeave`: the browser asks before the user leaves while it runs; `hidden`: not
listed, when your component shows the progress itself; `cancel`: shown as ✕ while it runs; abort
your work and call `dismissActivity(activity.id)` (a dismissed publish blocker no longer holds
publishing).
The media plugin reports its text-field uploads this way, and `<str-activity>` shows events still
being sent to relays (the signer's `RELAYS_PENDING_EVENT`).

Work that needs a signed-in user (an upload's NIP-98 auth, publishing) asks the app to sign the user
in through `@stufftr/plugins/signIn`; the app decides how, e.g. by opening its signer's login:

```typescript
import { onSignInNeeded, requestSignIn } from '@stufftr/plugins/signIn';

// In the app: open the sign-in when something needs it ('upload' or 'publish')
const stop = onSignInNeeded((reason) => window.NostrBridge?.login());

// In a plugin or component: no one is signed in
requestSignIn('upload'); // true when the app listens
```

The media plugin asks when an upload server wants auth and no one is signed in (its message says
"Sign in to upload …"), and `<str-post-composer auto-publish>` when publishing without a signer's
pubkey.

## Overriding a built-in plugin

Since plugins register by id, you can replace any built-in plugin by registering a new one with the
same id **after** the original:

```ts
// Import the original (registers 'geo' with Leaflet/OSM)
import "@stufftr/plugin-geo/web";

// Override with your own implementation (registers 'geo' with Google Maps)
import "@my-org/stufftr-plugin-geo-gmap/web";
```

The last registration wins; calling the function it returned brings back the original. The same
goes for views, actions and components.

## Field plugin reference

The hooks from `enrichFormData` to `handleTextareaDrop` are behaviour; they move to actions (#598).

```ts
interface FieldPlugin {
  id: string; // Unique identifier, matches uiPlugin in manifests
  type: FieldType | FieldType[]; // 'string' | 'number' | 'boolean' | 'enum' | 'geo' | 'ref' | 'date' | 'profile'
  input?: JsonSchema; // Its contract: { value, ...options } (see Contracts)
  load?: () => Promise<unknown>; // A stub's loader (its /web entry)

  // Core (no DOM)
  // The composer runs it on submit for fields with a value; the field's mapTo is narrowed to
  // the selected publish format's kinds. An error blocks publishing and shows at the field.
  validate?(value: unknown, field: PostField): Result<void, ValidationError>;
  formatValue?(value: unknown): string;
  serializeValue?(value: unknown): string;
  deserializeValue?(raw: string, field: PostField): unknown;

  // Emit extra Nostr tags beyond the primary mapTo tag (e.g. venue emits geohash + NIP-73 tags)
  extraTags?(value: unknown, field: PostField): [string, ...string[]][];

  // Reconstruct a rich view value from all event tags (e.g. venue reconstructs from geohash + "i" + "location").
  // undefined: the plugin leaves the field to the default reading of its tag (e.g. media reads
  // `imeta` tags itself and `r` tags the default way); null: the field has no value
  resolveFromTags?(tags: string[][], field: PostField): unknown;

  // A post's form data as JSON (see "A post's form data as JSON"): the JSON
  // Schema of the field's value (null: leave the field out; without the hook it's left out),
  // strict like structured outputs (every property required, optional ones nullable, no others)
  jsonSchema?(field: PostField): Record<string, unknown> | null;
  // Turns the JSON's value into the field's value when they differ (e.g. names into picked
  // wiki entities); `suggestions`: what the user may do next, e.g. `{ label, action: 'create', prefill }`
  // for a name without a page, `{ label, action: 'update', address, prefill }` for links a page lacks
  parseJson?(
    value: unknown,
    field: PostField,
  ): Promise<{ value?: unknown; suggestions?: FormJsonSuggestion[] }>;

  // Pre-coordinate: auto-extract values from other fields (e.g. read content to extract #hashtags or URLs)
  // Only runs for fields with `attachTo` pointing at a source field that has data
  enrichFormData?(
    formData: Record<string, unknown>,
    field: PostField,
  ): Record<string, unknown>;

  // Short texts that tell an entity apart from another with the same name (e.g. the embed field's
  // profile handles): a new wiki entity whose slug is taken tries them first as its qualifier
  qualifiers?(value: unknown, field: PostField): string[];

  // What a value's files are: a photo or a video each, portrait when known (the media plugin).
  // A publish format with `select` is chosen by them (selectedFormatFor, @stufftr/posts)
  describeMedia?(value: unknown, field: PostField): { media: 'image' | 'video'; portrait?: boolean }[];

  // Async, before the post's events are signed (fields with a value only). May publish
  // events of its own (e.g. the venue's wiki entity); returned tags are added to every
  // event of the post (e.g. an `a` tag). Throwing stops publishing and shows the error.
  // Runs when a composer publishes itself (<str-post-composer> or <str-wiki-composer>
  // with auto-publish); apps that publish on str-post-submit / str-wiki-submit call
  // runBeforePublish (@stufftr/plugins/publish, also exported by @stufftr/web), or
  // runPublishHooks, which also returns the form data with each field's linked wiki page
  // (`wikiEntity`, from the hook's `a` tag) to build the post again before signing.
  beforePublish?(
    value: unknown,
    field: PostField,
    ctx: { pubkey: string },
  ): Promise<[string, ...string[]][]>;

  // Async, after the post was published (fields with a value only), e.g. the list field saving
  // the post's venue to the user's lists. `formData` is what runPublishHooks returned (with the
  // pages beforePublish hooks linked, as `wikiEntity`); `events` the published events (none for
  // a hooks-only publish format, `kinds: []`). The post is out by then: throwing doesn't undo
  // it, the composer shows the error. Apps publishing on str-post-submit / str-wiki-submit
  // call runAfterPublish(manifest, formData, { pubkey, events }) (@stufftr/plugins/publish).
  afterPublish?(
    value: unknown,
    field: PostField,
    ctx: {
      pubkey: string;
      formData: Record<string, unknown>;
      events: PublishedEvent[];
      manifest: NostrPostManifest;
    },
  ): Promise<void>;

  // Web component tag names (set by /web entrypoint)
  inputTagName?: string; // e.g. 'str-stars-input'
  viewTagName?: string; // e.g. 'str-stars-view'
  // Shown next to the publish button when the composer publishes itself, to show and confirm
  // what beforePublish will do (e.g. 'str-venue-wiki-publish'). Same contract as the input.
  publishSummaryTagName?: string;

  // Web-only: toolbar action buttons rendered in the target field's toolbar when attachTo is set.
  // FieldAction: { id, icon, label, onClick(ctx), setting?, runLabel?, onDropFiles?, dropLabel? }.
  // onClick gets { field, targetField, formData, getFormData, onUpdateField }: read getFormData()
  // when work finishes later (an upload), the user may have typed meanwhile. With a `setting`
  // ({ label, options: [{ value, label, description? }], value, onChange, hint? }) the button
  // opens a panel (<str-field-action-panel>): a drop zone (<str-drop-zone> of @stufftr/ui) whose
  // button runs onClick (`runLabel`) and that takes files when `onDropFiles(files, ctx)` is given
  // (`dropLabel`), and the choice (<str-choice-list>), each option with its description. E.g. the
  // media plugin's Add media with its photo quality. `icon` names one of @stufftr/ui's icons
  // (`image`) or is an emoji. The panel is `@stufftr/web/field-action-panel` (`.action`: icon,
  // label, runLabel, setting, run, dropLabel, dropFiles); the chat input uses it for its files.
  getFieldActions?(field: PostField): FieldAction[];

  // Completions while typing in the text field this field is attached to (attachTo), e.g.
  // @mentions: after `trigger` and 2+ characters (a name of up to three words) the composer
  // shows what `search` finds (label, detail, image) and replaces the trigger and query with the
  // picked `insert`. With `showAs` (e.g. `@Alice`) the field shows that name while its value
  // keeps `insert` (`nostr:npub1…`); editing the name by hand leaves it as plain text. The list
  // says "Searching…" and "Nothing found", and with the caret at a picked name a note says whom it
  // names (text in ComposerMessages: completionSearching, completionNone, mentionOf). The
  // finding/replacing is @stufftr/core/helpers/textCompletion (completionAt, applyCompletion,
  // showMentions, unshowMentions, mentionName).
  textareaCompletion?: {
    trigger: string;
    search(query: string, field: PostField): Promise<TextCompletion[]>; // { label, detail?, image?, insert, showAs? }
  };

  // Web-only: intercept clipboard paste on textarea fields (e.g. media plugin handles image paste)
  handleTextareaPaste?(
    e: ClipboardEvent,
    field: PostField,
    ctx: TextareaEventContext, // { formData, getFormData, onUpdateField, attachedField }
  ): Promise<void>;

  // Web-only: intercept drag-drop on textarea fields (e.g. media plugin handles file drop)
  handleTextareaDrop?(
    e: DragEvent,
    field: PostField,
    ctx: TextareaEventContext, // { formData, getFormData, onUpdateField, attachedField }
  ): Promise<void>;
}
```

### Input Component Contract

| Property    | Type                | Description                                                               |
| ----------- | ------------------- | ------------------------------------------------------------------------- |
| `.value`    | `unknown`           | Current field value                                                       |
| `.field`    | `PostField`         | Full field definition from manifest (its `input` and `metadata`)          |
| `.manifest` | `NostrPostManifest` | The whole manifest, for inputs that use other fields (e.g. `saveField`)   |
| `.pubkey`   | `string`            | The author, when the composer knows it (its `pubkey`), so inputs needing the user's data don't ask the signer |
| `.activeKinds` | `number[]`        | Kinds the selected publish format writes, e.g. the date input shows a date or a time by them |
| `.error`    | `string \| undefined` | The composer's validation error for the field, shown under it; an input with its own live message hides that one meanwhile |

| Event              | Detail               | When                                  |
| ------------------ | -------------------- | ------------------------------------- |
| `str-value-changed` | `{ value: unknown }` | Every time the user changes the value |

### View Component Contract

| Property | Type        | Description                         |
| -------- | ----------- | ----------------------------------- |
| `.value` | `unknown`   | Deserialized field value            |
| `.field` | `PostField` | Full field definition from manifest |

## A post's form data as JSON

A post can be filled in from anything that gives JSON, e.g. an AI with structured outputs.
`@stufftr/plugins/formJson` (also in the CDN bundle) builds the JSON Schema of a manifest's
form data and parses JSON in that shape into form data for a composer's `prefill`:

```ts
import { formJsonSchema, parseFormJson } from '@stufftr/plugins/formJson';

const schema = formJsonSchema(manifest); // fields' labels and descriptions describe the properties
const text = await askSomeAi(post, schema); // JSON in that shape, maybe wrapped in prose
const parsed = await parseFormJson(manifest, text); // text or an already parsed object
if (parsed.success) {
  const { formatId, formData, suggestions } = parsed.data;
  composer.defaultFormatId = formatId;
  composer.prefill = formData;
}
```

Both need the fields' plugins loaded: call `await loadFieldsFor(manifest)` (`@stufftr/plugins/fields`;
`ensurePluginsForManifest` of `@stufftr/web` is the same) first. It loads the fields registered as
stubs; composers do it themselves, but a schema built before any composer is shown would leave
their fields out. `<str-wiki-view>` does too, so a page's Markdown text and hashtags show formatted.

Fields get their schema from their plugin's `jsonSchema`; fields without a plugin (`text`,
`textarea`, `number`, `select`) from their type (`string`, `number`, `boolean`, `enum`, an array
with `input.multiple`). A plugin without `jsonSchema` is left out: its value's shape isn't
known. With several user-selectable publish formats the schema adds `publishFormat`. The plugins
that have it: `date` (`{ start, end, tzid }`), `hashtag`, `markdown`, `stars`, `identifier`,
`embed` (profile links also as `i` tags), `media`, `venue` (a place as text, e.g. "JAM, Bangkok",
read back as the first place OpenStreetMap finds at the field's levels; one exact place as
`{ name, address }`, so a venue OpenStreetMap lacks is placed at its street address under its own
name, without an OSM id), `profile` (`{ name, role }`
per person; a name becomes a person only when exactly one profile has it, as tagging notifies
them), and `wiki-entity-picker`. `reference` (derived from a text field) and `list` (the user's
own lists, not part of the post) have none on purpose. The picker asks
for each entity by what tells it apart: the entity manifest's name field, link fields (written
as `r` or `i` tags) and hashtag fields (`t`), e.g. a musician's name, profiles and genres; the
hashtags prefill a new page and qualify its slug when the name is taken. `parseJson` looks their pages up by the
links' `i` tags first, then by the name's d-tag (a page with that name but none of the same links
is another entity). Entities without a page stay in the value unlinked (no `a` tag, their links
still as `i` tags, so a page created later finds the post; in a plain-text kind a role line with
their name and links, see MANIFEST.md) with a `create` suggestion. A page
found this way is marked for the user to check (`match`: by link or by name, and the unlinked
value it was): the picker's chip says so, and its preview has "It's them" (`confirmMatch`) and
"Not them" (`rejectMatch`: back to its name and links); the publish summary lists those not
checked yet. Entities without a page: the picker
shows them with "Create page", prefilled, and when the post is published creates their pages
(its `beforePublish` hook, `createEntityPage`), which the post then links. That's always the
user's choice: next to the publish button each one has a checkbox, ticked when it has links,
unticked for a name alone. A page of its type published meanwhile with one of its links is linked
instead, and a name another page has gets a qualifier (a handle, a genre); when none is free,
nothing is published. A found page missing some of the links gets an `update`
suggestion. In a post's view (`<str-wiki-entity-view>`) each linked page opens in place, and an
app with a page of its own for them sets where with `setEntityPageHref((entity, manifest) => href)`:
each row then links there ("Open page", `WikiEntityViewMessages`). Without plugins:
`formJsonSchema(manifest, { fieldSchema })` and `parseFormJson` (synchronous) in
`@stufftr/manifest/formJson`.

## Views

`registerView({ id, target, tagName })` (`@stufftr/plugins/views`): an element that shows something,
by its `target`. For each target the newest registration wins, so an app can replace a package's.

- `{ kinds }`: a domain package's element for events of its kinds, a custom element with an
  `address` property (`kind:pubkey:d-tag`) that loads and shows the event. A post linking such an
  event (`nostr:naddr…`) shows it in place of the link (`viewForKind(kind)`). The wiki registers
  `<str-wiki-view>` for 30818, the list plugin `<str-list-view>` for 10003/30003.
- `{ link: (url) => boolean }`: an element for links in a post's text shown richer than a link, a
  custom element with a `url` property (`viewForLink(url)`). The links plugin registers `<str-embed>`
  for links with a player (YouTube, Spotify, SoundCloud…), so a comment's YouTube link shows its
  player.
- `{ section }`: how a page section with that `view` shows its items (`view.sections` of a manifest, see
  [MANIFEST.md](./MANIFEST.md#sections)), a custom element with `items` (the section's events,
  newest first), `section` and `relays` properties (`viewForSection(view)`). The media plugin
  registers `<str-media-gallery>` as `gallery`, the calendar `<str-calendar-section-agenda>` as
  `agenda`; `<str-post-sections>` shows `list` itself.
- `{ message }`: a chat's view of typed messages of that type, with `render(context)` making the
  element (`viewForMessage(type)`, see [In chats](#in-chats)).

## Actions

`registerAction({ id, place?, trigger?, label?, tagName?, matches?, … })` (`@stufftr/plugins/actions`):
behaviour, offered at a **place** or run by a **trigger** (#598 gives triggers their runtime). It
declares its contract (`input`, `output`, `settings`, JSON Schema). Places:

- `event-header`: a control shown with events made with the manifests `matches` accepts, a custom
  element with `target` (the event's address, e.g. `30818:<pubkey>:<d-tag>`, or its id) and
  `manifest` properties. `<str-post-view>` (in its header), `<str-wiki-view>` (next to the title)
  and the venue view show them (`actionsFor('event-header', manifest)`); the list plugin's Save
  button, for manifests with `lists`, is one.
- `event-menu`: an item in posts' and the composer's "⋯" menu (`label`, `tagName`, `load?`,
  `attributes?`, `count?`) that opens a dialog with the element. From a post it gets the post as
  `event`; from a composer, `component: 'composer'` and `initial` (its post type). `count` shows a
  number after the label. `load` loads the element when it's first chosen. `no-<id>` on the
  component, or on anything around it, leaves the item out.
- `message-menu`: an action on chat messages (`MessageAction` of `@stufftr/chat`).
- `entity-create`: a plugin's own "+ Create" form in the entity picker for the entity manifests
  `matches` accepts, a custom element with `manifest`, `query` and `relays` that dispatches
  `wiki-entity-created` (`entityCreatorFor(manifest)` of `@stufftr/wiki`). The venue plugin
  registers one for venue pages from OpenStreetMap.
- `field-toolbar`, `composer-menu`: for the field hooks moving to actions (#598).

## Components

`registerComponent({ id, input, output, tagName, load? })` (`@stufftr/plugins/components`): an
element a dashboard places by registry id (ADR-0010, ADR-0016); each platform registers its own
implementation under the same id. Renaming an id is a breaking change.

## Entity manifests

Plugins resolve entity manifests through `@stufftr/manifest/registered` instead of depending on the
wiki package: `resolveManifestRef(ref)` gives one from a registered id, a `30078:` address or the
manifest itself; `getManifest(ref)` a known one; `registerManifest(manifest)` registers one. The
list field uses it for the lists of the venue it saves.

Fields meet through the manifest and the publish hooks: the venue field's `beforePublish` links the
venue's page, `runPublishHooks` puts it into the form data (`wikiEntity`), and the list field's
`afterPublish` saves what its `saveField` holds. Neither plugin knows the other.

## Built-in field plugins

Each plugin's `input` keys are listed in [MANIFEST.md](./MANIFEST.md#plugin-input).
When a plugin reads a new key, add it there.

| Package                        | ID          | Type     | Description                                                                      |
| ------------------------------ | ----------- | -------- | -------------------------------------------------------------------------------- |
| `@stufftr/plugin-stars`     | `stars`     | `number` | Interactive star rating (its number of stars: the schema's `maximum`)                    |
| `@stufftr/plugin-geo`       | `geo`       | `geo`    | Map location picker using Leaflet/OpenStreetMap (NIP-52 geohash), "Use my location" on the map; a place picked from the search comes with its name (`str-value-changed` `detail.label`); `.messages` (`DEFAULT_GEO_MESSAGES`) |
| `@stufftr/plugin-date`      | `date`      | `date`   | Date or date and time with time zone; on NIP-52 calendar events (31922/31923) also `end`, `start_tzid`/`end_tzid` and `D` day tags (the events themselves: `@stufftr/calendar`). Text overridable through `messages` (`DateMessages`, `DEFAULT_DATE_MESSAGES`) |
| `@stufftr/plugin-qr`        | `qr`        | `string` | QR codes of payment and share URIs (`lightning:`, `bitcoin:`, `nostr:`, `https:`), made locally (`qrSvg`), with Copy and an Open link |
| `@stufftr/plugin-payment`  | `payment`   | `string` | Ways to pay as a registry of methods: Lightning (LNURL-pay, NIP-57 zaps with the receipt checked, WebLN or a QR code), on-chain Bitcoin (QR with an amount); apps add methods with `registerPaymentMethod` |
| `@stufftr/plugin-links`    | `links`     | `string`, `object` | Links shown as their JSON rule says: players (YouTube, Spotify, SoundCloud, Vimeo, Bandcamp; a "Play" button first, the provider loads on click), sites' buttons in their colours, QR codes or links; a ⋯ menu per link (QR, copy, share, open); profile links also as `i` tags |
| `@stufftr/plugin-profile`   | `profile`   | `profile` | People picker: search profiles (NIP-50) or paste an npub, a role each; `p` tags `["p", pubkey, relay, role]` (NIP-52 participants). Text overridable through `messages` (`ProfileMessages`) |
| `@stufftr/plugin-venue`     | `venue`     | `geo`    | OSM venue search + NIP-73 identity tags; wraps `plugin-geo`                      |
| `@stufftr/plugin-media`     | `media`     | `string` | Multi-file upload: the user's Blossom servers, then nostr.build (NIP-98); `imeta` tags; paste/drop on textarea via `attachTo`; `<str-media-input>` and the text field's Add media panel choose files the same way (`<str-drop-zone>`, its button named by `accept`: `chooseLabel`) and offer the photo quality as `<str-choice-list>`; `defer` on `<str-media-input>` keeps the files instead (shrunk, `deferFile` in `/browser`: a local URL each, `deferredFile(url)` gives the file back, `releaseDeferred(url)`) for an app that sends them itself, e.g. encrypted in a chat; `keepFiles(files, config, waiting)` keeps files the same way from an app's own picker, paste or drop |
| `@stufftr/plugin-markdown`  | `markdown`  | `string` | Markdown editor: `<str-markdown-input>` is the formatting toolbar (`<str-markdown-toolbar>`, `/web/toolbar`) over the visual editor (`<str-markdown-wysiwyg>`, `/web/wysiwyg`: the text as readers see it), with a switch to the Markdown editor (`<str-markdown-live>`, `/web/live`: the signs shown faint); the field's `defaultMode` chooses the first; the view and the main entry's `renderMarkdown(text)` give safe HTML (raw HTML shown as text, no script links), for text from anyone (`{ images: false }` links images instead of loading them). Main entry: `formatMarkdown({ text, start, end }, format)` wraps or unwraps a text box's selection (`MARKDOWN_FORMATS`: bold, italic, strike, code, h1–h3, quote, list, numbered, link, rule), `MARKDOWN_FORMAT_INFO` (each one's icon, shortcut and group) and `DEFAULT_MARKDOWN_TOOLBAR_MESSAGES` for any toolbar, `shortcutFormat(keyEvent)` maps Ctrl/⌘ B, I, E, K, Shift X; `markdownRuns(text)` splits Markdown into runs with their marks (headings by level, list items, images, rules), `markdownText(text)` is the text without its signs (for previews and notifications); `markdownFromHtml(node)` writes Markdown from the visual editor's HTML. `<str-markdown-toolbar>`: `formats` (which, default all), `messages`, fires `markdown-format`; `<str-markdown-wysiwyg>` (the chat's text box): `value`, `placeholder`, `names`, `messages`, `format(format)`, fires `input`; Markdown signs typed at a line's start make blocks (`# `, `- `, `1. `, `> `, `---` and Enter) and pasted Markdown shows formatted; `<str-markdown-live>`: `value`, `placeholder`, `names` (shows a `nostr:npub1…` mention as a name, deleted as one; pasted npubs become mentions), `format(format)`, fires `input` |
| `@stufftr/plugin-hashtag`   | `hashtag`   | `string` | Hashtag array input; auto-extracts from target field when `attachTo` is set      |
| `@stufftr/plugin-reference` | `reference` | `string` | URL/nostr reference list; auto-extracts from target field when `attachTo` is set |
| `@stufftr/plugin-identifier` | `identifier` | `string` | External identifier (NIP-73 `i` tag), e.g. an ISBN, with an optional fixed prefix |
| `@stufftr/list` | `list` | `string` | Pick lists (NIP-51 bookmark sets) to save the post's wiki entity (`input.saveField`) or the post to, after publishing (`afterPublish`); adds Save to events made with manifests that have `lists` (an action at `event-header`) |
| `@stufftr/plugin-wiki-entity` | `wiki-entity-picker` | `ref` | Search, pick and create wiki entities (NIP-54); links the post with an `a` tag. Its text is overridable through the `messages` property (`WikiEntityPickerMessages`, defaults in `DEFAULT_WIKI_ENTITY_PICKER_MESSAGES`) |

## In chats

[`@stufftr/chat`](./packages/chat/README.md) uses field plugins in messages: a value (a rating, a
place, a date) is entered with the plugin's input and shown with its view. An app adds its own
message types with `registerView({ id, target: { message: type }, render })` and actions on
messages with `registerAction({ id, place: 'message-menu', … })`.

## Custom Field Types

The `FieldType` union currently supports `'string' | 'number' | 'boolean' | 'enum' | 'geo' | 'ref' | 'date' | 'profile' | 'object'`. `'object'` is for a plugin's structured value (an object or a list of them, e.g. `plugin-links`' entries): core only checks that it is objects, the plugin's `validate` checks the rest.

If your plugin needs a custom type that doesn't fit these, you have two options:

1. **Use an existing type with a custom plugin** — e.g. store color as `string` with `uiPlugin: 'color-picker'`. The plugin handles input/view rendering, and the string value is stored in a Nostr tag as-is.

2. **Use `serializeValue`/`deserializeValue`** — For complex structures, use `type: 'string'` in the manifest but have your plugin serialize to/from a structured format (JSON, comma-separated, etc.). The geo plugin does this: type is `'geo'` but the tag value is `"lat,lon"`.

The coordinator calls `serializeTagValue()` which handles primitives and known objects (like `{lat, lon}`). For completely novel structures, your plugin's `serializeValue` ensures proper tag storage, and `deserializeValue` reconstructs the typed value when viewing.
