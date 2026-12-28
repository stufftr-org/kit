---
"@stufftr/calendar": patch
"@stufftr/plugin-venue": patch
"@stufftr/cdn": patch
---

An agenda can show only the events around a place: `near` (its geohash) and `radius` (km, default 25) of `<str-calendar-agenda>` and `StrAgenda`. It finds events over the edge of the place's own geohash cell and leaves out those farther away. `agendaFilters` takes both too, and `isInArea` checks an event. A venue's address has its `state`.
