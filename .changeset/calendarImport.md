---
"@stufftr/calendar": patch
"@stufftr/list": patch
"@stufftr/manifest": patch
"@stufftr/web": patch
"@stufftr/cdn": patch
---

`<str-calendar-import>` (`StrCalendarImport` in a manifest) publishes the events of a calendar file (`.ics`) as posts of a post type: it lists what is new, changed or there already, takes over only what the file changed, and adds events to the user's calendars with their answer. `findEventDuplicates` also says where an event found differs from the form or file (`differences`), and `<str-event-duplicates>` names those fields. `<str-list-input>` has `listKind`, e.g. to pick calendars.
