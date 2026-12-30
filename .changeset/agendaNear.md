---
"@stufftr/core": patch
"@stufftr/manifest": minor
"@stufftr/plugins": minor
"@stufftr/posts": minor
"@stufftr/web": minor
"@stufftr/react": minor
"@stufftr/render": minor
"@stufftr/map": minor
"@stufftr/wiki": minor
"@stufftr/calendar": minor
"@stufftr/plugin-venue": patch
"@stufftr/cdn": minor
---

Lists (`StrFeed`, `StrAgenda`, `StrGallery`, `StrAggregate`, `StrMap`, `StrEntities`) take `filters`, Nostr's own: a post shows when it matches any of them, and one matches when all its keys do. A value can be what is on a Nostr list (`{ "$list": "<address>" }`), and `place` keeps posts around a place or naming it, in several names. An agenda also shows what people are going to (`rsvp`). The filter bar says which posts are shown, with "and" and "or".

To adapt: published pages with the old props are read as before (contract version 0.2, migrated); in a manifest you write, `"tags": { "t": "punk" }` becomes `"filters": [{ "#t": "punk" }]`, `"authors": "30000:…"` becomes `"filters": [{ "authors": { "$list": "30000:…" } }]` (tags and authors that both have to match go into one filter), and an agenda's `"calendar": "31924:…"` becomes `"filters": [{ "addresses": { "$list": "31924:…" } }]`. `<str-calendar-agenda>` has `filters` and `place` instead of `authors`, `tagFilters`, `linkFilters`, `calendar` and `addresses`. In code, `resolveFeed`, `resolveAgenda` and `resolveAggregate` replace `buildFeedFilters`, `fetchCalendarItems`, `calendarEventFilters` and `aggregateFilter`; `matchesFilters` replaces `matchesList`.
