# ADR-0031: Places in lists by their ids

- **Status:** Accepted (Jan, 2026-12-27, on #970); [ADR-0032](0032-things-without-a-page.md) changes point 1: every id is saved, each as an item
- **Date:** 2026-12-27
- **Issues:** #472

## Context

Saving a place to a list needed its wiki page, a public page made only to have something to save.
Places have ids already: OpenStreetMap's (`osm:node:1`, in NIP-73), Google's (`gplace:`, `gcid:`, ours), or only a point (`geo:<geohash>`, in NIP-73).
Lists stay on relays, so their format is costly to change.

## Decision

1. **One item per saved place, by what the user has:** the wiki page as an `a` tag, else one id as an `i` tag with the place's page on its map:

   ```json
   ["i", "osm:node:8093765177", "https://www.openstreetmap.org/node/8093765177"]
   ```

   A place with several ids is saved by the first of OpenStreetMap's, Google's place id, Google's CID.
   A place known only by its point is `geo:` with 9 characters; an area (a short geohash) isn't saved.
2. **Duplicates are merged when read:** the `i` tags of a wiki page say which ids are one place.
   Such items show once, aren't added twice, and are removed together. Without a page that names both, they stay two items.
3. **No name in the item.** It comes from the wiki page, else from the field plugin that knows the id: the venue field asks OpenStreetMap, and reads a Google place's from its link.
4. **Lists know no kind of id.** A list takes any `i` item and finds the wiki pages with the same `i` tag.
   What a value is saved by, and what an id is called and opens, is the field plugin's (`ids`), so books or films need only their own field.

## Alternatives

- **An `i` tag for each id of a place** (the first plan on #472): a flat list can't say which tags belong together.
- **The page and its ids:** the same place several times in one list, for apps that don't merge.
- **A web bookmark (kind 39701) of the place's address:** one more public event per place and person.
- **`r` tags:** no more standard in these lists, and they say less than an id.

## Consequences

- NIP-51's table names only `e` (notes) and `a` (articles) for bookmarks, and no list of it takes places or `i` items (checked 2026-12-27). Other apps may skip places saved by an id, and wiki pages too. Not checked in other apps; noted in `NOSTR_CONVENTIONS.md`.
- The ids of a place that aren't saved are lost to the list unless a wiki page has them.
- Anyone can write a wiki page: one that names two places' ids joins them in lists too.
- A place known only by Google's CID has no name until it has a page.
