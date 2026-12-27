# ADR-0030: Update comments write places, people and pages as text with links

- **Status:** Accepted (Jan, 2026-12-27, on #967)
- **Date:** 2026-12-27
- **Issues:** #965, #509, #199

## Context

Somebody who can't republish a post changes it with a comment on it, a line per field: `update:summary:Punk night`.
A venue, performers, organizers or a date with its end are several tags in the post, so they couldn't be changed that way.
Published comments stay, so the format is costly to change.

## Decision

1. **The same lines:** `update:<field id>:<value>`, one per field, with the whole new value.
   A list's items are separated by `; ` (names have commas); `-` says the field is empty now.
2. **An item** is a name with links that say which one it is, in brackets, or a link alone. The links are ones that exist already:
   - a page: `nostr:naddr1…`; without a page its name and web links, `Faust (https://faust.example)`, as in the text of a post
   - a person: `nostr:npub1… (speaker)`
   - a place: `Fuga, Bratislava (https://www.openstreetmap.org/way/7, geo:u2s1xyz)`, with NIP-73's `geo:<geohash>`, its other ids (`iso3166:SK`) and its wiki page
   - a date: `2027-03-05 20:00 – 2027-03-05 23:00 (Europe/Prague)`, `2027-03-05 – 2027-03-07`
3. **Reading:** the value is read from the line, and the event gets the tags and lines that publishing this value writes.
   A line that can't be read changes nothing.
4. **Our view** lists the names of the linked pages and people, not only what the line calls them.
   It leaves out what the post says already.

## Rejected

- **A tag of our own**, `["update", "performers", "add", "a", …]`: a second way to say what the lines say, and no NIP defines it.
- **The post's tags as they are on the comment:** an `a` tag there says what the comment is about, a `g` tag shows it in searches by place, a `p` tag notifies the person.
- **A hashtag or a NIP-32 label:** they hold one short word, and a hashtag puts the comment into feeds.
- **The value as JSON in the text:** nobody reads or types that.

## Consequences

- Other apps show the comment as text, with links they know.
- People can type one in any app: `update:performers:Slayer; Kreator`.
- The line doesn't say what it replaces: a suggestion made for an older version still changes a newer one, until the post says the same.
- A place typed without a link has a name only, no point on the map.
- Tables, and places and pages kept as JSON (kind 30078), can't be changed yet.
