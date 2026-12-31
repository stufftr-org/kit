# ADR-0035: A comment suggests one item for a list with an `add:<field>:<item>` line

- **Status:** Accepted (Jan, 2026-12-30, on #1029), except what stands under "Open"
- **Date:** 2026-12-31
- **Issues:** #1029, #945, #199

## Context

A reader finds an event and wants it in somebody else's calendar.
NIP-52's own request is an `a` tag on the event that names the calendar, so only the event's author can make it.
The lines of [ADR-0030](0030-suggested-changes.md) (`update:<field>:<value>`) hold the whole new value, which is too long for a calendar and out of date as soon as its owner adds something.

## Decision

1. **A public comment (NIP-22, kind 1111) on the list**, with a line `add:<field id>:<item>` for each item.
   An item is written as in ADR-0030, an event by its address: `add:events:nostr:naddr1…`.
   The rest of the text is free.
2. **A `q` tag names each item's event**, as NIP-22 does for what a comment cites, so all suggestions of one event can be found.
3. **Adding it is the owner's yes:** the list is published again with the item.
   Until then the list doesn't change for anybody.
4. **Declining is the owner's choice each time:** without telling anybody, with an answer (a comment on the suggestion), or with an emoji (a reaction, kind 7, on it).

Eva suggests Bob's gig for Ana's calendar:

```json
{
  "kind": 1111,
  "content": "add:events:nostr:naddr1<the gig>\nThey played here in May, it was great.",
  "tags": [
    ["A", "31924:<ana>:punk-in-prague", "<relay>"], ["K", "31924"], ["P", "<ana>"],
    ["a", "31924:<ana>:punk-in-prague", "<relay>"], ["k", "31924"], ["p", "<ana>"],
    ["q", "31923:<bob>:gig-0305", "<relay>", "<bob>"]
  ]
}
```

## Rejected

- **`update:` with the whole list:** long, and accepting an old one would take out what came since.
- **A NIP-32 label with a hashtag on the event:** it needs no owner who accepts. That suits lists nobody owns, not somebody's calendar.

## Consequences

- Other apps show the comment as text with a link, and notify the owner as for any comment.
- What isn't accepted yet can be shown as a list of its own, "Suggested, not checked": the comments whose item isn't in the list, and the events that name the calendar themselves (NIP-52).
- Unlike an update comment, whose every line is an update, this one may have other text.
- Anybody can comment, so such a list can hold spam.

## Open

- **How declining looks:** the proposal is "Decline", which hides it at once and tells nobody, and beside it "Answer" and the emoji. The last choice isn't kept as a setting.
- **What visitors see of a declined one:** the proposal is that a 👎 or an answer by the owner shows in "Suggested, not checked".
- **The order:** the proposal is people the owner follows first, the rest folded (#571).
- **A whole calendar for a page that shows several:** the proposal is the same comment on the page's manifest.
