---
"@stufftr/calendar": patch
"@stufftr/core": patch
"@stufftr/local": patch
"@stufftr/plugin-profile": patch
"@stufftr/plugin-venue": patch
"@stufftr/plugin-wiki-entity": patch
"@stufftr/plugins": patch
"@stufftr/signer": patch
"@stufftr/web": patch
"@stufftr/wiki": patch
---

Preferences stored by an older version, or changed by hand, are checked when they're read, so a damaged one no longer breaks what uses it. "Who" on an event's answers opens a dialog that Escape and a click outside close, and a post's "All data" looks like the menu's raw data. New in `@stufftr/core/helpers`: `storedJson` and `debounced`.
