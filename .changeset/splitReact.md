---
"@stufftr/react": minor
"@stufftr/web": minor
"@stufftr/posts": minor
---

`@stufftr/react` loads only the components a page uses, each when it is first shown, and has an entry per component (`@stufftr/react/post`, `/button`, …). It no longer registers all `<str-…>` elements when imported: a page that writes them itself imports `@stufftr/web`. `@stufftr/web` has new entries for the feed, the standard fields and the composer defaults, `@stufftr/posts/browser` has `openDraft`.
