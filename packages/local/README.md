# @stufftr/local

Events that live on the device beside the relays ([#460](https://github.com/stufftr-org/kit/issues/460)): **event stores** (where events are read from and published to) and the **outbox**: posts that aren't published at once, in one queue ([#268](https://github.com/stufftr-org/kit/issues/268)):

- **Drafts:** a post the user is still working on, unsigned and editable.
- **Timed posts:** signed now, sent at a set time.
- **Upload later:** photos uploaded on wifi or on request, and the post published after.

```bash
npm install @stufftr/local
```

It depends only on `@stufftr/signer` (and nostr-tools, loaded only to check signatures of events it caches).
The main entry has no browser dependencies: it works against a storage interface; `/web` keeps it in the browser and shows the queue.

## Event stores

An `EventStore` is where events are read from and published to.
The relays are the default; the offline cache and [private spaces](#private-spaces) implement the same interface, so views, composers and the outbox work with any of them.

- `query(filters, { onUpdate?, waitForAll? })`: its events matching any filter, newest first, as a `Result`
- `subscribe(filters, onEvent)`: each new matching event, until the returned function is called
- `publish(event, { relays? })`: keeps or sends a signed event; `Result` of `{ store, accepted? }`
- `name` (shown where an event came from) and `capabilities`: `{ deletion, private, offline }`.
  A `private` store's events must never be reposted to a public one.

Stores:

- `relayStore({ relays?, publishRelays? })`: today's behaviour.
  Reads through `fetchEvents`, subscribes over the shared relay connections, publishes to the author's write relays (or the event's `relays`).
- `memoryStore(name?)`: in memory, for tests and servers; `remove(ids)`.
  It follows the rules of every local store: a newer version of a replaceable or addressable event replaces the older one (`versionKey`, `isNewerVersion`), ephemeral events aren't kept.

Using them:

- `readThrough(store, { keep? })`: every read in stufftr (`fetchEvents`: feeds, views, domains) also asks the store, which answers offline when no relay does, and the store keeps what relays return and what the user publishes (`keep(event, from)` chooses; `from` is the relay or `publish`).
  Returns the function that stops it.
  Built on `@stufftr/signer`'s `addReadSource`; `sourcesFoundIn(id)` there says which stores an event came from.
- `publishTo(store)`: the outbox's `publish` job sending to a store instead of the relays: `createOutbox(storage, { publish: publishTo(store) })`.
- `selectEvents(events, filters)`: the events matching the filters, newest first, each `limit` applied (for writing a store).

## Offline cache

`cacheStore(backend, { plan, verify?, now? })`: the event store that keeps events on the device ([#453](https://github.com/stufftr-org/kit/issues/453)).
With `readThrough(store)` every read answers from it too, offline alone, and it keeps **what the user reads anyway**: no extra download.
Of those events it keeps only what its **keep plan** names, and only events whose signature checks (nostr-tools' `verifyEvent`, loaded on first use; `publish` fails with `Invalid signature` otherwise).
Loading events ahead costs a download, so it's the app's choice (`precacheOwnEvents`, `startOfflineCache({ precache })`).

- `KeepPlan`: `{ pubkey?, kinds?, references?, follows?, conversations?, seen? }`.
  - `kinds`: only these kinds, the app's (e.g. a calendar app keeps events and answers, not notes).
    The user's profile, follow list and relay list are kept anyway (`ALWAYS_KEPT_KINDS`).
  - The user's own events (`own`).
  - What the user's own events point to (`referenced`, on unless `references: false`): an event they answered (`a` tags), a post they replied to or quoted (`e`, `q`).
    The cache collects the references from the own events it holds.
  - The authors they follow (`followed`; default from the user's follow list once it's cached).
  - Open conversations (`conversation`: the root ids; the root and every reply).
  - With `seen`, every other event read (`seen`).
  - A function `() => KeepPlan` follows the signed-in user.
- `keepCategory(event, plan, refs?)`, `KEEP_CATEGORIES`, `referencesIn(event)`, `addressOf(event)`, `followsIn(followList)`.
- Each record (`CachedRecord`) notes its `category`, `size`, `storedAt`, `usedAt` (updated on every read) and, for own and referenced events, `seenOn`: the relays known to hold it (seen there on a read, or by relay health; `noteRelay(ids, relay, has)`).
- `CacheBackend`, the interface every backend implements (IndexedDB in `/idb`, a private Evolu store later): `candidates(filter)` (records that may match; the store filters exactly), `get`, `put`, `remove(keys)`, `usage()` (count and bytes per category, without returning records), `leastRecentlyUsed(category)`, `touch(keys, at)`.
  `memoryCacheBackend()` for tests and servers.
- `remove(ids)` removes events.
- `precacheOwnEvents(store, pubkey, { kinds?, relays?, pageSize?, pages?, coverage? })`: loads the user's own events from their NIP-65 relays, newest first (default at most 3 pages of 200).
  Returns `{ loaded, coverage }`: the span (`PrecacheCoverage`, `{ from, to }`) loaded completely.
  Pass it to the next run, which loads from now back to its end, reaching back `PRECACHE_OVERLAP_SECONDS` (2 days) for events signed earlier and sent later (the outbox, another device offline).
  The span is not the newest event cached: one posted today and cached on publish would hide everything before it.
  A run that stops early (too few relays answered, the page limit) doesn't move it, so the next run tries the same stretch again.
  Relays only, not the cache: a read the cache answered can't say "nothing older".

## Relay helpers

Pure functions for reading and writing several relays carefully ([#469](https://github.com/stufftr-org/kit/issues/469)), ported from [nostr-shard-signer](https://github.com/saintego/nostr-shard-signer) (`bunker/src/lib`) so both projects share one copy.

- **Quorum reads:** `queryRelays(filters, relays, { all?, maxMs? })` answers once `QUERY_QUORUM` (3) relays answered and one holds an event, or what answered within `QUERY_WAIT_MS` (4 s); "nothing there" (`[]`) only when at least `MIN_EMPTY_ANSWERS` (2) relays answered empty, else `null` (can't say: don't create what isn't found).
  `all` waits for every relay.
  Its own subpath, `@stufftr/local/quorum`, loads only these (the wiki's slug check and a manifest's "new or replaces" use it).
  Built from `firstAnswers(tasks, quorum, maxMs, found?)`, `readAnswers`, `queryEach` (with your own per-relay answer) and `queryOne(relay, filters)`, which rejects when a relay refuses or fails, so a refusal never counts as "nothing there".
- **Republish rule:** before sending a signed copy again, read every relay and skip anything with a newer version anywhere, so an old copy never rolls back a replaceable event.
  `republishItems(events, appRelays)` (newest per address, with the author's NIP-65 write relays), `checkItems(items, query)` → `'none' | 'newer' | 'unknown'` per item, `tickedByDefault(kind, state)` (only `'none'`, and never profiles, follow lists and relay lists: the user ticks those), `newestPerAddress`, `addressFilter`, `newerState`, `writeRelaysOf(events, { own? })` (public `wss://` relays; `own`: the user's list, their network's relays too).
  Pass verified events (the offline cache keeps only those).
- **Spaced publishing:** `publishSpaced(events, relays, { publishOne?, spacingMs?, retries? })`: relays in parallel, events to one relay spaced out (1.5 s), retried with backoff after a rate limit; `duplicate:` counts as sent and "have newer" as `newer`.
  One result per event and relay, never throws; `publishedEnough(results, id, atLeast = 2)`.

## Storage budget

How much each category of the offline cache may take ([#455](https://github.com/stufftr-org/kit/issues/455)).
Over budget, the least recently read events go first.
Own and referenced events go only once at least `MIN_COPIES` (2) relays are known to hold them (`isEvictable`): this device may have the only copy.
Drafts and the outbox live in their own storage and aren't touched.

- `StorageBudget`: bytes per category.
- `budgetFromQuota(quota, { share?, min?, max? })`: the default.
  A share (10 %) of what the browser lets the site store (`navigator.storage.estimate().quota`), kept between 20 MB and 200 MB (50 MB when the browser doesn't say), split by `BUDGET_SHARES`: own 30 %, followed 25 %, other events read 20 %, referenced 15 %, conversations 10 %.
  The rest of the quota is the app's (outbox photos, its own data).
- `applyBudget(store, budget)`: makes the cache fit; returns `{ count, bytes }` freed.
  `overBudget(usage, budget)`, `evictionPlan(lru, usage, limit)`, `evictableIn(lru)` and `evict(store, records)` for "free space" actions the user confirms.

## Relay health

Which of the user's events their relays dropped, and sending the signed copies again (no key needed) ([#454](https://github.com/stufftr-org/kit/issues/454)).
The relays are compared with each other and with the offline cache: an event one relay (or the cache) has and another lacks is missing there, so it works on a new device too.
It reports and re-sends on request; when it runs is the app's choice (`<str-post-relay-health>`: once a day on wifi, and "Check now").
It never picks or pays for a relay.

- `runRelayHealth(store, pubkey, { relays?, since?, sample?, referenced?, minAgeSeconds? })`:
  1. looks on every relay for the user's events since the last check (`since`; the first time a month back, at most 200 per relay) and keeps the ones the cache lacks;
  2. checks the events new since the last check plus `sample` (20) older ones, a different slice each day (`checkWindow`), so every event gets checked over time without re-reading all;
  3. notes in the cache which relays hold what (`seenOn`, used by the storage budget).

  `referenced: true` also checks the events the user's events point to (an event they answered), so they can be sent again to the user's relays.
  Relays: the user's write relays (their cached NIP-65 list, else `getPublishRelays`: `ownWriteRelays`).
- `HealthReport`: `{ checkedAt, relays: RelayReport[] }`; a `RelayReport` is `{ relay, answered, checked, missing }`.
  `answered: false` means the relay refused or failed: nothing is known, so nothing counts as missing.
  A newer version on the relay isn't missing.
- `healthCheckDue(lastCheckedAt, now, every?)`: once a day by default (`HEALTH_INTERVAL_SECONDS`).
- `checkable(events)`: settled events (10 minutes), newest version per address, no deletion requests, ephemeral or NIP-70 protected events, and none the user's own deletion requests among `events` name (relays honouring them dropped them).
  `checkRelayHealth(events, relays, { answerOf?, batch? })`: reads each relay by ids (100 per read, one read at a time per relay), then by address for those not found.
- `planReupload(report, { relays? })`: the events to send again, back to the relays that dropped them or to `relays` the user chose; not those the user's deletion request on any of the relays names.
  Every relay is read first (the republish rule): anything with a newer version anywhere is left out, and profiles, follow lists and relay lists aren't ticked unless the user ticks them (`ticked`).
  `reupload(plan)` sends the ticked ones, spaced out (`publishSpaced`).

## Sync between the user's devices

Drafts and settings can follow the user to their other devices ([#466](https://github.com/stufftr-org/kit/issues/466)).
The user decides what syncs and what stays on the device; files never sync.
The synced side is any store (`/evolustr`: an Evolu database through evolustr).

- `splitItemStore(local, synced, { device, syncs? })`: one outbox item store over a local and a synced one.
  `syncs(item)` (default `syncsDrafts`: drafts only) picks what goes to the synced store; the rest stays local, and an item moves when that changes (a draft queued for upload moves to the device holding its files, so no other device runs it).
  An item queued to sign later never syncs, whatever `syncs` says (`signsOnThisDevice`): two devices would sign it twice, two different posts.
  A write the synced store refuses (too big, not unlocked) stays local.
  Items note `device` (where their files are) and `updatedOn` (the device that changed them last).
  `mergeItems` lists each item once, the newest.
- `filesElsewhere(item, device)`: its photos are on another device (listed, not uploadable here); `changedElsewhere(item, device)`: another device changed it last.
- Conflicts: the last write wins, per item.
- What goes there is the user's choice, [by path](#where-the-user-keeps-what).
- `SettingsStore` (`get`, `all`, `set`, `remove`, `subscribe`), `memorySettings()`, and `splitSettings(local, synced, syncs)`: settings the app names (`syncs(name)`) go to the synced store, the others stay local.
- `localStorageSettings(prefix = 'stufftr:setting:', storage?)`: a `SettingsStore` in this browser's `localStorage` (or `storage`, a `KeepStorage`), each value as JSON; without storage, or when it refuses a value (full: "This device’s storage for the page is full"), the value lasts for the page and `set` fails with why, so a caller can tell the user (#705); `all()` includes those values and `remove` takes them out too; works without a browser.
  `moveLocalSettings(from, to, move)` moves the settings `move` names from one prefix to another, once.
  A Nostr secret key never syncs: `set` fails for a value holding `nsec1…` or `ncryptsec1…` (`isSafeSetting`; the signer keeps it).
  Settings named like a key, token or password (`looksSecret`) sync encrypted, and aren't in this device's copy of what's synced.

## Where the user keeps what

What is stored has a path and sorts of data, each with a place ([ADR-0033](../../adr/0033-where-data-is-kept.md)): `device` (this one), `private` (all the user's devices), `community` (shared with a group) or `nostr` (everyone).
A package registers its data once; sync, the settings (`<str-store-settings>`) and components ask here where a value goes:

```ts
import { chooseStore, goesToDevices, placesOf, registerStores } from '@stufftr/local';

registerStores({
  id: 'recipes',
  label: 'Recipes',
  stores: {
    path: 'recipes/${book}',
    data: {
      // `default`: where it starts; `max`: how far it may go; `merge`: newest, highest or all
      notes: { label: 'Your notes', default: 'private', max: 'private', merge: 'newest', text: true },
    },
  },
  // Which of it a setting is, by the setting's name (`item`: the same for an outbox item)
  setting: (name) => (name.startsWith('recipe-note:') ? { path: 'recipes', data: 'notes' } : undefined),
});

const notes = { path: 'recipes', data: 'notes' };
placesOf(notes); // { write: ['private'], read: ['private'] }
chooseStore(notes, { write: ['device'], read: ['device'] });
goesToDevices(notes); // false
```

- A key or password (`secret`) says what uses it; `readerLabels` gives its `readers` names for the user (`{ 'ai-fill': 'Fill with AI' }`).
- The user's choice comes first, then the app's preset (`setStorePresets`, or `presets` of `startEvolustrSync`), then the contract's `default`; the most specific path wins, so `chats/nip17` goes before `chats`. Nothing passes `max`; a preset may only lower it.
- Data nobody registered stays on this device.
- Choices (`readStoreChoices`, `saveStoreChoices`, `chooseStore`, `onStoreChoicesChange`) are one list per account and device. Sync shows it to the user's other devices, which keep their own and ask "Use the same here?" (`choices()` and `joinChoices()` of the sync). So "this device only" on the phone changes nothing on the desktop.
- `presetChoices(preset, registeredStores())` makes the choices for everything at once (`STORE_PRESETS`): `nothing`, `exceptTexts` (all but data marked `text`), `everything`. Sharing with a group is always a choice of its own.
- What a package keeps outside settings and the outbox it says with functions: `applies` (is there such data at this path), `sharing` (may it be shared there), `shared` (a group's admin turned sharing on, so it is unless the user chooses otherwise), `removeSynced` (takes the synced copy away).
- For your own UI: `storeGroups(path?)` lists what the user can choose, `chooseOwnPlace(ref, 'device' | 'private')`, `chooseSharing(ref, 'write' | 'read', on)` and `followAbove(ref)` change it.
- `secret` marks keys and passwords; `readers` names the components and functions that may read a value (`components`: every one; `manifest`: a manifest too), else only its own component does.
- `merge: 'all'` merges deletions too: a deleted item leaves a mark, so another device's copy doesn't bring it back (`mergeAll` of `@stufftr/core/helpers/stores`).
- Registered here: `drafts` (`DRAFT_STORES`) and `pages/${page}/${value}`, what [pages keep](#keeping-values). Others: `presets` (`@stufftr/posts`), `services/ai/${service}` (`@stufftr/ai`), `services/map/${service}` (`@stufftr/map`), `chats/${protocol}/${chat}` (`@stufftr/chat`).

## Keeping values

Where a value is kept (a reader's theme, a dashboard's state, #713) is proposed by the manifest (`persist`, see [Manifest reference](https://stufftr.org/kit/docs/reference/manifest)) or chosen by the app, by a target's name; a component that keeps something only names it.
The user has the final say: nothing leaves their own devices before they agreed, and what goes to their devices they choose like the rest of their data (`pages`, [above](#where-the-user-keeps-what)).
Framework-free, in the main entry (#691: moved from `@stufftr/ui`, whose elements take plain data and are wired by [`/web/keep`](#webkeep)).
Proposed in [ADR-0025](../../adr/0025-keeping-values.md).

```ts
import { readKept, registerKeeper, writeKept } from '@stufftr/local';

await writeKept('device', 'theme', { scheme: 'dark' }); // { success: true, data: undefined }
const kept = await readKept('device', 'theme'); // { success: true, data: { scheme: 'dark' } }

// An app's own place: anything with read and write by key
registerKeeper('my-server', {
  read: async (key) => ({ success: true, data: await myApi.get(key) }),
  write: async (key, value) => ({ success: true, data: await myApi.put(key, value) }),
});
```

- A keeper is `{ read(key), write(key, value) }`, async, with results (`Result` of `@stufftr/core/helpers/result`: `{ success, data }` or `{ success: false, error }`); values are JSON.
  Optional: `remove(key)` (`removeKept(target, key)` takes a value out; `settingsKeeper`, so `device`, has it), `watch(key, onChange)` (tells when the value changes there, also by someone else, e.g. a group's member: the community keeper does, from its space's events; or on the user's other device, and when sync becomes ready: `private` does; returns the stop), `writeAll(values)` (several keys in one write, e.g. one signed event; `writeKeptAll(target, values)` uses it, else one `write` each), `explicit` (written only on the user's explicit action, e.g. "Use for all apps": each write may sign, encrypt and prompt), `shared` (its keys are the settings all the user's apps share: evolustr's `theme`, `language`, `fontScale`, `density`, …, and new keys as `x-<vendor>-<name>`), `reach` (who can read it, `KeepReach`), `group` (a community's name, for the question: "Members of <group> will see this").
  `readKept` and `writeKept` fail as a result when no keeper has the target, or when it throws.
- `device`: built in, this device's `localStorage`, each value as JSON under `stufftr:kept:<key>` (`LOCAL_KEEP_PREFIX`): a `settingsKeeper` over `localStorageSettings`, the one store for settings and values on this device (`localKeeper(storage?, prefix?)` makes another); without storage they last for the page.
- `private` and `nostr`: `startEvolustrSync()` registers `private`, `registerNostrKeeper()` of [`/browser`](#browser) `nostr`.
- `community:<id>` (`communityTarget(id)`; `COMMUNITY_KEEPER` is `community`): the group space a page runs in, one target per space, which `/browser` registers for each group space the page opens with its keys (`ensureCommunityKeepers()`), with the group's name as `group`.
  `@stufftr/render` turns a page's `community` into the one its host names (`/host/space`).
  `nostr` is the settings all the user's apps share (evolustr's settings event): any app they let decrypt reads it, so it is for harmless preferences only, never for anything private; it is `explicit` and `shared`.
  It is never written with a page's values (Q30 on #713): `writeKeptValue` keeps those on this device, and only `shareKept` (a component's own button) writes there, with keys a component registered (see below).
- Shared settings (`sharedSettings`, Q31 on #713): any app the user lets decrypt reads them, so only keys a component registered are written there, each with a short description of what it holds: `registerSharedSetting(key, description)` (returns the function that takes it out), `isSharedSetting(key)`, `sharedSettingOf(key)`, `sharedSettings()`.
  Today the theme editor's `theme` and `x-stufftr-theme` (`registerThemeSettings(messages?)`, called when `/web/keep` loads; an app sharing a theme with its own UI calls it once; descriptions in `DEFAULT_THEME_KEEP_MESSAGES`).
  `shareKept` refuses any other key, and `/browser`'s Nostr keeper does too (it checks `isSharedSetting`).
- A target with no keeper here falls back (`availableKeepTarget(target)`, the table `KEEP_FALLBACKS`): `community` (the page runs where there's no community) and `community:<id>` (that space isn't open here) to `private` when it has a keeper (`startEvolustrSync()`'s, on this device until sync is active), then to this device; any other target to this device.
  `writeKeptValue` (`{ label?, explicit?, quiet? }`; `quiet`, a page going away, asks nothing: a value not placed yet stays on this device), `readKeptValue`, `watchKeptValue(target, key, onChange)` (the read place's `watch`; a place that can't tell never calls it, nor does a value the user keeps only on this device, followed as they change that), `keepPlace` and `knownKeepPlace` resolve it first, so the user is asked about where the value really goes.
- `registerKeeper(target, keeper)` replaces the target's keeper and returns the function that takes it out; `keeperOf`, `keeperTargets`, `onKeepersChange(listener)`.

### The user's say (`keepConsent`)

Components keep values through the user's choices, not with `writeKept` directly:

```ts
import { readKeptValue, writeKeptValue } from '@stufftr/local';

// Asked the first time (through the registered prompt); resolves to where it went
await writeKeptValue('my-server', 'genres#/genre', 'jazz', { label: 'Genres: genre' }); // { success: true, data: 'my-server' } or 'device'
await readKeptValue('my-server', 'genres#/genre');
```

- `keepState(state, { persist, page, keeping, label?, delayMs?, onUnsaved? })` keeps the values at `persist`'s pointers of any state (`KeptState`: a drawn manifest's runtime, a component's own): read back at the start and written half a second (`PERSIST_DELAY_MS`) after it last changed, and when the page goes, which the stop it returns does.
  `keeping` is `{ read(target, key), write(target, key, value, label), agree?, watch? }` (`PersistKeeping`): `choiceKeeping(label, beforeAsking?)`, the keepers through the user's choices, or an app's own; `agree(values, all)`, when given, comes before writing changed values, with every value of the page (`KeptEntry`: target, key, label), so the user is asked once per page; a value the user changed before the kept one came isn't replaced, and what was read back isn't written again.
  Each value is written as it stands when its write runs (after the user's answer), one write at a time per value, so the newest is written last; when the page goes, `write` gets `{ quiet: true }` and nothing is asked (a value the user hasn't placed yet stays on this device).
  A write that resolves to `{ success: false, error }` or rejects wasn't kept: `onUnsaved(entry, error)` is told once, until a write of that value works again (`onUnsaved(entry)`), since the value is gone when the page closes (#705).
  Community values follow their place (ADR-0025): when `/host/space` changes, each value whose place changed is read again from the new group (a group that keeps none shows the page's own value), nothing is written for it, and a change still waiting goes to the group it was made in; values kept elsewhere stay. `watch(target, key, onChange)`, when given, tells of another member's change: it is read and shown, unless the reader's own change is still waiting, asked about (`agree`) or being written (then it is read once that settles), and isn't written back; the stop ends every watch.
  Each value is kept under `<manifest>#<pointer>` (`persistKey`): the manifest's address (`30078:<pubkey>:<d>`) when it has one, else its id.
  A private value (`isPrivate`) is kept under a key of its own (`privatePersistKey`), read only while its path is private, never for a group.
  It never goes to `nostr` (the settings all the user's apps share, Q30 on #713): `keepState` skips such an entry too.
  `community` is kept in the group space the state names (`/host/space`): `pageKeepTarget(target, space)` makes it `community:<id>`, read when the page starts and at each write.
  A target nothing keeps in is `keeping`'s to resolve (`availableKeepTarget`: `community` without a space, or one not open here, falls back to the private space or this device).
- `keepPlaces(values, { label?, alongside?, ask? })`: where each value (`{ target, key, label?, settings? }`, `KeepRequest`) goes, by key; the first time, **one question per page**: the values that need it, together with `alongside`'s (the page's other values, e.g. all its `persist` entries) not asked yet, so a page asks once and a value or place added later asks only about that one (#713).
  `device` and `private` never ask, nor a target written only on the user's action (`explicit`) or holding the shared settings, unless `ask` (their own press).
  `keepPlace(target, key, options?)` is it for one value.
- `writeKeptValue(target, key, value, { label?, explicit? })`: `device` and `private` (the user's own devices, unless they chose this one) at once; another target the first time asks the user (`keepPlace`, unless the page asked already) where it goes and who can read it (`KeepReach`: `devices`, only them on their devices; `community`, the members of the keeper's `group`, named in the question; `apps`, any app they let decrypt; `app`, the app's own handler), and they may keep it on this device instead.
  Their answer is a choice at `pages/<page>/<value>` and holds for that key and target; a question closed without an answer (`<str-keep-prompt>` closed with Close or Escape) keeps the value on this device for the page and is asked again later.
  An `explicit` target is written only with `explicit: true`; otherwise the value stays on this device.
  A `shared` target (the settings all the user's apps share) is never written here, not even with `explicit`.
  Without a keeper for the target, or without a prompt (`setKeepPrompt`), the value stays on this device: nothing leaves it unannounced.
- `readKeptValue(target, key)`: from where the user keeps it, never asking: an explicit target's copy on this device first, then the target; another target first, then this device (kept here before they agreed).
- `shareKept(target, key, values, { label? })`: "Use for all apps", the user's action that writes `values` in one go to an explicit target after they agreed; to a `shared` one only registered keys (`isSharedSetting`), else it fails as a result before the user is asked, with nothing written; the question then carries the keys' descriptions (`settings`).
- `keepChoices()`, `keepChoiceOf(key)`, `onKeepChoicesChange(listener)`: the user's choices (`{ key, target, keep: 'target' | 'device', label?, group?, at }`, `keep` from the one list of choices; when the storage refuses them, full or missing, they count for the page, so nothing is asked twice); `setKeepChoice(key, keep)` changes one and moves the value with it (an explicit target gets it on the next "Use for all apps"); `clearKeepChoices()`.
- `setKeepPrompt(prompt)` registers the UI that asks (`/web/keep`'s `ensureKeepPrompt()` does, with a `<str-keep-prompt>`); `askKeep(question)`, `hasKeepPrompt()`.
  A question is `{ kind: 'consent', label?, values }` (`label`: the page's name; each value `{ key, target, reach, group?, label?, settings? }`, `KeepValueQuestion`, `settings`: the shared settings "Use for all apps" writes, `{ key, description }[]`), answered per value by key (`{ [key]: 'target' | 'device' }`; a value left out stays on this device; `answerFor(reply, key)`); undefined: no answer.
- Themes on Nostr (`@stufftr/local/themes`; [the format](../ui/README.md#themes-on-nostr)): `publishTheme(theme, { d, title, relays? })` publishes one for others and resolves to its `naddr`; `fetchTheme(src, relays?)` reads one (`{ label, theme }`). `/web/keep` reads the theme editor's presets with it.
- A theme (`themeKeep`), as JSON (`KeptTheme`: `@stufftr/ui`'s `StrTheme`, parsed by the caller): `readKeptTheme(target, key)` and `shareKeptTheme(target, key, theme)`; in shared settings it is two keys, the standard `theme` (`light`, `dark`, `system`; `auto` is `system`) and the full theme as `x-stufftr-theme` (`themeSettings(theme)`, `themeFromSettings(full, scheme)`), read from the full one first. Once "Use for all apps" succeeds, this device's own copy goes (`removeKept`), so changes from other devices arrive; a change made here afterwards is this device's own again until it is shared.

## Keepers

Where components keep a value (`@stufftr/ui`'s `<str-theme-editor keep="…">`, a dashboard's `persist` but never in `nostr`, [#713](https://github.com/stufftr-org/kit/issues/713)) is a target name with a keeper (`Keeper`, [above](#keeping-values)).
This package makes the ones it can reach; `/browser` registers them (`registerKeeper`).
The keeper of a group space (`community`) is in [`/private`](#private-spaces).
Components write through the user's choices (`writeKeptValue`).

- `settingsKeeper(store, prefix = '')`: each key the setting `prefix + key` of a `SettingsStore`, the value as JSON (`reach: 'devices'`).
  Over `startEvolustrSync()`'s `settings` (prefix `kept:`, `KEPT_SETTING_PREFIX`) it is the user's private space (`private`): on this device while sync isn't active, synced between their devices while it is, unless they chose this device for `pages`.
- `nostrKeeper({ signer, fetch, publish, allowed?, now? })`: the settings all the user's apps share, in evolustr's settings event (its SPEC §9): one kind 30078 event per user, `["d", "evolustr:settings:v1"]` (`SETTINGS_D_TAG`), its content the document `{ v: 1, values: { <key>: { value, at } } }` encrypted to themselves with NIP-44.
  A key is a setting: evolustr's standard ones as they are (`theme`: `light`, `dark` or `system`; `language`, `locale`, `timeZone`, `reducedMotion`, `fontScale` 0.75–2, `density`: `compact` or `comfortable`; a value they don't take fails), any other in our namespace, `x-stufftr-<key>` (`settingsKey`; `x-` keys as they are).
  Reading decrypts the newest event (once per event) and takes the key's value.
  Writing (`write`, or `writeAll(values)` for several keys in one event) reads the event from every relay, decrypts it, sets the keys at the time now (after the event's own), keeps every other app's keys, and publishes it signed and encrypted again; an event it can't decrypt or read is never overwritten (a failed `Result`).
  It is `explicit`: written only on the user's action ("Use for all apps"), since each write signs and encrypts and may prompt; and `shared` (`reach: 'apps'`).
  Only keys `allowed(key)` passes are written (the key as given, before `settingsKey`): any other fails as a result and nothing is published, and so does every write without `allowed` (Q31 on #713).
  The allowlist is `@stufftr/ui`'s (`isSharedSetting`: keys components registered with a description, today the theme editor's `theme` and `x-stufftr-theme`); this main entry doesn't import `ui`, so `/browser`'s `registerNostrKeeper` passes it.
  **Any app the user lets decrypt reads it**: harmless preferences only, never anything private.
  `signer` is any account's (`getPublicKey`, `signEvent`, `nip44`: `AccountSigner` of `@stufftr/signer`), `fetch(filter, pubkey)` reads their relays (all of them: a write builds on it), `publish(event)` sends to them and rejects when none took it.
  Signed out, a signer without NIP-44, or no relay taking it: a failed `Result`.
  `settingsEventFilter`, `newestSettingsEvent`, `settingsEvent` are its parts; `parseSettingsDoc`, `mergeSettingsDocs` (per key the newer `at`), `setSettings`, `settingValue`, `isStandardSetting`, `isValidSetting`, `emptySettingsDoc`, `APP_DATA_KIND`, `SETTINGS_NAMESPACE` the document's, written to match `@evolustr/core`'s without depending on it.

## `/evolustr`

Needs `@evolustr/client`, `@evolustr/core`, `@evolu/common` and `@evolu/web` (optional peer dependencies, installed by apps that sync).
They load only while sync is on.

- `startEvolustrSync({ presets?, autoStart?, appSchema?, appId?, gateways?, relayUrls?, passkeyName?, outbox?, keepSettings?, signer?, relays?, cache?, evolu? })`: call it at app start, before the outbox is first used.
  - `autoStart` (default true): sync from the start (once signed in, the signer is asked to open the synced data, or the first time anywhere to create it); `false`: off until the user turns it on (`turnOn()`, `<str-post-sync>`).
    Another device opens the synced data by itself too, with what the signer decrypts; it waits for the user (`needsUserAction`) where the signer refuses, or where only a passkey or the recovery phrase opens it, and when the key on the relays changed (`vaultChanged`).
    In test mode (`setDryRun(true)`) it doesn't start by itself, as the first start publishes the key of the synced data; it does once test mode ends.
    The user's choice, on or off, is remembered on the device and wins over `autoStart`; once unlocked, later starts don't prompt (the database secret is cached there).
    Sync follows who is signed in (`watchSignIn`): the key the app reports (`setKnownPublicKey` of `@stufftr/signer`), else the nostr-shard-signer widget's own state (`NostrBridge`: its `window.nostr` exists before anyone signs in, so it alone doesn't count), else any `window.nostr` (an extension); nostr-login's `nlAuth` is heard too.
    It starts once someone is signed in, pauses when they sign out (`signedOut`: the session closes and its key leaves this device's cache, the synced data stays here encrypted, and settings and drafts are this device's until someone signs in), and connects again for another user; a late answer to an earlier connect is dropped.
    The user's NIP-07 signer isn't asked for the public key when the app knows it (`withKnownPublicKey`): the first device ever then asks it twice (create and publish the synced data's key), another device once (open it).
    A capable signer (`window.nostr.evolustr`) that doesn't say what it can within 10 s is used as a standard one (`withCapabilitiesTimeout`).
  - `presets`: the app's defaults and limits [by path](#where-the-user-keeps-what), e.g. `{ chats: { draft: { default: 'device' } } }`.
    When a choice changes, what it covers moves to the synced database or back to this device (`settled()` resolves then).
    What synced before stays on the user's other devices until they have it removed there: `removeSynced({ path, data })`.
    A secret one account keeps on this device stays here for the next account too, unless that one chooses otherwise.
  - `appSchema`: the app's own Evolu tables, so an app that keeps its data in evolustr has one database with the sync tables (`localSyncSchema`: `strOutboxItem`, `strSetting`).
  - `keepSettings` (default true): registers `settings` as the `private` [keeper](#keepers), each value the setting `kept:<key>`; while sync isn't active, they stay on this device.
    `false`: no keeper is registered (the app may register its own, `registerSettingsKeeper`).
  - The signer is the user's NIP-07 one by default; `signer`, `relays`, `cache` and `evolu` (Evolu's config, e.g. `transports`) are for other signers (NIP-46) and tests.

  Returns `{ state(), subscribe(listener), details(), onDetails(listener), setRelays(relays), turnOn(), settled(), choices(), joinChoices(joins), removeSynced(ref), unlock(recoveryPhrase?), resolveVaultChange(choice, recoveryPhrase?), turnOff(deleteLocalData?), forget(pubkey), items, settings, client(), evolu() }`.
  `state()` is `off`, `signedOut` (on, waiting for a sign-in), `connecting` (`step`: what it waits on, a request to the signer (`publicKey`, `signerInfo`, `signerKey`, `signature`, `encryption`, `passkey`: each may wait for the user to approve it there) or evolustr's step (`lookingUpVault`, `creatingVault`, `publishingVault`, `openingDatabase`), type `ConnectStep`, shown by `<str-post-sync>`; `slow`: still connecting after 20 s, the signer may be waiting for the user; `otherTab`: waiting while sync runs in another tab of the app that doesn't share its worker (a browser without `SharedWorker`, or another build); it takes over when that closes), `ready` (with evolustr's `status`), `needsUserAction` (`signerUnlock`, `passkey`, `recoveryPhrase`, `setupStrong`), `vaultChanged` (its `reason`, the user's `options`, `advice`, and `relays`: how many relays answered the lookup, of how many; type `VaultChange`. evolustr reports "not found" and "not every relay answered" alike as `missing`: sync tells them apart from the relays' answers (#677). `unreachable`: a relay didn't answer and none that did had the vault, so it may be safe there: no choices, try again (`turnOn()`); never start over or republish then. `missing`: every relay answered without it; the recovery phrase isn't offered (it opens a vault the relays have: once the vault is found, evolustr asks for it if needed), and with no copy on this device `advice` is `useAnotherDevice`) or `error` (its `message`; also when the database can't start here, e.g. its SQLite file didn't load, instead of waiting at Unlock, and when sync couldn't start at all, e.g. its code didn't load, instead of waiting at Connecting; Retry turns it on again).
  `unlock` and `resolveVaultChange` show `connecting` (with its steps, and `slow`) while the signer or passkey answers, and `error` when they fail or throw.
  `details()` is, once ready, what sync uses: `code` (the same on every device that shares the storage; a hash of the database's public id, it opens nothing), Evolu's `relays` (each `url`, `status`, with `Error` its `error`, `upToDateSince`, and `hasAll`: it has everything, of earlier epochs too), `bytes` (the size a relay counts) and `keyRelays`, the Nostr relays with the encrypted key; `onDetails` tells when a relay's status changes. `<str-post-sync>` shows them under "Details".
  `setRelays(relays)` is the user's choice of Evolu relays for this storage, on all their devices: see [their own relay](#the-users-own-evolu-relay).
  `items` is the outbox's item store (set as the browser outbox's, unless `outbox: false`); `settings` the app's settings, synced and local.
  `settings` is also the `private` [keeper](#keepers) (registered when sync starts, unless `keepSettings: false`), so components keep values there.
  What was kept here while sync was off moves over when it's ready: the signed-in account's items only (the database is that account's; another account's on a shared device stay here), and the synced settings that waited here, which then leave the device, so the next account to sign in doesn't get them too; turning it off, at any moment, keeps the synced items and settings on the device, local only.
  This device also keeps a copy of what's synced (the settings without those named like a secret), so it shows, and can be changed and removed, while sync connects; the changes move over when it's ready, unless another device changed the same later.
  Each account has its own copy. Signing out deletes the drafts in it; `forget(pubkey)` deletes all of it.
  A changed draft or setting is on this device at once and is sent when nothing changed for `settleMs` (default 5000), or when the page goes to the background; one that didn't change isn't sent.
  Evolu's relay counts every change it ever got and takes nothing back, so what syncs lives in epochs, storages derived from the user's key by a number. When the relay refuses more, the next one starts with what the relay didn't take, and the user's other devices follow by themselves, also one that was offline. All epochs are read together, nothing is dropped, and the code in `details()` stays the same.
  A synced item is written on this device first and leaves it once the database has it. When the browser ends Evolu's worker (Android does in the background), sync opens again by itself.
- `evoluItemStore(evolu, owner?)`, `evoluSettingsStore(evolu)`: the stores over any Evolu database whose schema includes `localSyncSchema`; with `owner` (the database's account) the item store refuses another account's items.
  Settings follow the shard signer's model: a row per setting, its name and JSON value.

### The user's own Evolu relay

The app's relays (`evolu: { transports }`) are the default, and without them it is Evolu's public test relay, which may delete data.
A user can choose others for their storage under "Details" in `<str-post-sync>`, or by `setRelays(relays)` (`wss://…`; `ws:` only on the same device):

1. They add a relay. It gets the whole history from the device, and the other devices use it too.
2. Once it has everything (`hasAll`), the old one can be removed.

The choice is kept in two places, and the newer one counts:

- Beside the storage's key: a kind 30078 event on the same Nostr relays, `d` `stufftr:storage-relays:<code>`, encrypted to the user.
  A new device finds the storage by it, and every device when the old relay is gone.
- In the storage itself, a synced setting: for a device that only reaches the old relay, and for other open tabs.

`setRelays` changes nothing when no Nostr relay takes the event or the signer refuses.
An app that keeps the database on the device (`transports: []`) offers no choice.

Evolu's relay is a small server, `@evolu/relay` on npm: [how to host one](https://www.evolu.dev/docs/relay#hosting-evolu-relay).
It has to take storages by any id: each epoch has its own.

### `/build`: SQLite's wasm with a fallback

`sqliteWasmFallback({ fallback? })` (`@stufftr/local/build`, a build plugin): the database worker loads SQLite's wasm from the site as usual, and where that fails (an nsite whose Blossom servers refuse `.wasm` files: the gateway answers 502, #504) the main CDN's copy (`DEFAULT_SQLITE_WASM_FALLBACK`), used only if its SHA-256 is the one this build ships.
Vite: `worker: { format: 'es', plugins: () => [sqliteWasmFallback()] }` (the worker is built on its own); esbuild: `withSqliteWasmFallback(code, path)` in an `onLoad` (the CDN's split build).
For Next: `turbopack: { rules: { 'Sqlite.js': { loaders: [require.resolve('@stufftr/local/build/loader')] } } }`.

## `/idb`

- `startOfflineCache({ name?, plan?, precache?, budget? })`: turns the offline cache on in the browser: an IndexedDB cache (`stufftr-cache`) that every read goes through, keeping what `plan` names of what the user reads (the signed-in user is `knownPublicKey`).
  - `precache`: load the user's own events ahead when they sign in, off by default; `{ kinds?, when? }`, `when` `'wifi'` (default: not on mobile data or with data saving on), `'always'` or the app's own check (e.g. a user setting).
    The plan's `kinds` apply unless `kinds` is given.
  - `budget`: default the user's saved budget (`savedBudget(name?)`), else `budgetFromQuota`; applied at start and after loading; `false` for none.

  Returns `{ store, budget(), setBudget(budget), precache(), forgetCoverage(), stop() }`: `setBudget` saves the user's budget in this browser and applies it; `precache()` loads now, on any connection (the user asked), from where the last complete load ended (the coverage is kept per user and kinds in localStorage); `forgetCoverage()` makes the next load fetch it all again (after the user removed their own events); `stop()` stops reading through the cache, the data stays.
- `indexedDbCache(name?)`: the `CacheBackend` in IndexedDB (indexes on id, author, kind, and category with last use).

## Private spaces

Posts only a group can read, beside the public ones ([#460](https://github.com/stufftr-org/kit/issues/460)).
`@stufftr/local/private` has no UI.
`groupSpace` of [`@stufftr/chat`](../chat/README.md#private-posts-of-a-group) opens a Marmot group's space in one call.

- `addSpace({ id, name, store, readonly?, keys? })` makes a store a place to publish to and read from; `spaces()`, `onSpacesChange`, `spaceOf(eventId)`.
  With its `keys` (`groupSpace` of `@stufftr/chat` passes them), pages that run in it keep their `community` values there (below).
- `publishToSpace(space, publish)` runs any publish.
  Everything it signs, plugins' events included, gets the `-` tag (NIP-70) and goes to the space, nothing to relays.
  Not in test mode.
- A space keeps events, not files: a photo goes to the user's file server, which anyone with its address can ask for it ([#790](https://github.com/stufftr-org/kit/issues/790)).
  With "Encrypt, for a private space" on (`prefersEncryptedFiles()`, `rememberEncryptedFiles(on)` of `@stufftr/local/browser`), files wait until the post is published and are uploaded encrypted (`uploadWaitingNow(files, { encrypt: true })`); the key is in the post only.
  A private post whose files wait for Wi-Fi waits in the outbox: unsigned, until its space is open here (and test mode off), then its files upload encrypted and it goes to the space.
  `openSpaceIds()`: the spaces a post can be sent to now; `spaceSender(id)`: what sends signed events there (the outbox's `space` job, there by default in the browser's).
  A post for a private space can't be published at a set time yet.
  `<str-post>` warns when a private post links files that aren't encrypted.
  Whoever has the post has the key, also after leaving the group, and removing the post doesn't remove the file from its server.
- `publishBeside(event, publish)` publishes a reaction or comment where the event is.
  If that space isn't open, it refuses.
- `makePublic(event, relays?)`: the author signs it again without the `-` tag and publishes it.
- A space's store keeps deletion requests (NIP-09) as events: `groupStore` itself leaves out what its own author asked to delete there, for every reader (its `query` and `subscribe`, every generation's events; a reader that lists posts subscribes to kind 5 too, to hear of a deletion), by id, or by address up to the request (`withoutDeleted(events, deletions)`, `deletionFilters(events)` and `eventAddress(event)` of `@stufftr/local`; `deletePost` of `@stufftr/posts` publishes them).
- `groupStore({ name, keys, open, readonly? })`: the event store of a group.
  `keys` is a `SpaceKeyProvider`, `open` keeps the rows (`memoryRows`, or `evoluRows` below).
  When the key changes, what older generations hold moves to the current one, except what someone removed wrote with the old key after the change ([#719](https://github.com/stufftr-org/kit/issues/719); `countsInGeneration`, `replacedAt`): an older generation's event counts only if its author is a current member (the provider's `members()`, which chat's `groupKeys` gives), and a kept value, or any event when the members aren't known, only if dated before that generation was replaced.
  Events that don't count aren't read either.
  Only the app of the member who made the new key (the provider's `isMine(secret)`) copies at once, because a relay counts each member's copy ([#1091](https://github.com/stufftr-org/kit/issues/1091)).
  The others look again after 30 to 60 seconds, once a relay has answered, and copy what is missing when nothing more came; without `isMine` every app copies at once.
  `size()` and `remove()` are for storage managers.
  Rows may have `synced()`: whether a relay has everything.
  `readonly` is a setting of this device: whoever has the keys could write.
- `wrapEvent(event, keys)`, `await unwrapEvent(wrapper, keys)`: the format of the rows ([conventions](https://stufftr.org/kit/docs/reference/nostr-conventions#private-spaces)); `unwrapEvent` refuses a wrapper whose `d` isn't the event's own, so a row holds only its own event.
- Limits: every member holds the space's keys, so a member (or an app they run) can store junk the others ignore, and can empty another member's row or put back an older version of it they saw: what others wrote can be removed or rolled back, not replaced by another event ([#778](https://github.com/stufftr-org/kit/issues/778)).
- `communityKeeper({ store, sign, group?, now? })`: a [keeper](#keepers) in a group space, for a page's `community` values ([#713](https://github.com/stufftr-org/kit/issues/713), [ADR-0025](../../adr/0025-keeping-values.md)).
  Each key (`<page>#<pointer>`) is one row of the space: a kind 30078 event (`KEPT_VALUE_KIND`) with the `-` tag, `["d", "stufftr:kept:<key>"]` (`keptValueTag`) and the type label `["l", "kept", "stufftr.type"]` (`keptValueLabels`), the value as JSON, wrapped like everything in the space.
  Reading takes the newest; a write is dated after it, also within one second, so the newest write wins, whoever wrote it, as Evolu merges rows.
  Shared state isn't a collaborative editor: when two members change a value at once, one change is lost.
  `sign` is `spaceKeySigner(keys)`: a key derived from the space's current generation (`generationKey(secret, purpose)`), the same for every member, so there is one row per page and pointer and the user's signer isn't asked; without a key yet, a write fails as a result.
  Someone removed from the group doesn't get the next generation's key, so they stop seeing new values; the values they already had stay with them.
  `reach: 'community'`, `group` the space's name.

### `/evolu`

Syncs spaces between the members through [Evolu](https://www.evolu.dev) relays, which see only encrypted changes.
Needs `@evolu/common` and `@evolu/web`.

- `evoluRows(evolu, relays, states?)`: the `open` of `groupStore`.
  Each generation lives in epochs, as [the user's own data](#evolustr) does: when a relay takes no more, the members go on in the next one, which each derives from the generation's secret, and what the relay didn't take goes along ([#1027](https://github.com/stufftr-org/kit/issues/1027)).
  `states`, the `syncState` of the database's deps, says when that is; without it this device only follows the others.
  An app from before the epochs doesn't see what is written after the first.
- `spaceRows(relays)`: the same with the page's own database, opened on first use, and again when the browser ended its worker.
- The rows' `details()` is what the members share: `StorageDetails` with the `code` (the same for each member, in every epoch; another one after the keys changed), `bytes`, and the relays with their status; `onDetails(listener)` tells when that changes.
  `refusedBy(details)` of the main entry says whether no relay takes the data, `full` or `refused`.
  `@stufftr/local/web/storage-details` shows them: `storageDetailsView(details, messages)` with `storageDetailsStyles`, as `<str-post-sync>` and the chat's `<str-chat-storage>` do.
- `openSpaceDatabase()`: a database for it.
  Ask for it each time: it is another one after the browser ended its worker.
  An app with its own Evolu database merges `spaceSchema` into its schema instead.

### `/web/spaces`

- `<str-post-destination>`: "Publish to", everyone or a space.
  In every composer that publishes itself, once the page has a space.
  Fires `destination-change`.
- `<str-post-private .event>`: marks a private post with its space; its author can make it public.
  In every post's header.
- Text: `SpacesMessages`, `DEFAULT_SPACES_MESSAGES`.

## Items

An `OutboxItem` holds signed events (`events`, the post first, then the events it links, e.g. the pages it created), the files to upload first (`uploads`), or, for a draft, unsigned form data (`draft`).
Its `state`:

`draft` → `waiting` → `uploading` → `publishing` → `published` (it leaves the outbox), or `failed` with the reason in `error` (`attempts` counts them).
An item still `uploading` or `publishing` after `INTERRUPTED_AFTER_SECONDS` (10 minutes) without progress (each uploaded file counts) was interrupted (the page closed or was suspended while it ran, or the signer never answered): `isInterrupted(item)`; it runs again from where it stopped, files already uploaded stay uploaded.
Also in the same page: a run hanging that long is taken over by the next one (its upload aborts), and stops without saving or sending if it ever goes on.

- `signedItem({ pubkey, events, uploads?, title?, sendAt?, wifiOnly? })`, `draftItem({ pubkey, draft, title? })`
- `nextStep(item, { now?, wifi?, force?, device?, spaces?, signer? })`: `'upload'`, `'publish'`, `'wait'` (a timed post's time hasn't come, its files wait for wifi, or its private space isn't among the open ones, `spaces`, or `signer` is false and something still has to be signed) or `'none'` (a draft, running, failed, or its files on another device than `device`: `filesElsewhere(item, device)`).
  `force` is the user asking: upload now, retry, send now.
- `withState(item, state, { error? })`, `isLate(item)` (a timed post past its time), `waitingFor(item)` (seconds), `titleOf(event)`

Items belong to a pubkey: list and run them per signed-in user, so another signer in the same browser doesn't see or send them.

## Capturing a publish

`captureEvents(publish)` runs the app's usual publish (e.g. the composer's, with its publish hooks), but every event it would send is collected instead (signer's `setPublishCapture`).
So pages the venue hub creates and plugins' events are signed now too, and nothing needs the signer later:

```ts
import { captureEvents, createOutbox, memoryStorage, signedItem } from '@stufftr/local';

const outbox = createOutbox(memoryStorage());
const { events } = await captureEvents(() => publishMyPost());
await outbox.add(signedItem({ pubkey, events }));
// later
await outbox.runAll(pubkey);
```

## The outbox

`createOutbox(storage, jobs?, { lock? })` returns:

- `list(pubkey?)`, `add(item, files?)` (files by `fileKey`), `update(item)`, `remove(id)` (with its files; a run of it stops, as `cancel`)
- `run(id, conditions?)`: uploads the item's files (`jobs.upload(upload, file, { signal })`, with the authorization signed at capture), then sends its events (`jobs.publish`, default the signer's `publishSignedEvents`; in test mode only logged).
  An item for a private space (`draft.space`; `itemSpace(item)`, `isSpaceOpen(item, spaces)`) goes there instead, through `jobs.space(id)` (`spaceSender`), its files uploaded with `encrypt`; never to relays.
  A published item is removed.
  A failed one keeps the reason and only the events not sent yet, for a retry (`force: true`).
- `cancel(id)`: stops an item uploading or publishing (a hanging upload or signer): the upload's `signal` aborts, and the item fails with `CANCELLED` as its error, to retry (files uploaded so far stay) or remove
- `runAll(pubkey, conditions?)`: every item with a step to take now
- `subscribe(listener)`: `{ type: 'added' | 'updated' | 'removed', item }` on every change

`lock` (an `OutboxLock`) keeps outboxes over the same storage, e.g. a browser's tabs, from running one item at once: `lock(id, { takeOver, onLost }, run)` runs `run` holding the item's lock, or nothing when another holds it.
`takeOver` (the item is interrupted) takes the lock from its holder, whose `onLost` stops its run.
The browser outbox uses `webLock()` of `/browser`.

## Storage

Items and files are kept apart: items are small records that could sync between devices, files are photos that stay on the device.

- `OutboxItemStore`: `items(pubkey?)`, `putItem`, `removeItem`
- `OutboxFileStore`: `putFile(key, blob)`, `file(key)`, `removeFile`
- `OutboxStorage` is both; `combineStorage(items, files)` makes one from the two, e.g. synced items with local files.
  `memoryStorage()` keeps everything in memory (tests, servers).

## Actions

`itemActions(item)`: what the user can do with it: `'edit'` (a draft), `'upload-now'` (files waiting for wifi), `'send-now'` (a timed post before its time), `'retry'` (failed or interrupted), `'cancel'` (running), `'remove'` (not while running).
`pendingBytes(item)`: bytes still to upload.

## `/browser`

The outbox and the device in the browser, without UI (no Lit), for React or an app's own UI.

- `indexedDbStorage(name?)`: items and their files in IndexedDB (photos are far too big for localStorage).
  `requestPersistentStorage()` asks the browser to keep the site's data.
- `browserOutbox()`: the page's one outbox, in IndexedDB, with the jobs packages register (`registerOutboxJobs({ upload })`, e.g. plugin-media's upload; a later job of the same name wins, and it returns the function that removes them).
  `setBrowserOutboxItems(store)`, before it's first used, keeps its items in another store (e.g. synced); files stay in IndexedDB.
  Its tabs run an item one at a time (`webLock()`: a Web Lock per item, undefined where the browser has none).
- `startOutboxRunner(outbox?, { pubkey?, intervalMs?, asks? })`: runs due items now (not uploading those whose files are on another device), every 30 s (timed posts), when the browser comes online, when the connection changes and when a private space opens; returns `stop()`.
  `outboxConditions()`: the conditions it runs items with (the connection, this device, the private spaces open here), for running one yourself.
  `ensureOutboxRunner()` starts it once for the browser outbox: the queue element and the composer call it; call it at app start so timed posts and waiting uploads go before either is shown.
  `runOutboxWhenWaiting(prepare)` starts one only when something waits, and never asks the signer who the user is (`asks: false`): while the page doesn't know, what is signed already is sent, and the rest waits. `<str-post>` calls it, so pages that only show posts send too.
  An item whose job isn't registered on the page (`upload`, `sign`) waits on.
- `mayDownload()`: whether work that costs a download may run now (not on mobile data or with data saving on; yes where the browser can't tell).
  `connectionConditions()`: `{ wifi }` from the Network Information API: true on wifi or ethernet, false on mobile data or with data saving on, unknown elsewhere (Safari, Firefox, desktop Chrome).
  Items with `wifiOnly` then wait for "Upload now".
- `deviceId()`: this browser as one of the user's devices (random, in localStorage); `notifyOutboxChanged()` fires `OUTBOX_CHANGED_EVENT`.
- `waitingCount()`: how many of the user's posts and drafts wait on this device.
- `watchWaitingPosts(listener)`: which posts wait and why, now and at each change: `{ waiting: { time?, wifi?, space? }, nextAt?, failed }` (`WaitingPosts`), without drafts; returns the function that stops it. It never asks the signer: while the page doesn't know who the user is, all that waits in this browser counts.
- `moveLegacyDatabase(name)`: moves the database `name` had before the rename (`nostr-post-outbox` for `stufftr-outbox`, `legacyDatabaseName(name)`) to `name`, once per page; await it before opening `name`.
  The outbox, the offline cache and the chats' databases do.
- Relays named by manifests (#705): `manifestRelaysMode()` (`ask`, the default, or `allow`; `localStorage` `stufftr:manifest-relays`), `setManifestRelaysMode(mode)`, the reader's answers per relay `relayAnswers()` / `setRelayAnswer(url, 'connect' | 'dont' | undefined)` and `setRelayAnswers({ url: answer })` (`stufftr:manifest-relays:answers`, by `canonicalRelayUrl` of core; no answer asks again), `onManifestRelaysChange(listener)` (`MANIFEST_RELAYS_EVENT`), and `namedRelaysOnDevice(named, site?)`: the mode and, of a page's relays, those read on this device and those to ask about (`NamedRelaysOnDevice`); `site`: relays the site lists itself, read without asking. What storage refuses lasts for the visit (the setters return false). `<str-render>` passes it to render's `elementProperties`. Loading the module also sets `setRelayHintFilter` of `@stufftr/signer`: with `ask`, relay hints in content (a mention's `nprofile`, a payee's, a link's `naddr1…`) are used when their relay is answered Connect; `<str-dashboard>` and `<str-post>` ask about a link's when what it links isn't found.
  For `localStorage`, `moveLegacyKeys()` of `@stufftr/signer` moves every `nostr-post…` key to `stufftr…`.
- `runningParts()`, `onRunningPartsChange(listener)`: the offline cache and sync running in this page.
  `startOfflineCache` and `startEvolustrSync` announce themselves there.
- `addKeptData({ id, label, usage })`: data an app keeps here besides the cache and the outbox (e.g. the chats), which `<str-post-storage>` lists with its size; it returns how to take it off.
  `keptData()`, `onKeptDataChange(listener)`.
  `indexedDbUsage(prefixes, counted?)`: the records and about the size of the IndexedDB databases whose name starts with one of `prefixes` (with `counted`, only those object stores' records are counted).
- `storageEstimate()`: how much this site stores here, and how much it may.
- `registerAddressKeeper()`: the target `address`, the page's own address (`#<name>=<value>`, the name after the last `/` of the pointer), for what is open in an app: Back, a reload and links work. Texts only; only the app names it (`persist` of `<str-dashboard>`), and nothing is asked, as it doesn't leave the browser.
- [Keepers](#keepers) in the registry (`registerKeeper`): `registerSettingsKeeper(store, target = 'private', prefix = '')` (`startEvolustrSync()` registers its `settings` so, with the prefix `kept:`), `registerNostrKeeper(options?, target = 'nostr')` (evolustr's shared settings; default `pageNostrKeeperOptions()`: the page's NIP-07 signer and its NIP-44, the user's relays through `@stufftr/signer`; any other signer with `options`; it always writes only keys registered with `registerSharedSetting`, passing `isSharedSetting` as `allowed`).
  Each returns the function that takes it out again.
  `PRIVATE_SPACE_KEEPER`, `NOSTR_KEEPER`: the targets' names.
- `ensureCommunityKeepers()`: registers a `communityKeeper` as `community:<id>` (`communityTarget`) for every group space the page opens with its keys (`addSpace`), not read-only, as they come and go, named by the space's `name`; once per page (`@stufftr/web`'s keeping calls it).
  `registerCommunityKeeper(space)` registers one space's yourself and returns the function that takes it out.

## `/web`

- `<str-post-outbox>`: the queue.
  `setDraftPreview((item) => ({ about, view }))` of `/web` says what a draft is and draws its preview in place of its title; on pages made of manifests `@stufftr/web` does.
  Each item with its thumbnail, title, state, size to upload, how long it has waited, a timed post's time (and "late" when the app was closed then), the reason it failed, and its actions; "Send all now".
  Edit fires `outbox-edit` with the item.
  A post for a private space says which, or that it waits until it is open here; until then it has no "Upload now".
  Synced items say "photos on another device" and "changed on another device".
  It reloads on `OUTBOX_CHANGED_EVENT` (sync starting, another device's change).
  Properties: `outbox` (default `browserOutbox()`), `pubkey` (default the signer's), `messages` (`DEFAULT_OUTBOX_MESSAGES`).
  Dark theme with a `dark` class on an ancestor.

## `/web/local`

- `<str-post-local>`: everything kept on this device, or only its `parts` (`outbox`, `sync`, `relays`, `storage`, `kept`, `backup`), e.g. each on a tab: the queue and storage, sync and relay health if the app started them, where values are kept (`<str-kept-settings>`), a [backup file](#webbackup) (`<str-post-backup>`), and "Relays named by manifests" (#705: Allow all / Ask, the default, and the answered relays as a `<str-tick-list>`, ticked: connect; `relaysMessages`, `ManifestRelaysMessages`).
  Posts' and the composer's "⋯" menu opens it as "On this device", with how many posts wait (`no-local` leaves it out).
  `no-edit` hides drafts' Edit, where no composer opens them.
  Text: `DEFAULT_LOCAL_MESSAGES`.

## `/web/backup`

- `<str-post-backup>`: "Save a backup file" and "Load a backup file", with what goes into it, who can open it and what isn't in it.
  In `<str-post-local>`, or by itself in an app's settings.
  Properties: `pubkey` (default the signed-in user), `signer` (what opens a file, default the page's), `messages` (`DEFAULT_BACKUP_MESSAGES`).
  Parts: `title`, `hint`, `button`, `primary`, `error`.

The same without UI: `downloadBackup(pubkey)` and `loadBackupFile(pubkey, file, signer?)` of `/browser`; `saveBackup(pubkey)` and `loadBackup(pubkey, signer, bytes)` of the main entry work without a browser.
`local` puts in the user's own posts from the offline cache, drafts and posts not sent yet with their photos, and settings, also passwords and keys among them (never a Nostr secret key).
A package adds what it keeps with `registerBackupPart({ id, label, save, restore })`, as `@stufftr/chat` does; `restore` adds what is missing and leaves what is there.
Loaded posts that weren't sent wait in the outbox until the user sends them: they may have been published since.

The file is a line of JSON (`format`, `version`, `pubkey`, `createdAt`, `from`, `key`), then the parts as JSON, encrypted with AES-GCM.
`key` holds the AES key, encrypted to the user (NIP-44) from the one-time key `from`: saving asks the signer nothing and works after signing out, and only the user's signer opens it.

## `/web/sync`

- `<str-post-sync>` (`@stufftr/local/web/sync`): syncing drafts and settings between the user's devices.
  Give it `.sync` from `startEvolustrSync()`.
  It shows where sync is and asks what evolustr needs: "Turn sync on", Unlock (signer, passkey, or the recovery phrase it asks for), the choices when the vault on the relays changed or wasn't found (how many relays answered; "Try again", first when a relay didn't answer; restore this device's copy, use the relays' version, recovery phrase, start over: starting over only after a warning of what it leaves behind is confirmed), "Turn sync off on this device", and what goes to the user's devices (`<str-store-settings>`).
  Properties: `sync`, `messages` (`DEFAULT_SYNC_MESSAGES`).
  Parts: `container`, `title`, `label`, `input`, `hint`, `error`, `actions`, `button`, `primary`.

- `<str-store-settings>` (`@stufftr/local/web/storeSettings`): [where the user's data is kept](#where-the-user-keeps-what), for them to change.
  `of`: only what is under a path (`services/ai`, one chat); without it all of it, with the choices "Nothing", "Everything except texts" and "Everything".
  Each sort of data is on this device or on all of theirs; what a group may share has "Share mine with the group" and "See the others'" apart.
  A secret says what syncing it means and who reads it; one path set differently says so, with "Same for all".
  It asks "Use the same here?" when the user chose differently on another device, and whether to remove what synced before when something stays only here.
  Properties: `of`, `no-heading`, `sync` (default the page's), `messages` (`DEFAULT_STORE_SETTINGS_MESSAGES`). Fires `str-store-change` (`{ path, data }`).
  Parts: `container`, `title`, `label`, `hint`, `button`, `input`.

## `/web/keep`

Keeping wired to `@stufftr/ui`'s elements, which take plain data and fire events (#691).
Loading it connects the theme editor's keeping (`setThemeKeeping`: `<str-theme-editor keep>` reads back, writes and shares through the user's choices, the theme parsed with `parseTheme`) and registers the theme's shared settings (`registerThemeSettings`).

- `ensureKeepPrompt()`: the page's prompt (`setKeepPrompt`), shown in a `<str-keep-prompt>` one question at a time: the one on the page, else one added to `document.body`; a prompt the app registered itself stays.
  `<str-dashboard>`'s keeping and the theme editor's call it.
  `keepPromptIn(element)` makes a given `<str-keep-prompt>` the prompt and returns the function that takes it out.
- `<str-kept-settings>`: `<str-kept-data>` with the user's choices (`keepChoices`, as `keptDataItem(choice)`), following their changes; a switch moves the value (`setKeepChoice`) and shows why it failed.
- `<str-kept-place>` (`@stufftr/local/web/kept-place`): where a page's community values go, like a post's "Publish to" ([#713](https://github.com/stufftr-org/kit/issues/713)): "Shared with: <group>", a picker of the group spaces open here with a keeper (`keptPlaces()`), else where they stay ("Your private space" while a `private` keeper is registered, else "Only on this device"; `keptFallback()`).
  `value` is the chosen space's id (`''`: no group); fires `str-kept-place-change` with `{ space?: { id, name } }`; text in `messages` (`KeptPlaceMessages`); parts `container`, `label`, `input`.
  `<str-dashboard>` shows it when its manifest keeps `community` values.
  Property: `messages` (`KeptDataMessages`); parts as `<str-kept-data>`'s.

## `/web/relay-health` and `/web/storage`

Each element on its own subpath, so an app loads only what it shows.
Both build only on the main entry: an app can make its own UI from the same functions.

- `<str-post-relay-health>` (`@stufftr/local/web/relay-health`): the notice when relays dropped some of the user's events; with `show-status` also the user's relays and "Check now".
  With `.store` (the offline cache, `startOfflineCache().store`) it checks when a check is due (once a day, `every` seconds) and `mayDownload()` allows it, or when the user asks (`check()`, or "Check now" with `show-status`, which also shows the last check); or it shows a given `.report`.
  Per relay: "Send them again" (asks before sending a profile, follow list or relay list), "Use another relay" (fires `relay-health-other` with `{ relay, missing }`: the app picks a relay, then `planReupload(report, { relays })`), "Find a relay" linking to `relay-page` (e.g. a paid relay's page), Dismiss (remembered until something else goes missing) and "Stop checking this relay" (remembered).
  Remembered per user in localStorage.
  Properties: `store`, `report`, `pubkey` (default the signed-in user), `relay-page`, `every`, `show-status`, `referenced` (also check what the user's events point to), `messages` (`DEFAULT_RELAY_HEALTH_MESSAGES`).
  Parts: `container`, `header`, `card`, `title`, `hint`, `content`, `label`, `actions`, `button`, `primary`.
- `<str-post-storage>` (`@stufftr/local/web/storage`): the storage manager.
  Space used and available (`storageEstimate()`: `navigator.storage`), whether the browser keeps the data, with "Keep data on this device" (`requestPersistentStorage`) and the browsers' eviction rules (Safari) when it doesn't; each category of the offline cache with its size and limit (editable in MB with `.cache`, saved per browser), and "Free space" after the user confirms.
  For own and referenced events the user chooses: "Remove those relays hold" (where two relays hold copies) or "Remove all, also the only copies"; removing own events forgets the coverage, so a later load fetches them again.
  The outbox is always kept, and so is what apps keep here (`addKeptData`, e.g. the chats' messages, files waiting to be sent, Marmot groups and keys), listed with its size and named by `messages.kept[id]`.
  The browser itself never evicts single events: it clears all of the site's data at once (cache, outbox, settings) when it wasn't asked to keep it, which the element says next to "Keep data on this device".
  Properties: `cache` (from `startOfflineCache()`) or `store`, `outbox` (default `browserOutbox()`), `messages` (`DEFAULT_STORAGE_MESSAGES`).
  Parts: `container`, `title`, `content`, `card`, `label`, `hint`, `input`, `badge`, `actions`, `button`, `primary`.

Browsers may clear a site's data: Safari after 7 days without use unless the app is installed on the home screen.
The queue warns when items have waited for days.

## Upload later

Off unless a page wants it: the composer's `upload-later` offers it in media fields (a field's `uploadLater: false` refuses it), like `drafts` and `schedule`; `setComposerDefaults` of `@stufftr/web` turns them on for every composer of the page, also the "Add" dialogs packages open.
A page without them never queues anything, and shows no outbox.
A field prepares a file now and defers it (`deferUpload(upload, file)`): plugin-media shrinks and hashes the photo, signs its Blossom authorization (kind 24242, for 7 days) and knows its final URL (`<server>/<sha256>.<ext>`).
The composer finds the deferred files its form data uses (`deferredUploadsIn(formData)`), captures the publish and queues the post with them, `wifiOnly` (`forgetDeferredUploads` once queued).
The outbox uploads them with the upload job (plugin-media registers `uploadPrepared`), checks the server stored the same hash, and only then publishes: publishing first would show broken images.
`deferredUpload(url)` gives a file not uploaded yet, e.g. for a preview.
The reader's choice is one setting on the device, wherever it is offered (a post's ▾ "On Wi-Fi only", a media field's checkbox, the text's "Add media" and paste or drop follow it): `prefersUploadLater()` and `rememberUploadLater(on)` of `@stufftr/local/browser` (`localStorage` `stufftr:upload-later`; `UPLOAD_LATER_EVENT` on `window` when it changes).

## Drafts

The composer's `drafts` attribute adds "Save draft": `saveDraftItem(outbox, { pubkey, manifest, formData, dTag?, space?, draftId? })` (`@stufftr/posts`; `@stufftr/web`'s `saveDraft` with the browser outbox) stores a `draft` item with the form data, unsigned, and the manifest (or a published manifest's address), with its photos to upload later (their files kept with it).
<!-- #region open-draft -->
`<str-post-outbox>` fires `outbox-edit` for a draft; `openDraft(item)` (`@stufftr/web`; `draftForComposer(outbox, item)` in posts) gives what a composer needs (`manifest` or `manifestRef`, `prefill`, `dTag`, `space`, `draftId`) and defers its photos again, so publishing it queues them.
A draft keeps the private space it goes to (`draft.space`): reopened, it goes there again, and where that space isn't open (another device) publishing refuses it instead of sending it to everyone:

```js
outboxElement.addEventListener('outbox-edit', async (e) => {
  Object.assign(composer, await openDraft(e.detail));
});
```
<!-- #endregion open-draft -->

Publishing the draft from the composer removes it.
A draft and the post queued from it share their photos: removing an item keeps the files another item uses.

A draft synced from another device (`/evolustr`) can be edited here, but its photos stay on the device where they were added: `openDraft` lists them in `missingFiles` and notes them (`missingUploadsIn(formData)`), and the composer refuses to publish while the form still uses them ("publish it there, or remove those photos").

## Timed posts

The composer's `schedule` attribute adds "Publish at…" to the send button (a date and time; × or "Publish now" removes it).
The post is signed now and queued with `sendAt` (`queuePost(outbox, formData, pubkey, publish, { sendAt })` in `@stufftr/posts`): many relays refuse events dated in the future, so it keeps the signing date.
The runner sends it at its time while the app is open; when the app was closed then, it's sent when it opens and the queue marks it late (`isLate`).
"Send now" sends it before its time.
Signing at the time itself (a NIP-46 remote signer, a server) is #122.

## Sign later

Without a Blossom server (e.g. nostr.build, which chooses the file's URL), the post can't be signed before the upload. plugin-media then gives the photo a placeholder URL (`pending:<sha256>.<ext>`) and signs nothing; the composer queues the form unsigned: a `signLater` item whose `draft` holds the form, the manifest, the composer's options (`publish`) and relays.
When it runs, the outbox uploads the files (the upload job returns each URL, kept as `uploadedUrl`), then the `sign` job (`signQueuedPost` of `@stufftr/posts`, registered by `@stufftr/web` with its plugin autoload) puts the URLs in the form (`withUploadedUrls`), builds the post as the composer would, plugins' publish hooks included, and signs it: the signer is asked then, and must be the item's author.
Then the events are sent.
If signing fails, the uploaded files stay uploaded and a retry signs again.

## `/react`

- `StrPostLocal` (`<str-post-local>`): Drafts, storage, relays and sync in one panel
- `StrPostSync` (`<str-post-sync>`): Turns on sync between the user’s devices
- `StrPostBackup` (`<str-post-backup>`): Saves what is kept here in an encrypted file, and loads one back
- `StrPostStorage` (`<str-post-storage>`): How much is kept on the device, and clearing it
- `StrPostRelayHealth` (`<str-post-relay-health>`, `onOther`): Which relays answer
- `StrPostDestination` (`<str-post-destination>`, `onChange`): Where a post goes: public, or a private space
- `StrPostPrivate` (`<str-post-private>`, `onMadePublic`): Who sees a private post, and making it public
- `StrKeptPlace` (`<str-kept-place>`, `onChange`): Where a page's community values go: "Shared with: <group> ▾" (`value`)
- `StrStoreSettings` (`<str-store-settings>`, `onChange`): Where each sort of the user's data is kept, for them to change (`of`: only under a path)
- `StrKeptSettings` (`<str-kept-settings>`): `StrKeptData` with the user's choices; a switch moves the value (`setKeepChoice`)
