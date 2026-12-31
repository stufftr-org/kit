# Gigs (example)

Concerts and parties on Nostr: a thin static app on stufftr's packages (React, Vite and TypeScript; the packages' custom elements used in JSX), built for publishing as an nsite.
NIP-52 calendar events, musician pages (NIP-54 wiki) with their music as players, RSVP, `.ics` import and export.

- **Browse** (`#/`): gigs by city (its place and 25 km around it, and gigs without coordinates that name it: the agenda's `place`), genre (`#t`) and date, as a list of days, a week or a month (`<str-calendar-agenda>`).
  Cities: the venue field's own search (`<str-venue-input>` with `searchOnly` and the city level), and the ones picked before.
  The filter is in the page's link (`#/?city=…&g=…&genre=…&view=…&from=…`); "Share" sends it with the shown gigs as text (`agendaText`), "Image" as a picture (`agendaImage`), through the device's share sheet or as a copy or download.
- **Gig** (`#/event/<naddr>`): one event, shareable, with its comments and reactions, and the photos and videos of the gig and its comments.
  All of it is the packages' `<str-post mode="view" postType="gigs-gig-v1" thread editable>` (`@stufftr/web/render`, #698): the gig post type's body draws its fields and its list of photos and videos, with "Add" posting photos or a video that link the gig (`composeLinked`: the venue's page offered ticked, the performers' unticked), then the event's card with editing (who posted it republishes it, anyone else's changes are update comments, see [Editing a post](https://stufftr.org/kit/docs/guide/posts#editing-a-post) and [NOSTR_CONVENTIONS.md](../../NOSTR_CONVENTIONS.md#update-comments)), comments (NIP-22) and reactions.
  The venue shows with its wiki page, and each performer with a page as a row that opens it.
  Performers' pages are `a` tags and a `Performers: nostr:naddr1…` line each after the description, so other clients show them as links too.
  The performers field (`@stufftr/plugin-wiki-entity`) removes a performer's profile links with them; performers without a page get a `Performers: <name> (<links>)` line, and the view lists them with their links, or with their page once one with the same link exists.
- **Venues** are wiki pages of the venue page type published on Nostr (`VENUE_ENTITY_MANIFEST` in `manifests.ts`, `venue-entity-v1`, shared with worldtrip.guide): publishing or editing a gig, or suggesting changes to one, creates the venue's page from OpenStreetMap when you tick it, and links it; a page the venue has is linked when a gig is published.
- **New performers' pages** are published with the gig, like the venue's: a performer read from a post, or filled in with "+ Create" / "Create page" (the dialog's "Add" doesn't publish), gets a checkbox next to the publish button; each page is one more event to sign.
- **My gigs** (`#/mine`, signed in): the gigs you added (`filters: [{ authors }]`) and the ones you're going to, from your RSVPs (`filters: [{ rsvp: { authors } }]`).
  Going, maybe or both, and whose answers count, is chosen in the agenda's own filter bar (`filterBar`), as on the browse page, where the city and genre (`within`) hold for whatever is added; the link doesn't carry what the bar adds.
- **Outbox** (`#/outbox`): gigs not published yet, kept in this browser (`<str-post-outbox>`, `@stufftr/local`): drafts ("Save draft" in the composer), gigs to publish at a set time ("Publish at"), and gigs whose poster uploads later ("Upload later, on wifi").
  Edit opens a draft in Add a gig (`#/add?draft=<id>`, `openDraft`).
  The app runs the outbox on every page (`ensureOutboxRunner`).
  Below the queue: syncing drafts between the user's devices (`<str-post-sync>`, `src/lib/sync.ts`: `startEvolustrSync` from `@stufftr/local/evolustr`; on from the start, the user can turn it off or keep drafts here; a gig waiting for its poster stays on the device with the poster), the relays' health with "Check now" (`<str-post-relay-health show-status>`) and what is kept on this device, with limits to change (`<str-post-storage>`).
- **Settings that sync** (`src/lib/sync.ts`, `src/lib/store.ts`): the AI and its API keys (`keepAiKeysIn` of `@stufftr/ai/browser`) and the cities picked before sync with the drafts (`registerStores` of `@stufftr/local`).
  The Outbox page says where each is kept and lets the user change it, e.g. keep the keys on one device.
  Test mode, the theme and the last filter stay on each device.
- **Installable** (`src/lib/pwa.ts`, `@stufftr/pwa`): the Vite plugin writes the manifest and the service worker (the app starts offline); "Install app" in the header (`<str-post-install>`), "A new version is available" (`<str-post-update>`) and the offline notice (`<str-post-offline>`).
  Sharing a post, link or poster from another app (Android) opens **Add a gig** with the poster in the form and the text in "Fill with AI".
  Icons: `public/icon.svg`, rendered to the PNGs.
- **On an nsite** (`vite.config.ts`): where the site's `sqlite3.wasm` doesn't load (Blossom servers that refuse `.wasm` files), sync's database loads the main CDN's copy of the same build (`sqliteWasmFallback` from `@stufftr/local/build`).
- **Offline** (`src/lib/offlineCache.ts`): the offline cache (`startOfflineCache` from `@stufftr/local/idb`) keeps what the user reads (their own events, gigs they answered, the people they follow), and loads their own gigs and answers ahead on wifi only.
  Every page shows `<str-post-relay-health>` when relays dropped the user's events (checked once a day on wifi).
- **Musician** (`#/artist/<d-tag>`, `#/artist-new[/<name>]`, `#/artist-edit/<d-tag>[?add=<JSON>]`): a musician's wiki page (type `(musician)`): country, genres, years active, members and releases, its links as players; its form's "⋯" menu has "Fill with AI" (`@stufftr/ai/web`, with the keys of "Add a gig"); links play (`@stufftr/plugin-links`), and its upcoming gigs are listed: those that link the page (`a` tag) or one of its links (`r` tag), so gigs added before the page show too, with "Add" a gig with the musician as a performer.
  All from the artist page manifest's `StrAgenda` list in the artist post type's body (`gigs-musician-v1`, linking `/host/event/links`), with its photos and videos; the app has no query of its own.
  "Enhance with AI" in the page's "⋯" menu (`<str-wiki-enhance>` of `@stufftr/wiki`) offers what other people's versions and the AI have for missing and short texts; you tick what to use and publish your version.
  The page is a `StrPost` in view mode with the page's versions (`wikiPageOf(dTag)` of `@stufftr/wiki`), drawing the artist post type: the wiki's header, links and versions and the article are components in its spec.
- **A gig's page** (`#/event/<naddr>`): its card with answers and comments; Edit ("Suggest changes" for someone else's) and ".ics" are in its "⋯" menu. "Enhance with AI" there (of `@stufftr/calendar`) fills what is missing: you publish a new version of your own gig, and suggest the changes to someone else's. A venue without a wiki page offers to draft one with AI.
- **Add a gig** (`#/add`): one form, the gig post type's `StrPost`. Fill it in, or add the poster and what you know (or a post's text) and press "Fill with AI": `<str-ai-fill>` of `@stufftr/ai` fills the empty fields, with Claude or Google Gemini and your own API key, or with any AI by copying the prompt and pasting its answer.
  What you typed and the poster stay. Nothing the AI returns is published without you.
  What the AI is asked comes from the gig manifest: its fields' labels, descriptions and options (`formJsonSchema`), e.g. the source, the page the gig was published on first, which it carries as NIP-48's proxy tag ("Imported from <site>").
  Venues are looked up on OpenStreetMap and performers matched to their pages by the fields themselves.
  Links the text doesn't have are shown first, to open and tick.
  Performers without a page get one when the gig is published, with their links (a checkbox each next to the publish button: ticked with links, unticked for a name alone); unticked, they stay as text and their links still tag the gig.
  In the form: gigs already on Nostr that may be the same one, with why (`<str-event-duplicates>` of `@stufftr/calendar`; asked again before publishing). Under it: artist pages that lack links the AI found, with "add them to the page" (its edit form with the links added).
- **Import** (`#/import`): an `.ics` file (e.g. Facebook's export of your events), with `<str-calendar-import>` of [`@stufftr/calendar`](../../packages/calendar/README.md#str-calendar-import).
- **Test mode** (on by default): events are signed and shown but never sent to relays (the signer's dry run).

The code is in `src/`:

- `lib/`: the logic, without React.
  The app's own data (the musician and gig manifests, genres) in `manifests.ts`; the gig manifest `extends` the calendar event of `@stufftr/calendar` (`calendar-event-v1`) and writes only what a gig changes; the AIs, and what syncs, in `sync.ts`; the browse filter and cities in `filter.ts`; sharing in `share.ts`; gigs that may be the same one in `draft.ts`; hash routes in `routes.ts`.
- `pages/`: a component per page, and the hints under the gig's form (`gigHints`).
- `elements.d.ts`: the custom elements' JSX types, from the packages' own element types.
- `gigs.css`: how an app brands stufftr.
  It loads `@stufftr/ui/ui.css` (in `main.tsx`), sets a few tokens (primary color, radius, font size; dark values under `.dark`) and a `::part()` rule, and builds the app's header and pages from the same tokens and primitives (`str-button`, `str-input`, `str-card`, …).
  The header's Auto / Light / Dark switch uses `followColorScheme`.

Everything else comes from the packages.
Run it with `pnpm --filter gigs dev`, or as in PR previews with `pnpm preview:pages` and open `/examples/gigs/`.
Planned work is in [#60](https://github.com/stufftr-org/kit/issues/60) ("Gig platform example") and its sub-issues.
