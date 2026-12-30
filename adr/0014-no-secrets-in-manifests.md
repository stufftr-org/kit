# ADR-0014: No secrets in manifests

- **Status:** Accepted (code not built yet)
- **Date:** 2026-12-07
- **Issues:** #557, #474

## Context
Manifests are public data, and held or installed ones are copied (cloned dashboards, nsites, republished versions, #561). The venue plugin's settings accept a `googleApiKey`.

## Decision
A manifest never holds a secret. It names what it needs ("a Google Places key"); the value lives in the app's config, the user's settings or a group's admin store (#543).

**One exception (Jan, 2026-12-29, #539 Q21): the invite link of an open community.** `StrChat`'s `community` may hold one, though the part after `#` lets everybody in who sees the page. That is what the link is for: a community that wants to be found has to publish it somewhere.
The editor says so at that field ("Everyone who sees this page can join"), joining still takes the reader's own click, and whoever made the link can withdraw it.
A community that isn't open is named by its id, which lets nobody in.

## Consequences
`googleApiKey` is removed from the venue plugin's settings (#474).
