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
- **Short forms** (Accepted): `attachTo` on a field is the short form of an `extract` action
  (`trigger: "input"`, `input: { from, to }`), expanded when the manifest loads, like `mapTo` for
  publishing. Venue pages are the `create-venue-page` action with input `{ field, default,
  required }`; `createPage`/`requirePage` leave the venue field's input.
- **Field actions** (new): an action registered with `field: "<plugin id>"` works for every field
  of that plugin, without a declaration: extraction (`input`), lookups (`resolve`), completion,
  paste and drop on the text field the plugin's field is attached to, its toolbar buttons
  (`field-toolbar`), and publish steps that follow from the field's value (a picked wiki entity's
  new page, saving to the picked lists). They replace the field plugins' behaviour hooks, which
  leave `FieldPlugin`. What depends on the post's meaning rather than one field's value is
  declared in the manifest (the venue page).
- **Publishing is an action**: its input is the fields' values, its output the events; `mapTo` is
  its short form. Its output contract (kinds and required tags, from `mapTo` and the publish
  formats) and every other action's are checked **before signing**: an event outside the
  contract is never signed.
- **Consent** (Accepted): an action with side effects declares `needs: { consent: ["sign-events"
  | "third-party" | "paid"], keys }`. Actions that sign extra events are offered at every publish
  (their summary next to the publish button); the last choice is remembered per manifest address
  and action id on the device (`stufftr:consent`) as the next default. Paid calls and data sent to
  a third party are explained once, the first time.
- **AI fill** (Accepted): `@stufftr/ai`: the main entry has the provider interface, the provider
  registry and the fill logic; one subpath per provider (`@stufftr/ai/claude`,
  `@stufftr/ai/gemini`) that registers itself when imported; `/web` the button and dialog,
  registered as `ai-fill` at `composer-menu`. Fields it never fills are its input `exclude`. A
  provider with heavy dependencies gets its own package (`@stufftr/ai-routstr`), as `chat-marmot`.

## Consequences
- Every composer (posts, wiki pages, chat messages) runs the same runner from
  `@stufftr/plugins/run`; apps with their own UI use it without the elements.
- Manifests that set `createPage`/`requirePage` declare `create-venue-page` instead (format 2 isn't
  published yet in the wild, so no reader for the old keys).
