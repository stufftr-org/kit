---
"@stufftr/calendar": patch
"@stufftr/plugins": patch
"@stufftr/posts": patch
"@stufftr/web": patch
"@stufftr/wiki": patch
"@stufftr/cdn": patch
---

A calendar event's form says which events already on Nostr may be the same one: from the same page, or that day with the same link, a similar title or at the same place (`<str-event-duplicates>`, `findEventDuplicates`). Before a new event is published, the author is asked when such events are found; other kinds can do the same with a kind publisher's `similar`. `noSimilar` of `StrPost` (attribute `no-similar`, also on anything around it, e.g. `<body>`) turns both off.
