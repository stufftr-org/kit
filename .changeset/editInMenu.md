---
"@stufftr/web": minor
"@stufftr/plugins": minor
"@stufftr/calendar": minor
"@stufftr/wiki": minor
---

A post's "Edit" is in its "⋯" menu only ("Suggest changes" for somebody else's post), and opening it brings the form into view; an `editable` card keeps its button where the menu is hidden. An event's ".ics" and "Enhance with AI" (also a wiki page's) moved from the header into the menu too. `<str-event-enhance>` is gone, and `<str-wiki-enhance>` takes the menu's `event` instead of `target`: use the menu's items (`event-enhance`, `wiki-enhance`). Packages' menu items can run something at once: `run` and `offered` of `registerAction` at `event-menu`.
