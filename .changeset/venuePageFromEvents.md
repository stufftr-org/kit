---
"@stufftr/calendar": patch
"@stufftr/posts": patch
"@stufftr/web": patch
---

A calendar event's form offers to create the venue's wiki page (unticked) in every post type that extends `calendar-event-v1` and gives its `location` a `wikiEntity`; one that declares the action `location-page` itself can drop it. Who suggests changes to somebody's post can tick it too: the page is published under their name and the suggestion links it (`publishUpdateComment`'s `choices`).
