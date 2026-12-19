# ADR-0025: Keeping values by target: a keeper registry in `@stufftr/ui`, `stufftr.setting:<key>` on Nostr

- **Status:** Proposed
- **Date:** 2026-12-19
- **Issues:** #713 (Q28 open), #698 (Q27)

## Context

`<str-theme-editor apply="page">` keeps a reader's theme where the app says (Q27 on #698): this device, the user's private Evolu space, their own setting on Nostr, or the app's own handler.
#713 will keep a dashboard's state in the same places.
`@stufftr/ui` depends on nothing of ours, so it can't reach Evolu or Nostr itself, and how a manifest declares a target is still open (Q28 on #713).

## Decision

This is a proposal, not decided: Jan decides whether it is accepted.

1. **Targets are names, keepers are registered.**
   `@stufftr/ui`'s main entry holds a registry of keepers, `{ read(key), write(key, value) }`, async, returning results shaped like `@stufftr/core`'s `Result` (`registerKeeper`, `readKept`, `writeKept`).
   `local` (this browser's `localStorage`, `stufftr:kept:<key>`) is built in; `@stufftr/local/browser` registers `space:private` (a settings store; `startEvolustrSync()` registers its own) and `nostr`.
   A component only names a target (`keep`), set by the app; no manifest key until Q28 is answered.
2. **`space:private` is the evolustr settings store** (the `strSetting` table, a row per setting with a JSON value): no schema change.
   A setting syncs between the user's devices when one of the app's sync parts names it, and stays on the device otherwise, as every setting does.
3. **`nostr` is NIP-78 app data encrypted to the user:** kind 30078, `d` tag `stufftr.setting:<key>`, content the value as JSON encrypted with NIP-44 to the user's own key, an `alt` tag; the newest event wins.
   The prefix is `stufftr.setting:`, not `stufftr:`, so readers of manifests and posts (`stufftr:<id>`, `stufftr:<id>:<uuid>`) never take a setting for one.

## Consequences

- Built in #705 for the theme editor; a dashboard's state paths can use `readKept` and `writeKept` later.
- The `d` tag format is on relays once published: changing it later means reading both.
- Still open (#713): how a manifest declares targets, consent for shared targets (`space:community`), conflicts, limits.
