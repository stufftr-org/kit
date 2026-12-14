# ADR-0020: Declared actions and field actions

- **Status:** Proposed (the answered points are Accepted on #598; the field-action split is new
  here and waits for the PR's review)
- **Date:** 2026-12-13
- **Builds on:** ADR-0009 (what an action is), ADR-0014 (no secrets in manifests), ADR-0019
- **Issues:** #598, #557 (items 17, 26–31), #559, #347, #495, #472

## Context
Behaviour hid in field plugins' hooks (`beforePublish`, `afterPublish`, `enrichFormData`,
`parseJson`'s lookups, `textareaCompletion`, `handleTextarea*`, `getFieldActions`,
`publishSummaryTagName`) and in plugin settings (`createPage`, `requirePage`, `attachTo`). #598
moves it to actions (ADR-0009). The manifest key, consent and the AI package were answered on
#598 (comment of 2026-12-13, "Answers"); this ADR records them and how the code splits.

## Decision
- **The manifest key `actions`** (Accepted on #598): `[{ id, action, trigger | place, input,
  output, metadata }]`. `action` names the registered action; `id` names this use, so one action
  can be declared twice; `extends` merges by `id`. An entry has a `trigger` or a `place`, not
  both. `input` holds fixed values, checked against the action's `input` contract; `output`
  (`{ events: [{ kind, requiredTags }] }`) may only narrow the action's own. A manifest naming an
  action the app hasn't registered shows it as unavailable, not as an error.
- **Places are open ids** (#667 review, 2026-12-14): the kit's own places (`field-toolbar`,
  `event-header`, `event-menu`, `composer-menu`, `message-menu`, `entity-create`) are known, and any
  other place is `<prefix>:<name>` (`calendar:day`, `list:item-menu`), owned by the component that
  renders it (`actionsAt(place)`). A dashboard is a tree of components (#645, #458) that domains and
  apps add, so the kit can't list their places. A place nothing on the page renders offers nothing,
  like an unregistered action. Placing an action in one component of a dashboard (a component id
  next to the place) waits for the dashboard's data model (#458).
- **`mapTo` and `attachTo` stay field data** (#557, corrected on #598 2026-12-14): nothing is
  expanded into `actions` when the manifest loads. Publishing reads `mapTo` (its output contract
  is derived from it); the attached field's extraction (its plugin's `input` field actions) reads
  `attachTo`. `extends` merges them by field id; `attachTo: null` clears an inherited one. Venue
  pages are the `create-venue-page` action with input `{ field, default, required }`;
  `createPage`/`requirePage` leave the venue field's input.
- **Field actions** (new): an action registered with `field: "<plugin id>"` works for every field
  of that plugin, without a declaration: extraction (`input`), lookups (`resolve`), completion,
  paste and drop on the text field the plugin's field is attached to, its toolbar buttons
  (`field-toolbar`), and publish steps that follow from the field's value (a picked wiki entity's
  new page, saving to the picked lists). They replace the field plugins' behaviour hooks, which
  leave `FieldPlugin`. What depends on the post's meaning rather than one field's value is
  declared in the manifest (the venue page).
- **Publishing is an action**: its input is the fields' values, its output the events. Its output
  contract (kinds and required tags, from `mapTo` and the publish formats; replies to notes as
  NIP-22 comments, kind 1111) and every other action's are checked **before signing**, a declared
  action's against both its registered contract and the declaration's narrowing: an event outside
  them is never signed.
- **Kinds in normal mode** (#598, 2026-12-14): `mapTo` and `publishFormats` may only name an
  allowlist (`1`, `1111`, `20–22`, `1063`, `9802`, `30000–39999` without the NIP-51 sets
  `30000–30007`, `30015`, `30030`, without `37375` and `39000–39009`), and no `d` tag of kind
  30078. New kinds fail closed. Advanced mode lifts both; registered actions keep their own
  contracts; the signer is the last check.
- **Consent** (Accepted; tickboxes per #598 2026-12-14): an action with side effects declares
  `needs: { consent: ["sign-events" | "third-party" | "paid"], keys }`. Tickboxes next to the
  publish button cover actions that sign extra events and the manifest's settings that send data
  elsewhere or lower privacy (field plugins' `consent` settings: upload servers, search relays,
  keeping a photo's location); those that send data before Publish are also shown at their field
  before first use. Choices are remembered on the device (`stufftr:consent`) per manifest address
  plus a hash of those settings, the last one the next default. The app decides which manifests
  it trusts; for others the settings start unticked, whatever the manifest says, and unticked the
  field works without them (the user's own servers and relays, the location stripped) or is off.
  Manifest relays never get an automatic NIP-42 AUTH. Kinds aren't part of consent. Paid calls and
  data sent to a third party are explained once, the first time.
- **AI fill** (Accepted): `@stufftr/ai`: the main entry has the provider interface, the provider
  registry and the fill logic; one subpath per provider (`@stufftr/ai/claude`,
  `@stufftr/ai/gemini`) that registers itself when imported; `/web` the button and dialog,
  registered as `ai-fill` at `composer-menu`. Fields it never fills are its input `exclude`. A
  provider with heavy dependencies gets its own package (`@stufftr/ai-routstr`), as `chat-marmot`.

## Consequences
- Every composer (posts, wiki pages, chat messages) runs the same runner from
  `@stufftr/plugins/publish` and the same choices from `@stufftr/plugins/consent`; apps with their
  own UI use them without the elements.
- Manifests that set `createPage`/`requirePage` declare `create-venue-page` instead (format 2 isn't
  published yet in the wild, so no reader for the old keys).
