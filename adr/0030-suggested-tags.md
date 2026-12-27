# ADR-0030: Update comments change places, people and pages with wrapped tags

- **Status:** Accepted (Jan, 2026-12-27, before #967 was merged)
- **Date:** 2026-12-27
- **Issues:** #965, #509, #199

## Context

Somebody who can't republish a post changes it with a comment on it, a line per field: `update:summary:Punk night`.
A venue, performers, organizers or a date with its end are several tags, not one line of text, so they couldn't be changed that way.
Published comments stay, so the format is costly to change.

## Decision

1. **The tags:** the comment has what changes in the post's own tags, each wrapped in an `update` tag:
   `["update", <field id>, "remove" | "add", <tag name>, <tag value>, …]`, e.g.
   `["update", "performers", "add", "a", "30818:<pubkey>:kreator-musician"]`.
2. **Lines of the text:** a field that also writes lines into a plain-text post (`Performers: nostr:naddr1…`) has them with `content` in place of the tag name.
3. **The text** says the new value in words, `Performers: Slayer, Kreator`, for other apps and people.
   Our view doesn't trust it: it lists what the tags change.
4. **Text fields stay as they are**, `update:<field>:<value>` lines; one comment can have both.
5. **When it applies:** only while everything it removes is still in the post.
   A change made for an older version does nothing, rather than leave two venues.
6. **Never:** the post's address (`d`), or fields its post type doesn't have.

## Rejected

- **The tags as they are on the comment:** an `a` tag there says what the comment is about, so a suggested artist would get it as a comment on their page; a `g` tag would show it in searches by place, a `p` tag notifies the person.
- **The value as JSON in the text:** other apps would show it, and it is another way to write what the post already has as tags.
- **The whole changed post in the comment:** it can't be merged with others' changes.

## Consequences

- `update` is a tag of our own; no NIP defines suggested changes.
- Relays don't index it, so nobody can ask for the suggestions that name an artist.
- Versions of the kit from before this show such a comment as an ordinary one.
- Values kept as JSON (kind 30078) and tables can't be suggested yet.
