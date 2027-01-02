---
"@stufftr/calendar": patch
"@stufftr/cdn": patch
---

A reader can suggest an event for somebody else's calendar: "Suggest for a calendar" in an event's "⋯" menu publishes a comment on the calendar, with a line `add:events:nostr:naddr1…` (ADR-0035).
`<str-calendar-suggestions address>` (`StrCalendarSuggestions` in a manifest) shows what is suggested and not in the calendar yet, also events whose authors ask for it (NIP-52).
There its owner adds an event, or declines it: without telling anybody, with an answer, or with a 👎.
To leave the menu item out, put `no-event-suggest` on the post or around it.
