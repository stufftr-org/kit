---
"@stufftr/calendar": patch
"@stufftr/plugins": patch
"@stufftr/posts": patch
"@stufftr/manifest": patch
"@stufftr/render": patch
"@stufftr/web": patch
"@stufftr/wiki": patch
"@stufftr/cdn": patch
---

A calendar event's form says which events already on Nostr may be the same one: from the same page, or that day with the same link, a similar title or at the same place (`<str-event-duplicates>`, `findEventDuplicates`). A post type with `askIfSimilar` asks before a new post is published when such posts are found; calendar events do, and other kinds can with a kind publisher's `similar`.
