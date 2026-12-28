---
"@stufftr/core": patch
"@stufftr/manifest": patch
"@stufftr/list": patch
"@stufftr/map": patch
"@stufftr/plugins": patch
"@stufftr/plugin-links": patch
"@stufftr/plugin-venue": patch
"@stufftr/plugin-wiki-entity": patch
"@stufftr/posts": patch
"@stufftr/web": patch
"@stufftr/cdn": patch
---

A venue in a role of a post (`linkOnly`, e.g. where a beer was tasted) is found and shown without a wiki page: the post gets the place's ids as plain `i` tags, and its text the place's name with their links, which says the role (ADR-0032). Its page is no longer always created: the author chooses, as the post type's `default` says. Wiki pages still link the pages of such venues. A post shows the label of such a venue ("Tasted at").

The same for everything a post names without a page: a beer review whose beer has none says its name and ids, which were lost before, and a photo names its place. What is filled in with "+ Create" gets the checkbox next to the publish button too: unticked, the post names it with the links and ids from the form. "Create page" opens the form for a field's only entity (#982), with its links and ids. A list saves such an entity by its ids.

A place saved to a list is saved by every id it has, each as a plain `i` tag, so it is found by its OpenStreetMap or its Google id. New: `placeIdsOf` of `@stufftr/map`, `others` of `<str-list-save>`, `ids.from` of field plugins (`ids.of` now gives all ids of a value, as an array), `readFieldTags` of `@stufftr/posts`, `@stufftr/manifest/things`.

What a post names without a page has its links as `r` tags and its ids as `i` tags, as the page type's manifest maps them (`links` beside `externalIds` in an entity's value, `tag` in a list item's `others`). The `links` field no longer adds `i` tags for profiles: it writes a profile's link in one form instead (`canonicalLink`, in place of `profileUrls`). A page's lists find posts by its links, and a post finds a page by them. Lists read and save links as `r` tags. `entityRows` no longer gives an event's nameless links.
