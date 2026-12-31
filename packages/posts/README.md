# @stufftr/posts

Publishing and reading stufftr posts without a UI: what `StrPost` (`<str-post>`), `<str-post-feed>` (`@stufftr/web`) and the React wrappers build on, for an app that brings its own UI.
No Lit, no React, no DOM: a test checks every module.

```bash
npm install @stufftr/posts
```

It builds on `@stufftr/manifest` (manifests, update-comment rules), `@stufftr/core` (events, comment rules), `@stufftr/signer` (signing, relays) and `@stufftr/plugins` (the fields' plugins and their publish hooks).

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

<!-- #region publish-post -->
```ts
import { publishPost } from "@stufftr/posts";

const outcome = await publishPost({ post, values: { text: "Great place!", rating: 4 } });
if ("refused" in outcome) {
  console.warn(outcome.refused.errors); // by field id
} else {
  console.log(outcome.events);
}
```
<!-- #endregion publish-post -->

| Export | Does |
| --- | --- |
| `validateAndCoordinate(manifest, formData, opts)` | Checks the manifest and the fields (also with their plugins: `validateWithPlugins`), builds the post's events (`{ bundle }`) or says what's wrong (`{ validationError }`); `opts` takes the reply target and extra tags |
| `publishWithHooks(input)` | Runs the plugins' publish hooks (e.g. a venue's wiki page, at most `PUBLISH_HOOKS_TIMEOUT_MS`), builds the post again with what they linked, passes each event to its kind's publisher (`publishByKind` of `@stufftr/plugins/kindPublishers`: the wiki's gives a page its Djot content), signs and publishes it, then runs their after-publish steps; `{ events, afterPublishErrors }` |
| `signAndPublishBundle(bundle, relays)` | Signs and publishes a bundle's events, a note first; the others link to it (`["e", <id>]`, `bundleSigningOrder`, `linkToPrimary`) |
| `withTags(bundle, tags)` | The tags added to every event of a bundle, without duplicates |
| `waitForUploads(messages, onStep)` | Waits for uploads that add to the form (`@stufftr/plugins/activity`); throws when one failed |
| `signedInPubkey(pubkey, autoPublish)` | Who publishes; asks the app to sign the user in when no one is (`requestSignIn`) |
| `resolveAddressableDTag`, `buildGeneratedDTag`, `isAddressableKind` | The d-tag of an addressable post (kind 30000–39999) |
| `invalidFieldLabels(manifest, errors)` | The labels of the fields with an error, in manifest order |
| `PublishMessages`, `DEFAULT_PUBLISH_MESSAGES` | What publishing says while it runs and when it fails, to override (translations) |
| `NostrPostSubmitDetail` | The composer's `str-post-submit` detail, for apps that publish it themselves |

A post of a manifest's body (`StrPost`, #695), read as the loader gives it (`loadEnvelope(...).post`), publishes with these alone: no json-render, no Zod, no page.

| Export | Does |
| --- | --- |
| `publishPost(request)` | Publishes a post's values: signs in, checks the values and builds the events (`validateAndCoordinate`), refuses events the post's `output` doesn't allow (`outputRefusal`; checked again on the events as signed, after the publish hooks and kind publishers changed them: `publishWithHooks`' and `signAndPublishBundle`'s `output`) or that their kind publisher's `check` refuses (`checkByKind`, Q23 on #698), then publishes them with the post's actions (`publishWithHooks`); the events (with `warnings`: what a check couldn't tell, when nobody was asked), or `{ refused: { errors, message? } }` with errors by field id. `PublishRequest` takes the post, its values, `output`, and what the app knows: `format`, `dTag` (an edited post; else the post's `dTagTemplate`, or its `titleTemplate`, filled with the values), `editing` (a new version of a post that exists, for the checks), `confirmUnchecked(messages)` (asked when a check couldn't tell; resolves to whether to publish anyway), `confirmSimilar(messages)` (the same for a new post, when its kind's publisher finds posts that may be the same one, `similarByKind`; without it, relays aren't searched), `extraTags`, `manifestRef`, `replyTo` (the event replied to and its root, `buildReplyTarget`), `relays`, `choices`, `advanced`, `messages`, `onStep`, `isSigning` |
| `buildPostEvents(post, formData, options)`, `checkPostEvents(request, built, pubkey)` | The two steps of `publishPost` that a post signed later (`signQueuedPost`) goes through too: the events its values make (validated and mapped, its template's d-tag unless `options.dTag` is set, its template's title), and whether they may be published (valid, within `request.output`, passing the kind publishers' checks; `{ refused }` or `{ unknown }`) |
| `templateTitle(post, values)`, `templateDTag(post, values)`, `withTemplateTitle(bundle, values, given?)` (`given`: a title instead of the template's, `PublishRequest.eventTitle`) | The post's `titleTemplate` and `dTagTemplate` filled (Q20 on #698): its events' `title` tag, and the `d` tag as a NIP-54 d-tag; `publishPost` uses them |
| `postValues(state)` | A post scope's values (`/post`), unset fields (`null`) left out |
| `valuesFromEvents(post, events)` | The values read back from the events published with them, for edit mode (`null` where an event has none) |
| `viewValuesFromEvent(post, event)` | The same for a card: of the event `withoutShownTags` |
| `withoutShownTags(post, event)` | The event without the tag values its text already shows (a photo or link written in it, a hashtag), so a card doesn't draw them twice; only when the post type shows the `content` as text (a field mapped to it without a JSON `path`) |
| `standardsWarnings(post, values, format?)` | What the values would publish that the NIPs don't define (`eventStandardsIssues` of `@stufftr/manifest/standardsCheck`): shown by `<str-post standards>` (the post type's writer), never to everyone who writes a post; none while the values don't pass their checks |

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
| `deletePost(event, relays?)`, `deletionRequest(event)`, `isOwnPost(event)` | Deleting one's own post (Q40.4 on #560): its NIP-09 request (`e`, `k`, and `a` on addressable posts, so later versions go too), published where the post is (`publishBeside`: the relays, or the private space it is in); `Result` with the request, or why not (another author, no relay took it). `isOwnPost`: the signed-in user wrote it, as the signer last said (no prompt) |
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
| `asksForSomething(query)` | Whether a feed has any filter set |
| `resolveFeed(query, options)`, `asksForSomething(query)`, `parseFilterTags`, `FeedQuery` | A feed's relay filters and `matches(event)`, once the lists its [filters](../../MANIFEST.md#filters) name are read |
| `hostLinks(events)` | What posts linking events link: `{ addresses, ids, links }` (every version's address, the ids of those without one, `i` values; a country's ids only on an event about it, not on one at a place or in a city, or on a musician's page that names their country: `subjectIds` of `@stufftr/core/nostr/nip73`) |
| `newestItems(events)` | The newest version of each post: per address, and per d-tag for wiki pages; newest first |
| `hostEventOf(events)` | An entity page's `/host/event` for lists drawn on it: `{ address, id, links }` of the viewed event's versions (its addresses, ids and `i` values) |
| `loadPageNames(links, { relays?, onNames? })` | Pages' names by address (or event id), from their titles without the type in brackets; names from the d-tags at once (`onNames`) until the pages arrive (the pages "Add" offers, #698) |
| `manifestPostsFilter(manifest, filter?)` | The relay filter for the posts made with a manifest: its kinds and its label (`#l`: its id), so other events of those kinds stay out |
| `interactionFilters(events, { comments, reactions })` | Relay filters for their comments and reactions, also of earlier versions (`#A`, `#a`) |
| `fetchFeedEvents(filters, options)`, `MAX_AUTHOR_RELAY_LOOKUPS` | Loads events from the given relays, or the defaults and then the authors' NIP-65 relays |
| `fetchFeedInteractions(events, options)` | The comments and reactions of a feed's posts and the profiles of everyone in it, merged with what was known (`known`, `profiles`) |
| `filterSpam(events)`, `registerSpamFilter(filter)` | The spam filter of widened lists (#700): everything passes until one is registered (the web of trust of #571 will) |
| `buildInteractionLoadKey`, `mergeUniqueEventsById` | When to reload interactions; merging by id |
| `loadProfilesForEvents`, `authorDisplayName`, `displayNameForPubkey`, `truncatePubkey` | Author names |
| `getUserRelays()`, `getDefaultRelays()` | The signed-in user's relays to publish to |

## A post's raw data

| Export | Does |
| --- | --- |
| `eventTitle(event, maxLength?)` | A short name of an event for lists: its `title` or `name` tag, else its d tag, else the start of its text |
| `rawEventData(event, relays?)`, `RawEventData` | What a post's "⋯" menu copies and shows: the author's npub, kind, d tag, tags, an naddr (addressable) or nevent with relay hints, the relays it was found on (default: `relaysSeenOn`, `@stufftr/signer`), the JSON and the signature |

## Posts that wait in an outbox

With `@stufftr/local`; the outbox is passed in (in a browser `browserOutbox()` of `@stufftr/local/browser`, which `@stufftr/web`'s composer uses).

| Function | What it does |
| --- | --- |
| `queuePost(outbox, formData, pubkey, publish, { sendAt?, signLater?, space? })` | Publishes, or queues the post: when the form uses files that upload later (`deferredUploadsIn`) or `sendAt` is later. Files with a final URL (Blossom): the publish is captured, hooks included, and queued signed. Files without one: the form is queued unsigned with `signLater` (`{ manifest, options, output?, relays }`). With `space` (a private space's id) always unsigned: it goes there, its files encrypted. Returns `{ published, queued? }`; the caller runs the item |
| `signQueuedPost(item, { ensurePlugins?, messages? })` | The outbox's `sign` job: builds a sign-later post with its uploaded URLs as `publishPost` would (`buildPostEvents`, `checkPostEvents`: its templates and its `output` included), publish hooks included, and signs it; throws when a check refuses it (the signer must be the item's author) |
| `saveDraftItem(outbox, { pubkey, manifest, formData, dTag?, space?, aiDraft?, draftId? })` | Saves a form as a draft, unsigned, with its photos to upload later, and where it goes (`space`: a private space's id, `''` for everyone) |
| `draftForComposer(outbox, item)` | A draft's `manifest` or `manifestRef`, `prefill`, `dTag`, `space` (when saved with one), `aiDraft` and `draftId` for a composer; its photos deferred again. `missingFiles`: photos that are on another device (a draft synced from there); they're noted (`missingUploadsIn`), so the composer refuses to publish while the form still uses them |
| `unencryptedFilesIn(values)` | The photos and files a post links that anyone with their address can open, for a warning before it goes to a private space |
| `withoutFile(values, url)` | The values without a file: out of texts and lists |
| `draftTitle(formData)` | A draft's name: the form's first text |

## Advanced mode (`/browser`)

In normal mode a manifest may only publish the allowed kinds, and no `d` tag of its own on kind 30078 (`kindPolicy` of `@stufftr/manifest`, [the manifest reference](https://stufftr.org/kit/docs/reference/manifest)).
Advanced mode lifts both.
It is a setting of the device, so every post on the site follows it (`StrPost` reads it when it publishes):

```ts
import { advancedMode, onAdvancedModeChange, setAdvancedMode } from '@stufftr/posts/browser';

setAdvancedMode(true); // kept in localStorage (`stufftr:advanced-mode`)
const stop = onAdvancedModeChange((on) => render(on)); // here and in other tabs
```

Pass it to publishing yourself with `publishWithHooks({ ..., advanced: advancedMode() })`.
Without `localStorage` it is off.

A switch for it warns before turning it on: a manifest could then replace the profile, follow or relay list, or delete posts.
`DEFAULT_ADVANCED_MODE_MESSAGES` (main entry, `AdvancedModeMessages`) has the switch's label, that warning, its buttons and the line shown while it is on.

`shownUrl(url)`, also in `/browser`, gives the address to draw a photo or video from: its own, or undefined for a file that has to be loaded first (kept on the device in test mode, or encrypted with the key its URL carries), which `loadShownUrl(url, author?)` does.

`openDraft(item)`, also in `/browser`, gives what a composer needs to edit a draft of the browser's outbox.

**Drafts of manifests** (#942), also in `/browser`: a draft whose post type is `MANIFEST_DRAFT` holds a manifest itself.
After `followManifestDrafts()` the signed-in user's are known on this device at the address they will have once published, so whatever reads a manifest by its address finds them; `manifestDrafts()` lists them, `isManifestDraft(address)` tells one.
`saveManifestDraft(manifest)` keeps one, e.g. from a link, and gives its address (undefined while nobody is signed in or it has no `id`).

**A link that opens a manifest** (#920), also in `/browser`: `manifestLink(app, manifest)` puts the manifest, compressed, or a published one's address after `#manifest=`. It also reads the JSON itself, percent-encoded, which an AI can write without running code.
`readManifestLink(location.href)` gives `{ manifest }` or `{ address }`, an error when the link is damaged, and undefined when it names none.
`registerManifestOpener((what) => …)` says how your app opens a manifest somebody sent, in the same form: a chat then shows "Open" on its card.
Only for an app made to open other people's manifests: on a site of your own, a link could show somebody else's form at your address.

## Post presets

A post's setup saved under a name, picked e.g. when something is shared into the app: its post type (`manifest`: a published one's `address`, a built-in `id`, or `json` never published: a post type as written, an envelope with its body; a flat manifest has nothing to draw and isn't a valid preset) and `StrPost`'s properties (`composer`, by property name): `prefill` (the values filled in first: hashtags, links, a venue), `readonlyFields` (fixed fields), `hideFields` (hidden fields: not drawn, their `prefill` still published), `hideParts`, `relays`, `extraTags`, `uploadLater`, `drafts`…
Posts link the post type itself: a preset is never a manifest of its own.
`@stufftr/web` applies one to a `<str-post>` (`applyPreset`) and makes the form of its options from its properties (`postOptionsManifest`, Q19 on #698).
Kept in a `SettingsStore` of `@stufftr/local`, one setting per preset (`PRESET_PREFIX` + id), so the last write wins per preset when they sync.

| Function | What it does |
| --- | --- |
| `newPreset(name, { manifest?, composer? })`, `duplicatePreset(preset, name)` | A preset with a new id (stable across devices) |
| `validatePreset(value)` | A preset as kept or from another device, or why not (`Result`) |
| `presetHiddenRequired(postType, composer)` | The required fields a preset hides with no value, by label: the setup's mistake, said where it is made (the rule is `hiddenRequiredFields` of `@stufftr/manifest/hiddenRequired`, which `StrPost` refuses to publish with; Q22 on #698) |
| `presetFromForm(name, formData, { manifest?, composer?, skip? })` | "Save as preset": the form's values as `prefill`, without the empty ones and those in `skip` (what was shared), with the other attributes in `composer` |
| `sharedFormData(manifest, { text?, url? })` | Shared content as form values: in the fields whose `sources` say `share: 'text'` / `'url'` ([Manifest reference](https://stufftr.org/kit/docs/reference/manifest#fields)); without one, the text (and the link) in `content` |
| `presetFormData(preset, shared?, edits?)` | A form's start: the preset's `prefill`, then the shared content, then the user's edits (empty ones don't override) |
| `settingsPresetStore(settings)` | A `PresetStore`: `list`, `get`, `put`, `remove`, `last`/`setLast` (the one used last), `subscribe`. On `localStorageSettings()` they stay on the device; on `startEvolustrSync().settings` with `PRESET_STORES(label?)` in its `parts` they sync |

## Editing with update comments

| Export | Does |
| --- | --- |
| `manifestForEvents(manifest, events)` | The manifest with its visibility rules answered for a post's values, to show it |
| `extractPrefillFromEvent(event, manifest)` | An event's values as form data, to edit it in a composer; fields sharing a tag name (a note's `r`: photos and links) split its values: one taking only some media (`accept`, e.g. `image/*`) reads those (by `imeta`, else by extension), the others the rest (#691) |
| `readFieldTags(field, tags)` | One field's value from tags, as its plugin reads them, with the ids of its kind (`FieldPlugin.ids`) when it links wiki pages; `undefined`: read the tag's own value |
| `formatPrefillAsUpdateComment(manifest, kind, values, original)` | The update comment for the changed values, a line per field: places, people, pages and dates as names with links (ADR-0030) |
| `fieldsNotInUpdates(manifest, kind)` | The fields such a comment can't change (rows of a group, places and pages kept as JSON, fields of other kinds), for a form to show them only |
| `publishUpdateComment({ event, manifest, values, original, aiDraft?, choices? })` | Publishes it (`aiDraft`: with the label of a post drafted with AI; `choices`: the user's ticks for the post type's [actions](https://stufftr.org/kit/docs/reference/manifest#actions), by step id: a ticked `create-venue-page` publishes the venue's page first, under the user's name, and the comment links it, also when nothing else changed; not for a private post); a `Result` with the comment, or nothing when no value changed |
| `fetchLinkedEvents(event, manifest)` | The author's events of the manifest's other kinds that refer to the post |
| `withUpdates(event, manifest, comments, editors?, accepted?)` | The event with its editors' update comments applied, and the suggestions the viewer accepted (`accepted`: their ids) |
| `appliedUpdates(interactions, editors, event?, manifest?, names?)` | The editors' updates by field, e.g. to list them under the post |
| `fieldUpdates(comment, event?, manifest?, names?)` | What one update comment changes, by field: `{ fieldId, rawValue }`; with the post and its manifest in words, and only what the post doesn't say already |
| `loadUpdateNames(comments)` | The names of the pages and people the comments link, for the two above |

Parsing update comments is `@stufftr/manifest/eventUpdates`.
