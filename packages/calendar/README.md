# @stufftr/calendar

NIP-52 calendars for stufftr: calendar events (all-day 31922, timed 31923) with their manifest, agenda and month views, RSVPs (31925), calendars (31924), duplicate checks and iCalendar import and export.
A domain package next to `@stufftr/wiki`: the date field itself is [`@stufftr/plugin-date`](../plugin-date/README.md), calendars are lists of [`@stufftr/list`](../list/README.md) (`CALENDAR_LISTS`).

```bash
npm install @stufftr/calendar
```

| Entry                         | What                                                                |
| ----------------------------- | ------------------------------------------------------------------- |
| `@stufftr/calendar`        | Logic without UI: manifest, agenda/month windows, RSVP, calendars, duplicates |
| `@stufftr/calendar/ics`    | iCalendar: `eventsToIcs`, `icsToDrafts`, `icsDTag` (pure, no relays) |
| `@stufftr/calendar/browser` | Needs the browser, no UI library: `agendaImage`, `drawAgendaImage`, `downloadEventIcs(address, relays?)` (saves an event as `<d-tag>.ics`; false when no relay has it) |
| `@stufftr/calendar/web`    | Elements: `<str-calendar-agenda>`, `<str-calendar-event>`, `<str-calendar-import>`, RSVP, Add to calendar, `.ics` |

## Main entry (no UI)

```ts
import { CALENDAR_EVENT_MANIFEST, agendaFilters, groupEventsByDay } from '@stufftr/calendar';
```

`CALENDAR_EVENT_ENVELOPE` is the calendar event manifest, `CALENDAR_EVENT_MANIFEST` its post as headless code reads it (`builtInPost` of `@stufftr/manifest/envelopeLoader`), ready to use: `<str-post mode="compose" post-type="calendar-event-v1">` (registered by `@stufftr/calendar/components`).
All-day or timed is its publish format.
Its fields use the `date`, `venue`, `profile`, `media` and `hashtag` plugins: import their stubs (`@stufftr/plugin-date/stub`, `@stufftr/plugin-venue/stub`; `@stufftr/web` registers `profile`, `media` and `hashtag`, the CDN bundle all of them) and the composer loads them.
Its **Source** field marks an event imported from a page (NIP-48 `["proxy", <url>, "web"]`, plus the page as an `r` link, which relays can query); views show "Imported from <site>".
How to build your own is in [Manifest reference](https://stufftr.org/kit/docs/reference/manifest#dates).

### Agenda

| Export                                   | Does                                                                           |
| ---------------------------------------- | ------------------------------------------------------------------------------ |
| `agendaFilter(window, kinds?)`           | Relay filter of a date window: calendar kinds and its `#D` day tags            |
| `agendaDayTags(window)`                  | The `D` values: UTC days the window's local days touch, plus its own dates     |
| `groupEventsByDay(events, window)`       | The window's days that have events, all-day first, then by start; one version per event |
| `eventTiming(event)`, `eventDates(timing, tzid?)` | When an event takes place and on which local dates                    |
| `windowDates(window)`, `todayIn(tzid?)`  | The window's dates; today's date in a time zone                                |
| `shiftWindow(window, steps)`, `formatWindowRange(window, locale?)` | First day of the window `steps` windows on; the range as text |
| `latestByAddress(events)`                | Newest version of each addressable event                                       |
| `formatAgendaDate(date, locale?)`        | A day heading, e.g. `Wednesday, October 21, 2026`                              |

### Sharing an agenda

| Export | Does |
| ------ | ---- |
| `agendaSummary(events, window, { locale?, maxItems? })` | The window's events by day for sharing: `{ range, days: [{ date, label, items: [{ time?, title, place? }] }], more }` (an event spanning days once, on its first) |
| `agendaText(events, window, { title?, link?, locale?, maxItems?, moreText?, emptyText? })` | The same as a message: title and dates, a line per event by day, the link |

`agendaImage(summary, options)` in `/browser` draws it as a PNG.

A window is `{ from?, days?, tzid? }`: `days` days from `from` (`YYYY-MM-DD`, default today), in `tzid` (default the viewer's).
`<str-calendar-agenda>` (`/web`) is built on these; a month grid can use the same functions with a month as the window.

### Months

| Export                                           | Does                                                     |
| ------------------------------------------------ | -------------------------------------------------------- |
| `monthWindow(month, tzid?)`, `monthOf(date?)`    | A month (`YYYY-MM`) as an agenda window; the month of a date (today by default) |
| `monthGrid(month, weekStart?)`, `weekStartOf(locale?)` | The month's weeks of 7 dates from the locale's first weekday (`Intl.Locale` week info; Monday where unknown), with the days of the months around it |
| `shiftMonth(month, steps)`, `formatMonth(month, locale?)`, `weekdayNames(weekStart?, locale?)` | Moving and naming months; short weekday names |

`<str-calendar-agenda view="month">` shows a month as a grid on these.

### iCalendar (.ics): `@stufftr/calendar/ics`

| Export                                   | Does                                                                     |
| ---------------------------------------- | ------------------------------------------------------------------------ |
| `eventsToIcs(events, options?)`          | An `.ics` file (RFC 5545) of calendar events: UID = the event's address, all-day dates or UTC times, title, description, location, link. Role lines (`Performers: nostr:naddr1…`) are written as the names in `refs` (by address, `{ name, links }`) with the first link, one line per role (`icsDescription`); pages without a name are left out. Options: `name` (the calendar's), `refs`, and for a file others [subscribe to](#a-calendar-to-subscribe-to) `rsvp`, `deletions`, `refreshHours` |
| `icsToDrafts(text, viewerZone?)`         | The entries of an `.ics` file (e.g. a Facebook events export) as drafts: `{ uid, dTag, allDay, formData, private }`, `formData` for CALENDAR_EVENT_MANIFEST (title, when, place, description; the entry's `URL` as `source`, NIP-48, which links it too, so not again as `link` or at the end of the description). `CLASS:PRIVATE` entries are flagged, not left out. UTC times and unknown zones are read in the calendar's `X-WR-TIMEZONE`, else in `viewerZone` |
| `icsDTag(uid)`                           | `ics:<UID>`: publishing a draft with it replaces the event on a later import instead of adding a copy |
| `draftFormatId(draft)`, `draftKind(draft)` | The publish format (`all-day` / `timed`) and kind of a draft            |
| `fetchEventsAsIcs(addresses, options?)`  | The `.ics` of events loaded from relays by address, with the pages their role lines link as names; `options`: `relays` and those of `eventsToIcs` |
| `fetchIcsRefs(addresses, relays?)`       | Names (titles without the type in brackets) and `r` links of pages, for `eventsToIcs` |

#### A calendar to subscribe to

`eventsToIcs` needs no browser, so a server or a scheduled job can write the file that Google, Apple or Outlook read by its URL:

```ts
import { eventsToIcs } from '@stufftr/calendar/ics';

const file = eventsToIcs(events, { name: 'My gigs', rsvp, deletions, refreshHours: 6 });
```

- Every entry has `LAST-MODIFIED` and a `SEQUENCE` that grows with each change (seconds since 2020), so a moved event moves in the subscriber's calendar.
- `rsvp`: one person's answers (kind 31925). "Going" is `STATUS:CONFIRMED`, "Maybe" `TENTATIVE`; what they declined or didn't answer is left out. Without `rsvp` every event is in, as confirmed.
- `deletions`: deletion requests (kind 5). NIP-52 has no "cancelled", so an event its author deleted is written as `CANCELLED`; relays drop deleted events, so the job has to keep the events it wrote before.
- `refreshHours`: `REFRESH-INTERVAL` and `X-PUBLISHED-TTL`. Apps may ignore it; Google has a schedule of its own.

### Duplicates

| Export                                    | Does                                                                     |
| ----------------------------------------- | ------------------------------------------------------------------------ |
| `importedFilter(urls)`, `fromSource(events, url)`, `sameUrl(url)` | Events already imported from a page: a relay filter by `#r` (relays don't index `proxy`; the URL also with or without `www.` and a last slash, as relays compare exactly), then the newest version of each event whose proxy tag (NIP-48) or `r` link names it, URLs compared without `www.` or a trailing slash. Before importing an event, offer the existing one |
| `similarEvents(draft, events, options?)`  | Events sharing a day with a draft (`{ title, when }`) whose titles are alike (`minScore`, default 0.5), most alike first: before creating an event, offer the existing one |
| `titleSimilarity(a, b)`                   | 0–1: shared words over the shorter title's (case, accents, punctuation and filler words ignored) |

| `eventFacts(postType, values, self?)`     | What an event is compared by, read from a form's values by the post type's `mapTo`: title, days, places, links, the page it's from. `self` (`{ pubkey, d }`): the event itself, never its own duplicate |
| `findEventDuplicates(facts[], { relays? })` | Asks relays for all drafts at once (one form, or an import's entries) and gives per draft the events that may be the same one, the surest first: `{ event, reasons, differences }`. `differences`: the fields that say something else than the draft, as text (`{ id, label, theirs, ours }`): another event after all, or better data for this one. `reasons`: `page` (from the same page, any day), or on one of its days `link`, `title` (similar), `place` (within 150 m, or the same name). Relays get the days and pages, never the typed text |
| `eventDuplicates(facts, events)`, `duplicateFilters(facts[])` | The two halves of it, for events you already have |
| `eventDifferences(postType, values, event)` | Those differences for one event: only the fields `values` fill in. A time in another zone, spaces and a link the event has under another field are the same. The fields' plugins must be registered (`loadFieldsFor` of `@stufftr/plugins/fields`) |
| `isLikelyDuplicate(duplicate)`            | Enough to ask before publishing: any reason but the place alone (a venue can have several events in a day) |
| `similarEventsText(messages?)`, `duplicateTitle(event, messages)`, `DEFAULT_EVENT_DUPLICATE_MESSAGES` | What the author is asked before publishing, and its wording |

All-day events of apps that write no `D` day tags aren't found by day, only by page.

The calendar event's form has `StrEventDuplicates`; a post type that extends it and lists its own `children` adds `'duplicates'` to them.
Publishing a new event with any post type asks again ("This may be posted already. Publish anyway?").
Both are on by default; `<str-post no-similar>` (property `noSimilar`), or the attribute on anything around it (`<body>` for a whole page), turns it off, e.g. to ask relays for less.

### Importing a file

A file's entries (`icsToDrafts`) against what is published, and publishing the ones picked.

`createImportStore({ source?, keptLabel?, beforeKeep? })` is a whole import without its UI: `<str-calendar-import>` only draws it, and so can any other UI (`subscribe` and `get` fit React's `useSyncExternalStore`).

```ts
import { createImportStore, importRows } from '@stufftr/calendar';

const store = createImportStore({ source: { tags: { t: ['prague'] } } });
store.subscribe(() => draw(importRows(store.get()))); // { draft, group, isShown, entry?, step? }
await store.open(file);
store.tick(uid, true);
await store.run(store.get().ticked, { calendars: [], answer: 'tentative' });
```

`connect()` follows who is signed in and what is kept (links, actions, skipped entries), until the function it returns is called.
`open` reads the file, `choose` and `tick` set what is done, `run` publishes, `runNew` also keeps the action, `form` gives what an entry's post form starts with.
What went wrong is in the state (`problem`, `results`), as data: the UI words it.

The same in single steps, e.g. for a script:

```ts
import { findImportEntries, importStep, loadImportTarget, publishImport } from '@stufftr/calendar';
import { icsToDrafts } from '@stufftr/calendar/ics';

const target = await loadImportTarget({ postType, tags: { t: ['prague'] } });
if (target) {
  const entries = await findImportEntries(target, icsToDrafts(text), { pubkey });
  const picked = entries.filter((entry) => importStep(entry) === 'publish');
  const { done, failed } = await publishImport({ target, entries: picked });
}
```

| Export | Does |
| --- | --- |
| `loadImportTarget({ postType?, tags?, relays? })` | The post type loaded (default: calendar events); undefined when it isn't found |
| `findImportEntries(target, drafts, { pubkey?, copies? })` | What each entry is: `{ status, event?, isOwn, differences, others }`. Private entries aren't searched for. `copies` (by UID): what the file said when each was published; with it, `differences` are only what the file changed since, and those the user changed too aren't `isFileChange` |
| `importEntry(postType, draft, found)` | The same for one entry and events you already have, without relays |
| `importStep(entry, choice?)` | What publishing does with it: `publish`, `update` (someone else's event: an update comment), `add` (it is there: only calendars and answer) or none. `choice`: `{ asNew }` (it is another event), `{ taken }` (the fields taken over; default `fileChanges(entry)`) |
| `publishImport({ target, entries, choices?, action?, onProgress?, onDone?, signal? })` | Does that, one event after another, and answers and adds them to calendars (`action`: `{ calendars, answer? }`): `{ done, failed }`; one that fails doesn't stop the rest |
| `copyAfter(entry, taken)`, `valuesWithTaken(postType, entry, taken)`, `isPastDraft(draft)` | The copy to keep after publishing; an event's values with the file's taken over; whether an entry is over |

`status`: `new`, `changed` (the user's own event, and the file says something else), `published`, `elsewhere` (someone else published what is likely the same), `missing` (published before, not found now) or `private`.

### RSVP (kind 31925)

| Export                                         | Does                                                                     |
| ---------------------------------------------- | ------------------------------------------------------------------------ |
| `rsvpEvent(address, status, pubkey, options?)` | An unsigned RSVP: `d` and `a` = the event's address (one per person, replaced by a new answer), `status`, `fb` `busy` unless declined, `p` the event's author |
| `rsvpFilter(addresses)`, `fetchRsvps(addresses, options?)` | Relay filter for, and reading of, the RSVPs to events          |
| `publishRsvp(address, status, options?)`       | Signs (asks the signer) and publishes the user's answer; a `Result`      |
| `summarizeRsvps(events, address)`, `withAnswer(summary, pubkey, status)`, `peopleByStatus(summary)` | Counts per status, each person's newest answer; who gave each |
| `rsvpsByFilter(pubkey)`, `fetchRsvpsBy(pubkey, options?)`, `answersByAddress(events)` | Relay filter for one person's RSVPs, and their newest answer to each event by address (e.g. the events they're going to) |
| `isCalendarEventAddress(address)`, `RSVP_KIND`, `RSVP_STATUSES` | Checks and constants                                    |

`status` is `accepted`, `tentative` or `declined`.

### Calendars (kind 31924)

A calendar is a named list of calendar events (`a` tags), anyone's events.
It is edited with `@stufftr/list`'s functions and `{ listKind: CALENDAR_LISTS }`; this package reads it:

| Export                                    | Does                                                                    |
| ----------------------------------------- | ----------------------------------------------------------------------- |
| `publishesCalendarEvents(manifest)`       | Whether a manifest publishes kind 31922 or 31923                        |

An agenda shows one with `{ "addresses": { "$list": "31924:…" } }` in its `filters`: its events by address, so also all-day events of clients that write no `D` tags, which a day filter misses.

### What an agenda asks relays for

| Export                        | Does                                                                     |
| ----------------------------- | ------------------------------------------------------------------------ |
| `resolveAgenda({ filters?, within?, place?, kinds? }, { relays?, onChange? })` | An agenda's [filters](../../MANIFEST.md#filters) with their lists and answers (`rsvp`) read |
| `agendaFilters(resolved, window)` | Its relay filters for a window: the days by their `#D` tags, a week at a time where the place is told by its names, and events named by address whatever their tags; none when nothing can match |
| `isInAgenda(event, resolved)` | Whether what relays gave is the agenda's: check it, as they can't tell distances |
| `readRsvpFilter({ authors, status? })` | The addresses of the events these people answered so |
| `agendaItem(event, date, tzid?)` | An event as an agenda row on a day: `{ address, title, allDay, time?, continued, place?, topics }` |
| `agendaWindowFor(from, days, tzid, view)` | The window: `days` from `from`, or in month view the month of `from` |
| `eventTimeZone(event, window)` | The zone an event is shown in: with the window's `eventZones`, its own `start_tzid` (a city's gigs at the city's times, wherever the viewer is), or for a timed event without one the zone guessed from its place (`guessTimeZoneOfTags`, plugin-date); else the window's `tzid` |
| `AGENDA_LIMIT`                | 500: events asked for at most                                            |

## `/browser`

### `agendaImage(summary, options)`

An `agendaSummary` as a PNG (`Promise<Blob>`), e.g. for a story or a chat: `title`, the dates, the events by day (as many as fit; "+N more"), `footer` (e.g. the site's address), `dark`, `width` and `height` (default 1080×1350), `moreText`, `emptyText`.
`drawAgendaImage` gives the canvas.

### `downloadEventIcs(address, relays?)`

Loads a calendar event and saves it as `<d-tag>.ics` (`Promise<boolean>`: false when no relay has it, and nothing is saved).
`<str-ics-download>` is a button for it.

## `/web`

```ts
import '@stufftr/calendar/web';
```

Defines the elements and registers them: actions at `event-header` on events made with calendar manifests (`@stufftr/plugins/actions`), and the view of kinds 31922/31923 (`@stufftr/plugins/views`).

### `<str-calendar-agenda>`

```html
<str-calendar-agenda from="2026-10-21" days="7"></str-calendar-agenda>
<str-calendar-agenda filters='[{ "addresses": { "$list": "31924:<pubkey>:<d-tag>" } }]' view="month"></str-calendar-agenda>
```

| Property / attribute | Description |
| -------------------- | ----------- |
| `from`               | First day, `YYYY-MM-DD` (in month view: a day of the month). Default today |
| `days`               | Number of days (default 30, at most 366) |
| `view`               | `list` (default) or `month`: the month as a grid of weeks (from the locale's first weekday) with each day's event titles, above its list |
| `time-zone`          | IANA time zone of the days (default the viewer's) |
| `event-zones`        | Timed events on the days and at the times of their own zone (`start_tzid`, else guessed from their place), e.g. a city's gigs in the city's time; the window's days stay in `time-zone` |
| `filters`            | [Filters](../../MANIFEST.md#filters) of which an event matches any: people, topics, a calendar (`{ "addresses": { "$list": "31924:…" } }`; its maintainer's update comments apply), what somebody is going to (`{ "rsvp": { "authors": "<pubkey>" } }`) |
| `place`              | Only events around [a place](../../MANIFEST.md#a-place), or naming it |
| `kinds`, `.within`   | Default 31922 and 31923; `.within` is a filter that holds for all of them, not shown to the reader |
| `.shownScope`        | Read-only: the `{ filters?, place? }` it shows now, with the reader's changes, e.g. for `resolveAgenda` to share the same events |
| `relays`, `manifest` (default `CALENDAR_EVENT_MANIFEST`), `editable`, `comments-enabled`, `reactions-enabled`, `.manifestRelays` | Passed to the feed |
| `eventHref`          | `(address) => string`: rows link to the app's page of an event (e.g. `#/event/<naddr>`); without it a row's title opens the event under it |
| `messages`           | `Partial<AgendaMessages>` (`DEFAULT_AGENDA_MESSAGES`) |
| `filter-bar`, `lockFilters`, `hostLockFilters`, `filterMessages` | [Removable filters](https://stufftr.org/kit/docs/guide/posts#removable-filters) (#700): the reader removes or changes people, topics, calendars and the place, and resets them |

Previous / Today / Next move the window (by months in month view) and fire `str-calendar-agenda-change` (`{ from, days, view }`); `refresh()` loads the events again, and `.envelope` has post types as written, for events that name them (as `<str-post-feed>`'s).
It is a `<str-post-feed>` with the agenda as its layout (`<str-calendar-days>`).
Events show as compact rows (time, title, place, topics: `agendaItem`), so a month of hundreds of events stays light; one at a time opens in full under its row ("Details", or its title without `eventHref`) with its comments, actions and venue map.
While the next window loads, the shown days stay, dimmed.

### `<str-calendar-event>`

One event by `address`: loads its newest version and shows it with the events' post type (`CALENDAR_EVENT_ENVELOPE`).
It is the kind view of 31922/31923, so a post linking an event (`nostr:naddr…`) shows it in place.

| Property / attribute | Description |
| -------------------- | ----------- |
| `address`            | `31922\|31923:<pubkey>:<d-tag>` |
| `post-type`, `.envelope`, `relays` | Passed to `<str-post-address>`: another post type, or one as written, drawn when the event names it (else the events' post type, registered for their kinds); default relays |
| `thread`             | The event's own page: also its comments, reactions and update comments (a `<str-post-feed>` of the one event) |
| `editable`           | An Edit button: the author republishes the event, anyone else suggests the changes as an update comment (applied for the event's editors) |
| `.manifestRelays`    | `false`: the relays its post type names aren't used (passed to `<str-post-address>`) |

An event's page with lists (its photos and videos, its performers' other gigs) is a `StrPost` with the event's `address` in a manifest's body (`<str-post>` of `@stufftr/web/render`, see [Manifest reference](https://stufftr.org/kit/docs/reference/manifest#lists-on-an-entity-page)): the post type's fields and lists, then, with `thread`, this card without its fields.

### `<str-calendar-import>`

```html
<str-calendar-import post-type="30078:<pubkey>:stufftr:<id>"></str-calendar-import>
```

Publishes events from a calendar file (`.ics`) the user picks, e.g. Facebook's export (`StrCalendarImport` in a manifest).
The entries are listed as in the agenda, each with a tickbox and what it is: new, changed, published, or published by others.
An opened entry links its page (the file's `URL`, e.g. the Facebook event).
Past and skipped entries are listed when the user asks; private ones never, only their number.

- An opened entry shows where the file and the event differ, to take over field by field: the user's own event is updated, someone else's gets the changes as an update comment, or the user says it is another event and publishes their own.
  Their own edits stay: only what the file changed since it was last published is ticked.
- Ticked entries are published with one button, or added to calendars with an answer (Going, Maybe) too. Such a combination can be kept under a name, as a button. An event already there is added instead of published again.
- Links to calendar files can be saved: a link downloads the file, which the user then picks (other sites' calendars can't be read from a page).

The file is read on the device, and nothing is published without a click.
The page gets no event or property with the entries, the links or the actions.
Links, actions and skipped entries are kept in the user's private space when they agree, else on the device; a link is a secret, as whoever has it can read the calendar.

Properties: `postType` (attribute `post-type`; default: calendar events), `.tags` (tags each event gets, by name; shown to the user), `.relays`, `.messages` (`Partial<CalendarImportMessages>`, `DEFAULT_CALENDAR_IMPORT_MESSAGES`).
Parts: `button`, `primary`, `chip`, `badge`, `actions`, `input`, `label`, `hint`.

### Event actions

On events made with manifests that publish calendar events (`publishesCalendarEvents`):

- `<str-rsvp>`: Going / Maybe / Can't go with counts, and "Who" (once someone answered): a dialog (`<str-dialog>`) with the people of each answer, avatars and names (plugin-profile's `<str-profile-view>`).
  Loading the counts needs no signer.
  "Loading answers…" until they're loaded (the buttons disabled then, and while an answer is saved); then the signed-in user's own answer is marked, by the pubkey the app already knows (signer's `knownPublicKey()`: no signer prompt just to look; apps with their own sign-in call `setKnownPublicKey`).
  `Partial<RsvpMessages>` (`DEFAULT_RSVP_MESSAGES`).
- `<str-event-duplicates>` (`StrEventDuplicates`): placed in a calendar event's form, says which events already on Nostr may be the same one, each with why and which fields differ; one opens in a dialog, with its RSVP. Shown while composing only, not for a post to a private space. Text: `.messages` (`EventDuplicateMessages`). Parts: `button`, `dialog`, `header`.
- `<str-calendar-save>`: Add to calendar: `@stufftr/list`'s `<str-list-save>` with the user's calendars and calendar wording (`DEFAULT_CALENDAR_SAVE_MESSAGES` over `DEFAULT_LIST_MESSAGES`).
- `<str-ics-download>`: a button for an app's own page that downloads the event as an `.ics` file (`DEFAULT_ICS_MESSAGES`).

In the card's "⋯" menu:

- "Suggest for a calendar" (`event-suggest`, `<str-calendar-suggest>` with the `event`): a public comment on somebody else's calendar, picked among those of the people the reader follows or by a pasted address, with a line `add:events:nostr:naddr1…` ([ADR-0035](../../adr/0035-suggested-items.md)). `DEFAULT_SUGGESTION_MESSAGES`. Parts: `input`, `button`, `primary`, `error`.
- "Download .ics" (`event-ics`).
- "Enhance with AI" (`event-enhance`), on an `editable` card in an app with `@stufftr/ai/web`: opens the card's editor with AI fill over it. The author publishes a new version, anyone else suggests the changes as an update comment.

### `<str-calendar-suggestions address>` (`StrCalendarSuggestions`)

"Suggested, not checked": the events that comments suggest for the calendar at `address`, and those that name it in an `a` tag (their authors' request, NIP-52), without what is in it.
Those by people the calendar's owner follows come first, the others are folded.

Its owner has "Add", which publishes the calendar again with the event, and declines in one of three ways:

- "Decline" hides it for them and tells nobody (kept in their private space, else on this device)
- "Answer" is a comment on the suggestion
- 👎 is a reaction to it, or to the event its author asked with

Everybody sees the last two under "Declined".
Properties: `address`, `.relays`, `.messages` (`Partial<SuggestionMessages>`). Event: `str-list-change` (`{ list }`) after one was added. Parts: `header`, `button`, `input`, `error`, and the event's.

Without the elements: `fetchSuggestions(address, { relays })` (`{ calendar, suggestions, followed }`), `suggestEvent(calendar, address, { note })`, `declineSuggestion(calendar, suggestion, { text })`, `hideSuggestion(calendar, suggestion, label)`, `fetchCalendar(address)`, `fetchFollowedCalendars(event)`; from events alone: `suggestionComment`, `suggestedIn(content)`, `suggestionsFor(calendar, events, answers)`, `suggestionAnswer`.

## `/react`

- `StrAgenda` (`<str-calendar-agenda>`, `onWindowChange`): Calendar events by day, as a list or a month, filtered like a feed
- `StrEvent` (`<str-calendar-event>`): One calendar event, with who goes
- `StrRsvp` (`<str-rsvp>`): Going, maybe or not: answers an event
- `StrEventDuplicates` (`<str-event-duplicates>`): In an event’s form: events already there that may be the same one
- `StrCalendarImport` (`<str-calendar-import>`): Publishes a calendar file’s events, checked against what is on relays
- `StrCalendarSave` (`<str-calendar-save>`): Saves an event to the reader’s calendars
- `StrIcsDownload` (`<str-ics-download>`): An event as an `.ics` file
- `StrCalendarSuggest` (`<str-calendar-suggest>`): Suggests an event for somebody’s calendar
- `StrCalendarSuggestions` (`<str-calendar-suggestions>`, `onChange`): What others suggest for a calendar; its owner adds or declines
