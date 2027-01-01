---
"@stufftr/ui": patch
"@stufftr/local": patch
"@stufftr/web": patch
"@stufftr/cdn": patch
---

A theme can be published for others, and used by its address: kind 36767, the format of Ditto, with what only our themes have in a tag `stufftr-theme`.
`<str-theme-editor>`'s `presets` take `{ src: '36767:<pubkey>:<d>' }`; `publishTheme` and `fetchTheme` (`@stufftr/local/themes`) write and read one.
A page's looks offered in an app ("Add to my themes") are shown as a tiny page instead of "Aa Aa".
