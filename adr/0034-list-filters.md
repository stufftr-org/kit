# ADR-0034: Lists take Nostr's filters, a place, and values from Nostr lists

- **Status:** Proposed (only `filters`, `$list` and `place` were agreed, on #1028 and #1031)
- **Date:** 2026-12-29
- **Issues:** #1031, #1028, #1038, #710

## Context

Each list component had its own props for which posts it shows (`authors`, `tags`, `calendar`, `near`), all of which had to match.
A community's page needs either: gigs by its people, or on its calendars, or with its topic.

## Decision

1. **`filters` are Nostr's own** (NIP-01): any filter may match (or), and in one all its keys do (and). Our keys work inside a filter as well as beside `filters`, where they hold for all of them: `links`, `postType`, `manifests`, `place`, `addresses`.
2. **`{ "$list": "<address>" }`** in place of a value is what is on that Nostr list; where it stands says which tags are taken. It is written out, as `"#a": ["30003:…"]` already means posts that link to the list. Lists on a list are opened.
3. **What is missing finds nothing, never everything**: an empty or unreadable list, a person not signed in, a key nobody knows.
4. **`place`** is a point with a radius, and the place's names, for posts without coordinates; one code for every list.
5. **A component may add keys that name events by address**: the agenda's `rsvp`, what people are going to.
6. **People are kept in a people set (30000), calendars and venues in bookmark sets (30003)** whose d-tag says what they are for. That only decides what is offered: any list takes anything a filter can use, also other lists. Only a list's author edits it; several admins have a list of their lists.
7. The six list components get contract version `0.2` with one migration (ADR-0024).

## Rejected

- "Not" and "both of these topics": relays have neither, so posts would be loaded only to be left out.
- New kinds for lists of calendars and venues: no other app would know them.
- Which of a place's names to use, chosen by the list: the place search gives the names, the page's author keeps those that fit.

## Consequences

- Relays can't check a place by name, so an agenda asks for all events of its days, a week at a time.
- The filter bar shows filters as a sentence with "and" and "or"; the reader can change each value, and add who goes there and a post type. Kinds, times and what the page sets for all are folded away.
