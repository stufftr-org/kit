# Agent Instructions

Guidance for AI coding agents (and humans) working in this repo.
Claude Code reads it through CLAUDE.md.
Nested AGENTS.md files (e.g. tools/manifest-creator/AGENTS.md, written by `next dev`) add rules for their directory.

## Reuse before you write: code, manifests and text

The kit is there so that a short manifest gives a running app, a page on nsite or an embedded component, which others and their AI can copy.
Code written beside it can't be copied like that, and isn't safe to copy.
These rules come before all others here, and hold for apps, sites, examples and tools in every repo built on the kit.

1. **Search first,** by what it does, not by name: the open issues and PRs (somebody may have it), the components (`docs/components/examples`, MANIFEST.md), the packages, the docs and READMEs, the text in `*Messages.ts`.
2. **Use what you find,** in this order: as it is; extended; moved to where both can use it.
   Something new comes last.
   What replaces an old path deletes it in the same PR.
3. **Text has one source,** like code.
   Don't copy or retell what a README or guide says: link to it, or include its part (`<!--@include: …-->` in the docs site).
4. **Ask before you write something new** for what the kit or a manifest does, or is planned to do.
   Say what you would write, what exists, and how to do it with that, also when that way is more work.
   Start only after the user has chosen; also when something seems to need its own code (e.g. a poster creator).
5. **A component works in a manifest.**
   An element that people use by itself is registered with `registerComponent` in the PR that adds it; then it also works on a page made for nsite.
6. **The PR says** what you searched, what you reused, and for each new file why nothing existing fits.
   Under `## Reuse`, a line for each new element, component, option and package export names it in backticks and says what you tried with what exists, and why that wasn't enough.
   Try it before you write the code, not when the check asks.

Checked on every PR: no new copies of code or text (`pnpm check:copies`), and that `## Reuse` names what is new (`pnpm check:reuse`).
The checks don't see the same thing said in other words, nor whether what you wrote is true: that is up to you.

Code by design: the PWA (service worker, install, offline, notifications) and the signer.

## Technical Standards

From DEVELOPMENT_GUIDE.md ("Technical Standards (CRITICAL)" and "Key Design Decisions").
Apply them to new and changed code; existing exceptions are listed so you don't copy them.

### Files

- Keep source files under 500 lines.
  When a change would push a file over, split it into focused modules first.
  Files already over the limit are tracked in issues: don't grow them.

### File names

- Files are camelCase: `composerField.ts`, `enumOptions.test.ts`, `beerStyleBjcp2021.json`.
- React components are PascalCase, named after the component: `OptionsEditor.tsx`.
- Tool config files keep their tool's name (`vitest.config.ts`, `next.config.js`).
- Kebab-case source files from before this rule are listed in an issue for renaming; name new files next to them in camelCase.

### Names

- **One word for one thing.** Use the word a thing already has in MANIFEST.md, the app and the code, and no synonym: in names, texts, docs, issues and PRs.
  Search for it before you name something; a new word for something that has none is the user's choice.
  - *Manifest*: what people make, share and add to their menu. Not page, form, template or dashboard.
  - *Post type*: a manifest whose root is a `StrPost`.
  - *Page*: only a wiki page, a web page, or what is put online ("Share as a page").
  Older names and texts that say otherwise are listed in #1132 and #1131: don't copy them.
- Elements, primitive classes and tokens use the `str-` prefix (`<str-post>`, `str-button`, `--str-color-primary`; ADR-0017); TypeScript names that carry it too (`StrElement`, `strStyles`).
- Data written to relays uses the `stufftr` namespace (`NAMESPACE` in `@stufftr/manifest/nip78`); code that reads it also accepts `nostr-post` from before the rename (`NAMESPACES`, #648).
- DOM events of elements use the element prefix (`str-post-published`); events on `window` the namespace (`stufftr:signing`).
- Browser storage names start with `stufftr` (`stufftr:accounts`, `stufftr-outbox`).
  Data under the old names is moved once: `moveLegacyKeys()` of `@stufftr/signer` before reading `localStorage`, `moveLegacyDatabase(name)` of `@stufftr/local/browser` before opening a database.
  Evolu's database (`stufftr-spaces`) and row ids (`stufftr-outbox:`, …) were renamed without moving: spaces and rows that weren't synced stayed under the old names.

### Exports

- No barrel files: don't add `export * from` re-export files inside a package.
  Expose public modules through explicit subpath exports in package.json (`"./types"`, `"./web"`, …).
- Exception: each package's `src/index.ts` is its main entry point.
  Add new public API there as explicit named exports, never `export *`.

### Style

- Functional core: logic is pure functions over immutable data, returning `Result` values for expected failures instead of throwing.
  No classes holding mutable state.
- No classes, except custom elements: the Web Components standard only accepts a class (`customElements.define`), so Lit components (`LitElement` subclasses) are classes.
  Keep them thin: properties, state and `render()`; logic and larger template parts go into functions in other modules (e.g. `packages/web/src/composerEnum.ts`).
- Private members of custom elements (methods, `@state()` fields) start with `_`: Lit's convention, and it marks them internal at runtime too, where TypeScript's `private` is gone (components are public classes in the CDN bundle).
  Plain function modules don't need the prefix.
- Prefer `const` over `let` (soft rule).
  Use `let` when a value really changes, e.g. a counter, a loop accumulator or module state like a "registered once" flag.
  Don't contort code to avoid it: no IIFEs, nested ternaries or `reduce` gymnastics just to get a `const`.

### Dependencies

- Framework agnostic: `@stufftr/core` has zero dependencies (where applesauce has a helper, the packages that need it import applesauce, and `core` doesn't wrap it), and manifest, core and plugin logic must not depend on React, Lit or the DOM.
  Framework code lives in `web`/`react` and in plugins' `web` entry points.
- A package's main entry (its logic) never imports its `/web` or `/react` entry, Lit, React or the DOM; `/web` and `/react` build on the main entry, not the other way round.
  Logic a UI needs (loading, naming, validation, building events) goes into the main entry as framework-free functions, so an app can build its own UI on it without importing `/web`; `/web` and `/react` keep only components, templates and styles.
  A function that mixes logic with a template is split.
- Logic that needs the browser but not Lit or React (IndexedDB, `localStorage`, canvas, uploads) goes into the package's `/browser` entry, not `/web` (example: `@stufftr/pwa/browser`), so React apps and apps with their own UI use it without loading the elements; `/web` and `/react` build on it.
  A main entry may use a browser API only if it checks for it and also works without it.
  Code from before this rule is listed in #524: move it when you touch it.
- The same goes for docs: a package README documents its main entry first (what works without any UI), and `/web` and `/react` in their own sections.
  Every package has a README, a new one from its first commit: one line what it is, how to install it, the main entry, then the others, with at least one example that runs.
- pnpm workspaces: depend on sibling packages with `workspace:*`.
- Signer independent: packages work with any signer (a NIP-07 extension, a bunker, any sign-in widget).
  nostr-shard-signer is one of them, never required: don't add code that needs it or checks for its `window.NostrBridge` outside `@stufftr/signer`'s sign-in providers (#616), and don't hard-code its URLs.
  Code from before this rule is listed in #616.
- Nostr libraries: **applesauce** is the base (ADR-0015, #618), on nostr-tools for crypto.
  Import it by file subpath (`applesauce-common/helpers/zap`), never by package root: its roots don't tree-shake.
  Pin exact versions.
  Its classes and RxJS are its code; wrap them in functions where our API needs it.
  Don't add another Nostr library (NDK, Nostrify, …).

### Types

- TypeScript strict mode (`strict: true` in the root tsconfig).
  No `any`; type-check exhaustively.
- `noUncheckedIndexedAccess` and `noImplicitOverride` are on: guard indexed access, mark overrides with `override`.

### Tooling

- Biome for linting and formatting: `pnpm lint`, `pnpm lint:fix`, `pnpm format`.
  The pre-commit hook (lefthook) formats staged files.
- No unused files, exports or dependencies: `pnpm check:unused` (knip, set up in `knip.json`), in CI too.
  Something only its own file uses isn't exported; public API is what a package's entries export.
- For an occasional repo-wide audit of duplicates (before a release), run the read-only `duplicate-sweep` agent (`.claude/agents/duplicateSweep.md`).
  It reports candidates; deciding and moving stays with the main session.

## Package tiers

- `@stufftr/ui`: the design system, below everything else: tokens, shared primitives, part names and style overrides.
  `web`, `react`, `outbox`, domains and plugins' `/web` entries depend on it; it depends on nothing of ours but `json-render-lit` (how properties are given to an element).
  Main entry framework-free (tokens as data, generated CSS, names); `/web` for Lit; `/react` makes a React component of an element (`strComponent`, `fieldInput`); later `/react-native` or other UI libraries on the same tokens.
  Every element people place has a React component (`packages/react/src/everyElement.test.ts`): `ui`'s and `web`'s in `@stufftr/react`, the others' in their package's `/react`.
- `@stufftr/core`: the base every package builds on, no dependencies (ADR-0011): Nostr events and standard NIP helpers under `/nostr/*` (`nip19`, `comments`, `imeta`, …), plain helpers under `/helpers/*` (`result`, `textNormalize`, …).
- `@stufftr/manifest`: everything about manifests: the format, merging, mappings, storing (`nip78`), finding a post's manifest (`lookup`), validation, the coordinator, update comments.
  Framework-free; built on `core` and `signer` (for fetching).
- `signer`, `plugins`, `posts`, `web` (and `react`, `cdn`): the base above them.
  `posts` is the UI-free logic of posts (kind 1 and manifest-made events, NIP-78 included): publishing, replies, threads, reactions, feeds, update comments; `web` (Lit) and `react` build their components on it and keep only components, templates and styles.
  `web` knows posts, the outbox (a post whose files upload later is queued there) and the registries; it never depends on a domain package.
  A field's `/web` entry loads by its `uiPlugin` id from the stub its package registers (`/stub`, `registerField` with `load`; #650), also from a domain package that provides the field (`list`), so `web` never imports a domain's code.
- `@stufftr/json-render-lit`: draws json-render specs with custom elements: state and actions (main entry, no UI framework), the drawing and `<json-render>` (`/web`).
  Not tied to Nostr, to be offered to json-render: it depends on `lit` and `@json-render/core` only, never on a `@stufftr/*` package.
  What is ours (posts, `/host`, publishing, relays) comes in through its options, from `render` and `web`'s `renderDrawing.ts`; its element is `<json-render>`, without our prefix.
- `@stufftr/render`: renders manifests and dashboards (the json-render spec of an envelope's body) with the registered components: the catalog built from their contracts, checking a spec, the runtime (state scopes, the read-only `/host`, actions), loading a manifest to draw.
  No UI framework; built on `core`, `manifest`, `plugins`, `posts` and `signer`.
  Zod is its dependency only, json-render its and `json-render-lit`'s (ADR-0027).
  Its elements (`<str-render>`, `StrPost`'s `<str-post>`, the field frame, `<str-dashboard>`) are `web`'s (`@stufftr/web/render`), so the tiers run `core` → `manifest` → `render` → `web` → domains, `embed`, `cdn` (Q15 on #698).
  Publishing a post (`publishPost`) is `posts`'s: publishing needs neither json-render nor Zod.
- `@stufftr/local`: events on the device beside the relays: the outbox, posts published later (drafts, timed posts, upload later), private spaces, and keeping values (the keepers and their consent).
  Its main entry depends only on `signer` and `core` (no dependencies), so it could move out of the repo; its `/web` elements build on `@stufftr/ui`, which never depends on it.
  The other packages use it through its small API.
- `@stufftr/map`: places on a map (ADR-0026): sources (Nostr, OpenStreetMap, lists), search, the map's state, with Lit and native React components.
  Below the field plugins (`plugin-geo` and `plugin-venue` build on it) and never depending on them or `web`; everything that asks Nominatim, Overpass or Google Places goes through it.
- `@stufftr/place-review`: other apps' place reviews (kind 30360), read only (#473). Registers itself as a kind reader, so neither `map` nor `plugin-venue` knows the format.
- `@stufftr/chat`: chats of one account over transports (NIP-17, 28, 29; `chat-marmot` adds Marmot's MLS groups and `chat-concord` Concord's communities, so apps without them don't load that code).
  A domain: it uses `web`'s field plugins in messages; `web` never depends on it.
- `@stufftr/nsite`: deploys files as a site on Nostr (NIP-5A); knows nothing of what they are.
- `@stufftr/embed`: components as snippets and pages.
  On top of everything: it may depend on `web` and the domains, and nothing but apps and `cdn` depends on it.
- `@stufftr/plugin-*`: field plugins, one `uiPlugin` field type each (main entry: the field's logic; `/web`: its input and view).
  `plugin-group` renders its rows with `web`'s `<str-post-fields>`, so its `/web` depends on `web`.
- `@stufftr/<domain>` (`wiki`, `calendar`, `list`): a NIP or domain of its own: its kinds, reading and publishing, event actions, and its own elements.
  Domains plug into `web` through `@stufftr/plugins` (`registerView`, `registerAction`, `registerField`) and `@stufftr/manifest/registered` (entity manifests), and may provide fields and depend on field plugins, never the other way round.

## Packages are the product

- Packages (`packages/*`) must work standalone, as they will be published to npm and in the CDN bundle (`packages/cdn`).
  A feature must work in any app that imports the package, not only in the manifest creator or an example.
- Don't rely on setup that only an app does (e.g. registering manifests from `tools/manifest-creator/lib/examples.ts`).
  Accept inline values, or resolve references from Nostr (e.g. a published manifest's `30078:` address); app-specific data like example manifests stays in the app.
- Public API goes through the package's entry points and, for plain-HTML users, the CDN bundle's exports.
- Keep `examples/*` and `tools/manifest-creator` thin: they compose package features.
  Logic or UI that other apps would need belongs in a package.

## Styling

One visual language for every component and the larger apps (manifest creator, gigs), from `@stufftr/ui` (see its README).
Material 3 is the reference for new UI (roles, states, spacing), not a dependency.
Layout and controls beyond the primitives (drawer, splitter, tabs, date picker, combo) are wrappers of Ignite UI in `@stufftr/ui/web` (ADR-0021): use the `str-*` element, never `igc-*` or the library itself outside `packages/ui/src/web/ignite`.

- **Share, don't restyle**: for a button, field, chip, badge, card, list item, dialog, menu, message and the like, use the primitive (`str-button str-filled`, `str-input`, `str-message str-error`, …).
  Components extend `StrElement` and put `strStyles` first in `styles`; apps load `ui.css`.
  A missing variant or a new kind of generic piece is added to `@stufftr/ui`, not built in a component or app.
  Keep a component's own class next to the primitive's when code or tests use it (`class="preview-btn str-icon-button"`).
- **Shared components in `@stufftr/ui/web`**: a Lit component (or a template part) that two places need, or that would repeat markup another component already has (a dialog with a title and Close, a lightbox), becomes a generic component in `packages/ui/src/web` with its own `*Messages.ts` and `*Styles.ts` and a subpath export (`@stufftr/ui/web/dialog`); the places use it instead of copying the markup.
  Domain or Nostr logic stays out of it: the component takes plain data (`.slides`, `heading`), the caller maps its events to it.
  - Before adding a component or markup like a dialog, overlay, menu, picker or lightbox, search `packages/ui/src/web` (`<str-dialog>`, `<str-lightbox>`, …) and the other packages for the same pattern (`<dialog`, `showModal`, `role="dialog"`, `popover`, the same `str-*` structure).
- **Tokens only**: colors, font sizes, radii, spacing and shadows come from `--str-*` tokens; no hex/rgb values or px font sizes in component or app styles (no colors in React style objects).
  A new token goes into the token data in `packages/ui/src/tokens.ts` and its README.
- **Dark theme from the tokens**: the `dark` class on an ancestor swaps token values.
  No `:host-context(.dark)` rules.
  Still check every new or restyled component and app page with the `dark` class.
- **Parts**: expose `part`s on key elements with the shared names (`strPart`: `card`, `header`, `button`, `primary`, `input`, …), forward them from nested components (`exportparts=${strExportParts}`), and list them in the package README.
- Component styles live in their own module (`*Styles.ts`), not inline in the element.

## User-facing text

- Shared components serve every manifest and entity type: keep their wording generic.
  Don't hard-code domain examples ("brewery", "barrel aged"); derive them from the manifest (field labels, values) instead.
- Prepare for translation: put a component's user-facing text in a messages object with English defaults that apps can override (see `packages/wiki/src/web/wikiPageMessages.ts`), not inline in templates.
  Move existing inline text over when you touch it.

## Keep docs in sync

- When a change adds or changes public API (exports, component properties/events, plugin hooks), update the package README in the same commit; for the CDN bundle also packages/cdn/README.md's export list (a test of `@stufftr/cdn` fails for an export it doesn't name).
  Keep what the README already explains: correct or extend it, and shorten it only when the text moves to another doc that it links.
  Run an example you add or change.
  Plugin hooks are documented in PLUGINS.md.
- A component's contract is its reference: the manifest JSON Schema, editors, AI agents and the docs show its texts.
  Give the component and every prop a `description` (`strictInput`, PLUGINS.md "Components"), one line for someone writing a page; a test of `@stufftr/cdn` fails without one.
  A new component also gets an example, `docs/components/examples/<Type>.json` (a spec whose root is the component, or a `StrPost` around a field); its page on the docs site shows it live, and a test fails for a component without one.
- `llms.txt` and `llms-full.txt` (for AI agents) are made by the docs build from the guide, the components' contracts and the docs `docs/.vitepress/llms.mjs` names: don't write them by hand.
  A new guide page goes into `docs/.vitepress/guidePages.mjs` (the sidebar and both files list it), in the group whose question it answers; a root doc agents should read gets a page in `docs/reference` (`REFERENCE_PAGES`).
- Manifest keys (manifest, field, plugin `input`, `wikiConfig`) are documented in MANIFEST.md.
  What a specific manifest's fields mean belongs in the manifest itself: `metadata.description` of the manifest and of each field, not in a README.
- When a change alters behaviour a doc describes, fix that doc.
  Don't add new docs for it; extend the existing one.
- The landing page (https://stufftr.org, repo `stufftr-org/stufftr-org.github.io`) says what the kit is
  made of, which examples and tools there are and where the docs live. When a change makes that wrong
  or incomplete (a new or removed example, the app opens manifests, machines join the framework, the
  docs move), open a PR there too and link it from yours. Without access to that repo, say in your PR
  what has to change.
- Docs describe what exists.
  Planned work goes to GitHub Issues.
- Decisions that are costly to reverse go to `adr/` (one file each, see `adr/README.md`), with the reason, even before their code exists; the ADR says so.
  Issues link the ADR instead of repeating the decision, and a changed decision gets a new ADR that supersedes the old one.
  Don't record a proposal as accepted: until the user agrees, it is `Proposed`.

## Versions

- All packages have one version (Changesets, `fixed`).
  A PR that changes what a published package does adds a changeset: a file `.changeset/<name>.md` as `pnpm changeset` writes it, naming the changed packages and, in a sentence for people who use them, what changed.
  Docs, tests and tooling need none.
- While the version is 0.x: `minor` for a change an app must adapt to (say how), `patch` for everything else.
- Never set a version by hand; `pnpm version:packages` does, in a release PR (DEVELOPMENT_GUIDE.md, "Releasing to npm").

## Look ahead with GitHub Issues

Open work is tracked in the repository's [GitHub Issues](https://github.com/stufftr-org/kit/issues): one issue per piece of work, labels for the area (`core`, `domains`, `wiki`, `venue-reviews`, `tooling`), sub-issues for the parts of a larger item.

- Before starting a change, read the open issues it touches or that build on the same code (search the issues, and the sub-issues of the area's larger items).
- If an open issue would need a different data model, API or file layout than the simplest version of your change, say so before building: offer the future-ready version (what it prepares, what it costs now) or the simple one, and let the user choose.
  Don't silently build either.
- When the future-ready version costs little (a field name, a parameter, a module boundary), prepare it and mention which issue it prepares.

## Keep the issues in sync

GitHub Issues are the single list of open work.
Docs (DEVELOPMENT_GUIDE.md, INTEGRATION.md, READMEs) link to issues instead of keeping their own TODO lists.
ROADMAP.md is obsolete: kept for a while as the record from before issues (its items are the issues labelled `roadmap`), not updated anymore.

- A bug or request reported in chat gets an issue before the fix: the report in the user's words, what you found, the area's label (`bug` for bugs).
  Open it yourself (one call, not an agent), one per report (related small ones: one issue with a checklist), and say its number.
  The PR that fixes it closes it.
- A PR that completes an issue says `Closes #<number>` in its description, so merging closes it.
- When a change completes part of an issue, comment on the issue (or edit it) to say what's left.
- When you find new work (a bug you didn't fix, a follow-up, a TODO comment you add), open an issue for it, with the area's label (a sub-issue of the larger item it belongs to), rather than adding it to a doc; a TODO comment names the issue (`TODO(#123)`).
  Ask the user before opening issues outside the change at hand.
- Don't delete issues; closed ones record what's done.

## Commits

- Commit and push on a working branch without asking; never commit or push to `main`.
  Changes reach `main` only through a pull request the user merges.
