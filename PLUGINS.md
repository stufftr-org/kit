# Plugins

<!-- #region body -->

A **plugin** is anything a package or an app registers with `@stufftr/plugins`, by id.
There are four sorts:

| Sort | What it is | Register | Find |
| --- | --- | --- | --- |
| **field** | A field type: its value, tags and JSON, its input and view (a field element's type in a manifest: `StrStars` for `stars`) | `registerField` (`/fields`) | `getField(id)`, `loadField(id)`, `loadFieldsFor(manifest)` |
| **view** | How something shows: events of kinds, links, typed chat messages | `registerView` (`/views`) | `viewForKind`, `viewForLink`, `viewForMessage` |
| **action** | Behaviour, chosen by the user at a **place** or run by a **trigger** (ADR-0009) | `registerAction` (`/actions`) | `getAction(id)`, `actionsAt(place)`, `actionsFor(place, manifest)` |
| **component** | An element a dashboard places by registry id (ADR-0010) | `registerComponent` (`/components`) | `getComponent(id)`, `loadComponent(id)` |

A **package** is the npm package a plugin comes in (`@stufftr/plugin-stars`, `@stufftr/list`).
Packages add sorts of their own on the same registry (`registerPaymentMethod` of `@stufftr/plugin-payment`, `registerOutboxJobs` of `@stufftr/local/browser`).

## Registering

Every sort is built on `createRegistry` (`@stufftr/core/helpers/registry`), so all behave alike:

- `register(item)` returns the function that removes it; removing a registration brings back the one it replaced.
- A later registration with the same id wins, so an app can replace a package's plugin (see [Overriding a built-in plugin](#overriding-a-built-in-plugin)).
  `{ first: true }` registers below the others, e.g. a default.
- An item may be **lazy**: a stub with `load` (`{ id, …, load: () => import('./web') }`).
  `load(id)` runs it once, and the full registration it makes then wins.
- `onChange(listener)` tells when items are registered or removed (`onFieldsChange` for fields).

`registerAll(list)` (`/registerAll`) takes plugins **as data**, `{ sort, id, … }`, and passes each to its sort's function; a package that adds a sort makes it known with `addSort(sort, register)`.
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

A package registers small **stubs** from its `/stub` entry; the code behind them (its `/web` entry) loads when something asks for the id.
A field's stub:

```ts
// src/stub.ts
import { registerField } from "@stufftr/plugins/fields";

registerField({ id: "my-plugin", type: "string", load: () => import("./web") });
```

The composer, view and lists load the fields a manifest uses (`loadFieldsFor(manifest)`) before they show it; a field without a stub (and not registered otherwise) stays as plain text.
Who registers which stubs:

- `@stufftr/web` those of the standard kind-1 manifest's fields (`media`, `reference`, `profile`, `hashtag`), so notes work without more;
- a domain package's `/web` those of its own manifests (`@stufftr/calendar/web`: `date`, `venue`; `@stufftr/article/web`: `date`, `markdown`; `@stufftr/wiki/web`: `markdown`);
- the CDN bundle every built-in field;
- an app the stubs of the other fields its manifests use (`import "@stufftr/plugin-stars/stub"`), and its own plugins' stubs.

### Contracts

Each plugin declares what it takes and gives as JSON Schema (#559): a field its `input`, an object whose `value` is the values it accepts and whose other properties are its static input (options such as a star field's `showNumber`); an action its `input`, `output` and `settings`; a component its `input` (attributes) and `output`.
The built-in fields declare theirs in their `src/input.ts`.
In a manifest, a field's options are its element's props, checked against its plugin's contract: `@stufftr/render` builds the catalog of components from the contracts, and the value's schema is the field's `schema` prop ([component props](./MANIFEST.md#component-props)).

A contract has a `version` (a field's, a component's): a string like the format's and the kit's, `"0.1"` by default, raised only by a breaking change (ADR-0024): a renamed or narrowed input.
The component keeps its name.
Until 1.0 the change may ship without a migration (the editor warns about old manifests); otherwise it ships one per step, keyed by the element type and the version it migrates from:

```ts
import { registerPropsMigration } from "@stufftr/plugins/propsMigrations";

// StrStars 0.2 renamed `showNumber` to `showValue`
registerPropsMigration("StrStars", {
  from: "0.1",
  to: "0.2",
  migrate: ({ showNumber, ...rest }) => ({ ...rest, showValue: showNumber }),
});
```

- `migrate` is pure: props written for version `from` in, new props for `to` (a later version) out.
- Manifests record the versions they were written for (`components`, [component versions](./MANIFEST.md#component-versions)); loading runs the steps from there up to the current version before drawing and checking.
- `propsMigration(type, from)` finds one, `migrationChain(type, from, to)` the steps between two versions; `registerPropsMigration` returns the function that removes it.
  None is registered yet.

## Creating a field plugin

Each field plugin is a **separate npm package** with three entry points:

| Entry point | Purpose | Dependencies |
| --- | --- | --- |
| Main (`.`) | The field's logic: check, serialise, tags, JSON. No DOM. | `@stufftr/plugins` |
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
  id: "my-plugin", // Manifests use it as the element type StrMyPlugin
  type: "string", // or 'number', 'geo', …; a list of them ('string[]') for a plugin taking several; or an array of types
  // Its contract: the value and the options (the field element's props) it reads
  input: {
    type: "object",
    properties: { value: { type: "string" }, minHeight: { type: "integer" } },
  },

  // Its one check: errors block publishing, warnings ask first; answered directly or with a Promise
  check(value: unknown) {
    return { errors: typeof value === "string" ? [] : ["Must be a string"], warnings: [] };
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
- Optionally dispatch `str-field-issues` with `{ detail: { errors?, warnings? } }` (bubbling, composed) for what the input finds itself (#560): errors block publishing, warnings don't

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

**Styling:** extend `StrElement` and put `strStyles` first, so the plugin looks like every other component and follows the page's tokens, dark theme and `registerStyles` overrides.
Use the shared primitives (`str-button`, `str-input`, `str-chip`, `str-message`, …) and `--str-*` tokens for colors, sizes and radii instead of your own; expose `part`s with the shared names.
See [packages/ui](packages/ui/README.md).
The plugin's package depends on `@stufftr/ui`.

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

**`tsconfig.build.json`** (the `build` script runs `tsc -p tsconfig.build.json`, `typecheck` runs `tsc --noEmit`, so tests are type-checked but not published):

```json
{
  "extends": "./tsconfig.json",
  "exclude": ["node_modules", "dist", "src/**/*.test.ts"]
}
```

## Using a field plugin

Import its `/stub` entry **once** in your app: the field then loads when a manifest uses it.
Import `/web` instead to load it at start.

```ts
// In your app entry point
import "@stufftr/plugin-my-plugin/stub";
```

Then use it in your manifest, as a field element of type `StrMyPlugin` among the `StrPost`'s children:

```json
"myField": {
  "type": "StrMyPlugin",
  "props": { "label": "My field", "type": "string", "minHeight": 120, "mapTo": [{ "kind": 1, "target": "tag", "tagName": "my-tag" }] },
  "children": []
}
```

### Using `attachTo` for enrichment plugins

If your plugin auto-extracts data from another field (like hashtags from a content field), set `attachTo` on the field to specify the source:

```json
"content": {
  "type": "StrTextarea",
  "props": { "type": "string", "mapTo": [{ "kind": 1, "target": "content" }] },
  "children": []
},
"tags": {
  "type": "StrHashtag",
  "props": { "type": "string[]", "attachTo": "content", "mapTo": [{ "kind": 1, "target": "tag", "tagName": "t" }] },
  "children": []
}
```

`attachTo` must reference an existing field ID in the same manifest.
It stays data on the field (nothing is expanded when the manifest loads; `null` in a child manifest clears the parent's).
When set, the plugin's [field actions](#actions) work on the target field:

- `trigger: 'input'` (`ExtractAction`) reads the target's value to auto-extract data (`from`)
- `trigger: 'completion'`, `'paste'`, `'drop'` work in the target's text
- `place: 'field-toolbar'` (`ToolbarAction`) puts its buttons in the target's toolbar
- The plugin's editor is shown inline under the target field when toggled

The `media`, `hashtag`, `reference` and `chapter-ratings` plugins all use `attachTo` for this behaviour.

## Background Work

Work that runs on after a click, like an upload, can show in `<str-activity>` (from `@stufftr/web`, added to the page by itself) through `@stufftr/plugins/activity`, which has no UI of its own:

```typescript
import { startActivity } from '@stufftr/plugins/activity';

const activity = startActivity('Uploading photo.jpg');
activity.update({ progress: 0.4, detail: '4.2 MB → 610 KB' });
activity.done('photo.jpg added'); // or activity.fail('HTTP 500')
```

Finished activities disappear after a few seconds; failed ones stay until the user closes them.
Options (`startActivity(label, { … })`): `detail`; `blocksPublish`, for work that adds to the form (an upload whose link goes into the text): the composer waits for it before publishing and stops when it failed; `warnOnLeave`: the browser asks before the user leaves while it runs; `hidden`: not listed, when your component shows the progress itself; `cancel`: shown as ✕ while it runs; abort your work and call `dismissActivity(activity.id)` (a dismissed publish blocker no longer holds publishing).
The media plugin reports its text-field uploads this way, and `<str-activity>` shows events still being sent to relays (the signer's `RELAYS_PENDING_EVENT`).

Work that needs a signed-in user (an upload's NIP-98 auth, publishing) asks the app to sign the user in through `@stufftr/plugins/signIn`; the app decides how, e.g. by opening its signer's login:

```typescript
import { onSignInNeeded, requestSignIn } from '@stufftr/plugins/signIn';

// In the app: open the sign-in when something needs it ('upload' or 'publish')
const stop = onSignInNeeded((reason) => window.NostrBridge?.login());

// In a plugin or component: no one is signed in
requestSignIn('upload'); // true when the app listens
```

The media plugin asks when an upload server wants auth and no one is signed in (its message says "Sign in to upload …"), and `StrPost` when publishing without a signer's pubkey.

## Overriding a built-in plugin

Since plugins register by id, you can replace any built-in plugin by registering a new one with the same id **after** the original:

```ts
// Import the original (registers 'geo' with Leaflet/OSM)
import "@stufftr/plugin-geo/web";

// Override with your own implementation (registers 'geo' with Google Maps)
import "@my-org/stufftr-plugin-geo-gmap/web";
```

The last registration wins; calling the function it returned brings back the original.
The same goes for views, actions and components.

## Field plugin reference

Behaviour (extraction, lookups, completion, paste, drop, toolbar buttons, publish steps) isn't a hook here: it's [field actions](#actions) the plugin registers (#598, ADR-0020).

```ts
interface FieldPlugin {
  id: string; // Unique identifier: a manifest's element type without `Str` (`StrStars` → `stars`)
  type: FieldType | FieldType[]; // 'string' | 'number' | … | 'object', or a list of one: 'string[]', 'geo[]', …
  input?: JsonSchema; // Its contract: { value, ...options } (see Contracts)
  load?: () => Promise<unknown>; // A stub's loader (its /web entry)

  // Core (no DOM)
  // The field's one check (Q40 on #560), answered directly or with a Promise: the field frame
  // runs it on each change (the latest wins); errors block publishing like a field error,
  // warnings show under the field and Publish asks first ("Publish anyway"). Publishing also uses
  // what it answers directly for fields with a value, their mapTo narrowed to the selected
  // format's kinds (`checkNow` of `@stufftr/plugins/checks`; `checked(fn)` makes one from a
  // `Result` check, `checkResult` reads one as a `Result`)
  check?(
    value: unknown,
    field: PostField,
    context: { values: Record<string, unknown> }
  ): FieldCheckResult | Promise<FieldCheckResult>; // { errors: string[]; warnings: string[] }
  formatValue?(value: unknown): string;
  serializeValue?(value: unknown): string;
  deserializeValue?(raw: string, field: PostField): unknown;

  /** One value as text for an update comment, when serializeValue isn't all of it: a name with links (`textOfItem` of @stufftr/manifest/itemText) */
  updateText?(value: unknown, field: PostField): string;

  /** Its value from that text, undefined when it is none; `current` is the value it replaces */
  readUpdateText?(text: string, field: PostField, current?: unknown): unknown;

  // Its values' ids outside Nostr (NIP-73 `i`), for what keeps only those: an item of a list
  // (ADR-0031). `schemes`: the ids it knows (`osm` for `osm:node:1`; a stub names them too),
  // `describe`: what ids are called and a page for each.
  // `loadFieldOfId(id)` of @stufftr/plugins/fields finds the field
  ids?: {
    schemes: readonly string[];
    // A value's ids, the best known first. `exact` (for a list): a place's point, not the field's area
    of?(value: unknown, exact?: boolean): { id: string; url?: string }[];
    // For a field mapped to an `a` tag: a post names what has no page by a line of the text and `i` tags,
    // and reads it back (ADR-0032). `from`: the value of `{ name?, page?, ids }`
    from?(thing: Thing): unknown; // `Thing` of `@stufftr/manifest/things`
    describe?(
      ids: readonly { id: string; url?: string }[]
    ): Promise<ReadonlyMap<string, { title?: string; url?: string }>>;
  };

  // Reconstruct a rich view value from all event tags (e.g. venue reconstructs from geohash + "i" + "location").
  // undefined: the plugin leaves the field to the default reading of its tag (e.g. media reads
  // `imeta` tags itself and `r` tags the default way); null: the field has no value
  // The tags come without those other fields wrote under this field's tag name (an event's place
  // text isn't its venue's name). A hook that writes several tags of one value (`g` with its
  // prefixes) gives that value back; by default a field for one value reads its first tag
  resolveFromTags?(tags: string[][], field: PostField): unknown;

  // A post's form data as JSON (see "A post's form data as JSON"): the JSON
  // Schema of the field's value (null: leave the field out; without the hook it's left out),
  // strict like structured outputs (every property required, optional ones nullable, no others)
  jsonSchema?(field: PostField): Record<string, unknown> | null | undefined;
  // Short texts that tell an entity apart from another with the same name (e.g. the embed field's
  // profile handles): a new wiki entity whose slug is taken tries them first as its qualifier
  qualifiers?(value: unknown, field: PostField): string[];

  // What a value's files are: a photo or a video each, portrait when known (the media plugin).
  // A publish format with `select` is chosen by them (selectedFormatFor, @stufftr/posts)
  describeMedia?(value: unknown, field: PostField): { media: 'image' | 'video'; portrait?: boolean }[];

  // Web component tag names (set by /web entrypoint)
  inputTagName?: string; // e.g. 'str-stars-input'
  viewTagName?: string; // e.g. 'str-stars-view'
  // Its view without the field's label in view mode, e.g. a wiki page's article text
  viewWithoutLabel?: boolean;

  // Its static input settings that send data elsewhere or lower privacy (upload servers, search
  // relays, keeping a photo's location): the user agrees to each first (see Consent below).
  // Give them on the stub's registration too, so they're known before the field loads.
  consent?: ConsentSetting[];
}
```

### In a group's table

A [group](./MANIFEST.md#groups) in plain text writes each value as `serializeValue` does for a tag and reads it with `deserializeValue`; without them, objects are JSON.
A plugin whose values should be readable there needs both.
`pluginCells` (`@stufftr/plugins/cells`) passes them to `@stufftr/manifest/groupTable`.
Consent settings of a group's fields are asked at the group; publish actions don't run in groups.

### Consent settings

```ts
interface ConsentSetting {
  id: string; // 'upload-servers'; messages and remembered choices use it
  uses(input: FieldInput): boolean; // the field's input has it (e.g. blossomServers set)
  beforePublish: boolean; // sends data before Publish (picking a file, typing): asked at the field first
  withheld(input: FieldInput): FieldInput | undefined; // the input while unticked; undefined: the field is off
  values(input: FieldInput): unknown; // what the user agrees to (a changed value asks again)
  messages: { label: string; withheld: string; disabled?: string }; // English defaults
}
```

`@stufftr/plugins/consent` turns them into choices: `dataSettings(manifest)`, `settingChoices` (unticked for a manifest the app doesn't trust: `setConsentPolicy({ trusts })`), `withConsent(manifest, choices)` (the manifest with unticked settings withheld, and the fields that are off), `consentTicks` (the tickboxes, for `<str-tick-list>` of `@stufftr/ui`), `consentChoices` and `pickConsent` (every choice of a publish, steps included; remembered per manifest address and settings hash), `setConsentMessages` (translations by setting id).
`StrPost` (`<str-post>`) shows them next to Publish and at the field.
The media plugin has `upload-servers` and `keep-location`, the profile plugin `search-relays`.

### Input Component Contract

| Property    | Type                | Description                                                               |
| ----------- | ------------------- | ------------------------------------------------------------------------- |
| `.value`    | `unknown`           | Current field value                                                       |
| `.field`    | `PostField`         | The field as the loaded post has it: its element's props (`input`, the schema as `input.value.schema`) and texts (`metadata`) |
| `.manifest` | `NostrPostManifest` | The whole manifest, for inputs that use other fields (e.g. `saveField`)   |
| `.formData` | `Record<string, unknown>` | The form's values, for inputs that use other fields' values (the entity picker offers pages filled in in another picker of the type) |
| `.pubkey`   | `string`            | The author, when the composer knows it (its `pubkey`), so inputs needing the user's data don't ask the signer |
| `.activeKinds` | `number[]`        | Kinds the selected publish format writes, e.g. the date input shows a date or a time by them |
| `.error`    | `string \| undefined` | The composer's validation error for the field, shown under it; an input with its own live message hides that one meanwhile |

| Event              | Detail               | When                                  |
| ------------------ | -------------------- | ------------------------------------- |
| `str-value-changed` | `{ value: unknown }` | Every time the user changes the value |
| `str-field-issues` | `{ errors?: string[], warnings?: string[] }` | What the input finds beyond the value's checks (#560), bubbling and composed: errors show as the field's error and block publishing; warnings show under it and Publish asks first; empty lists clear them |

### View Component Contract

| Property | Type        | Description                         |
| -------- | ----------- | ----------------------------------- |
| `.value` | `unknown`   | Deserialized field value            |
| `.field` | `PostField` | Full field definition from manifest |
| `.isPublic` | `boolean` | Whether the field is in a post shown that is known to be public. Ask relays or other services about the value by yourself only then; else wait until the reader asks (#705) |

## A post's form data as JSON

A post can be filled in from anything that gives JSON, e.g. an AI with structured outputs.
`@stufftr/plugins/formJson` (also in the CDN bundle) builds the JSON Schema of a manifest's form data and parses JSON in that shape into form data for a composer's `prefill`:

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

Both need the fields' plugins loaded: call `await loadFieldsFor(manifest)` (`@stufftr/plugins/fields`; `ensurePluginsForManifest` of `@stufftr/web` is the same) first.
It loads the fields registered as stubs; composers do it themselves, but a schema built before any composer is shown would leave their fields out.
`StrPost` does too (also in `<str-wiki-page>`), so a page's Markdown text and hashtags show formatted.

Fields get their schema from their plugin's `jsonSchema`; fields without a plugin, or whose `jsonSchema` gives `undefined` (`text`, `textarea`, `number`, `select`, `checkbox`), from their type (`string`, `number`, `boolean`, `enum`, or a list of them, `string[]`).
A plugin without `jsonSchema` is left out: its value's shape isn't known.
With several user-selectable publish formats the schema adds `publishFormat`.
The plugins that have it: `date` (`{ start, end, tzid }`), `hashtag`, `markdown`, `stars`, `identifier`, `links`, `media`, `venue` (a place as text, e.g. "JAM, Bangkok", read back as the first place OpenStreetMap finds at the field's levels; one exact place as `{ name, address }`, so a venue OpenStreetMap lacks is placed at its street address under its own name, without an OSM id), `profile` (`{ name, role }` per person; a name becomes a person only when exactly one profile has it, as tagging notifies them), and `entity`.
`reference` (derived from a text field) and `list` (the user's own lists, not part of the post) have none on purpose.
The picker asks for each entity by what tells it apart: the entity manifest's name field, link fields (written as `r` or `i` tags) and hashtag fields (`t`), e.g. a musician's name, profiles and genres; the hashtags prefill a new page and qualify its slug when the name is taken.
Its `resolve` action looks their pages up by the ids and links first (`i`, `r` tags), then by the name's d-tag (a page with that name but none of the same links is another entity).
Entities without a page stay in the value unlinked (no `a` tag, their ids and links still as the `i` and `r` tags their page would have, so a page created later finds the post; in a plain-text kind a role line with their name and links, see MANIFEST.md) with a `create` suggestion.
A page found this way is marked for the user to check (`match`: by link or by name, and the unlinked value it was): the picker's chip says so, and its preview has "It's them" (`confirmMatch`) and "Not them" (`rejectMatch`: back to its name and links); the publish summary lists those not checked yet.
Entities without a page: the picker shows them with "Create page", prefilled, and when the post is published creates their pages (its `wiki-entity-page` field action, `beforePublish`, `createEntityPage`), which the post then links.
That's always the user's choice: next to the publish button each one has a checkbox, ticked when it has links, unticked for a name alone.
A page of its type published meanwhile with one of its links is linked instead, and a name another page has gets a qualifier (a handle, a genre); when none is free, nothing is published.
A found page missing some of the links gets an `update` suggestion.
In a post's view (`<str-wiki-entity-view>`) each linked page opens in place, and an app with a page of its own for them sets where with `setEntityPageHref((entity, manifest) => href)`: each row then links there ("Open page", `WikiEntityViewMessages`).
Without plugins: `formJsonSchema(manifest, { fieldSchema })` and `parseFormJson` (synchronous) in `@stufftr/manifest/formJson`.

## Views

`registerView({ id, target, tagName })` (`@stufftr/plugins/views`): an element that shows something, by its `target`.
For each target the newest registration wins, so an app can replace a package's.

- `{ kinds }`: a domain package's element for events of its kinds, a custom element with an `address` property (`kind:pubkey:d-tag`) that loads and shows the event.
  A post linking such an event (`nostr:naddr…`) shows it in place of the link (`viewForKind(kind)`).
  The wiki registers `<str-wiki-page>` for 30818, the list plugin `<str-list-view>` for 10003/30003/30000.
- `{ link: (url) => boolean }`: an element for links in a post's text shown richer than a link, a custom element with a `url` property (`viewForLink(url)`).
  The links plugin registers `<str-embed>` for links with a player (YouTube, Spotify, SoundCloud…), so a comment's YouTube link shows its player.
- `{ message }`: a chat's view of typed messages of that type, with `render(context)` making the element (`viewForMessage(type)`, see [In chats](#in-chats)).

## Kind readers

`registerKindReader({ id, kinds, versions?, pick?, values?, place? })` (`@stufftr/plugins/kindReaders`): how a domain reads the posts of its kinds where `StrPost` shows one by its address (#698).
`versions(address, relays)` gives the versions that make up the post, `pick(events)` the one shown (default the newest), `values(event, post)` its values for its post type (default read with the post type's `mapTo`).
The wiki registers one for 30818: every author's version of the page's d-tag, its resolver's pick, its values from its table and tags (`wikiPageAt`).
`place: { geohashLengths?, text? }` says the posts are about places, by their `i` and `g` tags: maps and places' cards ask for them too (`placeKinds()`). `geohashLengths` are the lengths their `g` tags have when not every prefix, `text(event)` what a post says when its content isn't text.
The newest registration for a kind wins, so an app can replace a domain's (`readerForKind(kind)`).

## Kind publishers

`registerKindPublisher({ id, kinds, adjust, check })` (`@stufftr/plugins/kindPublishers`): how a domain publishes the posts of its kinds (Q20 on #698).
`publishPost` builds a post's events from its post type (`mapTo`, `dTagTemplate` and `titleTemplate`, the hooks' tags); then, before signing, each event goes to its kind's publisher: `adjust(event, { post, values, pubkey })` returns the event as published and any events to add.
The wiki registers one for 30818: the page's Djot content with its infobox and lead, from the same values.

`check(event, { post, values, pubkey, editing, relays? })` says whether an event may be published (Q23 on #698): `publishPost` runs it right after building the events and before any hook (next to the `output` check; `checkByKind`).
It returns nothing (fine), `{ refused: message }`, or `{ unknown: message }` when it couldn't tell (a relay didn't answer).
`unknown` never refuses on its own: `StrPost` asks the author ("Publish anyway?", the request's `confirmUnchecked`), headless publishing goes ahead and returns the messages in `warnings`.
A domain's own UI can call the same check earlier, while the author types.
The wiki's refuses a new page (not an edit) whose `d` another entity already uses (`wikiPageCheck`).

`similar(event, { post, values, pubkey, relays? })` finds posts already there that may be the one being published, and returns what to ask the author, naming them, or nothing.
`publishPost` runs it for a new post when the request has `confirmSimilar` to ask with: `StrPost` does ("This may be posted already. Publish anyway?"), except for a post to a private space, which isn't searched for, or with `no-similar` on the post or around it.
The calendar's looks for events of the same page, or that day with the same link or a similar title (`similarEventsText`).
The newest registration for a kind wins (`publisherForKind(kind)`); a stub with `load` loads the module that registers the full one.

## Actions

`registerAction({ id, place?, trigger?, field?, label?, tagName?, input?, output?, needs?, matches?, run?, … })` (`@stufftr/plugins/actions`): behaviour, offered at a **place** or run by a **trigger**.
It declares its contract (`input`: JSON Schema; `output`: `{ events: [{ kind, requiredTags }] }`) and what it needs the user to agree to (`needs.consent`: `sign-events`, `third-party`, `paid`).
A manifest declares the actions it uses (`actions`, see [MANIFEST.md](./MANIFEST.md#actions)); a **field action** (`field: '<plugin id>'`) works for every field of that plugin without a declaration (`fieldActions(pluginId, { trigger } | { place })`).

Places are ids.
The kit's elements render `field-toolbar`, `field-below`, `event-header`, `event-menu`, `composer-menu`, `message-menu` and `entity-create` (`PLACES`, `KnownPlace`).
A package's or app's component that offers actions names its own place `<prefix>:<name>` (`calendar:day`, `list:item-menu`; `CustomPlace`, `isActionPlace` of `@stufftr/manifest/actionTypes`) and renders `actionsAt('calendar:day')`; actions register at it like at any other.

Triggers, each with its own context (typed variants in `@stufftr/plugins/actions`):

- `input` (`ExtractAction`): `run({ field, formData, from? })` returns values to merge into the form data, e.g. hashtags from the text the field is attached to (`from`).
  `prepareFormData(manifest, formData)` of `@stufftr/plugins/attached` runs them before a post is built.
- `beforePublish`, `afterPublish` (`PublishStepAction`): `run({ manifest, formData, pubkey, input, field?, value?, enabled?, events?, publish })`, a step of publishing, e.g. the venue's page or saving to lists.
  Before: returned `tags` go into every event of the post, a returned `value` replaces the item (a linked page).
  It publishes through `publish`, which checks each event against the action's registered output and the declaration's narrowing of it, both, **before** signing: an event outside them is never signed.
  `tagName` is its summary next to the publish button (`.field`, `.value`, `.input`, `.enabled` in; `str-value-changed`, `str-action-choice` out).
  `@stufftr/plugins/publish` runs them: `publishSteps`, `runBeforePublish`, `runAfterPublish`, `publishSummaries`, `contractPublish`.
  `publishPost` of `@stufftr/posts` (what `StrPost` publishes with) runs them; an app that publishes itself (`StrPost`'s `publisher`) calls `runBeforePublish` and `runAfterPublish`.
- `resolve` (`ResolveAction`): `run({ value, field })` turns a value read from JSON into the field's value, with `suggestions` (see [form data as JSON](#a-posts-form-data-as-json)).
- `completion` (`CompletionAction`): completions after `prefix` (e.g. `@` mentions) in the text the field is attached to: `run({ query, field })` gives `{ label, detail?, image?, insert, showAs? }`.
- `paste`, `drop` (`TextEventAction`): on the text the field is attached to, e.g. a pasted photo's upload.

Places:

- `field-below` (`BelowTextAction`): an element under the text the field is attached to, while it is written, e.g. the photos linked in it. It gets `.text` and `.field`, and changes the text with `str-text` (detail: the new text).
- `field-toolbar` (`ToolbarAction`): `buttons(field)` in the toolbar of the text the field is attached to. Their context (and paste and drop's) says whether the post offers "On Wi-Fi only" (`uploadLater`) and whether it can go to a private space, so its files may wait to be encrypted (`encryptFiles`, #790).
  FieldAction: `{ id, icon, label, onClick(ctx), setting?, runLabel?, onDropFiles?, dropLabel? }`; with a `setting` the button opens `<str-field-action-panel>` (a drop zone and a choice, e.g. the media plugin's photo quality).
- `event-header`: a control shown with events made with the manifests `matches` accepts, a custom element with `target` (the event's address, e.g. `30818:<pubkey>:<d-tag>`, or its id) and `manifest` properties.
  With `takesIds: true` a thing without a page (a place) offers it too: `target` is then its `i` value (`osm:node:1`), `url` the page about it and `others` its other ids.
  `StrPost`'s card (in its header), the wiki page's `StrWikiHeader` (next to the title) and the venue view show them (`actionsFor('event-header', manifest)`); the list plugin's Save button, for manifests with `lists`, is one.
- `event-menu`: an item in posts' and the composer's "⋯" menu (`label`, `tagName`, `load?`, `attributes?`, `count?`, `note?`, `publicOnly?`, `offered?`, `run?`) that opens a dialog with the element.
  From a post it gets the post as `event`; from a composer, `component: 'composer'` and `initial` (its post type).
  `count` shows a number after the label; `note(event)` a word about the post, asked each time its menu opens ("Saved").
  `publicOnly: true` offers it only for a published post anyone can read; `offered({ event, menu })` decides itself, asked each time the menu opens.
  With `run({ event, menu })` instead of `tagName` (`MenuAction`) it does something at once, e.g. a download; what it throws is shown.
  An element the post's header offers already (`event-header`) isn't in the menu again.
  `load` loads the element when it's first chosen.
  `no-<id>` on the component, or on anything around it, leaves the item out.
- `person:card`: a button on a person's card (`<str-person>` of `@stufftr/plugin-profile`), for others than the user (`label`, `tagName`, `load?`, `attributes?`).
  It opens the element in a dialog, loaded then, with the person's npub as `to`.
- `message-menu`: an action on chat messages (`MessageAction` of `@stufftr/chat`).
- `entity-create`: a plugin's own "+ Create" form in the entity picker for the entity manifests `matches` accepts, a custom element with `manifest`, `query` and `relays` that dispatches `wiki-entity-created` (`entityCreatorFor(manifest)` of `@stufftr/wiki`).
  The venue plugin registers one for venue pages from OpenStreetMap.
- `composer-menu`: an item in the composer's menu.

`actionsAt(place)` lists the actions at a place, without field actions.

## Components

`registerComponent({ id, version?, input, output, tagName, properties?, events?, slots?, scope?, viewOnly?, wholePage?, offers?, takesMode?, load? })` (`@stufftr/plugins/components`): an element a [dashboard](./MANIFEST.md#dashboards) places by registry id (ADR-0010, ADR-0016, ADR-0022); each platform registers its own implementation under the same id.
Renaming an id or an input is a breaking change.

A spec names a component by its type: `Str` and the registry id without `str-` in PascalCase (`str-date-picker` → `StrDatePicker`; a field `stars` → `StrStars`, #693).
The catalog of `@stufftr/render` is built from these contracts, so they are strict.

```ts
import { registerComponent, strictInput } from '@stufftr/plugins/components';

registerComponent({
  id: 'my-genres',
  tagName: 'my-genre-filter',
  load: () => import('./genreFilter'), // defines the element, when a dashboard first places it
  input: strictInput(
    {
      options: { type: 'array', description: 'The genres to choose from' },
      value: { type: 'string', description: 'The chosen genre' },
    },
    { description: 'A choice of genres for a page of posts' }
  ),
  output: { type: 'object', properties: { value: { type: 'string' } } },
  events: { value: 'my-genre-change' }, // the event's detail has `value`
});
```

- `input`: JSON Schema of an object, strict (`additionalProperties: false`): a prop the schema doesn't name is an error in a spec.
  A prop that takes the reader's own data, such as the open chat, names it: `stores: 'open'`, one of the component's `stores` (below). Unless a manifest may read that data, the rest of the manifest doesn't get the value: see [private values](MANIFEST.md#private-values).
  The component must give such a value to nobody.
  `strictInput(properties, { required?, bindable?, description? })` makes one and marks the props a spec may bind to state with `x-bindable: true` (all, unless `bindable` lists them); `description` says what the component is.
  Give every prop a `description` too: the manifest JSON Schema, editors, AI agents and the docs' component pages show them, and a test of `@stufftr/cdn` fails for a prop without one.
  The pieces several components share are in `@stufftr/plugins/contractSchemas` (`text`, `texts`, `tags`, `postType`, `lockFilters`, `schemaObject`; a list's source as `listSourceInput`, with keys of the component's own in its filters `filtersInput`; its element's properties from `listElementSource` of `@stufftr/manifest/listFilters`).
  Each input is set as the element's property of that name, or as what `properties(input, { id })` returns (`id`: its element's id in the spec, e.g. a tab's id in its tabs).
  Name only what is safe to take from anyone (no HTML, no handlers).
- `stores`: the reader's own data it keeps or shows ([ADR-0033](adr/0033-where-data-is-kept.md)): `path` (`chats/${protocol}/${chat}`, with the placeholders of `alt`) and `data`, each with `label`, `default` and `max` place (`device`, `private`, `community`, `nostr`), `merge` (`newest`, `highest`, `all`), and as needed `by: 'member'`, `text`, `secret`, `readers` (other components or functions; `components` for all, `manifest` for manifests).
  Data several components share is registered once by its package (`registerStores` of `@stufftr/local`); a component names it in `uses`: `['services/map']`.
- `output` and `events`: the event an output comes with; its value is `event.detail[<output>]`.
  An event without an output is a gesture a spec can handle in `on` (a button's `press`).
- `slots`: where its children go (`default` for `children`, others by name, as `StrSplit`'s `start` and `end`).
- `scope`: `post` or `dashboard` for a component with its own state (`StrPost`, `StrDashboard`).
- `wholePage`: the props with which it changes the whole page (`StrThemeEditor`'s `apply` and `looks`); an element with one is drawn only where the manifest is the page, not inside an app or another manifest.
- `offers`: with `wholePage`, it is drawn there too, with its `embedded` property set: it changes nothing then, and may offer the app something (`StrThemeEditor` its looks).
- `viewOnly`: it shows posts and has no part in composing one (a feed, an agenda): drawn as nothing in compose mode.
- `takesMode`: it gets the mode it's drawn in as `mode` (`compose`, `edit`, `view`), as a post does: `StrDisclosure` shows its content open in view mode.
- `version`: its contract's version, default `"0.1"`; a breaking change raises it and registers a migration ([contracts](#contracts)).
- A component takes an unset input back to what the element had.
  Let it load its own data.
- `getComponent`, `loadComponent`, `listComponents`, `onComponentsChange(listener)` read the registry.
- `listActions` and `onActionsChange` (`@stufftr/plugins/actions`) read the actions a spec may name.

| Registered by | Ids |
| --- | --- |
| `@stufftr/web/components` | Layout: `str-split`, `str-tabs`, `str-menu`, `str-app-nav`, `str-section`, `str-drawer`. Controls: `str-button`, `str-combo`, `str-date-picker`. The reader's device: `str-post-local`. Posts: `str-feed`, `str-gallery` (composing is `StrPost`'s, `str-post` with `postType`) |
| `@stufftr/render/renderComponents` (contracts) and `@stufftr/web/components` (their elements) | `str-post` (`StrPost`, element `<str-post>`), `str-dashboard`, `str-aggregate` |
| `@stufftr/web/built-in-fields` | The built-in inputs as fields: `text`, `number`, `select` (`options` `[{ value, label }]`), `checkbox` (`StrText`, `StrNumber`, `StrSelect`, `StrCheckbox`); `BUILT_IN_FIELDS` |
| `@stufftr/calendar/components` | `str-agenda`, `str-event` |
| `@stufftr/chat/components` | `str-chat`, `str-chat-panel` |
| `@stufftr/map/components` | `str-map`, `str-map-settings` |
| `@stufftr/article/components` | `str-article` |
| `@stufftr/list/components` | `str-list-view` |
| `@stufftr/wiki/components` | `str-wiki-page` |

| Id | Inputs | Outputs |
| --- | --- | --- |
| `str-split` | `orientation`, `startSize`, `endSize`, `startMin`, `endMin`, `startMax`, `endMax`, `fixed`, `collapsible`, `collapsed`; slots `start`, `end` | `collapsed` |
| `str-tabs` | `tabs` (`[{ id, label, icon?, disabled? }]`, or `StrSection` children), `selected`, `align`; a slot per tab id | `selected` |
| `str-menu` | `selected`; its `StrSection` children as a menu beside them (`<str-section-menu>`), sub-sections as sub-entries | `selected` |
| `str-app-nav` | `chats`, `manifests` (`[{ src, label?, icon? }]`), `chat`, `manifest`, `section`, `post`, `pinned`, `folded` | `chat`, `manifest`, `section`, `post`, `pinned`, `folded` |
| `str-section` | `label`, `icon`, `disabled`; its children are its content; its element id is its anchor and its id in `selected` | |
| `str-button` | `label`, `icon`, `variant` (`filled`, `outlined`, `text`), `disabled`; event `press` | |
| `str-drawer` | `items` (as `tabs`), `selected`, `open`, `position`, `label`, `keepOpen` | `selected`, `open` |
| `str-combo` | `options` (texts, or `{ value, label?, group? }`), `value`, `single`, `label`, `placeholder`, `hint`, `disabled` | `value` |
| `str-date-picker` | `value`, `min`, `max` (`YYYY-MM-DD`), `dialog`, `label`, `placeholder`, `hint`, `disabled` | `value` |
| `str-feed` | `postType` (a manifest's address: posts with its label), `manifests` (manifest ids), `links` (addresses or ids the posts link to), `filters`, `place`, `kinds`, `ids`, `search`, `since`, `until`, `limit`, `manifest` (address), `commentsEnabled`, `reactionsEnabled`, `relays`, `lockFilters`; view only; the reader can remove and change its filters ([#700](https://stufftr.org/kit/docs/guide/posts#removable-filters)) | |
| `str-gallery` | As `str-feed` (no comments or reactions), and `self`: an address or event id whose own media come first (on an entity page `/host/event`); shows the posts' photos and videos (`<str-post-gallery>`, with `<str-media-gallery>` of `@stufftr/plugin-media`, loaded by its stub); view only | |
| `str-post` | A post's scope: its fields as children, and its contract: `rules` (names of the envelope's, or rules written whole), `output`, `publishFormats`, `actions`, `linkManifest`, `lists`, `listType`, `wikiConfig`, `constants`, `alt`; `postType` (a manifest's address: that post type's body); in view mode one post by `address`, with `thread`, `hideSections`, `relays`; event `submit` (runs `publish` unless `on.submit` says otherwise) | |
| `str-aggregate` | `aggregate` (its numbers), `postType`, `manifests`, `links`, `filters`, `place`, `kinds` (its own query for all of the source's posts), `maxEvents` (default 500; a count then shows as "500+"), `hideEmpty`, `relays`; view only | `result` (the numbers by `as`) |
| `str-dashboard` | `src` (a manifest's address), `section`, `relays`: another manifest, with its own state | |
| `str-agenda` | `postType`, `manifests`, `links` (as `str-feed`), `from`, `days`, `view`, `timeZone`, `eventZones`, `filters` (with `rsvp`), `place`, `kinds`, `relays`, `lockFilters`; view only; removable filters as `str-feed` | `from`, `view` |
| `str-event`, `str-article` | `address`, `thread`, `relays` | |
| `str-list-view` | `address` (without it the reader's own lists), `types`, `create` (`standard`, `all`), `relays` | |
| `str-chat` | `conversation` (its id), `heading`, `mode`; nothing out: which chat is open is the reader's own | |
| `str-chat-panel` | `layout`, `create`, `mode`; nothing out | |
| `str-post-local`, `str-map-settings` | none | |
| `str-wiki-page` | `address` or `entityId`, `hideSections`, `relays` | |

`filters` and `place` are the same in every list: [Filters](MANIFEST.md#filters).
These modules register stubs: an element loads when a dashboard places it.
Each domain's `/web` registers its own too.

## Entity manifests

Plugins resolve entity manifests through `@stufftr/manifest/registered` instead of depending on the wiki package: `resolveManifestRef(ref)` gives one from a registered id, a `30078:` address or the manifest itself; `getManifest(ref)` a known one; `registerManifest(manifest)` registers one.
The list field uses it for the lists of the venue it saves.

Fields meet through the manifest and the publish steps: the declared `create-venue-page` action links the venue's page, `runBeforePublish` puts it into the form data (`wikiEntity`), and the list field's `list-save` field action (`afterPublish`) saves what its `saveField` holds.
Neither plugin knows the other.

## Built-in field plugins

Each component's props are listed in [MANIFEST.md](./MANIFEST.md#component-props).
When a plugin reads a new prop, add it there.

| Package                        | ID          | Type     | Description                                                                      |
| ------------------------------ | ----------- | -------- | -------------------------------------------------------------------------------- |
| `@stufftr/plugin-stars`     | `stars`     | `number` | Interactive star rating (its number of stars: the schema's `maximum`)                    |
| `@stufftr/plugin-stars`     | `chapter-ratings` | `object` | Points for the chapters of a review, read from the text it is attached to |
| `@stufftr/plugin-group`     | `group`     | `object`, `object[]` | A field made of fields ([groups](./MANIFEST.md#groups)): a form per row with Add, Move and Remove, a table in views, each cell by its field's own plugin |
| `@stufftr/plugin-spec`      | `spec`      | `object[]` | A manifest's body (#560): `<str-spec-editor>` as its input, a read-only tree as its view; its `check` runs `checkManifest` (fatal issues block, the rest are warnings) |
| `@stufftr/plugin-geo`       | `geo`       | `geo`    | Map location picker using `@stufftr/map` (NIP-52 geohash; servers and tiles by its `configureMap`), "Use my location" on the map; a place picked from the search comes with its name (`str-value-changed` `detail.label`); `.messages` (`DEFAULT_GEO_MESSAGES`) |
| `@stufftr/plugin-date`      | `date`      | `date`   | Date or date and time with time zone; on NIP-52 calendar events (31922/31923) also `end`, `start_tzid`/`end_tzid` and `D` day tags (the events themselves: `@stufftr/calendar`). Text overridable through `messages` (`DateMessages`, `DEFAULT_DATE_MESSAGES`) |
| `@stufftr/plugin-qr`        | `qr`        | `string[]` | QR codes of payment and share URIs (`lightning:`, `bitcoin:`, `nostr:`, `https:`), made locally (`qrSvg`), with Copy and an Open link |
| `@stufftr/plugin-payment`  | `payment`   | `string[]` | Ways to pay as a registry of methods: Lightning (LNURL-pay, NIP-57 zaps with the receipt checked, WebLN or a QR code), on-chain Bitcoin (QR with an amount); apps add methods with `registerPaymentMethod` |
| `@stufftr/plugin-links`    | `links`     | `string[]`, `object[]` | Links (`string[]`) or entries with a label, icon and description (`object[]`), shown as their JSON rule says: players (YouTube, Spotify, SoundCloud, Vimeo, Bandcamp; a "Play" button first, the provider loads on click), sites' buttons in their colours, QR codes or links; a ⋯ menu per link (QR, copy, share, open); a profile's link is written in one form |
| `@stufftr/plugin-profile`   | `profile`   | `profile[]` | People picker: search profiles (NIP-50) or paste an npub, a role each; `p` tags `["p", pubkey, relay, role]` (NIP-52 participants). Text overridable through `messages` (`ProfileMessages`) |
| `@stufftr/plugin-venue`     | `venue`     | `geo[]`    | OSM venue search + NIP-73 identity tags; wraps `plugin-geo`                      |
| `@stufftr/plugin-media`     | `media`     | `string[]` | Multi-file upload: the user's Blossom servers, then nostr.build (NIP-98); `imeta` tags; paste/drop on textarea via `attachTo`; `<str-media-input>` and the text field's Add media panel choose files the same way (`<str-drop-zone>`, its button named by `accept`: `chooseLabel`) and offer the photo quality as `<str-choice-list>`; `defer` on `<str-media-input>` keeps the files instead (shrunk, `deferFile` in `/browser`: a local URL each, `deferredFile(url)` gives the file back, `releaseDeferred(url)`) for an app that sends them itself, e.g. encrypted in a chat; `keepFiles(files, config, waiting)` keeps files the same way from an app's own picker, paste or drop |
| `@stufftr/plugin-markdown`  | `markdown`  | `string` | Markdown editor: `<str-markdown-input>` is the formatting toolbar (`<str-markdown-toolbar>`, `/web/toolbar`) over the visual editor (`<str-markdown-wysiwyg>`, `/web/wysiwyg`: the text as readers see it), with a switch to the Markdown editor (`<str-markdown-live>`, `/web/live`: the signs shown faint); the field's `defaultMode` chooses the first; the view and the main entry's `renderMarkdown(text)` give safe HTML (raw HTML shown as text, no script links), for text from anyone (`{ images: false }` links images instead of loading them). Main entry: `formatMarkdown({ text, start, end }, format)` wraps or unwraps a text box's selection (`MARKDOWN_FORMATS`: bold, italic, strike, code, h1–h3, quote, list, numbered, link, rule), `MARKDOWN_FORMAT_INFO` (each one's icon, shortcut and group) and `DEFAULT_MARKDOWN_TOOLBAR_MESSAGES` for any toolbar, `shortcutFormat(keyEvent)` maps Ctrl/⌘ B, I, E, K, Shift X; `markdownRuns(text)` splits Markdown into runs with their marks (headings by level, list items, images, rules), `markdownText(text)` is the text without its signs (for previews and notifications); `markdownFromHtml(node)` writes Markdown from the visual editor's HTML. `<str-markdown-toolbar>`: `formats` (which, default all), `messages`, fires `markdown-format`; `<str-markdown-wysiwyg>` (the chat's text box): `value`, `placeholder`, `names`, `messages`, `format(format)`, fires `input`; as a `<str-search-list>`'s field (`for`) it passes the list's ARIA attributes on to its editable area as element references (`ariaActiveDescendantElement`), so screen readers reach the active option across its shadow root; Markdown signs typed at a line's start make blocks (`# `, `- `, `1. `, `> `, `---` and Enter) and pasted Markdown shows formatted; `<str-markdown-live>`: `value`, `placeholder`, `names` (shows a `nostr:npub1…` mention as a name, deleted as one; pasted npubs become mentions), `format(format)`, fires `input` |
| `@stufftr/plugin-hashtag`   | `hashtag`   | `string[]` | Hashtag array input; auto-extracts from target field when `attachTo` is set      |
| `@stufftr/plugin-reference` | `reference` | `string[]` | URL/nostr reference list: an `https://` URL or a NIP-21 URI (`nostr:npub1…`, `nevent1…`, `naddr1…`, `note1…`) per item, written as `r`, `p`, `q` and `a` tags; auto-extracts from target field when `attachTo` is set (`referencesFromText`); a value stored as JSON before list types is read as a list (`referenceList`) |
| `@stufftr/plugin-identifier` | `identifier` | `string` | External identifier (NIP-73 `i` tag), e.g. an ISBN, with an optional fixed prefix |
| `@stufftr/list` | `list` | `string[]` | Pick lists (NIP-51 bookmark sets) to save what a field holds (the `saveField` prop: a wiki entity, a place) or the post to, after publishing (its `list-save` field action, `afterPublish`); adds Save to events made with manifests that have `lists` (an action at `event-header`) |
| `@stufftr/plugin-wiki-entity` | `entity` | `ref[]` | Search, pick and create wiki entities (NIP-54) in `<str-entity>`; links the post with an `a` tag. Its text is overridable through the `messages` property (`WikiEntityMessages`, defaults in `DEFAULT_WIKI_ENTITY_MESSAGES`) |

## In chats

[`@stufftr/chat`](./packages/chat/README.md) uses field plugins in messages: a value (a rating, a place, a date) is entered with the plugin's input and shown with its view.
An app adds its own message types with `registerView({ id, target: { message: type }, render })` and actions on messages with `registerAction({ id, place: 'message-menu', … })`.

## Custom Field Types

The `FieldType` union supports one value, `'string' | 'number' | 'boolean' | 'enum' | 'geo' | 'ref' | 'date' | 'profile' | 'object'`, and a list of each, `'string[]'`, `'geo[]'`, … (#651).
`'object'` is for a plugin's structured value (e.g. `plugin-links`' entries): core only checks that it is an object, the plugin's `check` checks the rest.

A plugin that takes several values holds a list (`media`, `hashtag`, `list`, `profile`, `qr`, `payment`, `venue`, `entity`), also when its field allows one (`maxItems: 1` in the value schema): its `type` is the list type, its input dispatches a list, and readers give it one.
`allowsSeveral(field)`, `canAddItem(field, count)`, `isListField(field)` and `listValue(value)` of `@stufftr/manifest/valueSchema` say what the field takes and read a single value (an old post's) as the list of it.
A field whose type doesn't fit its plugin's is a load issue (`plugin-type`).

If your plugin needs a custom type that doesn't fit these, you have two options:

1. **Use an existing type with a custom plugin** — e.g. store color as `string` in a field of type `StrColorPicker` (the plugin `color-picker`).
   The plugin handles input/view rendering, and the string value is stored in a Nostr tag as-is.

2. **Use `serializeValue`/`deserializeValue`** — For complex structures, use `type: 'string'` in the manifest but have your plugin serialize to/from a structured format (JSON, comma-separated, etc.).
   The geo plugin does this: type is `'geo'` but the tag value is `"lat,lon"`.

The coordinator calls `serializeTagValue()` which handles primitives and known objects (like `{lat, lon}`).
For completely novel structures, your plugin's `serializeValue` ensures proper tag storage, and `deserializeValue` reconstructs the typed value when viewing.

<!-- #endregion body -->
