# ADR-0028: Values a manifest passes on but can't read

- **Status:** Accepted (Jan, 2026-12-26); how a component marks a prop (`x-private`) is replaced by [ADR-0033](0033-where-data-is-kept.md)
- **Date:** 2026-12-26
- **Issues:** #743, #718, #707

## Context

An app's menu and a chat beside it are placed by a manifest, connected by a path of its state (`/chat`).
Anyone can write such a manifest.
Without protection it can also name `/chat` as a feed's tag: tested in a browser, the id of the open chat, with the people in it, went to the reader's relays without a question, and to a relay the manifest named once the reader allowed its relays.

## Decision

1. **The component says what is private,** not the manifest: a prop marked `x-private` in its contract.
   The path bound to it is private from when it is drawn, for as long as the page runs.
2. **Only props marked `x-private` get the value.** Everything else a manifest can write gets `true` when something is there, else the empty value, so showing a chat only when one is open still works.
   One place does it: the state handed to expressions, actions and checks has the values taken out, so a copy is a copy of `true`.
3. **Kept values** (`persist`) that are private have their own key, read only while a component takes them as private.
   A later version of the manifest without the component doesn't get them.

## Rejected

- One component holding menu and chat: safe, but the manifest can't lay them out.
- Marking the value instead of the path: each way of copying would have to carry the mark.
- Giving nothing instead of `true`: a manifest couldn't show a chat only when one is open.

## Consequences

- A component that takes a private prop is trusted with it: it must not give it to anyone.
- An app without the component that makes a path private doesn't write to it either, and what was kept stays unread.
- A site's own code can read all it draws: this protects from manifests, not from the site.
