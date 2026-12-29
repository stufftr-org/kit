---
"@stufftr/ui": minor
"@stufftr/calendar": minor
"@stufftr/list": minor
---

`followColorScheme` and `setSignerColorScheme` are in `@stufftr/ui/browser`, and `agendaImage` and `drawAgendaImage` in `@stufftr/calendar/browser`, no longer in `/web`: apps with their own UI use them without loading Lit. New: `downloadEventIcs` in `@stufftr/calendar/browser`, which saves an event as an `.ics` file, and `loadViewedLists` in `@stufftr/list`, which loads what a view of lists shows.
