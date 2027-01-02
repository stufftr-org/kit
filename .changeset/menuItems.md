---
"@stufftr/web": minor
"@stufftr/cdn": minor
"@stufftr/chat": patch
"@stufftr/react": patch
---

`<str-app-nav>`: `pages` is `items`, the type `NavPage` is `NavItem`. What is open (`selected`, `str-menu-open`) is `{ id, section?, entry? }` instead of `{ page, section?, item? }`, and `str-menu-action` has `{ id, action }`. In a manifest (`StrAppNav`) nothing changes.
