# ADR-0032: Ids of venues in roles, and every id in a list item

- **Status:** Proposed
- **Date:** 2026-12-28
- **Issues:** #472

## Context

A post can name places in roles: a beer review where the beer was tasted and where it was bought.
Such a post had only the `a` tag of each place's wiki page, so publishing always made a page, and without one the place couldn't be found.
Plain `i` tags don't say which place an id belongs to, and make the post look like it is about each of them.
In lists, ADR-0031 keeps one id per item, so a place saved with a Google link and an OpenStreetMap id lost one of them.

## Decision

1. **Plain NIP-73 `i` tags**, one per id, with NIP-73's optional link. The text's line for the venue has the same links, so it says the role, and which ids are one place's:

   ```
   Tasted at: Fuga, Bratislava (https://www.openstreetmap.org/node/1, https://maps.google.com/?cid=123)

   ["i", "osm:node:1", "https://www.openstreetmap.org/node/1"]
   ["i", "gcid:123", "https://maps.google.com/?cid=123"]
   ```

   With a wiki page the line has its mention before the links: `Tasted at: nostr:naddr1… (https://…)`.
   A venue without ids has its point, `geo:<geohash>`, as precise as the field. `g` and `location` stay off.
2. **Structured content** (kind 30078) has no lines: its JSON keeps the venue with its ids. A post with one venue and no line (a photo) needs neither.
3. **An id whose link a line has isn't what the post is about.** Our readers leave it to the line's field (`tagsWithoutLineIds`).
4. **Never on a wiki page.** A page's `i` tags say what the page is about: a brewery with its taproom's id would be taken for the taproom's page. Venues in roles there still need a page.
5. **The page is the author's choice** in posts.
6. **A list item keeps every id** (changes point 1 of ADR-0031): the others follow the link in the same tag.

   ```json
   ["i", "osm:node:1", "https://www.openstreetmap.org/node/1", "gcid:123"]
   ```

   Items that share an id are one thing, also without a wiki page. The slots after the link are ours, as a list has no text that could say which ids belong together.

## Alternatives

- **The role in the tag**, `["i", "osm:node:1", <url>, "stufftr:tasting_at"]`, as the `a` tags of roles have it: NIP-73 defines no such slot, and the text says it already.
- **A list item's ids as tags of their own**, like in posts: relays could find the list by any id, but other apps would show the place several times and remove only one of them.
- **Only the first id in posts:** a search by the Google id wouldn't find the review.

## Consequences

- Other apps may take a role's place for the post's subject.
- A line whose links somebody changed no longer says whose the ids are: they then read as the post's own.
- Versions of our apps from before this show a page's line with links as text.
- A search by the second id finds a post, but not a list.
- A place saved once only by its OpenStreetMap id and once only by its Google id is still two items, until a wiki page or a third item has both.
