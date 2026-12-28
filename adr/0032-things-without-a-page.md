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

   With a wiki page, a field that writes its pages into the text (a role) has the mention before the ids: `Tasted at: nostr:naddr1… (https://…)`. A field that only links them (the reviewed beer) writes no line then.
   A place without ids has its point, `geo:<geohash>`, as precise as the field. `g` and `location` stay off.
3. **Structured content** (kind 30078) has no lines: its JSON keeps the thing with its name and ids, under the field's id.
4. **An id a line has is the line's.** Our readers don't take it for what the whole post is about (`tagsWithoutLineIds`). An id no line has goes to a field that has no line, by the id's scheme.
5. **Never on a wiki page.** A page's `i` tags say what the page is about: a brewery with its taproom's id would be taken for the taproom's page. Things there still need a page.
6. **The page is the author's choice** in posts, by one checkbox next to the publish button for every type. What it is without a page comes from the same form: the page's name and ids.
7. **A list has every id of a place** (changes point 1 of ADR-0031, which saved only the first): one plain `i` tag per id, like in posts, each with its page.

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

## Consequences

- Other apps may take a role's place for the post's subject.
- A typed last line that looks like a field's (`Beer: cold`) is read as its value, only when the post links no page for that field.
- A line whose links somebody changed no longer says whose the ids are: they then read as the post's own.
- Versions of our apps from before this show a page's line with links as text.
- A place saved by two ids shows twice in a list, in other apps always, in ours unless a wiki page has both ids. Removed from the list itself, only the one removed goes then.
