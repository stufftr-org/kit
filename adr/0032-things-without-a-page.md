# ADR-0032: Things a post names without a wiki page, and every id in a list

- **Status:** Accepted (Jan, 2026-12-28, on #975)
- **Date:** 2026-12-28
- **Issues:** #472

## Context

A post names things: the beer it reviews, where it was tasted and bought, a gig's performers, the place of a photo.
With a wiki page the post links it (`a` tag).
Without one each field type did something else: a place in a role always got a page, performers were a line of the text, and a beer's name was lost.
Plain `i` tags don't say which thing an id belongs to.
In lists, ADR-0031 keeps one id per item, so a place saved with a Google link and an OpenStreetMap id lost one of them.

## Decision

1. **One way for every field type**, not one per type: a thing is its name, its page and its ids. A field type says only which ids its values have and makes a value of a thing (`ids` of `FieldPlugin`); entities need nothing.
2. **Plain NIP-73 `i` tags**, one per id, with NIP-73's optional link. A **line of the text** names the thing with the same ids, each by its link if it has one, so it says the field, and which ids are one thing's:

   ```
   Tasted at: Fuga, Bratislava (https://www.openstreetmap.org/node/1, https://maps.google.com/?cid=123)
   Beer: Budvar (untappd:beer:5)

   ["i", "osm:node:1", "https://www.openstreetmap.org/node/1"]
   ["i", "gcid:123", "https://maps.google.com/?cid=123"]
   ["i", "untappd:beer:5"]
   ```

   **Web links are `r` tags**, ids `i` tags, as the thing's wiki page has them: the post writes what the author filled in with the tags the page type's manifest maps those fields to (`mapTo`). Nothing in the code decides which link is an id. A manifest that maps a link to `i` gets `i`, in the page and in the post.

   ```
   Performers: Not Proven (https://notproven.bandcamp.com)

   ["r", "https://notproven.bandcamp.com"]
   ```

   With a wiki page, a field that writes its pages into the text (a role) has the mention before the ids: `Tasted at: nostr:naddr1… (https://…)`. A field that only links them (the reviewed beer) writes no line then.
   A place without ids has its point, `geo:<geohash>`, as precise as the field. `g` and `location` stay off.
3. **Structured content** (kind 30078) has no lines: its JSON keeps the thing with its name and ids, under the field's id.
4. **An id a line has is the line's.** Our readers don't take it for what the whole post is about (`tagsWithoutLineIds`). An id no line has goes to a field that has no line, by the id's scheme.
5. **Never on a wiki page.** A page's `i` tags say what the page is about: a brewery with its taproom's id would be taken for the taproom's page. Things there still need a page.
6. **The page is the author's choice** in posts, by one checkbox next to the publish button for every type. What it is without a page comes from the same form: the page's name, ids and links.
7. **A list has every id of a place** (changes point 1 of ADR-0031, which saved only the first): one plain `i` tag per id, like in posts, each with its page, and an `r` tag per link.

   ```json
   ["i", "osm:node:1", "https://www.openstreetmap.org/node/1"]
   ["i", "gcid:123", "https://maps.google.com/?cid=123"]
   ```

   Removing the place where it is shown (a post, its page) removes all of them.

## Alternatives

- **The role in the tag**, `["i", "osm:node:1", <url>, "stufftr:tasting_at"]`, as the `a` tags of roles have it: NIP-73 defines no such slot, and the text says it already.
- **A list item's other ids in the same tag**, `["i", "osm:node:1", <url>, "gcid:123"]`: one item everywhere, but the slots after the link would be one more format of ours.
- **A hook per field type** that writes and reads its lines: every new type would do it again, a little differently.
- **Only the first id in posts:** a search by the Google id wouldn't find the review.

- **Links that say who someone is as `i` too** (a band's profiles, as the `links` field did before): the code decided it, not the manifest, a page and a post could have the same website under different tags, and songs had to be excluded by hand.

## Consequences

- Two things with the same link, e.g. a video two bands made together, are found by each other's posts. Rare, so accepted.
- Posts from before this have profile links as `i`; a page that has them only as `r` still lists them, as lists ask for a web link by both tags. Edited, such a post keeps them as `i`.
- A post whose own link is also a link of something it names has it once: read back, it is the thing's.
- Other apps may take a role's place for the post's subject.
- A typed last line that looks like a field's (`Beer: cold`) is read as its value, only when the post links no page for that field.
- A line whose links somebody changed no longer says whose the ids are: they then read as the post's own.
- Versions of our apps from before this show a page's line with links as text.
- A place saved by two ids shows twice in a list, in other apps always, in ours unless a wiki page has both ids. Removed from the list itself, only the one removed goes then.
