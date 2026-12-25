# ADR-0025: What a page remembers for you, and where

- **Status:** Accepted (Jan, 2026-12-22, on #713)
- **Date:** 2026-12-19, rewritten 2026-12-22
- **Issues:** #713 (Q28–Q31, Q37; Jan's comments of 2026-12-21 and 2026-12-22), #698 (Q27), #691 (live community values, 2026-12-23), #707

## Context

A page made from a manifest can remember a few things for its reader between visits: the theme they picked, a filter, the tab they had open.
That is the reader's data, not a post: a post is published when they press Publish, and the button is the decision.
Remembered values may stay on this device, follow the reader to their other devices, or be shared with a group.
Nothing may leave the device without the reader knowing where it goes and who can read it.

## Decision

This is a proposal, not decided: Jan decides whether it is accepted.

### Places

A value is kept in one of three places, named in the manifest:

| Place | Meaning | Who can read it |
| ----- | ------- | --------------- |
| `device` | This browser on this device | Only this device |
| `private` | The reader's private space, synced between their devices when they turn sync on | Only the reader |
| `community` | The group space the page runs in (a chat group, a club) | The group's members |

A page that runs in one group names it, so `community` means that group's space (`community:<id>` when an app names one itself).

Community values are live (Jan, 2026-12-23, on #691):
- Another member's change shows while the page is open, as private posts do. If the reader is changing the same value at that moment (their change not written yet), theirs stays. A value that arrives this way isn't written back.
- When the reader picks another group ("Shared with"), the page's community values are read again from that group. A group that keeps none shows the page's own values. The reader's changes in the old group aren't carried into the new one. A change still waiting is written to the group it was made in. Values kept in other places stay as they are.

### Examples

```json
"persist": { "/theme": "private", "/genre": "device", "/tasks": "community" }
```

- `device`: a concert listing remembers the genre filter on this laptop only.
- `private`: the reader's theme on that page follows them to their phone.
- `community`: a club's task board shows the same tasks to every member, who can all change them.

`persist` is part of the manifest's envelope, beside its fields, and points into the page's state.
It can't point at the post being written (a draft is kept by the outbox) nor at what the host page provides.

### Who decides

The last one wins:

1. The manifest proposes a place for each value.
2. The app may change it per value, or keep a value only in the page.
3. The reader has the final say: they may keep any value on this device instead.

### The question

The reader is asked once per page, at the first change that would leave the device.
The question lists every value the page keeps outside the device, where each goes and who can read it there, with a switch each (on: there; off: only on this device).
It is answered once for the page, the way a signer asks for a set of permissions at once.

- The answer is remembered on the device; a value or place added to the page later asks only about that one.
- `device` never asks.
- Closing the question without an answer keeps the values on this device for now, and the question comes back on a later visit.
- The reader can review and change every answer later in one list, and the value moves with it.

### When a place isn't there

A page may run where its place doesn't exist: no group, or a group space that isn't open on this device.
Then `community` falls back to `private` when the reader syncs, else to `device`; any other place nobody keeps in falls back to `device`.
The reader is asked about the place the value really goes to, and the manifest's author is warned that a `community` value may fall back.

### Settings for all apps

Some preferences are useful in every Nostr app the reader uses, such as light or dark.
They go to the shared settings event of [evolustr](https://github.com/saintego/evolustr) ("Use for all apps"), which any app the reader lets decrypt their data can read.

- It is not a place: a manifest can't name it, and an app can't put a page's values there.
- Only a component's own button writes there (today the theme editor's), and only keys a component registered, each with a description the reader sees before agreeing.
- Nothing is written there automatically.

### Later: one list of the reader's choices

#707 (where a chat keeps its messages, drafts and settings) builds on this: the same three places, and one list of everything the reader chose.

## Consequences

- Built in #705: pages (`<str-render>`, `<str-dashboard>`) and the theme editor remember through the same places and the same question.
- `persist` is in the envelope's schema: an older reader refuses manifests that have it.
- The place names have no aliases: a manifest written with the earlier names (`local`, `space:private`, `space:community`) keeps those values in the page only, with an issue for its author.
  Answers a reader gave under the earlier names are read under the new ones.
- A `community` value is one value per page for the whole group: the newest change wins, so when two members change it at once, one change is lost.
  It suits a shared setting or selection, not text several people write together.
- Someone removed from a group stops seeing its new values; what they already saw stays with them.
- A `community` value doesn't say which member wrote it, and any member can change it.
- What the evolustr settings event holds is shared with other apps: our keys there, once a reader shares them, can't be renamed without reading both.
- How it is built (functions, storage keys, event formats) is in `@stufftr/local`'s README and the Nostr conventions (`docs/reference/nostr-conventions.md`).
- No limits of our own on how much a page may remember (Jan, 2026-12-22): the places have theirs (this device's storage quota, 65,535 bytes per event in a group space). A value that couldn't be kept is said on the page until it is kept again, since it is gone when the page closes.
