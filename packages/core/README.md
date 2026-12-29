# @stufftr/core

The base every stufftr package builds on. It has **no dependencies** and no UI: plain functions
over Nostr events and plain data. Manifests are in [`@stufftr/manifest`](../manifest/README.md).
Where applesauce has a helper, packages import applesauce directly (ADR-0015); `core` doesn't wrap
it.

```bash
npm install @stufftr/core
```

Every module is its own subpath (there is no root entry):

## `@stufftr/core/nostr/*`: Nostr events and standard NIPs

| Module | What |
|---|---|
| `event` | `NostrTag`, `UnsignedNostrEvent`, `DisplayableEvent` (NIP-01); `NOBODY_PUBKEY`, the author of events only looked at, never signed; `DELETION_KIND` (NIP-09) |
| `nip19` | `encodeNaddr`, `decodeNaddr`, `naddrRelays` (an `naddr`'s relay hints), `encodeNevent`, `encodeNpub`, `decodeProfile`, LNURL |
| `nip33` | The newest addressable event per address |
| `address` | `parseAddress(address)`: an address's (`<kind>:<pubkey>:<d-tag>`, or an `naddr1…`) kind, pubkey and d-tag, strictly (a 64-hex pubkey; the d-tag may hold `:` or be empty); `addressParts`, the same without reading an `naddr1…`; `formatAddress`; the one parser (#705). `isReplaceableKind`, `isAddressableKind`, `isEphemeralKind` (NIP-01); `addressOfEvent(event)`, the address whose newest version stands, and `linkAddressOf(event)`, the one to link an event by (undefined: link it by id) (#763) |
| `tags` | `tagValue(tags, name)`: the first such tag's value; `dTagOf(event)`: its `d` tag (the one helper for both, #705); `tagFiltersOf`; `dedupeTags`: a tag list without duplicates and without tags another one covers (`["a", addr]` beside `["a", addr, "", "stufftr:venue"]`); `isCoveredBy` |
| `nip50` | Search (NIP-50) over any fetch function |
| `nip54` | `WIKI_KIND` (30818), the kind of wiki pages |
| `nip73` | The `k` tag next to external content ids (`i` tags); `subjectIds(tags)`: the ids that say what an event is about, without those of the country it only names; `identityIds(tags)`: those that name one thing (not a country, an area or a topic); `pageIds(tags)`, `pageFilters(ids)`: the ids and links a wiki page is found by, and the filters that find it |
| `aiDraft` | `isAiDraft(event)`: an AI filled in parts of it, the author checked them; `AI_DRAFT_TAGS`, its NIP-32 label ([ADR-0029](../../adr/0029-ai-draft-label.md)) |
| `imeta` | Media metadata tags (NIP-92) |
| `blossom` | Blossom servers and URLs, upload and delete auth (BUD-01/02/03/12) |
| `encryptedFile` | Files encrypted before upload (AES-GCM, a key each): `encryptFile`, `decryptFile`; the key in tags (`fileSecretTags`, `fileSecretOf`, NIP-17 kind 15) or behind the file's URL (`encryptedFileUrl`, `readEncryptedFileUrl`, posts in a private space, #790) |
| `comments` | Kind-1 replies (NIP-10) and NIP-22 comments |
| `relays` | Relay URLs from a source that isn't trusted (a spec): `isPublicRelayUrl`, `publicRelayUrls` keep public `wss://` relays only, not `ws://`, this device or its network (`localhost`, private and link-local IPs in any notation the URL parser reads, `127.1` and `[0::1]` too, `.local`, …), each once; `canonicalRelayUrl` (the form they're kept by: lower case, no port 443, no trailing slash, query or fragment); `ownRelayUrls`, for the user's own relays (`ws://` and their network too, the query kept); `isPublicHttpsUrl(url, { onion? })`, the same for a web address content names to fetch from (LNURLs, media servers; `.onion` over `http` with `onion`) |
| `relayList` | NIP-65 relay lists (kind 10002): `relayListOf(events, { mode?, own?, limit? })`, the relays of each author's newest list, `relayListsOf` the same by pubkey. `mode`: `read` or `write`; public `wss://` relays only, unless the lists are the user's `own` |
| `noteContent` | A note's content as tokens (links, media, mentions); `urlMediaType(url, tags?)`: what a URL is (`image`, `video`) by the event's `imeta`, else its extension |

## `@stufftr/core/helpers/*`: plain helpers

| Module | What |
|---|---|
| `compare` | `compareText` (a tie-break, 0 only for equal text) and `newestFirst` (events newest first, then the lower id, NIP-01), for `sort`; by the same rule `newestOf(events)`, `newestPerAddress(events)` (the newest version of each event) and `newestBy(events, key)` (the newest per group), so every place shows the same version (#762) |
| `debounced` | `debounced(run, ms)`: runs once its calls pause, e.g. a search while typing; `.cancel()` drops the waiting call (#768) |
| `hex` | `bytesToHex`; `hexToBytes`, undefined for what isn't hex (not zero bytes); `isHex(value, bytes?)`, `isPubkey`, `isEventId` (64 characters, lower case); `sha256Hex` of bytes or a `Blob` (#764) |
| `result` | `Result<T, E>`, for expected failures without throwing; `ok(data)`, `fail(error)` (an `Error`, a message or anything thrown); `asError`, what was thrown as an `Error` |
| `dayTime` | Times (Unix seconds) as lists show them: `clock`, `dayName` ("Today", "Yesterday", the date), `shortTime` |
| `textNormalize` | Slugs, NIP-54 d-tags, comparable words; `decodeUriPart` (percent-decoding that takes invalid input as written) |
| `textCompletion` | Completions while typing (`@name` mentions) |
| `proxy` | Where an event comes from (NIP-48 `proxy` tags) |
| `geohash` | Geohash values and prefix tags; `geohashOfTags(tags)`, where an event is (the longest valid `g`); `metresBetween`, the distance of two points (#766) |
| `registry` | `createRegistry<T>()`: items by id, later registration wins (a stub registered after the full item stays below it), `register` returns its unregister, lazy items with `load`, `onChange`; the base of `@stufftr/plugins` and packages' own sorts |
| `url` | Web addresses in content, which is anyone's: `isWebUrl` (`http(s)://` only, not `javascript:`), `webUrl(value)` for an `href` or `src` from relay data (undefined for anything else), `pictureUrl` (also `data:image/`); `urlKey` (as compared), `shortUrl` (as shown), `siteOf` (the site's name), `urlsInText` (#765) |
| `placeholders` | `${name}` in a text (`alt`, titles, storage paths): `fillPlaceholders`, `placeholderNames`, `barePlaceholders`, `writtenPlaceholders` |
| `stores` | Where data is kept, by path (ADR-0033): a contract's `Stores` and its check (`storesProblems`), `storePath`, `storePlaces` (the user's choice, the app's preset, the default, within `max`), `mayRead`, `mergeAll` (deletions merge too) |
| `jsonSchema` | `JsonSchema`, the type of contracts |
| `values` | `isEmptyValue`: a field's value not given (`undefined`, `null`, `''`, an empty list; `0`, `false` and `{}` are values), the one rule for "required", "hide when empty" and publishing |
| `json` | JSON values: `isObject` (a plain object), `sameValue` (the same value, objects in any key order), JSON Pointers (`escapePointer`, `unescapePointer`, `pointer(...keys)`), `nestedDeeperThan(value, limit)` (iterative, for values from anyone) |
| `storedJson` | Reading JSON an app stored: `readStoredJson(key, as, fallback)` from `localStorage`, `parseStored(text, as, fallback)`; `as` checks the shape and gives the value or undefined (`listOf(isString)`, `recordOf(isBoolean)` keep what fits) (#768) |

```ts
import { decodeNaddr } from '@stufftr/core/nostr/nip19';
import type { Result } from '@stufftr/core/helpers/result';
```
