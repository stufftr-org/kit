# ADR-0025: Keeping values by target: keepers in `@stufftr/ui`, `persist` in the envelope, the user's say, evolustr's settings on Nostr

- **Status:** Proposed
- **Date:** 2026-12-19
- **Issues:** #713 (Q28, Q29, Q30, Q31), #698 (Q27)

## Context

`<str-theme-editor apply="page">` keeps a reader's theme where the app says (Q27 on #698): this device, the user's private Evolu space, their settings on Nostr, or the app's own handler.
#713 keeps a dashboard's state in the same places, declared by the manifest.
`@stufftr/ui` depends on nothing of ours, so it can't reach Evolu or Nostr itself.
Keeping is the reader's data: nothing may leave their device without them knowing where it goes and who can read it.

## Decision

This is a proposal, not decided: Jan decides whether it is accepted.
Q28, Q29 and Q30 on #713 answered where a manifest declares it, who decides, what the `nostr` and `space:private` targets are, and what becomes of `space:community` and `nostr` in `persist`; this records how it was built.

1. **Targets are names, keepers are registered.**
   `@stufftr/ui`'s main entry holds a registry of keepers, `{ read(key), write(key, value) }`, async, returning results shaped like `@stufftr/core`'s `Result` (`registerKeeper`, `readKept`, `writeKept`), optionally `writeAll` (several keys in one write), `explicit` (written only on the user's explicit action), `shared` (the settings all the user's apps share) and `reach` (who can read it).
   `local` (this browser's `localStorage`, `stufftr:kept:<key>`) is built in; `@stufftr/local` registers `space:private` (`startEvolustrSync()`, unless `keepSettings: false`) and `nostr` (`registerNostrKeeper()`).
2. **A manifest declares it in the envelope** (Q28): `"persist": { "/theme": "space:private", "/genre": "local" }`, by JSON Pointer into the body's state, beside `fields` and `rules`.
   Not in the spec: it is json-render's, and a key of ours there could clash with a later one of theirs; pointers also fit another body format (A2UI's data model).
   Targets: `local`, `space:private`, `space:community`; not `/host` nor a post's field values (`/post…`).
   A bad entry is a `presentation` issue and is left out.
   `nostr` is not a target (Q30): an entry naming it is left out with its own issue (`persist-nostr`), and the app can't name it either (`mergePersist`).
   `extends` changes it per pointer (`null` removes one).
   Each value is kept under `<page>#<pointer>`, the page being the manifest's address when it was loaded by one, else its id.
3. **Who decides, last wins:** the manifest proposes, the app may override per pointer (`<str-dashboard>`'s `persist`, as with `hideParts`; any target it registered but `nostr`; `null` keeps one in the page), and the user has the final say.
4. **Nothing leaves the device unannounced** (`keepConsent` in `@stufftr/ui`): the first time a value would be kept outside this device, the user is asked through a registered prompt (`setKeepPrompt`; `<str-keep-prompt>`, built on `<str-confirm-dialog>`) where it goes and who can read it (only them on their devices, a community, any app they let decrypt, the app's own handler), and may keep it on this device instead.
   `local` is never asked.
   Their answer is kept on the device (`localStorage`, `stufftr:keep-choices`) per key and target; `<str-kept-data>` lists the choices with a switch each, and switching moves the value.
   Without a prompt, or without an answer (the prompt closed with Close or Escape: Q30), the value stays on this device for that page, and the question comes back on a later visit; "Only on this device" is an answer and is kept.
   The theme editor and `<str-dashboard>` keep through this layer, and add a `<str-keep-prompt>` when the page has none.
5. **`nostr` is evolustr's shared settings event** (Q29, evolustr SPEC §9), not events of our own: one kind 30078 per user, `d` `evolustr:settings:v1`, NIP-44 encrypted to the user, `{ v: 1, values: { key: { value, at } } }`, merged per key with the newer `at` winning.
   Its standard keys where they exist (`theme` as `light`/`dark`/`system`, `language`, `fontScale`, `density`, …), ours as `x-stufftr-<name>`: the theme editor writes the scheme to `theme` (`auto` as `system`) and the full theme to `x-stufftr-theme`, and reads the full one first.
   A write reads the event from every relay, decrypts it, sets our keys, keeps every other app's, and publishes it again; one it can't read is never overwritten.
   It is written **only on an explicit user action** ("Use for all apps": `shareKept`), since each write signs and encrypts and may prompt; automatic writes stay on this device, and reading takes this device's copy first (as evolustr's own `app ?? shared`).
   **Any app the user lets decrypt reads it**: harmless preferences only, said in the prompt and the docs.
   **Only components with their own explicit button write there, and only keys they registered** (Q30, Q31): an allowlist in `@stufftr/ui`'s main entry (`registerSharedSetting(key, description)`, `isSharedSetting`), each key with a short description of what it holds, shown when the user is asked before "Use for all apps".
   Since any app can read the event, "harmless preferences only" is enforced by a list someone looked at, not by a key's shape (the pattern checks of Q30 are dropped).
   Today the theme editor registers `theme` and `x-stufftr-theme` when it loads (`registerThemeSettings`); a page's `<page>#<pointer>` is never registered.
   Three layers keep it so: `persist` refuses `nostr`; `writeKeptValue` never writes to a `shared` keeper (only `shareKept` does, and it refuses, as a result and before asking, any key that isn't registered); the Nostr keeper refuses any key its `allowed(key)` check doesn't pass, and every key when it has none.
   The tiers decide where the check lives: `@stufftr/ui` depends on nothing of ours and `@stufftr/local`'s main entry only on `signer` and `core`, so the registry is in `ui`, the main-entry keeper (`nostrKeeper`) takes the check as an option, and `@stufftr/local/browser`'s `registerNostrKeeper` (which already imports `ui` to register keepers) always passes `ui`'s `isSharedSetting`.
   Nothing is mirrored into evolustr's `appSettings` (Q30, item 4).
   The format is implemented in `@stufftr/local` (`evolustrSettings`) to match `@evolustr/core`'s, tested against it, without depending on it.
   The earlier proposal, `d` tag `stufftr.setting:<key>` per setting, is dropped (never released).
6. **`space:private` is the evolustr sync's settings store** (the `strSetting` table, a row per setting, `kept:<key>`), in a built-in sync part "Kept settings", on by default and listed in `<str-post-sync>` so the user can turn it off (Q29).
   While sync isn't active it falls back to this device; when sync becomes active and some wait there, the user is asked once whether they move (their answer is the part's choice).
   Evolustr's own app settings (`evolustrMeta`, key `appSettings`) are not used: they are one document in one row, meant for app overrides of the shared settings (standard and `x-` keys only), written from a copy read when the database opens (a change on another device in between is overwritten), only available while unlocked, and not separately switchable in the sync settings.
7. **A target falls back where nothing keeps in it** (Q30): `space:community` is in the format, but no community space is supported yet, and later a page may run where there is no community.
   One resolve step maps the requested target to an available one (`availableKeepTarget` in `@stufftr/ui`, the table `KEEP_FALLBACKS`): `space:community` → `space:private` when it has a keeper (the evolustr sync registers one; while sync isn't active it keeps on this device, as 6 says) → this device; any target without a keeper falls back to this device.
   The user is asked about the target the value really goes to.
   The loader warns (`persist-fallback`, a `warning`; "community spaces aren't supported yet: kept in your private space / on this device") and keeps the entry, so a later community keeper takes it without a manifest change.

## Consequences

- Built in #705: the theme editor, `<str-render>` and `<str-dashboard>` keep through the same layer.
- `persist` is in the envelope's schema: an older reader refuses envelopes that have it (its schema has no such key).
- The evolustr settings event is shared with other apps: our keys there (`x-stufftr-theme`) are on relays once the user shares them, so renaming them later means reading both.
- A component that wants a new shared setting registers it with a description, which is reviewed with its code; an app that calls `nostrKeeper` itself without `allowed` can't write at all.
- A manifest with `"nostr"` in `persist` (possible before Q30) still loads: that entry is left out with an issue, and the state stays in the page.
- Still open (#713): consent and conflicts for `space:community` once it has a keeper, limits (size, count).
