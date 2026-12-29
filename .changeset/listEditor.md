---
"@stufftr/core": patch
"@stufftr/list": patch
"@stufftr/cdn": patch
---

`<str-list-view>` and `StrListView` edit one's lists: of people, events (calendars), calendars, venues, bookmarks, and lists of lists. Their owner adds by name, from their other lists, or a pasted address, key, id, link or `#topic` (any list takes any of these), opens a list on a list, removes and renames; `create="standard"` offers only new lists of the kinds NIP-51 has, `create="all"` also those of calendars and venues. New: `LIST_TYPES`, `typeOfList`, `itemFromText`, `renameList`, `PEOPLE_LISTS`, and `decodeEventId` in core.
