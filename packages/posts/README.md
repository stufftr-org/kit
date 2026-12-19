# @stufftr/posts

Publishing and reading stufftr posts without a UI: what `<str-post-composer>`,
`<str-post-view>` and `<str-post-feed>` (`@stufftr/web`) and the React wrappers build on,
for an app that brings its own UI. No Lit, no React, no DOM: a test checks every module.

It builds on `@stufftr/manifest` (manifests, update-comment rules), `@stufftr/core` (events,
comment rules),
`@stufftr/signer` (signing, relays) and `@stufftr/plugins` (the fields' plugins and their
publish hooks).

```typescript
import {
  DEFAULT_PUBLISH_MESSAGES,
  publishWithHooks,
  validateAndCoordinate,
} from '@stufftr/posts';

const coordinate = (formData) =>
  validateAndCoordinate(manifest, formData, { pubkey, selectedFormatId: 'note' });
const { events } = await publishWithHooks({
  manifest, formData, pubkey, relays: undefined, coordinate,
  messages: DEFAULT_PUBLISH_MESSAGES, onStep: console.log, isSigning: () => false,
});
```

## Publishing

| Export | Does |
| --- | --- |
| `validateAndCoordinate(manifest, formData, opts)` | Checks the manifest and the fields (also with their plugins: `validateWithPlugins`), builds the post's events (`{ bundle }`) or says what's wrong (`{ validationError }`); `opts` takes the reply target and extra tags |
| `publishWithHooks(input)` | Runs the plugins' publish hooks (e.g. a venue's wiki page, at most `PUBLISH_HOOKS_TIMEOUT_MS`), builds the post again with what they linked, signs and publishes it, then runs their after-publish steps; `{ events, afterPublishErrors }` |
| `signAndPublishBundle(bundle, relays)` | Signs and publishes a bundle's events, a note first; the others link to it (`["e", <id>]`, `bundleSigningOrder`, `linkToPrimary`) |
| `withTags(bundle, tags)` | The tags added to every event of a bundle, without duplicates |
| `waitForUploads(messages, onStep)` | Waits for uploads that add to the form (`@stufftr/plugins/activity`); throws when one failed |
| `signedInPubkey(pubkey, autoPublish)` | Who publishes; asks the app to sign the user in when no one is (`requestSignIn`) |
| `resolveAddressableDTag`, `buildGeneratedDTag`, `isAddressableKind` | The d-tag of an addressable post (kind 30000–39999) |
| `invalidFieldLabels(manifest, errors)` | The labels of the fields with an error, in manifest order |
| `PublishMessages`, `DEFAULT_PUBLISH_MESSAGES` | What publishing says while it runs and when it fails, to override (translations) |
| `NostrPostSubmitDetail` | The composer's `str-post-submit` detail, for apps that publish it themselves |

## A composer's form

| Export | Does |
| --- | --- |
| `buildInitialFormData({ manifest, prefill, currentFormData, resetUnknownFields })` | Defaults, then the prefill, then what's typed |
| `isFieldExcluded`, `isExcludedButPrefilled`, `isFieldReadonly`, `hiddenFieldErrorEntries` | Hidden and read-only fields, and the errors of hidden ones |
| `parseExtraTags(input)` | Extra tags written as JSON |

## Replies, threads and reactions

| Export | Does |
| --- | --- |
| `ReplyTarget`, `buildReply(target)`, `buildReplyTags(target)`, `applyReplyTargetToBundle(bundle, target)` | A reply's kind and tags: a kind-1 reply (NIP-10) to a note, a NIP-22 comment (kind 1111) to anything else |
| `buildReplyTarget(event, root?)`, `hasReplyTarget`, `updateReplyTargetValue` | The reply target for replying to an event |
| `buildThreads(posts, interactions)` | Posts with their comments and reactions, the newest version of each addressable post; comments and reactions on earlier versions count for it |
| `FeedThread`, `addressOf(event)`, `mergeUniqueEvents` | Threads' shape, an addressable event's address, merging events |
| `buildReactionEvent(event, reaction, pubkey)` | A NIP-25 reaction (`e`, `p`, `k`, and `a` on addressable events) |
| `publishReaction({ event, reaction, relays, interactionEvents, profileMap })` | Signs and publishes one, with the reactor's profile |
| `summarizeReactions`, `summarizeReactionsWithAuthors`, `DEFAULT_REACTION_OPTIONS`, `DEFAULT_COMMENT_MANIFEST` | Counts per reaction; the feed's defaults |

### Explain why a reply is collapsed

Pass a cached graph to `trustOf` when rendering a thread. For example, an app
using [nostr-social-graph](https://github.com/mmalmi/nostr-social-graph) can
load verified events once per session and reuse the graph across views.

```ts
import { trustOf } from '@stufftr/posts';
import { SocialGraph } from 'nostr-social-graph';

const graph = new SocialGraph(readerPubkey ?? curatorPubkey);
graph.handleEvent(verifiedEvents, true);
const context = { graph, postAuthor: thread.root.pubkey, muteThreshold: 3, reportThreshold: 2 };
const replies = thread.replies.map(reply => ({
  reply,
  decision: trustOf(reply.pubkey, context),
}));
```

By default authors outside two hops get `level: 'collapse'`. The root, post author
and direct follows always get `show`. Omit the graph while loading or set
`mode: 'off'` to show everyone. Use `mode: 'hide'` to hide instead of collapsing.
Set `maxDistance` to 1 for direct follows only or `false` to skip distance.
Mute and report thresholds are opt-in and count people followed by the root.
The decision includes reasons so a view can explain its choice and let readers
expand a reply. Apply personal mutes separately. The app supplies the graph,
so this helper fetches nothing and adds no dependency.

## Feeds

| Export | Does |
| --- | --- |
| `buildFeedFilters(query)`, `buildFetchFilter`, `buildFetchFilters`, `parseFilterTags`, `FeedQuery` | Relay filters for a feed (authors, kinds, tags, …) |
| `manifestPostsFilter(manifest, filter?)` | The relay filter for the posts made with a manifest: its kinds and its label (`#l`: its id), so other events of those kinds stay out |
| `interactionFilters(events, { comments, reactions })` | Relay filters for their comments and reactions, also of earlier versions (`#A`, `#a`) |
| `fetchFeedEvents(filters, options)`, `MAX_AUTHOR_RELAY_LOOKUPS` | Loads events from the given relays, or the defaults and then the authors' NIP-65 relays |
| `buildInteractionLoadKey`, `mergeUniqueEventsById` | When to reload interactions; merging by id |
| `loadProfilesForEvents`, `authorDisplayName`, `displayNameForPubkey`, `truncatePubkey` | Author names |
| `getUserRelays()`, `getDefaultRelays()` | The signed-in user's relays to publish to |

## A post's raw data

| Export | Does |
| --- | --- |
| `eventTitle(event, maxLength?)` | A short name of an event for lists: its `title` or `name` tag, else its d tag, else the start of its text |
| `rawEventData(event, relays?)`, `RawEventData` | What a post's "⋯" menu copies and shows: the author's npub, kind, d tag, tags, an naddr (addressable) or nevent with relay hints, the relays it was found on (default: `relaysSeenOn`, `@stufftr/signer`), the JSON and the signature |

## Posts that wait in an outbox

With `@stufftr/local`; the outbox is passed in (in a browser `browserOutbox()` of
`@stufftr/local/browser`, which `@stufftr/web`'s composer uses).

| Function | What it does |
| --- | --- |
| `queuePost(outbox, formData, pubkey, publish, { sendAt?, signLater? })` | Publishes, or queues the post: when the form uses files that upload later (`deferredUploadsIn`) or `sendAt` is later. Files with a final URL (Blossom): the publish is captured, hooks included, and queued signed. Files without one: the form is queued unsigned with `signLater` (`{ manifest, options, relays }`). Returns `{ published, queued? }`; the caller runs the item |
| `signQueuedPost(item, { ensurePlugins?, messages? })` | The outbox's `sign` job: builds a sign-later post with its uploaded URLs as a composer would, publish hooks included, and signs it (the signer must be the item's author) |
| `saveDraftItem(outbox, { pubkey, manifest, formData, dTag?, draftId? })` | Saves a form as a draft, unsigned, with its photos to upload later |
| `draftForComposer(outbox, item)` | A draft's `manifest` or `manifestRef`, `prefill`, `dTag` and `draftId` for a composer; its photos deferred again. `missingFiles`: photos that are on another device (a draft synced from there); they're noted (`missingUploadsIn`), so the composer refuses to publish while the form still uses them |
| `draftTitle(formData)` | A draft's name: the form's first text |

## Advanced mode (`/browser`)

In normal mode a manifest may only publish the allowed kinds, and no `d` tag of its own on kind
30078 (`kindPolicy` of `@stufftr/manifest`, MANIFEST.md). Advanced mode lifts both. It is a setting
of the device, so every composer on the site follows it (`<str-post-composer>` reads it when it
publishes; its `advanced` property turns it on for one composer):

```ts
import { advancedMode, onAdvancedModeChange, setAdvancedMode } from '@stufftr/posts/browser';

setAdvancedMode(true); // kept in localStorage (`stufftr:advanced-mode`)
const stop = onAdvancedModeChange((on) => render(on)); // here and in other tabs
```

Pass it to publishing yourself with `publishWithHooks({ ..., advanced: advancedMode() })`. Without
`localStorage` it is off.

A switch for it warns before turning it on: a manifest could then replace the profile, follow or
relay list, or delete posts. `DEFAULT_ADVANCED_MODE_MESSAGES` (main entry, `AdvancedModeMessages`)
has the switch's label, that warning, its buttons and the line shown while it is on.

## Post presets

A composer's setup saved under a name, picked e.g. when something is shared into the app: its
post type (`manifest`: a published one's `address`, a built-in `id`, or `json` never published)
and the composer's attributes (`composer`, by property name): `prefill` (the values filled in
first: hashtags, links, a venue), `readonlyFields` and `excludeFields` (fixed and hidden fields),
`relays`, `uploadLater`, `drafts`… Posts link the post type itself: a preset is never a manifest
of its own. `@stufftr/web` applies one to a composer (`applyPreset`) and makes the form of a
composer's options from its attributes (`composerOptionsManifest`). Kept in a `SettingsStore` of
`@stufftr/local`, one setting per preset (`PRESET_PREFIX` + id), so the last write wins per
preset when they sync.

| Function | What it does |
| --- | --- |
| `newPreset(name, { manifest?, composer? })`, `duplicatePreset(preset, name)` | A preset with a new id (stable across devices) |
| `validatePreset(value)` | A preset as kept or from another device, or why not (`Result`) |
| `presetFromForm(name, formData, { manifest?, composer?, skip? })` | "Save as preset": the form's values as `prefill`, without the empty ones and those in `skip` (what was shared), with the other attributes in `composer` |
| `sharedFormData(manifest, { text?, url? })` | Shared content as form values: in the fields marked `share: 'text'` / `'url'` ([MANIFEST.md](../../MANIFEST.md#field-metadata)); without one, the text (and the link) in `content` |
| `presetFormData(preset, shared?, edits?)` | A form's start: the preset's `prefill`, then the shared content, then the user's edits (empty ones don't override) |
| `settingsPresetStore(settings)` | A `PresetStore`: `list`, `get`, `put`, `remove`, `last`/`setLast` (the one used last), `subscribe`. On `localStorageSettings()` they stay on the device; on `startEvolustrSync().settings` with `presetSyncPart(label?)` in its `parts` they sync |

## Editing with update comments

| Export | Does |
| --- | --- |
| `extractPrefillFromEvent(event, manifest)` | An event's values as form data, to edit it in a composer |
| `formatPrefillAsUpdateComment(manifest, kind, values, original)` | The update comment for the changed values |
| `publishUpdateComment({ event, manifest, values, original })` | Publishes it; a `Result` with the comment, or nothing when no value changed |
| `fetchLinkedEvents(event, manifest)` | The author's events of the manifest's other kinds that refer to the post |
| `appliedUpdates(interactions, editors)` | The editors' updates, line by line, e.g. to list them under the post |

Parsing and applying update comments is `@stufftr/manifest/eventUpdates`.
