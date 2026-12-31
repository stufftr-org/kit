---
"@stufftr/core": patch
"@stufftr/posts": minor
"@stufftr/web": minor
"@stufftr/react": minor
---

A feed (`StrFeed`, `<str-post-feed>`, `NostrPostFeed`) and a gallery leave out notes that answer a post which isn't in them. To show them as before, set `"replies": true` (the attribute or prop `replies`). Feeds that ask for answers (`links`, `ids`, `#e`, `#a`) aren't changed.
