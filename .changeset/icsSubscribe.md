---
"@stufftr/calendar": minor
"@stufftr/cdn": minor
---

`eventsToIcs` writes files calendar apps can subscribe to: `SEQUENCE`, `LAST-MODIFIED` and `STATUS` for each entry, one person's answers (`rsvp`), deleted events as cancelled (`deletions`) and how often to ask again (`refreshHours`). To adapt: the name and the linked pages are options now, `eventsToIcs(events, { name, refs })` instead of `eventsToIcs(events, name, refs)`.
