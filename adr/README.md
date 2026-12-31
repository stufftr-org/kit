# Architecture decision records

One file per decision that is costly to reverse: what was decided, why, and what follows from it.
Small points stay in their issues.

- **Issues are the list of work; ADRs hold decisions.** An issue links the ADR ("decided, see ADR-0010") instead of repeating it, so the decision text lives in one place.
- **Status:** `Proposed` (written down, not agreed), `Accepted`, `Superseded by ADR-NNNN`, `Rejected`.
  An ADR may be accepted before its code exists; it says so under "Consequences".
- **Changing a decision:** add a new ADR that supersedes the old one, and mark the old one `Superseded`.
  Don't rewrite history; fix typos and links freely.
- **Format:** title, status, date, context, decision, consequences, links.
  Keep it short.
- **Numbering:** next free number, never reused.

| ADR | Decision | Status |
|---|---|---|
| [0001](0001-no-barrel-files.md) | No barrel files; explicit subpath exports | Accepted |
| [0002](0002-functional-core.md) | Functional core: pure functions, no classes holding state | Accepted |
| [0003](0003-framework-agnostic.md) | Core and plugins framework agnostic | Accepted |
| [0004](0004-type-first.md) | TypeScript strict mode | Accepted |
| [0005](0005-pnpm-monorepo.md) | pnpm workspaces monorepo | Accepted |
| [0006](0006-small-files.md) | Source files under 500 lines | Accepted |
| [0007](0007-manifest-v2-no-compatibility-layer.md) | Manifest v2: no compatibility layer, v1 manifests updated in place | Accepted; in-place part superseded by 0018 |
| [0008](0008-json-schema-for-manifests.md) | JSON Schema for value contracts and the manifest manifest, not zod | Accepted |
| [0009](0009-action-meaning.md) | "Action" means an operation that may produce events, as in applesauce | Accepted |
| [0010](0010-components-by-registry-id.md) | Data names components by registry id, never by element tag | Accepted |
| [0011](0011-package-split.md) | Split `core`: manifest package, standard helpers, format spec | Accepted |
| [0012](0012-translations-as-events.md) | Translations are their own events, not manifest keys | Accepted |
| [0013](0013-client-tag.md) | Posts name their manifest; `client` tag for the publishing app | Accepted |
| [0014](0014-no-secrets-in-manifests.md) | No secrets in manifests | Accepted |
| [0015](0015-applesauce-base.md) | applesauce as the Nostr base library | Accepted |
| [0016](0016-dashboards-as-component-trees.md) | Dashboards are component trees; inputs are just inputs | Accepted; per-breakpoint values superseded by 0022 |
| [0017](0017-element-prefix-str.md) | `str-` prefix for elements, classes and tokens | Accepted |
| [0018](0018-v2-manifests-under-new-namespace.md) | v2 manifests published under `stufftr:<id>`; v1 events stay as they are | Accepted |
| [0019](0019-manifest-format-2-keys.md) | The keys of manifest format 2: `format`, `input`, `view`, rules, aggregations, parts | Accepted |
| [0020](0020-declared-actions.md) | Declared actions and field actions: the `actions` key, short forms, consent, `@stufftr/ai` | Accepted |
| [0021](0021-ignite-ui-wrapped.md) | Ignite UI for layout and controls, wrapped; our tokens share its palette | Accepted |
| [0022](0022-dashboard-syntax.md) | The syntax of dashboards: `root`, `state`, `$bind`, `output`, `visible`; no values per screen size | Accepted |
| [0023](0023-manifest-format-json-render.md) | Manifests as an envelope around json-render bodies: `StrPost`, field elements, `/host`, the catalog from our contracts, `@stufftr/render`; supersedes 0022's syntax and parts of 0019 | Accepted |
| [0024](0024-component-changes.md) | Changing components that published manifests use: compatible changes free, breaking ones raise the version (`"0.1"`, `"0.2"`; migrated, or optionally until 1.0), the envelope's `components` recording the versions written for, tolerant drawing, checking where written (an editor warns about components changed since and offers their migration before republishing stamps the current versions), compatibility tests | Accepted |
| [0025](0025-keeping-values.md) | What a page remembers for you, and where: three places (`device`, `private`, `community`) named in the manifest's `persist`, the app may change them, the reader has the final say, asked once per page; `community` falls back; "Use for all apps" (evolustr's shared settings) only from a component's own button | Accepted |
| [0026](0026-map-package.md) | One map: `@stufftr/map` on Leaflet, vector tiles by MapLibre, clusters by supercluster; no keys by default, the user's servers over the page's, Google by key only | Accepted |
| [0027](0027-json-render-lit.md) | The generic json-render renderer is its own package, `@stufftr/json-render-lit`; changes which packages of 0023 may depend on json-render | Accepted |
| [0028](0028-private-values.md) | Private values: a component marks a prop `x-private`; the rest of the manifest gets `true` instead of the value at that path, also when it is kept | Accepted |
| [0029](0029-ai-draft-label.md) | Posts drafted with AI carry a NIP-32 label (`ai-draft` in `stufftr.ai`); the order of a wiki page's versions doesn't change | Accepted |
| [0030](0030-suggested-changes.md) | Update comments write places, people, pages and dates as text with links (`nostr:`, OpenStreetMap, `geo:`), on the same `update:<field>:<value>` lines | Accepted |
| [0031](0031-places-in-lists.md) | A place without a wiki page is a list item by one of its ids, as an `i` tag; items a wiki page says are one place are merged when read | Accepted |
| [0032](0032-things-without-a-page.md) | What a post names without a wiki page (a place, a beer) has plain `i` tags and a line of the text, one way for every field type; a list has an `i` tag for every id of a place | Accepted |
| [0033](0033-where-data-is-kept.md) | Where the user's data is kept: a path and sorts of data in the contract, four places, the user's choice over the app's preset over the default, a list per device; `readers` replaces `x-private` of 0028 | Accepted |
| [0034](0034-list-filters.md) | Components that show posts take Nostr's filters (any of them, all keys of one), values from Nostr lists (`$list`) and a `place`; what is missing finds nothing; which kinds Nostr lists of people, calendars and venues have | Accepted |
| [0035](0035-suggested-items.md) | Suggesting an item for somebody else's list (an event for a calendar): a NIP-22 comment on the list with a line `add:<field>:<item>`; adding it is the owner's yes, how to decline is their choice | Accepted |
