# ADR-0033: Where the user's data is kept, by path

- **Status:** Accepted (Jan, 2026-12-29, on #923)
- **Date:** 2026-12-29
- **Issues:** #923, #707, #629, #626, #1030

## Context

Each feature had its own way to say what syncs: parts with a switch, a list of keys kept here, answers per value, a prop marked `x-private`, an admin's shared history.
The user couldn't see them in one place, or choose for one chat.

## Decision

1. **A path and sorts of data.** A component's contract, or a package for data several components share, says what is stored: `stores: { path: 'chats/${protocol}/${chat}', data: { readAt: {…} } }`. Placeholders are those of `alt`, read by the same code; values are percent-encoded, as a chat's id may hold `/`.
2. **Four places**, each further than the one before: `device`, `private`, `community`, `nostr`. `direct` (device to device) is reserved. Each sort of data has a `default` and a `max` nothing passes.
3. **The user's choice, then the app's preset, then the default**; the most specific path wins. A choice names where to write and where to read, so seeing others' read marks and sending one's own are apart.
4. **One list per device and account.** Devices see each other's list and ask "Use the same here?"; none writes another's. One synced list would turn "this device only" on the phone into the same on the desktop.
5. **Merging** is said per sort: `newest`, `highest`, `all`. `all` merges deletions too.
6. **`readers`** replaces `x-private` (point 1 of ADR-0028; the rest of it stays): without it only the component itself reads a value. `components` is every component; a manifest reads only if `manifest` is named. AI and maps have a definition each, as their keys have different readers.
7. **Sync is on by default** once someone signs in. Before something is shared with a group the user is asked.
8. An address with a key says `{key}`; the key is kept apart, as a secret.

## Rejected

- Flags (`private: true`, `manifest: true`) beside each other: two could contradict.
- `["all", "!manifest"]` for readers: naming what is taken out is easy to forget.
- One definition for AI and maps: a map could not read its own key without reading the AI's.
- Rules in the contract (limits of use, when a service may run by itself): a provider's plugin may define them later.

## Consequences

- Choices made before (parts, answers) aren't carried over; a key kept on one device stays there.
- `readers` protects from manifests and mistakes, not from a site's own code (ADR-0028).
- A place needs code that writes to it: a contract may allow `nostr` before anything does.
