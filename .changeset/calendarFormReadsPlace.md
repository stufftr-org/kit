---
"@stufftr/calendar": patch
"@stufftr/plugin-date": patch
"@stufftr/plugin-venue": patch
"@stufftr/web": patch
"@stufftr/ui": patch
---

A calendar event's form, e.g. one filled from an `.ics` file: "Find “Subzero Prague”" searches for a place named only in words (`StrVenue`'s `searchFrom`); the time zone of the picked venue is offered when the times are in another one (`StrDate`'s `zoneFrom`, `placeZoneOffer`); All-day or Timed is picked at the date, not next to Publish (`formatPicker`). `icsToDrafts` gives the entry's page as `source` only, no longer as `link` and at the end of the description too; the import links it on an opened entry, and the form's Source is open when filled (`StrDisclosure`'s `openWith`).
