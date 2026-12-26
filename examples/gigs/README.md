# Gigs (example)

Concerts and parties on Nostr: a thin static app on stufftr's packages (React, Vite and TypeScript; the packages' custom elements used in JSX), built for publishing as an nsite.
NIP-52 calendar events, musician pages (NIP-54 wiki) with their music as players, RSVP, `.ics` import and export.

- **Browse** (`#/`): gigs by city (a geohash prefix, `#g`), genre (`#t`) and date, as a list of days, a week or a month (`<str-calendar-agenda>`).
  Cities: the venue field's own search (`<str-venue-input>` with `searchOnly` and the city level), and the ones picked before.
  The filter is in the page's link (`#/?city=…&g=…&genre=…&view=…&from=…`); "Share" sends it with the shown gigs as text (`agendaText`), "Image" as a picture (`agendaImage`), through the device's share sheet or as a copy or download.
- **Gig** (`#/event/<naddr>`): one event, shareable, with its comments and reactions, and the photos and videos of the gig and its comments.
  All of it is the packages' `<str-post mode="view" postType="gigs-gig-v1" thread editable>` (`@stufftr/web/render`, #698): the gig post type's body draws its fields and its list of photos and videos, with "Add" posting photos or a video that link the gig (`composeLinked`: the venue's page offered ticked, the performers' unticked), then the event's card with editing (who posted it republishes it, anyone else's changes are update comments, see [USAGE_GUIDE.md](../../USAGE_GUIDE.md) and [NOSTR_CONVENTIONS.md](../../NOSTR_CONVENTIONS.md#update-comments)), comments (NIP-22) and reactions.
  The venue shows with its wiki page, and each performer with a page as a row that opens it.
  Performers' pages are `a` tags and a `Performers: nostr:naddr1…` line each after the description, so other clients show them as links too.
  The performers field (`@stufftr/plugin-wiki-entity`) removes a performer's profile links with them; performers without a page get a `Performers: <name> (<links>)` line, and the view lists them with their links, or with their page once one with the same link exists.
- **Venues** are wiki pages of the venue page type published on Nostr (`VENUE_ENTITY_MANIFEST` in `manifests.ts`, `venue-entity-v1`, shared with worldtrip.guide): publishing a gig creates the venue's page from OpenStreetMap when it has none, and links it.
- **New performers' pages** are published with the gig, like the venue's: a performer read from a post, or filled in with "+ Create" / "Create page" (the dialog's "Add" doesn't publish), gets a checkbox next to the publish button; each page is one more event to sign.
- **My gigs** (`#/mine`, signed in): the gigs you added (`<str-calendar-agenda authors>`) and the ones you're going to, from your RSVPs (`fetchRsvpsBy`, `answersByAddress`, the agenda's `addresses`): Going and maybe, Going only, or Maybe only.
- **Outbox** (`#/outbox`): gigs not published yet, kept in this browser (`<str-post-outbox>`, `@stufftr/local`): drafts ("Save draft" in the composer), gigs to publish at a set time ("Publish at"), and gigs whose poster uploads later ("Upload later, on wifi").
  Edit opens a draft in Add a gig (`#/add?draft=<id>`, `openDraft`).
  The app runs the outbox on every page (`ensureOutboxRunner`).
  Below the queue: syncing drafts between the user's devices (`<str-post-sync>`, `src/lib/sync.ts`: `startEvolustrSync` from `@stufftr/local/evolustr`; on from the start, the user can turn it off; only drafts sync, a gig waiting for its poster stays on the device with the poster), the relays' health with "Check now" (`<str-post-relay-health show-status>`) and what is kept on this device, with limits to change (`<str-post-storage>`).
- **Settings that sync** (`src/lib/sync.ts`, `src/lib/store.ts`): the AI, its API keys, "suggest links" and the cities picked before sync with the drafts ("Settings (AI, cities)" on the Outbox page).
  The keys are secrets: the Outbox page warns what syncing them means and lets the user keep each on one device.
  Test mode, the theme and the last filter stay on each device.
- **Installable** (`src/lib/pwa.ts`, `@stufftr/pwa`): the Vite plugin writes the manifest and the service worker (the app starts offline); "Install app" in the header (`<str-post-install>`), "A new version is available" (`<str-post-update>`) and the offline notice (`<str-post-offline>`).
  Sharing a post, link or poster from another app (Android) opens **Add a gig** with it filled in.
  Icons: `public/icon.svg`, rendered to the PNGs.
- **On an nsite** (`vite.config.ts`): where the site's `sqlite3.wasm` doesn't load (Blossom servers that refuse `.wasm` files), sync's database loads the main CDN's copy of the same build (`sqliteWasmFallback` from `@stufftr/local/build`).
- **Offline** (`src/lib/offlineCache.ts`): the offline cache (`startOfflineCache` from `@stufftr/local/idb`) keeps what the user reads (their own events, gigs they answered, the people they follow), and loads their own gigs and answers ahead on wifi only.
  Every page shows `<str-post-relay-health>` when relays dropped the user's events (checked once a day on wifi).
- **Musician** (`#/artist/<d-tag>`, `#/artist-new[/<name>]`, `#/artist-edit/<d-tag>[?add=<JSON>]`): a musician's wiki page (type `(musician)`): country, genres, years active, members and releases, its links as players; its form's "⋯" menu has "Fill with AI" (`@stufftr/ai/web`, with the keys of "Add a gig"); links play (`@stufftr/plugin-links`), and its upcoming gigs are listed: those that link the page (`a` tag) or one of its profiles (`i` tag), so gigs added before the page show too, with "Add" a gig with the musician as a performer.
  All from the artist page manifest's `StrAgenda` list in the artist post type's body (`gigs-musician-v1`, linking `/host/event/links`), with its photos and videos; the app has no query of its own.
  The page is a `StrPost` in view mode with the page's versions (`wikiPageOf(dTag)` of `@stufftr/wiki`), drawing the artist post type: the wiki's header, links and versions and the article are components in its spec.
- **Add a gig** (`#/add`): paste a post's text and its poster → AI reads it (Claude or Google Gemini with your own API key, called from the browser; Gemini with high thinking; Gemini's key from Google AI Studio has a free tier, on which Google may use what you send to improve its products; a busy Gemini is tried again, then its lighter model; or a prompt you copy to any AI) → a preview of the event, a hint when it seems to be on Nostr already → the composer, prefilled, to correct and publish.
  Or "fill in the form yourself": the empty composer, without AI. Nothing the AI returns is published without you.
  The AI's JSON follows the gig manifest (`formJsonSchema`).
  The AI is asked for the gig's source, the page it was published on first (a URL of the event or post in the text, or a page it knows): the gig carries it as NIP-48's proxy tag and shows "Imported from <site>"; a source not in the text is offered to confirm like other found links.
  Gigs already imported from the same page (or linking it) are named first in the "already on Nostr" warning; the `.ics` import marks entries someone already imported.
  Only links the post's text has are kept (`keepKnownLinks`) (with a poster, others are kept but marked "read from the poster"); the performers' links show as players.
  Optionally the AI also suggests performers' links from any site, offered as players or links to confirm ("It's them"): Spotify, SoundCloud and YouTube video links are checked with their site (`checkLink`, `namesMatch`) and come ticked when it knows them by the performer's name, dropped when it doesn't; the others (YouTube channels, Bandcamp, Instagram, Metal Archives, websites, …) can't be checked from a browser and are left for the user to open and tick.
  Performers each get the gig's genres too.
  Performers are matched to their pages by profile link, then name, and each match is for the user to check in the page's preview ("It's them" / "Not them"); those without a page get one when the gig is published, with their links (a checkbox each next to the publish button: ticked with links, unticked for a name alone); unticked, they stay as text (in the description) and their profile links still tag the gig.
  A page that lacks links the post has gets "add them to the page": its edit form (`StrPost` editing the page) with the links added (`addToFormData`).
- **Import** (`#/import`): an `.ics` file (e.g. Facebook's export of your events) → review each event in the composer.
  Its d-tag comes from the event's UID, so importing again updates.
- **Test mode** (on by default): events are signed and shown but never sent to relays (the signer's dry run).

The code is in `src/`:

- `lib/`: the logic, without React.
  The app's own data (the musician and gig manifests, genres) in `manifests.ts`; the gig manifest `extends` the calendar event of `@stufftr/calendar` (`calendar-event-v1`) and writes only what a gig changes; the AI prompt and reading its answer in `ai.ts`; the Claude and Gemini calls are `@stufftr/ai`'s providers (their official SDKs, loaded only when asked), given the gig's prompt in `aiProviders.ts`; the performers' links in `links.ts` (the checks are `@stufftr/plugin-links`'s `keepKnownLinks` and `checkSuggestedLinks`); the browse filter and cities in `filter.ts`; sharing in `share.ts`; the draft's preview and duplicates in `draft.ts`; hash routes in `routes.ts`.
- `pages/`: a component per page, and the add flow's parts (`SuggestedLinks`, `DraftReview`).
- `elements.d.ts`: the custom elements' JSX types, from the packages' own element types.
- `gigs.css`: how an app brands stufftr.
  It loads `@stufftr/ui/ui.css` (in `main.tsx`), sets a few tokens (primary color, radius, font size; dark values under `.dark`) and a `::part()` rule, and builds the app's header and pages from the same tokens and primitives (`str-button`, `str-input`, `str-card`, …).
  The header's Auto / Light / Dark switch uses `followColorScheme`.

Everything else comes from the packages.
Run it with `pnpm --filter gigs dev`, or as in PR previews with `pnpm preview:pages` and open `/examples/gigs/`.
Planned work is in [#60](https://github.com/stufftr-org/kit/issues/60) ("Gig platform example") and its sub-issues.
