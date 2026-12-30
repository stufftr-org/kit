---
"@stufftr/ui": minor
"@stufftr/web": minor
"@stufftr/plugins": minor
"@stufftr/render": minor
"@stufftr/react": minor
"@stufftr/cdn": minor
---

An app can take a page's look as one of its themes (#924). `<str-theme-editor>` with `looks` (`StrThemeEditor` too) is the app's picker; a page inside the app, whose own editor wasn't shown there, offers its presets by name with a preview, and the user adds them. Fires `str-looks-change`. New in `@stufftr/ui`: `parseLooks`, `addLook`, `hasLook`, `isHardToRead`. A component's `wholePage` is a list of props now, and `offers` draws it in an app with `embedded` set.
