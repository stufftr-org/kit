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

1. **Ids in a role are `i` tags that name the field** in the fourth slot, as role `a` tags do; the third is NIP-73's link:

   ```json
   ["i", "osm:node:1", "https://www.openstreetmap.org/node/1", "stufftr:tasting_at"]
   ["i", "gcid:123", "https://maps.google.com/?cid=123", "stufftr:tasting_at", "osm:node:1"]
   ```

   The fifth slot says which venue of the field the id belongs to: its page's address, else its first id (a first id without a page has none).
   A venue without ids has its point, `geo:<geohash>`, as precise as the field. `g` and `location` stay off.
2. **An id in a role isn't what the post is about.** Our readers give it only to its field (`roleOfId`).
3. **Never on a wiki page.** A page's `i` tags say what the page is about: a brewery with its taproom's id would be taken for the taproom's page. Venues in roles there still need a page.
4. **The page is the author's choice** in posts. Without one, the text's line has the place's name and its map's link.
5. **A list item keeps every id** (changes point 1 of ADR-0031): the others follow the link in the same tag.

   ```json
   ["i", "osm:node:1", "https://www.openstreetmap.org/node/1", "gcid:123"]
   ```

   Items that share an id are one thing, also without a wiki page.

## Alternatives

- **A list item's ids as tags of their own**, like in posts: relays could find the list by any id, but other apps would show the place several times and remove only one of them.
- **Only the first id in posts:** a search by the Google id wouldn't find the review.

## Consequences

- Other apps that read `i` tags may take a role's place for the post's subject.
- A search by the second id finds a post, but not a list.
- A place saved once only by its OpenStreetMap id and once only by its Google id is still two items, until a wiki page or a third item has both.
