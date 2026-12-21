# ADR-0025: Keeping values by target: keepers in `@stufftr/local`, `persist` in the envelope, the user's say, evolustr's settings on Nostr

- **Status:** Proposed
- **Date:** 2026-12-19
- **Issues:** #713 (Q28, Q29, Q30, Q31, `space:community` of 2026-12-21), #698 (Q27), #691 (where the logic lives, Jan's decision 2 of 2026-12-21)

## Context

`<str-theme-editor apply="page">` keeps a reader's theme where the app says (Q27 on #698): this device, the user's private Evolu space, their settings on Nostr, or the app's own handler.
#713 keeps a dashboard's state in the same places, declared by the manifest.
`@stufftr/ui` depends on nothing of ours, so it can't reach Evolu or Nostr itself, and its main entry holds tokens and names, not module state of the user's data.
Keeping is the reader's data: nothing may leave their device without them knowing where it goes and who can read it.

## Decision

This is a proposal, not decided: Jan decides whether it is accepted.
Q28, Q29 and Q30 on #713 answered where a manifest declares it, who decides, what the `nostr` and `space:private` targets are, and what becomes of `space:community` and `nostr` in `persist`, and Jan's comment of 2026-12-21 what `space:community` is; this records how it was built.

1. **Targets are names, keepers are registered.**
   `@stufftr/local`'s main entry (framework-free) holds a registry of keepers, one type `Keeper`: `{ read(key), write(key, value) }`, async, returning `Result`s (`registerKeeper`, `readKept`, `writeKept`), optionally `writeAll` (several keys in one write), `explicit` (written only on the user's explicit action), `shared` (the settings all the user's apps share) and `reach` (who can read it).
   `local` (this browser's `localStorage`, `stufftr:kept:<key>`) is built in, over the same localStorage settings store as the app's settings (`localStorageSettings`); `space:private` is registered by `startEvolustrSync()` (unless `keepSettings: false`) and `nostr` by `registerNostrKeeper()`.
   `@stufftr/ui` keeps only elements that take plain data and fire events (`<str-keep-prompt>`, `<str-kept-data>`, the theme editor's `keep` through a driver slot); `@stufftr/local/web/keep` wires them (#691).
2. **A manifest declares it in the envelope** (Q28): `"persist": { "/theme": "space:private", "/genre": "local" }`, by JSON Pointer into the body's state, beside `fields` and `rules`.
   Not in the spec: it is json-render's, and a key of ours there could clash with a later one of theirs; pointers also fit another body format (A2UI's data model).
   Targets: `local`, `space:private`, `space:community`; not `/host` nor a post's field values (`/post…`).
   A bad entry is a `presentation` issue and is left out.
   `nostr` is not a target (Q30): an entry naming it is left out with its own issue (`persist-nostr`), and the app can't name it either (`mergePersist`).
   `extends` changes it per pointer (`null` removes one).
   Each value is kept under `<page>#<pointer>`, the page being the manifest's address when it was loaded by one, else its id.
3. **Who decides, last wins:** the manifest proposes, the app may override per pointer (`<str-dashboard>`'s `persist`, as with `hideParts`; any target it registered but `nostr`; `null` keeps one in the page), and the user has the final say.
4. **Nothing leaves the device unannounced** (`keepConsent` in `@stufftr/local`): the first time a value would be kept outside this device, the user is asked through a registered prompt (`setKeepPrompt`; `ensureKeepPrompt` shows it in a `<str-keep-prompt>`, built on `<str-confirm-dialog>`) where it goes and who can read it (only them on their devices, a community, any app they let decrypt, the app's own handler), and may keep it on this device instead.
   `local` is never asked.
   Their answer is kept on the device (`localStorage`, `stufftr:keep-choices`) per key and target; `<str-kept-settings>` lists the choices in a `<str-kept-data>` with a switch each, and switching moves the value.
   Without a prompt, or without an answer (the prompt closed with Close or Escape: Q30), the value stays on this device for that page, and the question comes back on a later visit; "Only on this device" is an answer and is kept.
   The theme editor and `<str-dashboard>` keep through this layer, and make sure the page has a prompt (`ensureKeepPrompt`).
5. **`nostr` is evolustr's shared settings event** (Q29, evolustr SPEC §9), not events of our own: one kind 30078 per user, `d` `evolustr:settings:v1`, NIP-44 encrypted to the user, `{ v: 1, values: { key: { value, at } } }`, merged per key with the newer `at` winning.
   Its standard keys where they exist (`theme` as `light`/`dark`/`system`, `language`, `fontScale`, `density`, …), ours as `x-stufftr-<name>`: the theme editor writes the scheme to `theme` (`auto` as `system`) and the full theme to `x-stufftr-theme`, and reads the full one first.
   A write reads the event from every relay, decrypts it, sets our keys, keeps every other app's, and publishes it again; one it can't read is never overwritten.
   It is written **only on an explicit user action** ("Use for all apps": `shareKept`), since each write signs and encrypts and may prompt; automatic writes stay on this device, and reading takes this device's copy first (as evolustr's own `app ?? shared`).
   **Any app the user lets decrypt reads it**: harmless preferences only, said in the prompt and the docs.
   **Only components with their own explicit button write there, and only keys they registered** (Q30, Q31): an allowlist in `@stufftr/local`'s main entry (`registerSharedSetting(key, description)`, `isSharedSetting`), each key with a short description of what it holds, shown when the user is asked before "Use for all apps".
   Since any app can read the event, "harmless preferences only" is enforced by a list someone looked at, not by a key's shape (the pattern checks of Q30 are dropped).
   Today `theme` and `x-stufftr-theme` are registered when `@stufftr/local/web/keep` loads (`registerThemeSettings`); a page's `<page>#<pointer>` is never registered.
   Three layers keep it so: `persist` refuses `nostr`; `writeKeptValue` never writes to a `shared` keeper (only `shareKept` does, and it refuses, as a result and before asking, any key that isn't registered); the Nostr keeper refuses any key its `allowed(key)` check doesn't pass, and every key when it has none.
   The registry is in `@stufftr/local`'s main entry with the keepers; the main-entry keeper (`nostrKeeper`) takes the check as an option, and `/browser`'s `registerNostrKeeper` always passes `isSharedSetting`.
   Nothing is mirrored into evolustr's `appSettings` (Q30, item 4).
   The format is implemented in `@stufftr/local` (`evolustrSettings`) to match `@evolustr/core`'s, tested against it, without depending on it.
   The earlier proposal, `d` tag `stufftr.setting:<key>` per setting, is dropped (never released).
6. **`space:private` is the evolustr sync's settings store** (the `strSetting` table, a row per setting, `kept:<key>`), in a built-in sync part "Kept settings", on by default and listed in `<str-post-sync>` so the user can turn it off (Q29).
   While sync isn't active it falls back to this device; when sync becomes active and some wait there, the user is asked once whether they move (their answer is the part's choice).
   Evolustr's own app settings (`evolustrMeta`, key `appSettings`) are not used: they are one document in one row, meant for app overrides of the shared settings (standard and `x-` keys only), written from a copy read when the database opens (a change on another device in between is overwritten), only available while unlocked, and not separately switchable in the sync settings.
7. **A target falls back where nothing keeps in it** (Q30): a page may run where there is no community (a config without one), or its group space isn't open here.
   One resolve step maps the requested target to an available one (`availableKeepTarget` in `@stufftr/local`, the table `KEEP_FALLBACKS`): `space:community` (and any `space:community:<id>`) → `space:private` when it has a keeper (the evolustr sync registers one; while sync isn't active it keeps on this device, as 6 says) → this device; any target without a keeper falls back to this device.
   The user is asked about the target the value really goes to.
   The loader warns that a `space:community` entry may fall back (`persist-fallback`, a `warning`) and keeps the entry; it can't know where the page will run.
8. **`space:community` is the group space the page runs in** (#713, 2026-12-21), without Concord: `@stufftr/local`'s group spaces (`groupStore` with a `SpaceKeyProvider`, synced between members through Evolu, `addSpace`), whose key comes from the group's transport (a Marmot group's through `@stufftr/chat`'s `groupSpace` now; later a NIP-17 group, a Concord community).
   - **Which community:** the host names it, read-only like the rest of `/host`: `/host/space`, the space's `id` and `name`.
     `keepState` (`@stufftr/render`) turns `space:community` into `space:community:<id>` there (`pageKeepTarget`); the app's `persist` may name `space:community:<id>` itself.
     Without one, 7's fallback applies.
   - **Keeping:** `communityKeeper` (`@stufftr/local/private`) writes each value as one row of the space, by `<page>#<pointer>`: a kind 30078 event with the `-` tag, `d` `stufftr:kept:<key>` and the type label `kept` (`stufftr.type`), wrapped and encrypted with the group's keys like everything in the space, and reads the newest back.
     It is signed with a key derived from the group's current generation (`spaceKeySigner`), not a member's, so the row is the same for every member and the user's signer isn't asked on each change.
     `@stufftr/local/browser` registers one per space the page opens with its keys (`Space.keys`; `ensureCommunityKeepers`, which `@stufftr/web`'s keeping calls), as `space:community:<id>`, with the group's name as the keeper's `group`.
   - **Consent:** as 4, the first write asks, naming the group ("Members of <group> will see this", the question's `group`), with "Only on this device" as the alternative; the choice keeps the group's name, and `<str-kept-data>` shows it.
   - **Conflicts:** one value per page and pointer; the newest write wins, as Evolu merges rows (a write is dated after the newest one there, also within one second).
     Shared state isn't a collaborative editor: when two members change a value at once, one change is lost.
   - **Removal from a group:** someone removed doesn't get the next generation's key, so they stop seeing new values; the values they already had stay with them.

## Consequences

- Built in #705: the theme editor, `<str-render>` and `<str-dashboard>` keep through the same layer.
- `persist` is in the envelope's schema: an older reader refuses envelopes that have it (its schema has no such key).
- The evolustr settings event is shared with other apps: our keys there (`x-stufftr-theme`) are on relays once the user shares them, so renaming them later means reading both.
- A component that wants a new shared setting registers it with a description, which is reviewed with its code; an app that calls `nostrKeeper` itself without `allowed` can't write at all.
- A manifest with `"nostr"` in `persist` (possible before Q30) still loads: that entry is left out with an issue, and the state stays in the page.
- A `space:community` row doesn't say which member wrote it (it is signed with the group's key); a member who has the key can overwrite any value of the group's pages.
- Still open (#713): limits (size, count).
