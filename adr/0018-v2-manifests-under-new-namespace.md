# ADR-0018: v2 manifests are published under the `stufftr` namespace; v1 events stay as they are

- **Status:** Accepted; the lookup part amended on #651 (2026-12-13/14)
- **Date:** 2026-12-12
- **Supersedes:** the "updated in place" part of ADR-0007; its other points stand
- **Issues:** #652, #648, #658, #219

## Context
ADR-0007 has the v1 manifests in use updated in place: same address, v2 content. Since then the toolkit was renamed (#648): new manifests get the d-tag `stufftr:<id>`, and lookups ask for `stufftr:<id>` and `nostr-post:<id>` in one filter and take the newer event. Sites still on the old bundle (the frozen copy at `saintego.github.io/nostr-post/`, e.g. WorldTrip until it switches) read only the `nostr-post:<id>` event, and only in the v1 format: v2 content at that address would break them.

## Decision
- The conversion (#652) publishes each v1 manifest in use in the v2 format **under `stufftr:<id>`**: same author, same id.
- The `nostr-post:<id>` event stays **as it is, in v1**, for the old bundle. It isn't edited again.
- **Lookups ask relays only for `stufftr:<id>`** (amended on #651): v2 supports old manifest
  *links*, not the old format, so it never asks for `nostr-post:<id>`, whose v1 event it can't
  use. Among the events it gets it takes the newest that loads (`storeNewestReadable`).
- Posts keep their `a` tags: old posts name `…:nostr-post:<id>`; the reader takes the author and id
  from it (and from old `l` labels, #658) and finds the v2 event at `stufftr:<id>`. New posts name
  `…:stufftr:<id>`. A manifest that was never converted doesn't display in v2.
- Readers still read only the v2 format (ADR-0007): the old event matters only to the old bundle.

## Consequences
- The validation against real posts (#219 step 7) compares v1 (the old event) with v2 (the new one), as before.
- When the old namespace isn't read anymore (#658), old posts' `a` tags no longer resolve by themselves: they rely on the label and on the `stufftr:<id>` event having the same id.
- The old events can be deleted (NIP-09) once no site uses the old bundle.
