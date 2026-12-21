# @stufftr/ui

The visual language of stufftr: Material 3 style design tokens and shared UI primitives, used by every component (`@stufftr/web`, the domain packages, the field plugins' `/web` entries) and by apps.
Pages customize it on three levels: tokens, `::part()`, and full style overrides.

The main entry has no dependencies at all, `/web` needs only Lit.
The layout and control elements (`split`, `drawer`, `tabs`, `date-picker`, `combo`) wrap Ignite UI for Web Components (MIT; [ADR-0021](../../adr/0021-ignite-ui-wrapped.md)), which loads when one of them is on the page.

| Entry | Contents |
|---|---|
| `@stufftr/ui` | Tokens as data and as CSS, the primitives as CSS, class and part names, the style overrides registry, color scheme choice, where a panel opens beside its button (`placePanel`), [keeping values](#keeping-values) (`registerKeeper`, `readKept`, `writeKept`; `local` built in) and the user's say over where (`writeKeptValue`, `keepChoices`, `setKeepPrompt`). No Lit, React or DOM. |
| `@stufftr/ui/web` | Lit styles for shadow DOM (`strStyles`), `StrElement` (the components' base class), `installTokens`, `followColorScheme`, `setSignerColorScheme`. |
| `@stufftr/ui/web/dialog` | `<str-dialog>`: a modal dialog with a title, Close and its content. |
| `@stufftr/ui/web/confirm-dialog` | `<str-confirm-dialog>`: asks before an action: a message, Cancel and the primary action (`variant="danger"`); fires `str-confirm` and `str-cancel`. |
| `@stufftr/ui/web/prompt-dialog` | `<str-prompt-dialog>`: asks for one value: a heading, one text input, Cancel and the primary action; fires `str-submit` (`{ value }`) and `str-cancel`. |
| `@stufftr/ui/web/lightbox` | `<str-lightbox>`: photos and videos large, one at a time, with previous and next. |
| `@stufftr/ui/web/event-data` | `<str-event-data>`: an event's data: `.facts` (`{ label, value, code?, copy? }`), `.tags`, `.json`, `.signature`. |
| `@stufftr/ui/web/button` | `<str-button>`: the button primitive as an element, for components drawn from data (a manifest's `StrButton`). |
| `@stufftr/ui/web/copy` | `<str-copy>`: a button that copies text and says so (`variant`: `outlined`, `filled`, `tonal`, `text`); `copyText(text)`. |
| `@stufftr/ui/web/dialog-button` | `<str-dialog-button>`: a button that opens its children in a dialog. |
| `@stufftr/ui/web/menu-button` | `<str-menu-button>`: a ⋯ button that opens a menu of its children; fires `str-open` when it opens; an item whose click calls `preventDefault()` keeps it open. |
| `@stufftr/ui/web/popover-panel` | `<str-popover-panel>`: a panel beside its button in the page's top layer (`anchor`, `open`, `align`, `light-dismiss`); fires `str-popover-panel-close`. |
| `@stufftr/ui/web/search-list` | `<str-search-list>`: the results of a search as you type under a text field (`for`), with one keyboard behaviour (↑/↓, Enter, Escape); fires `str-search-list-pick` and `str-search-list-close`. |
| `@stufftr/ui/web/account-switcher` | `<str-account-switcher>`: the active account, and a list to switch between them. |
| `@stufftr/ui/web/snackbar` | `<str-snackbar>`: a transient status bar at the bottom of the screen with an optional action (e.g. Undo) and hover/focus-paused timeout. |
| `@stufftr/ui/web/split` | `<str-split>`: two panes with a bar to resize them. |
| `@stufftr/ui/web/drawer` | `<str-drawer>`: a navigation drawer, over the page or in it. |
| `@stufftr/ui/web/segmented` | `<str-segmented>`: one of a few options as a row of buttons (`aria-pressed`): `.options` (`{ value, label }`), `value`, `label` (the group's name); fires `str-segmented-change` (`{ value }`). |
| `@stufftr/ui/web/removable-chip` | `<str-removable-chip>`: a chip the reader can remove (a filter, a picked person, a tag, a staged file): `label`, `value`, `locked`, a `start` slot; fires `str-remove` (`{ label, value }`). |
| `@stufftr/ui/web/tabs` | `<str-tabs>`: one of several panels, and `<str-tab>`: one of them (`@stufftr/ui/web/tab`). |
| `@stufftr/ui/web/tree` | `<str-tree>`: items in a tree, one picked (Ignite UI's tree): `.items` (`{ id, label, note?, badges?, children? }`), `selected`, `label`; fires `str-select` (`{ selected }`). |
| `@stufftr/ui/web/disclosure` | `<str-disclosure>`: content behind a header that opens and closes it (Ignite UI's expansion panel): `label`, `open`; its children are the content; fires `str-toggle` (`{ open }`). |
| `@stufftr/ui/web/grid` | `<str-grid>`: its children side by side in responsive columns (about 16rem wide at least, one on a phone), each drawn as a card (it gives each the `str-card` class). |
| `@stufftr/ui/web/date-picker` | `<str-date-picker>`: a calendar date. |
| `@stufftr/ui/web/combo` | `<str-combo>`: one or more options, found by typing. |
| `@stufftr/ui/web/theme` | `applyTheme(theme, target?)`: a [theme](#themes) on the page or a part of it; `applyPageTheme(theme)`: the page's theme, one at a time. |
| `@stufftr/ui/web/theme-editor` | `<str-theme-editor>`: edits a [theme](#themes), copies it as JSON and CSS; `mode="compact"` is a light/dark/presets switch with Customize; `apply` puts it on the page (`preview` or `page`), `keep` keeps it; fires `str-theme-change` (`{ theme }`). |
| `@stufftr/ui/web/keep-prompt` | `<str-keep-prompt>`: asks the user before a value first leaves this device (where it goes, who can read it); `ensureKeepPrompt()`. |
| `@stufftr/ui/web/kept-data` | `<str-kept-data>`: where the user keeps their data, page by page, a switch each. |
| `@stufftr/ui/tokens.css` | The tokens, for any page. |
| `@stufftr/ui/ui.css` | Tokens and primitives, for apps and plain HTML. |

Other UI targets (a React entry, React Native, another UI library) can build on the main entry: the tokens are data (`resolveTokens`), not only CSS.

### Pinned stylesheets

The Pages site serves the latest `ui.css` and `tokens.css` at its root (`https://stufftr-org.github.io/kit/ui.css`), and each release at `/ui/<version>/` with `SHA256SUMS` (for `sha256sum -c`) and `integrity.json` (the SRI hashes for `<link integrity>`).
A release never changes, so a page or another repo can pin it:

```html
<link
  rel="stylesheet"
  href="https://stufftr-org.github.io/kit/ui/0.2.0/ui.css"
  integrity="sha384-48FPSD76Qc5my6BaoDAoOOWdJQDnwyNehqfMUeO4CdiYCrxU5v7EmaB3ZG75T/X8"
  crossorigin="anonymous"
/>
```

```bash
curl -fsSLO https://stufftr-org.github.io/kit/ui/0.2.0/ui.css
curl -fsSLO https://stufftr-org.github.io/kit/ui/0.2.0/tokens.css
curl -fsSL https://stufftr-org.github.io/kit/ui/0.2.0/SHA256SUMS | sha256sum -c
```

Releases: 0.2.0 and later use the `str-` classes, `--str-*` tokens and the `str` cascade layer (ADR-0017); 0.1.0 is the last with the old `np-` names.
The releases are committed in `packages/ui/releases/<version>/`.
To release changed styles, bump the version in `packages/ui/package.json` and run `pnpm ui:release` (it refuses to change a released version); `pnpm test` checks every release against its sums.

## Tokens

All tokens are CSS custom properties named `--str-*`.
They sit in the cascade layer `str.tokens`, so a page's own (unlayered) CSS always wins, wherever it is loaded.
The components install them into the document when they connect; apps may load `tokens.css` or `ui.css` themselves.

```css
/* Brand: a few tokens restyle every component */
:root {
  --str-color-primary: #0b57d0;
  --str-font-size: 15px;
  --str-radius: 12px;
}

/* The dark theme has its own values */
.dark {
  --str-color-primary: #a8c7fa;
}
```

### Color roles

`--str-color-<role>`, light values on `:root`, dark values under `.dark` (a `dark` class on any ancestor, as before):

- **Accents**: `primary`, `secondary`, `tertiary`, `error`, `success`, `warning`, `info`, each with `on-<accent>` (text on it).
  `<accent>-container` and `on-<accent>-container` are derived from the accent (`color-mix`), so setting `--str-color-primary` also changes its container.
- **Surfaces**: `surface`, `surface-container-lowest`, `-low`, `surface-container`, `-high`, `-highest`, `on-surface`, `on-surface-variant`, `inverse-surface`, `inverse-on-surface`.
- **Lines**: `outline`, `outline-variant`.
- **Others**: `rating` (stars), `scrim`, `on-scrim` (text on images), `shadow`.

Colors derive from five seeds, `--str-seed-primary`, `-secondary`, `-tertiary`, `-surface` and `-gray`: the palette (`--ig-<color>-50` … `-900`, the one Ignite UI uses) is computed from them and the roles from the palette.
Setting a seed changes everything made of it; setting one role (`--str-color-primary`) still works and reaches the wrapped components too.

### Type, shape, spacing, motion

| Input | Default | Derived |
|---|---|---|
| `--str-font-size` | `14px` | `--str-text-xs`, `-sm`, `-md`, `-lg`, `-xl`, `-2xl` (11, 12, 14, 16, 18, 24px) |
| `--str-font-family`, `--str-font-family-mono`, `--str-line-height` | system fonts, `1.5` | |
| `--str-radius` | `8px` | `--str-radius-xs`, `-sm`, `-md`, `-lg` (4, 8, 12, 16px), `--str-radius-full` |
| `--str-space` | `4px` | `--str-space-1` … `-6`, `-8` (multiples) |
| | | `--str-elevation-1`, `-2`, `-3`, `--str-focus-ring`, `--str-motion-duration`, `--str-motion-easing` |

Derived tokens are computed where they are declared: on `:root`, on `.dark`, and on any element with the class `str-theme`.
To theme only a part of the page, set the inputs on a container with `class="str-theme"`.

### Themes

A theme is data: what a site or a community may set.
It styles the primitives and the wrapped components alike.

```ts
import { applyTheme } from '@stufftr/ui/web/theme';

const remove = applyTheme({
  design: 'bootstrap', // material (default), fluent, bootstrap, indigo
  scheme: 'auto', // light, dark; without it the app decides
  seeds: { primary: '#c00', surface: '#fffbe8' },
  darkSeeds: { primary: '#f88' }, // default: made from `seeds`
  font: 'Courier Prime, monospace', // the page loads it
  fontSize: 15,
  roundness: 0, // 0 square, 0.5 as designed, 1 round
  elevation: 0, // shadows: 0 flat, 1 as designed, up to 3
  size: 'large', // small, medium, large
  spacing: 1.2, // 0.5 to 2
  parts: { 'str-post-form': { media: { filter: 'grayscale(1)' } } },
});
```

`applyTheme(theme, element)` themes only that element and what's in it.
Taken off, a theme that set light or dark leaves the `dark` class as it found it.
`applyPageTheme(theme)` puts on the page's theme: the one that stays (`<str-theme-editor apply="page">`); it replaces the page theme put on before.
Error, warning, success and info colors stay fixed.
A theme may come from anyone: `parseTheme(value)` keeps only valid values (hex colors, font names, numbers in range, part styles that can't load files or move over the page), and `applyTheme` and `themeCss(theme, selector?)` (the same as CSS text, e.g. for a server) check it themselves.

Editing a theme, for an editor in any UI library (`<str-theme-editor>` is one), with pure functions that return checked themes:

- `themeControls(theme)`: the values its controls show, the defaults (`themeDefaults`) where the theme has none, seeds as `#rrggbb`.
- `setThemeValue(theme, key, value)` (`design`, `scheme`, `font`, `fontSize`, `roundness`, `elevation`, `size`, `spacing`; `''` or `undefined` takes it out), `setThemeSeed(theme, name, color)`.
- `themeJson(theme)` and `parseThemeJson(text)` (`{ ok: true, theme }`, or `{ ok: false, error: 'json' | 'object' }`): the theme as JSON text and back.
- `themeFonts`: a few font family lists to offer.

### Locale

```ts
import { setLocale } from '@stufftr/ui';
setLocale('cs'); // undefined: follow the browser again
```

The date picker's dates and the wrapped components' built-in texts follow it.
Our own texts stay in each component's `messages`.

### Tokens as data

```ts
import { resolveTokens, overridesCss, tokensCss, uiCss } from '@stufftr/ui';

const dark = resolveTokens('dark', { color: { primary: '#a8c7fa' }, fontSize: 16 });
dark.color['primary-container']; // a hex value, mixed like the CSS does
dark.text.lg; // 18 (px)

overridesCss({ color: { primary: '#0b57d0' }, radius: 12 });
// ':root {\n  --str-color-primary: #0b57d0;\n  --str-radius: 12px;\n}\n'
```

`colorTokens`, `typeScale`, `radiusScale`, `spaceScale`, `elevationTokens` and `motionTokens` are the raw data; `tokensCss()` and `uiCss()` the generated stylesheets.

## Primitives

The shared building blocks, styled only through `str-` classes (never bare elements), in the cascade layer `str.primitives`.
Modifiers are extra classes.

| Primitive | Classes |
|---|---|
| Button | `str-button` (outlined) + `str-filled`, `str-tonal`, `str-outlined`, `str-text`, `str-danger`, `str-small`; `str-icon-button` (+ `str-filled`) with an `str-icon` |
| Text field | `str-field` (wrapper), `str-label` (+ `str-required`), `str-input` (input, textarea, select with its own arrow; `aria-invalid` or `str-invalid`), `str-hint`, `str-field-error`, `str-checkbox` |
| Chip, badge | `str-chip` (+ `str-selected` or `aria-pressed`), `str-badge` + `str-primary`, `str-success`, `str-warning`, `str-error`, `str-info`, `str-tertiary` |
| Containers | `str-card` (+ `str-outlined`, `str-elevated`; a header row: `str-card-header` with `str-card-icon`, `str-card-title`, `str-card-subtitle`), `str-list`, `str-list-item`, `str-divider` |
| Dialog, menu | `str-dialog` (on `<dialog>`), `str-dialog-header`, `str-dialog-title`, `str-dialog-body`, `str-dialog-actions`; `str-menu`, `str-menu-item` |
| Choice | `str-segmented` + `str-segment`, `str-tabs` + `str-tab` (selected: `aria-pressed`, `aria-selected` or `str-selected`) |
| Messages | `str-message` + `str-error`, `str-success`, `str-warning`, `str-info`; `str-empty`, `str-loading`, `str-progress`; `str-snackbar` (a short message at the bottom of the screen, with its actions) |
| Others | `str-app` (page background and text), `str-headline`, `str-title`, `str-avatar`, `str-toolbar`, `str-spacer` |

The class names are also data: `strClass` and `strModifier`.

**Icons.** `strIcons` (main entry) are SVG paths of [Material Symbols](https://fonts.google.com/icons) (Outlined, weight 400, Apache 2.0) on their grid (`NP_ICON_VIEW_BOX`, `0 -960 960 960`), drawn in `currentColor`: `add`, `send`, `close`, `bold`, `italic`, `strike`, `code`, `heading`, `quote`, `list`, `numbered`, `link`, `rule`, `image`, `file`, `upload`, `camera`, `more`, `format`, `location`, `date`, `star`, `place`, `tag`, `payment`.
`pnpm icons` writes them from the `@material-symbols/svg-400` package: a new icon is a name added in `scripts/icons.mjs`.
`iconSvg(name)` gives the markup, `icon(name)` of `/web` a Lit template (`iconOrText(value)`: the icon if `value` names one, else the text, e.g. an emoji); both have the class `str-icon` (1.25em, follows the font size) and are hidden from screen readers, so the button around one needs a name (`aria-label`).
A filled round button: `str-icon-button str-filled`.

```html
<link rel="stylesheet" href="https://unpkg.com/@stufftr/ui/dist/ui.css" />
<button class="str-button str-filled">Publish</button>
<div class="str-message str-error">Couldn't reach the relays</div>
```

## Parts

Components expose their key elements as parts with the same names everywhere, so one `::part()` rule styles them all (`strPart`):

`container`, `card`, `header`, `title`, `content`, `footer`, `actions`, `button`, `primary` (the main action, next to `button`), `input`, `label`, `hint`, `error`, `chip`, `badge`, `dialog`, `menu`, `avatar`, `media`.

```css
str-post-form::part(card) {
  border-left: 4px solid var(--str-color-primary);
}
str-post-form::part(primary) {
  text-transform: uppercase;
}
```

A component inside another forwards the parts (`exportparts=${strExportParts}`), so a rule on `str-calendar-event` reaches the post inside it.

## Style overrides

The "go crazy" level: add CSS to a component, or replace all its styles, by tag name or `'*'` for every component.
It also applies to components already on the page.

```ts
import { clearStyles, registerStyles, unstyled } from '@stufftr/ui';

// Added after the component's own styles
const remove = registerStyles('str-post-form', '.str-button { letter-spacing: 0.05em; }');

// Replace everything: start from the component's bare HTML
registerStyles('*', myDesignSystemCss, { mode: 'replace' });
unstyled('str-post-feed'); // no styles at all

remove(); // undo one entry
clearStyles(); // undo all
```

## Color scheme

```ts
import { type ColorScheme, parseColorScheme } from '@stufftr/ui';
import { followColorScheme } from '@stufftr/ui/web';

const stop = followColorScheme(parseColorScheme(localStorage.getItem('theme'))); // 'system' follows the OS
```

`followColorScheme(scheme, target = document.documentElement)` puts the `dark` class on the target and, for `'system'`, keeps following `prefers-color-scheme`.
`isDarkScheme` is the pure decision.

With nostr-shard-signer on the page, its sign-in widget follows the scheme too.
If its script loads after `followColorScheme` ran, call `setSignerColorScheme(scheme)` once it has loaded.

## Clipboard

`copyText(text)` copies text to the clipboard (`Promise<boolean>`: false when the browser refuses or has none), without Lit; `<str-copy>` of `/web` builds on it.

## Keeping values

Where a value is kept (a reader's theme, a dashboard's state, #713) is proposed by the manifest (`persist`, see [MANIFEST.md](../../MANIFEST.md)) or chosen by the app, by a target's name; a component that keeps something only names it.
The user has the final say: nothing leaves this device before they agreed.
Proposed in [ADR-0025](../../adr/0025-keeping-values.md).

```ts
import { readKept, registerKeeper, writeKept } from '@stufftr/ui';

await writeKept('local', 'theme', { scheme: 'dark' }); // { success: true, data: undefined }
const kept = await readKept('local', 'theme'); // { success: true, data: { scheme: 'dark' } }

// An app's own place: anything with read and write by key
registerKeeper('my-server', {
  read: async (key) => ({ success: true, data: await myApi.get(key) }),
  write: async (key, value) => ({ success: true, data: await myApi.put(key, value) }),
});
```

- A keeper is `{ read(key), write(key, value) }`, async, with results (`{ success, data }` or `{ success: false, error }`, the shape of `@stufftr/core`'s `Result`); values are JSON.
  Optional: `writeAll(values)` (several keys in one write, e.g. one signed event; `writeKeptAll(target, values)` uses it, else one `write` each), `explicit` (written only on the user's explicit action, e.g. "Use for all apps": each write may sign, encrypt and prompt), `shared` (its keys are the settings all the user's apps share: evolustr's `theme`, `language`, `fontScale`, `density`, …, and new keys as `x-<vendor>-<name>`), `reach` (who can read it, `KeepReach`), `group` (a community's name, for the question: "Members of <group> will see this").
  `readKept` and `writeKept` fail as a result when no keeper has the target, or when it throws.
- `local`: built in, this device's `localStorage`, each value as JSON under `stufftr:kept:<key>` (`localKeeper(storage?, prefix?)` makes another); without storage it reads nothing and writing fails.
- `space:private` and `nostr` are registered by `@stufftr/local` (`startEvolustrSync()` registers `space:private`, `registerNostrKeeper()` `nostr`): see its README.
- `space:community:<id>` (`communityTarget(id)`; `COMMUNITY_KEEPER` is `space:community`): the group space a page runs in, one target per space, which `@stufftr/local/browser` registers for each group space the page opens with its keys (`ensureCommunityKeepers()`), with the group's name as `group`.
  `@stufftr/render` turns a page's `space:community` into the one its host names (`/host/space`).
  `nostr` is the settings all the user's apps share (evolustr's settings event): any app they let decrypt reads it, so it is for harmless preferences only, never for anything private; it is `explicit` and `shared`.
  It is never written with a page's values (Q30 on #713): `writeKeptValue` keeps those on this device, and only `shareKept` (a component's own button) writes there, with keys a component registered (see below).
- Shared settings (`sharedSettings`, Q31 on #713): any app the user lets decrypt reads them, so only keys a component registered are written there, each with a short description of what it holds: `registerSharedSetting(key, description)` (returns the function that takes it out), `isSharedSetting(key)`, `sharedSettingOf(key)`, `sharedSettings()`.
  Today the theme editor's `theme` and `x-stufftr-theme` (`registerThemeSettings(messages?)`, called when `<str-theme-editor>` loads; an app sharing a theme with its own UI calls it once; descriptions in `DEFAULT_THEME_KEEP_MESSAGES`).
  `shareKept` refuses any other key, and `@stufftr/local/browser`'s Nostr keeper does too (it checks `isSharedSetting`).
- A target with no keeper here falls back (`availableKeepTarget(target)`, the table `KEEP_FALLBACKS`): `space:community` (the page runs where there's no community) and `space:community:<id>` (that space isn't open here) to `space:private` when it has a keeper (`startEvolustrSync()`'s, on this device until sync is active), then to this device; any other target to this device.
  `writeKeptValue`, `readKeptValue`, `keepPlace` and `knownKeepPlace` resolve it first, so the user is asked about where the value really goes.
- `registerKeeper(target, keeper)` replaces the target's keeper and returns the function that takes it out; `keeperOf`, `keeperTargets`, `onKeepersChange(listener)`.

### The user's say (`keepConsent`)

Components keep values through the user's choices, not with `writeKept` directly:

```ts
import { readKeptValue, setKeepPrompt, writeKeptValue } from '@stufftr/ui';

// Asked the first time (through the registered prompt); resolves to where it went
await writeKeptValue('space:private', 'genres#/genre', 'jazz', { label: 'Genres: genre' }); // { success: true, data: 'space:private' } or 'local'
await readKeptValue('space:private', 'genres#/genre');
```

- `writeKeptValue(target, key, value, { label?, explicit? })`: `local` at once; another target the first time asks the user (`keepPlace`) where it goes and who can read it (`KeepReach`: `devices`, only them on their devices; `community`, the members of the keeper's `group`, named in the question; `apps`, any app they let decrypt; `app`, the app's own handler), and they may keep it on this device instead.
  Their answer is kept on this device (`stufftr:keep-choices`) and holds for that key and target; a question closed without an answer (`<str-keep-prompt>` closed with Close or Escape) keeps the value on this device for the page and is asked again later.
  An `explicit` target is written only with `explicit: true`; otherwise the value stays on this device.
  A `shared` target (the settings all the user's apps share) is never written here, not even with `explicit`.
  Without a keeper for the target, or without a prompt (`setKeepPrompt`), the value stays on this device: nothing leaves it unannounced.
- `readKeptValue(target, key)`: from where the user keeps it, never asking: an explicit target's copy on this device first, then the target; another target first, then this device (kept here before they agreed).
- `shareKept(target, key, values, { label? })`: "Use for all apps", the user's action that writes `values` in one go to an explicit target after they agreed; to a `shared` one only registered keys (`isSharedSetting`), else it fails as a result before the user is asked, with nothing written; the question then carries the keys' descriptions (`settings`).
- `keepChoices()`, `keepChoiceOf(key)`, `onKeepChoicesChange(listener)`: the user's choices (`{ key, target, keep: 'target' | 'device', label?, group?, at }`); `setKeepChoice(key, keep)` changes one and moves the value with it (an explicit target gets it on the next "Use for all apps"); `clearKeepChoices()`.
- `setKeepPrompt(prompt)` registers the UI that asks (`<str-keep-prompt>` does); `askKeep(question)`, `hasKeepPrompt()`.
  A question is `{ kind: 'consent', key, target, reach, label?, settings? }` (`settings`: the shared settings "Use for all apps" writes, `{ key, description }[]`), or `{ kind: 'move', target, reach, count }` when values kept on this device could move (sync became active); the answer `'target'`, `'device'` or undefined.
- A theme (`themeKeep`): `readKeptTheme(target, key)` and `shareKeptTheme(target, key, theme)`; in shared settings it is two keys, the standard `theme` (`light`, `dark`, `system`; `auto` is `system`) and the full theme as `x-stufftr-theme` (`themeSettings(theme)`, `themeFromSettings(full, scheme)`), read from the full one first.

## `/web`: building a component

```ts
import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html } from 'lit';
import { customElement } from 'lit/decorators.js';

@customElement('my-field-input')
export class MyFieldInput extends StrElement {
  static override styles = [...strStyles, css`.row { display: flex; gap: var(--str-space-2); }`];

  override render() {
    return html`<div class="row">
      <input class="str-input" part="input" />
      <button class="str-button str-filled" part="button primary">Add</button>
    </div>`;
  }
}
```

- `strStyles`: host defaults (font, color, box sizing) and the primitives, first in `styles`.
- `StrElement`: a `LitElement` that installs the tokens and applies `registerStyles` overrides.
- `installTokens(document)`: put the tokens into a document early (components do it when they connect).

## Shared components

Generic Lit components that more than one place needs (see AGENTS.md).
Each takes plain data, has its text in a messages object with English defaults (`messages` property) and its own subpath, so importing `/web` doesn't load them.

### `<str-dialog>` (`@stufftr/ui/web/dialog`)

```ts
import '@stufftr/ui/web/dialog';

html`<str-dialog heading="Raw data" .messages=${{ close: 'Zavřít' }} @close=${onClose}>
  ${content}
</str-dialog>`;
```

- `heading`: the title; the children are its content.
- Opens with the `open` property or attribute (render it with `open` to show it while it's in the template) or `showModal()`; closes on Close, Escape and `close()`.
  `backdrop-close` also closes it on a click outside (a press that began inside, e.g. selecting text, doesn't count).
- Fires `close` when it closes.
- Parts: `dialog`, `header`, `button`.
  Size it with `str-dialog::part(dialog) { width: … }`.
- Messages (`DialogMessages`): `close`.

### `<str-confirm-dialog>` (`@stufftr/ui/web/confirm-dialog`)

```ts
import '@stufftr/ui/web/confirm-dialog';

html`<str-confirm-dialog open heading="Delete the draft?" message="It can't be undone."
  confirm-label="Delete" variant="danger" @str-confirm=${remove} @str-cancel=${close}
></str-confirm-dialog>`;
```

- A `<str-dialog>` asking before an action: `heading`, `message`, Cancel (`cancel-label`) and the primary action (`confirm-label`); `variant="danger"` for one that destroys something.
  Its children show below the message (e.g. an error).
- Opens like `<str-dialog>` (`open`, `showModal()`, `close()`).
- Fires `str-confirm` on the primary action and stays open, so the caller can run the action and close it; fires `str-cancel` when it closes otherwise (Cancel, Close, Escape), its detail `{ button }` true when Cancel closed it.
- `busy`: the primary action is disabled and says `busy-label`; `done`: only the message shows, without the buttons (e.g. what the action did).
- Parts: `dialog`, `header`, `content` (the message), `actions`, `button`, `primary`.
- Messages (`ConfirmDialogMessages`): `confirm` ("OK"), `cancel`, `close`.

### `<str-prompt-dialog>` (`@stufftr/ui/web/prompt-dialog`)

```ts
import '@stufftr/ui/web/prompt-dialog';

html`<str-prompt-dialog open heading="Rename" label="Name" .value=${name} confirm-label="Save"
  @str-submit=${(e) => save(e.detail.value)} @str-cancel=${close}
></str-prompt-dialog>`;
```

- A `<str-dialog>` asking for one value: `heading`, one text input (`label`, default the heading; `hint`, `value`, `placeholder`, `required`), Cancel (`cancel-label`) and the primary action (`confirm-label`).
- Fires `str-submit` (`{ value }`) on the primary action or Enter and stays open, so the caller closes it; fires `str-cancel` when it closes otherwise (Cancel, Close, Escape).
- Parts: `dialog`, `header`, `label`, `input`, `hint`, `actions`, `button`, `primary`.
- Messages (`PromptDialogMessages`, the same as `ConfirmDialogMessages`): `confirm` ("OK"), `cancel`, `close`.

### `<str-lightbox>` (`@stufftr/ui/web/lightbox`)

```ts
import '@stufftr/ui/web/lightbox';
import type { LightboxSlide, StrLightbox } from '@stufftr/ui/web/lightbox';

const slides: LightboxSlide[] = [{ url, media: 'image', alt }, { url: video, media: 'video', poster }];
html`<str-lightbox .slides=${slides}></str-lightbox>`;
lightbox.open(1);
```

- `.slides`: `{ url, media: 'image' | 'video', alt?, poster?, caption? }` (`caption`: text or a template under the photo, e.g. who posted it).
- `open(index)`, `close()`.
  Previous and next with buttons, arrow keys and swiping, wrapping around (`slideIndex(index, step, count)` in the main entry); "3 / 12"; full screen.
- Parts: `dialog`, `button`, `media`.
- Messages (`LightboxMessages`): `label`, `previous`, `next`, `position(current, count)`, `fullScreen`, `close`.

### `<str-tree>` (`@stufftr/ui/web/tree`)

```ts
import '@stufftr/ui/web/tree';

html`<str-tree label="Elements" .items=${items} selected=${id} @str-select=${pick}></str-tree>`;
```

- `items`: `{ id, label, note?, badges?, children? }`; a `note` shows before the label in a quieter style (e.g. a slot's name), each badge (`{ text, tone?, title? }`, tone `warning`, `error` or `tertiary`) after it.
- `selected`: the picked item's id; `label`: the tree's name for screen readers.
- Every item is expanded; fires `str-select` with `{ selected }` when the user picks another item.
- Drawn by Ignite UI's tree, with its keyboard navigation; until that has loaded, as a list of buttons.
  It has no drag-and-drop: callers offer moving an item with buttons.
- Parts: `container`, `item`.

### `<str-disclosure>` (`@stufftr/ui/web/disclosure`)

```ts
import '@stufftr/ui/web/disclosure';

html`<str-disclosure label="Links"><str-field-frame …></str-field-frame></str-disclosure>`;
```

- `label`: the header; `open`: whether the content shows (reflected as an attribute); `mode="view"` shows the content as it is, without the header (a post shown, not composed).
- Its children are the content (the default slot), e.g. optional fields of a post (`StrDisclosure`).
- Fires `str-toggle` with `{ open }` when the user opens or closes it.
- Drawn by Ignite UI's expansion panel, with its keyboard handling and a compact header; until that has loaded, as `<details>`.
- Parts: `container`, `header`, `content`.

### `<str-removable-chip>` (`@stufftr/ui/web/removable-chip`)

```ts
import '@stufftr/ui/web/removable-chip';

html`<str-removable-chip label="Genre" value="punk" @str-remove=${drop}></str-removable-chip>`;
```

- `label`, and an optional `value`: shown as "label: value".
- `locked`: no ×, the chip can't be removed.
- Its `start` slot shows before the text, e.g. an avatar or a thumbnail.
- The × is named "Remove <text>"; `remove-label` gives the caller's own wording instead.
- Fires `str-remove` with `{ label, value }`; the caller removes the chip.
- Parts: `chip`, `button` (the ×).
- Messages (`RemovableChipMessages`): `remove(text)`.

### `<str-copy>` (`@stufftr/ui/web/copy`)

```ts
import '@stufftr/ui/web/copy';

html`<str-copy .text=${address}></str-copy>`;
```

- `text`: what it copies; `label`: the button's text instead of "Copy".
- `variant`: the button's look (`outlined` default, `filled`, `tonal`, `text`).
- Says "Copied" (or "Couldn't copy" when the browser refuses) for a moment; fires `str-copied` with `{ ok }`.
  `copyText(text)` copies without the button (`Promise<boolean>`); it is the main entry's too (`import { copyText } from '@stufftr/ui'`), for code without Lit.
- Part: `button`.
- Messages (`CopyMessages`): `copy`, `copied`, `failed`.

### `<str-button>` (`@stufftr/ui/web/button`)

The `str-button` primitive as an element, for places that draw elements from data (a manifest's `StrButton`, whose `press` is the element's `click`).
In templates of your own, use `<button class="str-button str-filled">`.

- `label`; `icon`: a name of the icons, or a short text (an emoji); `variant`: `filled` (default), `outlined` or `text`; `disabled`.
- A press is a `click` on the element; a disabled one doesn't fire it.
- Part: `button`.

### `<str-dialog-button>` (`@stufftr/ui/web/dialog-button`)

```html
<str-dialog-button label="♥ Support" heading="Support us">
  <str-post-address address="30078:<pubkey>:stufftr-support"></str-post-address>
</str-dialog-button>
```

- `label`: the button's text; `heading`: the dialog's title (default: the label); `variant`: the button's look (`tonal` default, `filled`, `outlined`, `text`).
- The children are its content.
  They are in the page from the start, hidden while it's closed.
- `open()`, `close()`; fires `str-open` and `close`.
- Parts: `button`, `dialog`, `header`.

### `<str-menu-button>` (`@stufftr/ui/web/menu-button`)

```ts
html`<str-menu-button>
  <button class="str-menu-item" role="menuitem" @click=${copy}>Copy link</button>
  <a class="str-menu-item" role="menuitem" href=${url}>Open</a>
</str-menu-button>`;
```

- A ⋯ button; its children (`str-menu-item` buttons or links, styled where they are written) are the menu.
- It opens under the button (above it when there's more room there, `placePanel`), placed against the window, so a card or scrolling box around it doesn't cut it off.
- It closes on a choice, a click elsewhere, Escape, scrolling and resizing.
  An item whose click handler calls `preventDefault()` keeps it open (e.g. to say "Copied" in the item).
- Fires `str-open` when it opens (e.g. to load numbers its items show).
- `label`: the button's accessible name (default "More"); `icon`: its character (default ⋯), or an element in the `icon` slot (`<span slot="icon">${icon('add')}</span>`).
- Parts: `button`, `menu`.
- Messages (`MenuButtonMessages`): `more`.

### `<str-popover-panel>` (`@stufftr/ui/web/popover-panel`)

```ts
import '@stufftr/ui/web/popover-panel';

html`<button id="save" aria-expanded=${open} @click=${toggle}>Save</button>
  <str-popover-panel class="panel" part="menu" role="dialog" anchor="save" align="start"
    light-dismiss ?open=${open} @str-popover-panel-close=${close}>
    ${content}
  </str-popover-panel>`;
```

- A panel beside its button, in the page's top layer (a popover), so a card or a scrolling column around the button doesn't cut it off.
  The element is the panel: its children are the content, and the caller's classes, `part` and `role` on it stay the caller's (it has no look of its own beyond its place).
- `open` shows it; `anchor`: the id of its button, in the same document or shadow root.
- It opens below the button, or above when it doesn't fit below and there's more room there, as tall as that room allows (then it scrolls), and follows the button when the page scrolls or the window is resized.
  `align`: its right edge at the button's (`end`, default), its left edge (`start`), or towards the larger part of the window (`auto`); kept inside the window.
- `light-dismiss`: Escape (focus then goes back to the button, if it was in the panel) and a click outside the panel and its button fire `str-popover-panel-close`; the caller sets `open` to false.
  Without it, only the caller closes it.
- `place()` puts it beside its button again (it does so itself when it opens, scrolls, resizes or its content changes size).
- Browsers without popovers show it where the caller's styles put it.
- No text of its own.

The place comes from `placePanel(button, viewport, { align?, panel? })` of the main entry (`<str-menu-button>` uses it too): the offsets from the window's edges and the `maxHeight`; `panelPlaceCss(place)` writes them as inline CSS.

### `<str-search-list>` (`@stufftr/ui/web/search-list`)

```ts
import '@stufftr/ui/web/search-list';

html`<input id="q" class="str-input" .value=${query} @input=${search} />
  <str-search-list for="q" class="results str-menu" part="menu" ?open=${open}
    .items=${people.map((p) => ({ id: p.pubkey, label: p.name, detail: p.nip05 }))}
    .below=${searching ? html`<div class="note">Searching…</div>` : nothing}
    @str-search-list-pick=${(e) => pick(e.detail.item)} @str-search-list-close=${close}
  ></str-search-list>`;
```

- The results of a search as you type, under the caller's text field (`for`: its id in the same document or shadow root, an input or a textarea).
  The caller searches and maps its results to `.items` (`{ id, label, detail?, content? }`; `content`, e.g. a template with an avatar, is drawn instead of label and detail); `.above` and `.below` show above and below the options (a status, a heading, a Create button).
- One keyboard behaviour everywhere, with focus staying in the field: ↑/↓ move the active option (wrapping), Enter picks it, Escape fires `str-search-list-close` (the caller sets `open` to false).
  The first option is active until ↑/↓ choose another; with `no-preselect` none is, so Enter stays the field's (e.g. to search) until the user chooses one.
  An option stays active while its `id` is listed.
  A click picks too.
- Fires `str-search-list-pick` (`{ item, index }`); `pickActive()` picks the active option (e.g. on Tab), returning whether there was one.
  The field's own key handler sees the keys the list handled as `defaultPrevented`.
- It shows while `open` and there is something to show.
- Accessibility: the element is the `listbox`, each item an `option` (`aria-selected`); the field gets `aria-controls`, `aria-expanded`, `aria-activedescendant` and `aria-autocomplete="list"`, an `<input>` also `role="combobox"`.
  A field that is an element with its editable area in a shadow root (`<str-markdown-wysiwyg>` of `@stufftr/plugin-markdown`) gets them on the element and passes them on to that area, as element references (`ariaActiveDescendantElement`, `ariaControlsElements`), which reach the options outside its shadow root.
- It draws into the light DOM, so its options are in the same tree as the field (as `aria-activedescendant` needs) and the caller's styles reach them: the caller's classes and `part` on the element stay its own, `option-class` is added to each option, the active one has `str-active`.
  Its own few rules (`str-search-option`, `str-search-detail`) are added once to the document or shadow root it is in, in the primitives' layer, so the caller's rules win.
- No text of its own: the labels come from the caller.

### `<str-segmented>` (`@stufftr/ui/web/segmented`)

```ts
import '@stufftr/ui/web/segmented';

html`<str-segmented label="Theme" value="light"
  .options=${[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]}
  @str-segmented-change=${(e) => pick(e.detail.value)}></str-segmented>`;
```

- One of a few options as a row of buttons (the `str-segmented` primitive), the selected one `aria-pressed`: a view, a mode, a theme.
- `.options` (`{ value, label }`), `value` (default the first option's), `label`: the group's accessible name.
- Fires `str-segmented-change` (`{ value }`) when the user picks another option.
- Parts: `container`, `button` (each option).
- No text of its own: the labels come from the caller.

### `<str-theme-editor>` (`@stufftr/ui/web/theme-editor`)

```ts
import '@stufftr/ui/web/theme-editor';

html`<str-theme-editor apply .theme=${saved}
  .presets=${[{ label: 'Zine', theme: { design: 'bootstrap', roundness: 0 } }]}
  @str-theme-change=${(e) => save(e.detail.theme)}></str-theme-editor>`;

// A reader's switch in a header: kept on this device, on the page after the editor leaves
html`<str-theme-editor mode="compact" apply="page" keep="local"></str-theme-editor>`;
```

- Edits a [theme](#themes): design system, light or dark (`<str-segmented>`: the app's, auto, light, dark), size, font (suggesting `.fonts`, default `themeFonts`), font size, roundness, shadows, spacing, the five seed colors, and the whole theme as JSON (for parts and dark seeds; text that isn't a theme shows an error and changes nothing).
- `.theme` (`StrTheme`, default `{}`); `.presets` (`{ label, theme }`): a button each to start from; Reset clears the theme.
- Copies the theme as JSON and as CSS (`themeCss`) with `<str-copy>`; `hide-code` leaves both out (e.g. a settings page for everyone).
- `mode`: `full` (the default) shows everything; `compact` only one `<str-segmented>` of Auto, Light, Dark and the presets (the preset the theme is, else its light or dark; Auto also when the theme leaves it to the app), and Customize, which opens the full editor in a `<str-popover-panel>` beside it.
  Light or dark is set on the theme as it is; a preset replaces it.
- `apply`: where the theme goes.
  `preview` (also `apply` without a value, or `true`): on the page (`applyTheme`) while the editor is, a live preview; it comes off when the editor leaves.
  `page`: on the page as its theme (`applyPageTheme`), and it stays when the editor leaves, until another page theme replaces it.
  Without it, the caller applies the theme.
- `keep`: where the theme is kept, a [keeper](#keeping-values)'s target (`local`, `space:private`, `nostr`, an app's own), under `keep-key` (default `theme`); the app chooses it, the editor never does.
  It keeps it through [the user's say](#the-users-say-keepconsent): the first time the theme would leave this device, the user is asked (a `<str-keep-prompt>` is added to the page when there is none), and may keep it on this device.
  When the editor connects it reads the kept theme back (waiting for the target's keeper to be registered) and shows and applies it, unless the user changed the theme meanwhile; the app's `.theme` until then is only the start.
  It writes the theme half a second (`THEME_KEEP_DELAY_MS`) after it last changed, by the user or by the app's `.theme`, and at once when the editor leaves; an unchanged theme isn't written again.
  A target written only on request (`explicit`: `nostr`) keeps those writes on this device, and the full editor shows "Use for all apps", which writes the theme there (`shareKeptTheme`: the standard `theme` and `x-stufftr-theme`, registered as shared settings with their descriptions when the editor's module loads) and says where it went; reading takes this device's copy first, then the shared one.
  `keep` works with any `apply`.
  Without `keep` the app keeps the theme itself: from `str-theme-change`, setting `.theme` on load (a custom handler).
- Fires `str-theme-change` (`{ theme }`, checked) on each change and when the kept theme was read back; `.theme` follows it.
  `str-theme-keep-error` (`{ error }`): reading or writing the kept theme failed (no keeper, signed out, offline); the theme stays as it is.
- Parts: `container`, `actions` (the presets and Reset; "Use for all apps"), `button`, `label`, `input`, `hint`, `error`, `content` (the CSS), `card` (the compact form's panel).
- Messages: `ThemeEditorMessages` (`DEFAULT_THEME_EDITOR_MESSAGES`).
- A dashboard places it as `StrThemeEditor` (registered by `@stufftr/web/components`).

### `<str-keep-prompt>` (`@stufftr/ui/web/keep-prompt`)

```ts
import { ensureKeepPrompt } from '@stufftr/ui/web/keep-prompt';

ensureKeepPrompt(); // or place <str-keep-prompt> once on the page, e.g. with .messages
```

- Asks the user before a value is first kept outside this device ([the user's say](#the-users-say-keepconsent)): where it goes and who can read it, by the target's reach (in your private space, synced between your devices, only you; in your settings on Nostr, any app you let decrypt, harmless preferences only; a community, by its group: "Members of <group> will see this"; the app's own storage), with "Keep it there" and "Only on this device" (kept as the user's choice); Close and Escape answer nothing: the value stays on this device for the page and the question comes back on a later visit.
  Before "Use for all apps" writes shared settings, it also says what each holds (their registered descriptions, `messages.settings`).
  When sync became active, it asks whether settings kept on this device meanwhile move.
- Registers itself as the page's prompt (`setKeepPrompt`) while connected; questions wait their turn.
  `ensureKeepPrompt()` adds one to `document.body` when no prompt is registered; the theme editor, `<str-dashboard>` and `<str-post-sync>` call it.
- Built on `<str-confirm-dialog>`; parts as its (`dialog`, `header`, `content`, `actions`, `button`, `primary`).
- Messages: `KeepPromptMessages` (`DEFAULT_KEEP_PROMPT_MESSAGES`); `keepQuestionText(question, messages)` words a question for an app's own UI.

### `<str-kept-data>` (`@stufftr/ui/web/kept-data`)

```ts
import '@stufftr/ui/web/kept-data';

html`<str-kept-data></str-kept-data>`; // e.g. in the app's settings
```

- Where the user keeps their data, page by page: each choice they made (`keepChoices`), named by its label, with where it is kept (a community's by its group: `messages.sharedWith`) and a switch: on, there; off, only on this device.
  Switching moves the value (`setKeepChoice`); the list follows changes.
  Nothing chosen yet: "Everything is kept on this device."
- Parts: `content`, `label`, `hint`, `error`.
- Messages: `KeptDataMessages` (`DEFAULT_KEPT_DATA_MESSAGES`).

### `<str-drop-zone>` (`@stufftr/ui/web/drop-zone`)

```ts
html`<str-drop-zone label="Choose photos or videos" hint="or drop them here" accept="image/*,video/*"
  multiple @files=${(e) => upload(e.detail)}></str-drop-zone>`;
```

- Where files are chosen or dropped: a Choose button (`label`) and a `hint` in a dashed area that takes dropped files.
  It opens the browser's file picker (`accept`, `multiple`) and fires `files` (detail: the files).
  `pick="none"`: the button fires `choose`, for a caller with its own picker.
- `disabled`.
  Its text comes from the caller (`label`, `hint`): it knows what the files are for.
- Parts: `button`.

### `<str-choice-list>` (`@stufftr/ui/web/choice-list`)

```ts
html`<str-choice-list label="Photo quality" .options=${options} value="standard"
  hint="Photos are shrunk on your device" @change=${(e) => pick(e.detail)}></str-choice-list>`;
```

- One of a few options, each with what it means: `options` (`{ value, label, description? }`), `value`, `label` over them, `hint` under them, `disabled`.
  Fires `change` (detail: the value).

### `<str-tick-list>` (`@stufftr/ui/web/tick-list`)

```ts
html`<str-tick-list .items=${[{ id: 'servers', label: 'Upload to their servers',
  description: 'Unticked: your own servers', checked: false }]}
  @change=${(e) => tick(e.detail.id, e.detail.checked)}></str-tick-list>`;
```

- A few things to agree to, each a tickbox with what it means: `items` (`{ id, label, description?, checked, disabled? }`), `label` over them.
  Fires `change` (detail: `{ id, checked }`).
  Composers use it for consent next to Publish and at a field (`@stufftr/plugins/consent`).
- Parts: `card`, `input`.

### `<str-snackbar>` (`@stufftr/ui/web/snackbar`)

```ts
import '@stufftr/ui/web/snackbar';

html`<str-snackbar
  .open=${show}
  .message=${'Message deleted for you'}
  .action=${'Undo'}
  undo-shortcut
  @action=${onUndo}
  @dismiss=${onCommit}
></str-snackbar>`;
```

- `open`, `message`, `action` (optional button label), `duration` (ms, default `7000`; `0` disables auto-dismiss), `undo-shortcut` (`⌘Z` / `Ctrl+Z` while open triggers `action` outside text inputs).
- `role="status"` (`aria-live="polite"`); pauses the timer while hovered or focused.
- Fires `action` when triggered and `dismiss` (`{ reason: 'timeout' }`) when the timer ends.
- Parts: `container`, `button`.

### `<str-account-switcher>` (`@stufftr/ui/web/account-switcher`)

```ts
html`<str-account-switcher .accounts=${[{ id, name, picture, unread: 2 }]} active=${id}>
</str-account-switcher>`;
```

- The active account's picture; a click lists the accounts, with what is unread in each.
- Fires `account-select` and `account-remove` (`detail`: the id) and `account-add`.
  `no-edit` leaves adding and removing out.
- `accounts`: `{ id, name, picture?, detail?, unread? }`.
- Parts: `button`, `card`, `avatar`, `badge`.

### Layout and controls

Ignite UI draws these; it loads when the first one is on a page.
Until then, or if it can't load, they show their content plainly (the browser's own inputs for the last two).

```ts
html`<str-split start-size="30%" collapsible>
    <nav slot="start">…</nav>
    <main slot="end">…</main>
  </str-split>
  <str-tabs .tabs=${[{ id: 'posts', label: 'Posts', icon: 'list' }, { id: 'about', label: 'About' }]}>
    <div slot="posts">…</div>
    <div slot="about">…</div>
  </str-tabs>
  <str-drawer label="Menu" .items=${[{ id: 'home', label: 'Home', icon: 'place' }]}></str-drawer>
  <str-date-picker label="Day" value="2026-12-15"></str-date-picker>
  <str-combo label="Genre" single .options=${['Punk', 'Jazz']}></str-combo>`;
```

- **`<str-split>`** (`@stufftr/ui/web/split`): slots `start` and `end` (several elements in one stand below each other); `orientation` (`horizontal`, `vertical`), `start-size`, `end-size`, `start-min`, `end-min`, `start-max`, `end-max` (CSS lengths or percentages), `fixed`, `collapsible`, `collapsed` (`start`, `end`).
  Fires `str-resize` (`{ start, end }`, px) and `str-collapse` (`{ collapsed }`).
  The panes stay side by side on a narrow screen (a page or a dashboard's `visible` shows something else there).
  Parts: `container`, `bar`, `start`, `end`.
  Messages (`SplitMessages`): `resize`.
- **`<str-drawer>`** (`@stufftr/ui/web/drawer`): `position` (`start`, `end`, `top`, `bottom` slide over the page; `inline` stands in it), `open`, `label` (its accessible name), `items` (`{ id, label, icon?, disabled? }`) and `selected`, or any children; the `mini` slot shows while it's closed.
  `show()`, `close()`, `toggle()`.
  Choosing an entry closes one that slides, unless `keep-open`.
  Fires `str-select` (`{ selected }`) and `str-toggle` (`{ open }`).
  Parts: `container`, `content`, `item`.
- **`<str-tabs>`** (`@stufftr/ui/web/tabs`): its tabs are its `<str-tab>` children (`tabId`, `label`, `icon`, `disabled`, the tab's content inside it; a tab without `tabId` is `tab-<n>` by its place), or `tabs` (`{ id, label, icon?, disabled? }`) with each panel the child with the tab's id as `slot`; `selected` (default the first), `align`.
  Only the selected `<str-tab>` shows (`active`); `<str-tab>` fires `str-tab-change` when its label, icon or id changed.
  Fires `str-select` (`{ selected }`).
  Parts: `header`, `tab`, `content`.
- **`<str-date-picker>`** (`@stufftr/ui/web/date-picker`): `value`, `min`, `max` as `YYYY-MM-DD` (a day, no time zone), `label`, `hint`, `error`, `required`, `disabled`, `dialog` (the calendar in a dialog).
  Fires `str-change` (`{ value }`, `''` when cleared).
  Parts: `label`, `input`, `hint`, `error`, `menu`.
  Messages: `DatePickerMessages`.
- **`<str-combo>`** (`@stufftr/ui/web/combo`): `options` (texts or `{ value, label?, group? }`), `value` (a list; with `single` one value, `''` for none), `label`, `placeholder`, `hint`, `error`, `required`, `disabled`, `loading`.
  Fires `str-change` (`{ value }`).
  Parts: `label`, `input`, `hint`, `error`, `menu`, `option`.
  Messages: `ComboMessages`.
