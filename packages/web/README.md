# @stufftr/web

The Lit components of stufftr: posts (composed, edited and shown by `StrPost`), feeds, threads, the field frames, and the elements that draw a manifest's json-render spec.
Their logic is in the framework-free packages below it (`@stufftr/posts`, `@stufftr/manifest`, `@stufftr/render`); see [Posts and feeds](https://stufftr.org/kit/docs/guide/posts) and [Plugins](https://stufftr.org/kit/docs/guide/plugins).

```bash
npm install @stufftr/web
```

A post form and a feed, in any page or framework:

```ts
import '@stufftr/web';

document.body.insertAdjacentHTML(
  'beforeend',
  '<str-post mode="compose"></str-post><str-post-feed kinds="[1]" limit="20"></str-post-feed>'
);
```

The main entry has all elements of posts. For less, import only what a page shows:

| Entry | Has |
| --- | --- |
| `@stufftr/web/post` | `<str-post>` |
| `@stufftr/web/feed` | `<str-post-feed>` (and `<str-post>`, which draws its posts) |
| `@stufftr/web/gallery` | `<str-post-gallery>` |
| `@stufftr/web/standard-fields` | the fields of a normal note (hashtags, media, people, references), loaded when used. `/post` and `/feed` don't register them: import it too, or a note's media field can't be shown |
| `@stufftr/web/composer-defaults` | `setComposerDefaults`: what every form offers from the outbox; no elements |

## Rendering a spec: `@stufftr/web/render`

`<str-render>` draws a json-render spec (`@stufftr/render`'s runtime, catalog and checks) with the registered components, on [`@stufftr/json-render-lit`](../json-render-lit/README.md)'s drawing; `@stufftr/web/components` registers `StrPost`, `StrDashboard` and `StrAggregate` with their elements, and `@stufftr/ui`'s layout and controls (`StrSplit`, `StrTabs`, `StrMenu`, `StrSection`, `StrGrid`, `StrDrawer`, `StrButton`, `StrCombo`, `StrSegmented`, `StrDatePicker`) and theme editor (`StrThemeEditor`), each loaded where a spec places one.

### `<str-render>`

```js
import '@stufftr/web/render';

const el = document.createElement('str-render');
el.spec = manifestBody; // a json-render spec
el.host = { mode: 'compose', signedIn: true };
el.handlers = { publish: async ({ values }) => { /* … */ } };
document.body.append(el);
```

- Each element becomes the custom element of its type's component, with its resolved props set as properties, or as attributes where the component lists them.
  Its `children` go inside it, and its named `slots` too, with the `slot` attribute.
- `drawnElements()` lists the elements it drew with their ids in the spec (`[{ id, element }]`, one id several times when it is repeated), for an editor that marks them.
- A bound prop (a field's value in a post, or `$bindState`, `$bindItem`) is written back when the component's event for that prop comes (a field's `str-value-changed`), and the field is checked again.
- `on` runs actions: the component declares which DOM event each of its events comes with (a button's `press` is `click`).
  `publish` and registered actions run only from `press` and `submit`.
  An action with `confirm` asks first, in a `<str-confirm-dialog>` (no parts: a theme can't restyle what asks the user to agree, review on #705).
- A field with `checks` and a bound `value` is registered for `validateForm`; its errors are passed to its element.
- Props are checked against their component's contract where the spec is written and published (`checkManifest`, `specIssues`), not when it is loaded to draw (Q24 on #698): drawing is tolerant, an element whose props its component can't take is left out with an issue (`messages.elementFailed`) and the others are drawn, and a value a bound prop reads from state at runtime reaches the component as it is.
  A field's value is checked against its `schema` when the post is published; other components must cope with a value of the wrong type (a list filter bound to state).
  In a post, a `rule` check gets the post's values, and the rule's `message` where the check has none.
- **Posts publish.** A `StrPost`'s `submit` runs `publish` unless its `on.submit` says otherwise.
  The default `publish` checks the post's fields, then gives its values to `publisher` (default `publishPost` of `@stufftr/posts`) with `publishing`; for the root post it passes `post` and `output` too.
  What publishing refused is shown at the fields; the post element hears how it went (`str-post-status`, `{ state: 'publishing' | 'published' | 'refused', message? }`), and `str-post-published` (the events) bubbles from it after.
  An app's own `handlers.publish` replaces the default.
- **`composeLinked`** dispatches `str-compose-linked` (`COMPOSE_LINKED_EVENT`, bubbling and composed) with the `ComposeLinkedRequest`; without `/host/event` the action fails.
  `<str-compose-linked>` around the element opens the composer; an app's own `handlers.composeLinked` replaces the default.
- Every field is drawn in a `<str-field-frame>`: its label (with `metadata.hint` after it as code while composing, part `label-hint`), description, error and warnings (from its plugin's `check`, its input's `str-field-issues`, or `.warnings`; #560: errors refuse publishing, while warnings make Publish ask "Publish anyway", `messages.warningsHeading`, `publishAnyway`) around the field plugin's input (compose, edit) or view, or a native input for a built-in field (`StrText`, `StrNumber`, `StrSelect`, `StrCheckbox`; a list of an enum as checkboxes; a number kept within its schema's `minimum` and `maximum`, on its input's `step`).
  An empty value isn't checked: a required field left empty says so ("Rating is required", `requiredFieldText` of `@stufftr/manifest/schemaMessages`) once the user has changed it, or when Publish refuses it; a post started again (published, a draft opened or deleted, AI fill: `restartPost`) is untouched. Publish checks the fields before it asks for a signer.
  In view mode a field that fills the event's `content` has no label, and `StrTextarea` is shown by `<str-note-text>`.
  In view mode an empty field's frame isn't drawn while its post's `hideEmpty` is on, nor a field a post around it names in `hideFields` (attribute `omitted`); `hidesEmptyField` and `hidesField` (`@stufftr/render`, on `isEmptyValue` of `@stufftr/core/helpers/values`) are those rules.
  A value that is a web address and nothing else shows as a link.
  In its post (the `StrPost`, or a `<str-post-fields>` form) a plugin's input also gets the post type (`.manifest`: the loader's, else one of the fields drawn in the post), the values of the fields around it (`.formData`), the kinds of the chosen format (`.activeKinds`) and the author (`.pubkey`), so inputs that use other fields work (the list field's `saveField` finds its entity type's lists).
  The fields attached to a text field (`attachTo`) are its toolbar, above it: their plugins' buttons (media's "Add media"), with their completions while typing (`@` mentions) and their paste or drop handling. A field that takes files takes them dropped anywhere on it, with an outline meanwhile.
  Every text field offers emoji after a `:` (`:thumbsup`).
  A button with a choice opens a panel (`<str-field-action-panel>`); where the post offers "On Wi-Fi only", a panel whose files may wait (`FieldAction.uploadLater`) shows that switch above the choice, one setting with the ▾ menu.
  While composing an attached field draws no input of its own (attribute `omitted`), unless its plugin has its own buttons and it has a value (the photos added): it is its text field's toolbar button wherever it is placed, also inside a disclosure.
  It takes `.field`, `.value`, `.error` and `.mode`, and fires the field's `str-value-changed`; parts `label`, `hint`, `input`, `toolbar`, `error`.
- `<str-post-fields>` (a manifest's fields as a form, without publishing: presets, a post's options, a group's rows) draws each field in the same frame.
- The root post's fields get their entry of the loader's field list as `.field` (a group's with its rows).
- A component that is `viewOnly` (a feed, an agenda, `StrAggregate`) is drawn as nothing in compose mode, and so is an element whose event runs `composeLinked` ("Add"): the page it would link isn't published yet.
- A `StrPost` a manifest places without an `address` is a form: `<str-post>` in compose mode, also when `/host/mode` is `view`, reading its `/host` with its own mode ([manifest reference](https://stufftr.org/kit/docs/reference/manifest#dashboards)).
  One written inline needs `postTypes` on the `<str-render>` (`inlineParts` of `@stufftr/manifest/postTypePart`), which `<str-dashboard>` passes.
- A component registered as a stub is loaded before its first element is drawn.
- Shown as errors in the element:
  - an element type without a component;
  - an element inside itself or nested too deep;
  - an action that failed or was refused;
  - a loop of state changes that was stopped.

- **Kept state** (`persist`, #713): with `persist` (a target by JSON Pointer, e.g. `mergePersist`'s) and `keepPage` (`{ key, name? }`: `keptPageKey` of `@stufftr/render/persist`, which `<str-dashboard>` passes, and its name for the user), the root state at those pointers is read back and kept (`keepState` of `@stufftr/render`) through `@stufftr/local`'s keepers and the user's choices (`keepPlaces`, `readKeptValue`, `writeKeptValue`): at the first change that would leave this device the user is asked once about all the page's values, in a `<str-keep-prompt>` added to the page when there is none, naming each `messages.keptValue(page, pointer)`.
  A value that couldn't be kept (this device's storage full, a value too long for a group space) is said above the page until it is kept again, with why: "Couldn’t save … : it will be gone when you close the page (…)" (`messages.unsaved`, part `warning`, #705).
- **Relays the spec names** (#705): `manifestRelays` (attribute `manifest-relays="false"`) turns them off, here and in the posts and manifests inside; unset, `/host/manifestRelays` or the root element's `manifestRelays` decides. The reader's device decides the rest (`namedRelaysOnDevice` of `@stufftr/local/browser`, passed to render as `ctx.manifestRelays.onDevice`): asked about by default, the relays not answered yet are a `<str-tick-list>` above the page, which says parts may be missing, with one Remember button (`<str-relays-ask>`, internal, also for parts that find relays only by themselves, `/relays-ask`; ticked: connect, the others: don't; `messages.relaysAsk`, `relaysRemember`; no parts, so a theme doesn't style the question); an answer redraws the page.
  Relays the site lists itself, in `relays` on the element it places (`<str-dashboard src="…" relays='["wss://relay.example"]'>`, `<str-post>`, a feed), aren't asked about, for the page and everything drawn inside it; `relays` a spec sets on what it places never count.
  When what a link (`naddr1…`) names isn't found (`<str-dashboard src>`, `<str-post address>` or `post-type`), the element asks the same about the relays the link names and loads again once one is allowed (`messages.linkRelaysAsk`, `relaysRemember`; not with `manifestRelays: false`).
  An allowed relay may get what the reader picked in the manifest and it keeps (`persist`), except values shared with a group (`community`).
  `<str-post>` and `<str-dashboard>` pass their `manifestRelays` to the `<str-render>` inside.
- **Publishing from a spec's own controls** (review on #705): `publish` from the post's own Publish runs as it is; from any other control the spec draws, `<str-render>` asks first in a `<str-confirm-dialog>` with the events to sign (`messages.publishAskTitle`, `publishAskMessage`, `publishAskConfirm`), and in a post being shown (view mode with `/host/event`) it refuses (`messages.publishInView`).
  When the values change while the question is open (the page's data came), it asks again with the new events (`publishAskAgain`), so what is signed is what was shown.

Properties: `spec`, `host`, `state` (merged over the spec's at the start; later changes are written to state), `components` (default: `registryLookup`, the registered components), `handlers`, `functions`, `checks`, `messages` (`DEFAULT_RENDER_MESSAGES`), `post` and `output` (from `loadForRender`), `publishing` (`PublishSettings`: `PublishRequest` without the post, its values and `output`), `publisher` (default `publishPost`), `persist`, `keepPage`.
`runtime` is the root scope's `createRuntime` result; `scopeRuntime(key)` is a post's or dashboard's.
A prop an element was given and isn't any more (a field's `error` once fixed) gets the element's own value back: its class's default, as a new element has it, or no attribute (`setGivenProperties` and `elementDefault` of `@stufftr/json-render-lit/web/element-props`; `@stufftr/react`'s wrappers use the same rule).
Event: `str-state-change` with `{ changes, state, scope }` after a scope's state changed (`scope`: the tree key of a post or dashboard, `''` for the root).
Parts: `container`, `error`, `warning`, `button`, `primary`.

### `<str-post>`

<!-- #region str-post -->
The element of `StrPost`.
It loads the renderer (`<str-render>`, `<str-compose-linked>`, and with them `@stufftr/render`'s runtime and json-render) the first time a post is shown, so a page that only registers the components loads none of it.
`<str-render>` places the post's children inside it; it adds:

- in compose and edit mode, the Publish button (Save changes in edit mode) and how publishing goes;
- in view mode with an `event`, an `address` (or the post's versions as `.events`) and nothing inside, the post, an entity page (#698): its post type's body (`postType`, else the one the event names: its manifest's `a` tag, else its manifest label, else its kind's) drawn with the post's values in its scope (`/post/…`) and the page as `/host/event` (`hostEventOf`), so its fields show their views and its lists the posts linking the page, inside a `<str-compose-linked>` for their "Add".
  Around it is the post's card, `<str-post-card>`: its author and time, the private-space badge, the event's actions and the ⋯ menu in the header (parts `card`, `header`, `avatar`, `badge`, `content`); its source line; its linked posts; the update comments applied to it (`.interactionEvents`, from its author, the people it names as organizers and `trustedEditors`) and others' suggested changes, which the viewer can show applied (the card fires `str-post-suggestions`, `{ accepted }`); the raw data with `show-tags` or `show-kind`; an Edit button with `editable`.
  What its edit publishes shows at once, before the app passes it: the update comment among the replies (the author's applied, someone else's a suggestion), a replaced addressable post as the version shown, among the others' it had, also over the `events` and `shown` the app gave until it passes a later one.
  The ⋯ menu has "Edit" ("Suggest changes" where the signed-in reader didn't write the post) for every post whose post type is known (part `edit`; `hideParts: ["edit"]` or `no-edit` around it leaves it out), which opens the editor below the post and brings it into view (with `editable`, a card without the menu has a button for it); a manifest opens in the [manifest editor](#writing-a-manifest-stufftrwebmanifest-editor), somebody else's as the reader's extension of it.
  "Copy event JSON" is "Copy JSON" there and copies the manifest itself (#944).
  An open page has the same menu with `<str-dashboard menu>`, texts by `.menuMessages`; for a draft, or a page given as `.manifest`, it is the menu of the event it would be: "Event to publish" instead of the raw data, and nothing to embed or delete yet.
  The ⋯ menu of the reader's own post has "Delete…" (part `delete`; Q40.4 on #560): after a confirmation (`<str-confirm-dialog>`), a NIP-09 deletion request is published where the post is, to the relays or the private space it was shared in (`deletePost` of `@stufftr/posts`), the menu fires `str-post-deleted` (`{ event, deletion }`), and the card shows `deleted` (part `deleted`) in its place; when it fails the question stays open with the reason (`deleteFailed`).
  The menu's texts: `deletePost`, `deleteHeading`, `deleteMessage`, `deleteConfirm`, `cancel`, `deleted`, `deleteFailed` (`menuMessages`).
  With `thread`, its comments and reactions too: it is drawn by `<str-post-address thread>` (`@stufftr/web/address-view`), a feed of the one event (by its address, or by its id when it isn't addressable), with the post's `showTags`, `showKind`, `trustedEditors`, `manifestRelays` and `menuMessages`; its `hideParts` apply from around it.
  Feeds, threads, comments and `<str-post-address>` draw each event this way.
  The same post type can show in several places of a page, each with its own state;
- with `postType` (attribute `post-type`), that post type's body, loaded with `loadManifestAt` and drawn in its own `<str-render>` (while a manifest it extends isn't found, it says so with "Try again" instead of a form with fields missing); in compose or edit mode with an `event` and no `postType`, the post type the event names, else its kind's; composing with neither, and nothing placed inside, a kind 1 note (the standard kind 1 post type).
  It is drawn with `values`, else the event's values: its kind's reader's (`readerForKind(kind).values`, e.g. a wiki page's infobox), else `valuesFromEvents` (in view mode `viewValuesFromEvent`, without what its text already shows). With an `event`, its versions (`events`, else the event) are the page, `/host/event`, also while editing it.

Publishing a post reads, from its `StrPost` and the posts around it (`postSettings` and `postPublisher`): `format` (the `publishFormats` entry; editing, by default the one that writes the event's kind), `replyTo` (the event replied to and its root, `buildReplyTarget` of `@stufftr/posts`), `dTag` (`d-tag`: the d-tag of the addressable event published; default, editing an addressable `event`, its `d` tag: a new version of it), and `space` (a private space's id, `''` for everyone; by default a private post's space when replying to it): the post is then published in that space.
A `postType` that is a published manifest's address (`30078:<pubkey>:<d>`) is linked from the events published (their `a` tag); an app's own ids aren't.
Instead of `postType`, `.manifest` gives the post type as written (an envelope, e.g. the manifest an editor is writing, #560; a flat manifest, without a body to draw, is ignored): it is registered under a ref of the post's own (`str-post-manifest-<n>`) and drawn as its `postType`, again whenever it changes, and taken back when the post leaves the page (`unbindManifest`); with a published manifest's address as `postType` that address still finds the published manifest for the rest of the page, and the post's events link it (`manifestAddressOf`, #705).
One send button publishes (#721): "Publish" (or "Save changes"), with ▾ for its options when it has any (`<str-split-button>`): publish now (without the time, if one was chosen), "Publish at…", "Save draft", "On Wi-Fi only" (with `upload-later`: one setting with the media field's checkbox, which "Add media", paste and drop in the text follow too; `messages.onWifiOnly`), and where it goes, everyone or each open private space (`addSpace`).
The chosen space shows on the button ("Publish to Prague punks"); the default is the post's `space`, else its page's group (`/host/space`, the reader's "Shared with" choice on a dashboard) when that space is open here, else everyone.
An edited post stays where it is.
While a private space is open, media fields and "Add media" offer "Encrypt, for a private space" (#790): the files wait until Publish, which uploads them encrypted for a space (`messages.uploading`) and as usual for everyone. With "On Wi-Fi only" a private post waits in the outbox, and its files are encrypted too. A private post that links files anyone could open says so above the button, and for those on a Blossom server a button asks that server to delete the file, after a question; a deleted file is taken out of the post (`messages.unencryptedFiles`, `UnencryptedFilesMessages`).
The outbox (`setComposerDefaults` sets its defaults for every post): `schedule` offers "Publish at…" (`sendAt`, unix seconds; once chosen the time shows with a button that removes it, and the send button says "Schedule": `messages.schedule`, `messages.clearSendAt`), and a timed post waits in the outbox; `upload-later` offers "Upload later" at file fields, and the post waits until its files are uploaded; `drafts` (on by default) offers "Save draft" (the values saved in the browser outbox, the form's files with them until it is published; `<str-post-feed>` and the agenda show it among their posts, [Drafts](https://stufftr.org/kit/docs/guide/offline)), and `draft-id` names the draft the post was opened from, replaced when saved and removed once published. With `schedule` or `upload-later`, a line beside the send button says how many posts wait and why (their time, Wi-Fi, a private space that isn't open here, or not sent: `messages.waitingPosts`), and opens the queue. What waits is sent on every page that shows a post, also before the page knows who is signed in, except what still has to be signed (`setComposerDefaults({ sendWaiting: false })` leaves that to the app).
The Publish button publishes with `publishPost` of `@stufftr/posts`, plugins' publish hooks included (actions that publish linked pages, after-publish steps); an app that wants the unsigned event or to publish itself sets `publisher` (a function receiving `{ post, values, ... }` and returning `{ events, afterPublishErrors }`).
While publishing it shows the running step (uploads, linked pages, signing), waits for running uploads, says when it waits for the signer, and "Published, but: …" for after-publish steps that failed (`DEFAULT_RENDER_MESSAGES`).
Events: `str-post-loaded` (`{ found, manifest, values }`, in view mode, not bubbling: whether the post and its post type could be loaded, and with what it is drawn), `str-post-published` (`{ events, afterPublishErrors }`), `str-post-queued` (the outbox item, instead of `str-post-published`, for a post that waits in the outbox), `str-post-status` (`{ state, message?, sendAt? }`), and `str-state-change` from the post type's `<str-render>` with the values as typed.
Consent (#598): next to Publish, the summaries of the actions that sign events of their own and the tickboxes of the post type's settings that send data elsewhere; at a field, its settings that send data before Publish (before first use), and why it's off without one. The field's input, "Add media", paste, drop and completions work with the settings that are ticked, as does what is added after a change; publishing runs with the author's choices and the post type as agreed to.
In the post's top right corner, as in view mode, is a ⋯ menu (#691; the first field's label wraps before it, `--str-corner-space`; `hideParts: ["menu"]` leaves it out): the queue and drafts on this device, Embed / Share, and packages' `composer-menu` items such as AI fill, which get the post as their `composer` (its post type, and `restart(values)`, which starts it again with those values); a draft opened from the queue opens in it, and while one is open "Delete draft…" removes it from the outbox after a confirmation and starts the post anew (`deleteDraft`, `deleteDraftHeading`, `deleteDraftMessage`); a queued post is removed in the queue.
`shareIntoPost({ text, files }, { postType })` opens a post's form with what was shared from another app in it (default a note); offer it as a share action (`registerShareAction` of `@stufftr/pwa`), as `shareIntoChat` for chats; with `ownPostTypeSearch` of `@stufftr/render/manifestSearch` as its `search`, into one of the reader's own post types.
From the page's own code: `openComposerItem(post, 'ai-fill', { text })` opens an item of it (false when it isn't there; `hasComposerItem(id)` says whether the app has it at all), `addFilesToComposer(post, files)` puts files into the post's media field.
Its Form / JSON switch (#560) shows the post's values as JSON instead of the form (part `json`; `messages.jsonHint`, `notJson`, `jsonRefused`, `jsonUnknownKeys`, `jsonOtherKind`; the menu's `asForm`, `asJson`): editable and pasteable, each change that parses to an object fills the form, and the fields' errors are listed under it. A pasted event of the post type (`kind`, `tags`, `content`) fills the form as editing reads it (`valuesFromEvents`); one of another kind leaves the form unchanged. Keys that aren't fields are named, and the other values still fill the form. A `jsonCodec`'s `fromJson` gives a `Result`: JSON it refuses (the manifest form's without a `body` list) is said, and the form keeps its values.
A `jsonCodec` (`JsonCodec` of `@stufftr/render/manifestForm`, on the post or a post around it) shows the values otherwise: `manifestFormJson(form)` shows the manifest form's values as the manifest itself.
Its "Event to publish" opens the events Publish would send now, unsigned (no id or signature yet; `unsignedEvents(post)` of the post's JSON module), or the fields' problems while it can't (the menu's `unsignedEvent`, `unsignedHint`); a post with a `publisher` that has `unsigned(request)` shows what that gives instead (e.g. `manifestPublisher`'s manifest event).
These are read from the `StrPost` and the posts around it, so they are set on the `StrPost` that draws a post type.
A post type with more than one format to pick (`publishFormats` not marked `userSelectable: false`) shows "Publish as" above Publish (`messages.publishAs`): the formats as `<str-segmented>` (buttons, or a select when there are more than 4 or their labels don't fit), with the picked format's `description` under it; the pick sets its `format`, the one set on the `StrPost` around it is picked first, else the default.
A field with `formatPicker: true` (a `StrDate`) shows the choice itself, above its input, instead.
Name formats by what they do ("Public post", "Only the review", "Both") and put the kinds in their descriptions.
The reply context (`replyTo`) shows above the post type whenever it is set: the `reply` part, which `hideParts` can leave out (a feed's reply box does, as the thread shows the context); `replyTo.editable: true` lets the author edit it while composing or editing (in view mode it isn't drawn) (`PostReplyTo`, dropped before publishing; `messages.replyTarget`, `ReplyTargetMessages`).

```js
// A reply to a note; `buildReplyTarget(event)` of `@stufftr/posts` makes this from the event
document.querySelector('str-post[mode=compose]').replyTo = {
  replyToEventId: '<parent id>',
  replyToPubkey: '<parent pubkey>',
  rootEventId: '<root id>',
  rootPubkey: '<root pubkey>',
  editable: true, // the author may change the context shown above the post
};
```

`@stufftr/web/post` defines `<str-post>` alone, for pages that only show or compose posts: the renderer (json-render and Zod) loads when the first post draws.
`@stufftr/web/posts-around`: `postsAround(element)`, the `StrPost`s an element is drawn in across shadow roots, innermost first, for a part that reads their settings (`hideFields`, `readonlyFields`, …); `drawingRender(element)`, the `<str-render>` drawing it (`DrawingRender`: its `post`, `host` and `runtime`), `drawnMode(render)` (`compose`, `edit` or `view`), `followDrawing(element, onChange)` (that drawing for a Lit element, `onChange` called when it is placed and when the values change), and `postValuesOf(render)`, the post's values in it as published; it defines no element.

`@stufftr/web/row-visibility`: `hiddenInRow(element, fields, row, index, values?)`, the ids of a group's fields their `visible` hides in one row, for an element that draws rows itself (`$item` is the row); it defines no element.

Properties: `mode`, `postType`, `manifest`, `jsonCodec`, `event`, `format`, `replyTo` (`PostReplyTo`), `dTag`, `eventTitle` (the events' `title` instead of the title template's; `<str-wiki-slug>` sets it with `dTag`), `readonlyFields` (fields shown with their value, not editable; attribute `readonly-fields`), `extraTags` (`tagname:value, …` added to every event; attribute `extra-tags`), `space`, `schedule`, `sendAt`, `uploadLater`, `drafts`, `draftId`, `aiDraft` (an AI filled in parts: published with the label of ADR-0029, shown on the card as "Drafted with AI, checked by the author"; new versions keep it), `values`, `address`, `events`, `thread`, `editable`, the card's `interactionEvents`, `trustedEditors`, `linkedEvents` (default: fetched by its post type's kinds), `showTags`, `showKind`, `hideParts` (parts left out, `POST_PARTS` of `@stufftr/render/postParts`: the card's `card`, `author`, `private`, `actions`, `menu`, `source`, `manifest-note`, `linked`, `updates`, `suggestions`, `raw`, `edit`, `comments`, and the form's `header`, `format`, `reply`; set on the element it replaces `/host/hideParts` and the manifest's own, see [the manifest reference](https://stufftr.org/kit/docs/reference/manifest)) and `menuMessages`, `hideEmpty` (default `true`: in view mode the field frames inside leave out empty fields; `false` shows them, as does the manifest's `hideEmpty: false`), `hideFields` (attribute `hide-fields`: field ids not drawn in any mode, neither view nor input, e.g. what the page around it shows already or what a preset fills; they are still published with their value and in its values; a required one hidden with no value refuses publishing at the post, `messages.hiddenRequired`), `standards` (attribute; off by default: show above Publish what the values would publish that the NIPs don't define, for whoever writes the post type, e.g. an app's own preview while a post type is made; set on a `StrPost` that draws a post type, the post inside shows them), `standardsWarnings` (set by `<str-render>` as the values change while `standards` is on: those warnings, listed above Publish with `messages.notStandard`; `standardsWarnings(post, values, format?)` of `@stufftr/posts`), `noSimilar` (attribute `no-similar`; off by default: doesn't look for posts that may be the same one, in the form and before publishing; the attribute also works on anything around the post, e.g. `<body>`), `publishNote` (a line above Publish saying what it will do, part `hint`; `editManifest` sets it), `relays`, `manifestRelays` (`false`: relays its post type names aren't used, #705), `publisher` (publishes the post's values instead of `publishPost`, as `<str-render>`'s; the card's inline editor uses it to publish a kind 1 note's or someone else's edit as an update comment), the post's contract (`rules`, `output`, …, read by the loader and publishing), `messages` (`DEFAULT_POST_MESSAGES`, and the card's: raw data, Edit, suggestions and source line).
Post presets set these properties by name: `applyPreset(post, preset?, shared?)` (the one applied last wins; none clears the values, so an edited event shows; a preset's own JSON isn't kept in drafts, which keep its fields) and the options form `postOptionsManifest(postType?)` (with `postOptionsFromForm(value, postType?)`, `postOptionsToForm(options, postType?)`, `presetOptions`, `presetPost`; `render/postPresets.ts`), generated from the element's declared properties as a contract (`postOptionsSchema(postType?)`) and made a form by `@stufftr/render`'s `propsForm` like any component's props (`postOptionsForm`) without the per-post ones (`NOT_PRESET_OPTIONS`; an outbox option the page turns on, `setComposerDefaults`, is written `false` when unticked), so a new property shows up in every app's preset form.
Publishing also follows the device's advanced mode (`advancedMode()`).
When a kind publisher's check couldn't tell whether the post may be published (a relay didn't answer, e.g. whether a new wiki page's name is taken), `StrPost` asks the author in a dialog (`messages.uncheckedTitle`, `messages.publishAnyway`; Q23 on #698); a check that refuses is shown like any refusal.
A new post that may be there already (calendar events) is asked about the same way (`messages.similarTitle`); `noSimilar` turns that off.
`loadPostAt(address, relays)`, `postView(events, post)` (its values and `/host/event`), `newestVersion(events)`, `postTypeRefOf(event)` (the post type it names) and `postTypeFor(event)` (that, else its kind's: `kindPostType` of `@stufftr/manifest/kindPostTypes`, so an event without a post type, a kind 1 note too, is drawn from a spec) are that part without the element (`@stufftr/render`).
`loadPostPage({ address, events?, shown?, values?, postType?, relays? })` loads it all as the element does: the versions (a domain's kind reader's, `@stufftr/plugins/kindReaders`, e.g. every author's version of a wiki page), the shown one (the reader's pick, else the newest), its post type and its values; `null` when either can't be loaded.
`withUpdateComments(page, { interactionEvents, trustedEditors, accepted })` (`@stufftr/render/pageUpdates`) applies the update comments to it.
Parts: `container`, `button`, `primary`, `message`, `error`.
<!-- #endregion str-post -->

### `<str-post-feed>`

<!-- #region str-post-feed -->
Posts from relays, newest first, each drawn as `<str-post>` draws it.
Filters go straight into the relay `REQ` (see [Filtering in the CDN docs](https://github.com/stufftr-org/kit/blob/main/packages/cdn/README.md#filtering-str-post-feed)).

#### Attributes

- `kinds` - JSON array of event kinds (e.g. `"[1, 30023]"`)
- `authors` - Whose posts: pubkeys (hex or `npub1…`), addresses of lists of people, or both, as a JSON array or separated by commas, e.g. `authors="30000:<pubkey>:scene"` (see [authors from lists](#authors-from-lists))
- `ids`, `since`, `until`, `limit`, `search` - Standard filter fields
- `filter-tags` - Tag filters as a string (e.g. `"#g:u09tvw"`); `tagFilters` takes an object
- `filters`, `place` - [Filters](../../MANIFEST.md#filters) of which a post matches any, with `$list`, and a [place](../../MANIFEST.md#a-place); `filters` replaces `authors` and the tags, which are short for one filter. `within` (property) holds for all of them, not shown to the reader
- `replies` - Notes that answer a post which isn't in the feed too. Without it they are left out; answers to a post of the feed are under it, and a feed that asks for answers (`ids`, `links`, `#e`, `#a`) shows them
- `manifest-ref` - Address of a published manifest to render posts with
- `show-tags` (or `show-kind`) - Show each post's collapsed "All data" section
- `comments-enabled`, `reactions-enabled` - Comments (kind-1 replies to notes, NIP-22 comments on other kinds) and reactions (NIP-25, with `k` and, on addressable events, `a`)
- `exclude-fields` - JSON array of field IDs to hide
- `editable` - Edit button on posts whose "⋯" menu is hidden, and what edits in place, such as "Enhance with AI" on events
- `hide-menu` - Posts without their "⋯" menu (see `<str-post>`); `menuMessages` overrides its text
- `filter-bar` - The reader can remove and change its filters ([removable filters](#removable-filters)); `lockFilters`, `hostLockFilters`, `filterMessages`

#### Authors from lists

`{ "$list": "<address>" }` in a filter stands for what is on a Nostr list, so an app's trusted publishers can be a list others maintain instead of hard-coded keys: [Filters](../../MANIFEST.md#filters).
`authors` takes a list's address directly.
The newest versions count; the feed loads again when one changes.
Public items are read, and on the reader's own lists the private ones too, once it is known who is signed in: their signer opens them (NIP-44; it may ask).
Whoever else sees the page gets the public ones. The relays asked for the posts see whose they are.
In code, `resolveLists` of `@stufftr/signer` reads one.

`<str-post-gallery>` (`@stufftr/web/gallery`) is the same feed shown as its posts' photos and videos (`<str-media-gallery>`; import `@stufftr/plugin-media/stub` or `/web` so it loads); `self` (an address or event id) puts that post's own media first.

#### Removable filters

With `filter-bar`, a feed says which posts it shows, a line for each filter with "and" and "or", and the place; the reader can remove (×) any value and add one, to see beyond a community: people, topics, calendars, what the posts are about (`links`), post types (`postType`, `manifests`), in an agenda who goes (`rsvp`: the reader, the people they follow, or somebody; going, maybe or both, also changed beside its chip) and the place, which they find by name.
What few need is folded away under "Details": kinds, times, a search text, and what the page sets for all of its filters (`within`), which can't be removed.
A filter whose last value is removed goes, unless it is the only one: then all is shown.
The reader's change is the feed's own: its props stay as given, and "Reset to the community" goes back to them.
While the reader has widened it, the spam filter (`filterSpam` of `@stufftr/posts`; the web of trust of #571 registers it) is on, and the reader can turn it off.
`lockFilters` (`true`, or names: `authors`, `topic`, `calendar`, `links`, `rsvp`, `postType`, `kind`, `post`, `text`, `time`, `area`) is the manifest's lock and `hostLockFilters` the host app's, which wins; a locked filter has no ×.
`filterMessages` overrides the bar's text (`ListFiltersMessages`).
On a page, `StrFeed` and `StrAgenda` show the bar, and the host app locks them with `/host/lockFilters` (`<str-dashboard .host=${{ lockFilters: true }}>`).
`<str-list-filters>` (`@stufftr/web/list-filters`) is the bar itself: `.scope`, `.override`, `.within`, `.filters`, `.locked`, `spam-off`; it fires `str-scope-change` (`{ override, spamOff }`); parts `container`, `button`, `input`.

#### Properties

- `relays: string[]` - Relays to read from.
  Default: when `authors` is set (up to 10), their NIP-65 relays plus the default relays, so posts published only to the authors' own relays are found; otherwise the default relays
- `manifest`, `commentManifest`, `reactionOptions` (the reactions with a button of their own; 🙂 after them has all emoji), `filters` (advanced: several REQ filters)

#### Events

- `str-post-interaction-published` - A comment or reaction was published

#### Example

```html
<!-- Feed from specific authors (read from their own relays) -->
<str-post-feed authors='["pubkey1", "pubkey2"]' kinds="[1]" limit="20"></str-post-feed>

<!-- Feed with a hashtag filter -->
<str-post-feed kinds="[1]" filter-tags="#t:nostr" limit="10"></str-post-feed>
```
<!-- #endregion str-post-feed -->

### `<str-dashboard>`

<!-- #region dashboard -->
A page of components, given inline (`.manifest`, or JSON in the `manifest` attribute) or by its address (`src`: `30078:…` or `naddr1…`), drawn by a `<str-render>` of its own.
The host's context is kept current: `/host/user`, `/host/signedIn` (the signer's known key) and `/host/screen` (the window's size); `host` adds to it (`mode` is `view` unless it says otherwise).
`pageHost(given)` and `watchPageHost(changed)` are that part, for an app's own renderer.
`manifestRelays` (`false`: the relays the page names aren't used, #705) goes to its `<str-render>`.
When a post is published on the page (`str-post-published`), its lists load again: every element placed on it that has a `refresh()`, but not the one the post came from.
They draw the posts of the page's own forms with them, also while the page isn't published (`.envelope` of the list: post types as written, one or several).

The state at the manifest's `persist` pointers is kept between visits ([manifest reference](https://stufftr.org/kit/docs/reference/manifest)), under the page's address (`src`) or, inline, the manifest's id; `persist` set on the element (any registered target but `nostr` by pointer, `null` keeping one in the page only) wins over the manifest's per pointer; `community` goes to the group space the host names (`host: { space: { id, name } }`, a space the page opened with its keys: `ensureCommunityKeepers` of `@stufftr/local/browser`, called for you), where the members see it; a target nothing keeps in falls back (`community` to the private space while sync runs, else this device), and the user has the final say: asked before anything leaves the device, they may keep it on this device, and `<str-kept-settings>` (`@stufftr/local/web/keep`) lists their choices to change.
Such a page shows where those values go, above it: `<str-kept-place>` (part `kept-place`), "Shared with: `<group>` ▾" with the host's space preselected, a picker when several group spaces are open, else "Your private space" or "Only on this device"; the reader's choice becomes the page's `/host/space`, so its posts default to the same group (#721). Choosing another group reads the page's community values again from it (its values there, else the page's own), and another member's change shows while the page is open, unless the reader's own change is still waiting (ADR-0025).

Sections (#696, Q35): the page's `StrSection`s, with the navigation the manifest placed (`StrTabs`, `StrMenu`, or none: a long page).
- `section`: show only those sections (one id, a list, or ids in the attribute separated by commas or spaces), with what is inside them; a navigation lists only those it holds; empty shows everything.
- `no-nav`: the page's own `StrMenu` is left out (its first section shows, or the one of `section`), for an app whose menu lists the sections, e.g. `<str-app-nav>`.
- `str-sections` (`SectionsDetail`: `{ sections, inView }`, each section `{ id, label, icon?, parent? }`): fired when the sections or the one in view change, so an app shell can build its own navigation (#718).
- Anchors, on unless `anchors="false"` (e.g. several dashboards on one URL): `#<id>` opens that section (every navigation it is in chooses it, as if picked, so a bound `selected` follows) and scrolls to it, also when the hash changes; once the reader scrolls or picks, the URL follows the section in view (`history.replaceState`, #654), only while the dashboard covers the reading line (a third down the viewport) and the hash is empty or one of its sections, so the page's other anchors and an app's hash routes stay (`anchorFollows`).

Properties: `src`, `manifest`, `relays` (other relays load the page again), `host`, `persist`, `keepAs` (`keep-as`: the name the values are kept under instead of the address or id, for a manifest the user saved, whose id another may have too), `section`, `space` (the id of a private space that is open here: the page runs in it, as with `host.space`), `anchors`, `messages` (`DEFAULT_DASHBOARD_MESSAGES`).
`.state` is the page's state now; `str-state-change` comes from it when it changed.
Parts: `container`, `message`, `error`.
<!-- #endregion dashboard -->

### `<str-app-nav>` (`@stufftr/web/app-nav`)

An app's menu, made from the manifests of its pages (#718): each page is an entry, its sections the entries in it.
There is nothing to list by hand: a page that gets a section gets a line in the menu.

```ts
import '@stufftr/web/app-nav';
import '@stufftr/chat/menu'; // a section with the chat list shows the chats

nav.pages = [
  { id: 'chats', icon: '💬', manifest: chatsPage },
  { id: 'gigs', src: '30078:<pubkey>:stufftr:gigs', actions: [{ id: 'remove', label: 'Remove' }] },
];
nav.entryProps = { 'str-chat-list': { chat } };
nav.addEventListener('str-menu-open', (e) => {
  nav.selected = e.detail; // { page, section?, item? }: the app shows it
});
```

- `pages` (`NavPage`): `id` (the app's own), `manifest` or `src`, and optionally `label` (instead of the manifest's name), `icon`, `actions` (the app's items in its "⋯" menu) and `sections` (those of the open page, from `str-sections`: a page may show some only at times).
  A page with one section is one line.
- A section that places a component registered with `registerMenuEntries` (`@stufftr/plugins/menu`) shows that component's own entries. They are plain data and the menu draws them: an entry with `children` as a tree, another as a row (picture, `detail`, `time`, `count`), each with its own "⋯" items. While the section is folded, its line shows what they count. `entryProps` are the component's properties, by its id.
- An entry can have a manifest of its own (`MenuSource.manifests`), as [a group's](https://github.com/stufftr-org/kit/blob/main/docs/guide/app-menu.md#a-group-s-own-manifest): the menu shows the entry once, as that manifest with the entry in it. `str-menu-open` then has its `src`, and `space` where it runs in one.
- The search box filters pages, sections and components' entries. "New" beside it finds what isn't in the menu yet: people, where the chats are in it (picking one starts a chat; a button there starts a group or community), so the chats have no "New chat" of their own, and what searches registered with `registerMenuSearch` find (`manifestMenuSearch` of `@stufftr/render/manifestSearch`, an app's own).

- A page can do without a manifest: `{ id: 'chats', label: 'Chats', entries: ['str-chat-list'] }` names the components whose entries it shows. The code that reads manifests loads only when a page has one.
- `flat` shows one page as a plain list: its name, the header and the slots in one line, nothing to fold or pin. `<str-chat-list>` is this menu, flat, with the chats.
- Pins: pages and sections are pinned in the menu (`pinned`). What a component's own entries have pinned (a chat, a channel) it keeps itself; the menu shows both at the top, and each stays in its place too.
- `posts`: the app shows a post that is opened, so any published post can be pinned: while the menu is on the page, posts' "⋯" menus have "Pin to the menu" (`no-pin` on a post or around it leaves it out), with a name and until when: until it is unpinned, for a week, or until the event it is about is over. Such a pin is `{ post, label, until? }` in `pinned` (`post`: its address or id, `until`: Unix seconds), and a click on it opens `{ page: '', post }`.

Properties: `pages`, `flat`, `selected`, `posts`, `pinned` (keys, `navKey(page, section?)`, and posts), `folded` (by key), `added` (addresses of the manifests the reader added; unset, the menu doesn't offer it), `entryProps`, `relays` (for `src`), `messages` (`DEFAULT_APP_NAV_MESSAGES`).
In a manifest: `StrAppNav`, see [the guide](https://github.com/stufftr-org/kit/blob/main/docs/guide/app-menu.md#in-a-manifest).
Events: `str-menu-open`, `str-menu-select` (what is open as values: `{ chat, manifest, section, space, post }`), `str-menu-found` (`{ search, result }`, by a registered search in "New"), `str-menu-pin` (`{ pinned }`), `str-menu-added` (`{ added }`), `str-menu-fold` (`{ folded }`), `str-menu-action` (`{ page, action }`). The menu keeps nothing: the app keeps pins and folds with its settings.
Slots: `start`, `end`, beside the search box.
Parts: `header`, `input`, `content`, `button`, `item`, `badge`, `message`.

### Writing a manifest (`@stufftr/web/manifest-editor`)

<!-- #region manifest-editor -->
Writing a manifest, a post type or a page, is composing a post of the manifest form (#560, Q40.2): its keys are fields (`manifestForm` of `@stufftr/render`), its body the `spec` field of `@stufftr/plugin-spec` (load `@stufftr/plugin-spec/web` with the built-in fields).
The editors are entries of their own, not part of `@stufftr/web/render`, so a page that only shows posts or pages doesn't load them: import them where the page switches to editing.

```ts
import { editManifest } from '@stufftr/web/manifest-editor';
import '@stufftr/plugin-spec/web';
import '@stufftr/web/built-in-fields';

await editManifest(document.querySelector('str-post'), manifest /* none: a new one */, { relays });
```

`editManifest(post, manifest?, { relays, labels, messages })` sets the post's `.manifest` (the form, `manifestFormEnvelope`), `.values` (the manifest's keys and body), `.jsonCodec` (its Form / JSON switch shows the manifest itself, `manifestFormJson`) and `.publisher` (Publish publishes it as its kind-30078 event, `manifestPublisher`: the components' versions recorded, ADR-0024); `relays` (else the post's `relays`, else the user's) are also where the body's field publishes a post type placed inline.
Opening a manifest makes no difference between composing and editing (Q40.6 on #560): above Publish the post says what it will do (`publishNote`), "Publishes a new post type", or "Replaces your post type …" when the signed-in user published one under the manifest's id (`manifestPublishTarget` of `@stufftr/render/publishManifest`), "… is already published as it is" when that one is exactly this manifest (#701), or that it couldn't be checked when too few relays answered; followed as the id and the manifest change (`publishesNew`, `replaces`, `alreadyPublished`, `targetUnknown`, `extendsTheirs`).
Editing or showing an event without a `postType`, the post type it names is found by `loadEventPostType`; when it isn't, the post is drawn with its kind's, below a note naming it (`messages.typeNotFound`, part `hint`, #691).
A manifest's own event is drawn by the manifest of manifests (`MANIFEST_POST` of `@stufftr/manifest/manifestPost`: its name, description and topics), with "Open" where the app answers it (`registerManifestOpener`).
A `<str-post mode="edit">` without a `postType` given a manifest's own event (`.event`: kind 30078 with a manifest's d tag; `manifestOfEvent` reads it) does this by itself (`bindManifestEvent`). So does one whose post type is a manifest it edited before (`editManifest`), so an app can open one manifest after another in the same element.
A composer becomes this editor when it is given a manifest as JSON (its ⋯ menu's JSON: pasted, loaded from a file or dropped, also inside an AI's answer); a post made with another post type opens in that one (#942). `<str-post starts-as-json>` starts there.
"Save draft" keeps a manifest as itself and fires `str-manifest-draft` (`{ address }`): with `followManifestDrafts()` of `@stufftr/posts/browser` the user's drafts are known on the device at the address they will have, so `<str-dashboard src>` and the app menu open them, saying that they are drafts.
Someone else's manifest (the event's author isn't the signed-in user) is written as the user's own extension of it (`manifestExtension`, #701): its id and the author's address in `extends`, so the elements are inherited and the user's edits are written as changes, and Publish says so (`extendsTheirs`) instead of publishing a copy.
It is addressed by the event's d tag, whatever its content's `id` says; signed out it opens as an extension too, and is bound again when the user signs in (#705).
Once the editor has opened a manifest the post fires `str-manifest-editing` (`MANIFEST_EDITING_EVENT`; doesn't bubble): `{ manifest, extending? }`, the manifest as it edits it and, for someone else's, the name of the one it extends, so a page around it shows the same.
The post's own parts do the rest: the fields' checks (the body's issues as the spec field's errors and warnings), "Event to publish" in its ⋯ menu, `str-post-published` and the other post events.
Parents named by `extends` come from the manifests registered on the page (`registerManifestAt`, e.g. an app's examples), then from relays.
Preview it beside the editor with `<str-dashboard .manifest>` for a page, or a `StrPost` with `.manifest` and the mode to try for a post type.
`DEFAULT_MANIFEST_MESSAGES` (`@stufftr/web/manifest-messages`, `ManifestMessages`) are the texts about a manifest being written: each issue as a sentence (`issue`: "The tag “rating” isn’t standard in kind 1 posts (NIP-10)."), components changed since it was written (`outdated`, `migrate`, `migrateFailed`) publishing a post type placed inline (`publishPart`, `partPublished`, `signIn`, `failed`) and what Publish will do (`publishesNew`, `replaces`, `alreadyPublished`, `targetUnknown`).
<!-- #endregion manifest-editor -->

### `<str-compose-linked>`

Opens the composer of a `composeLinked` request in a dialog: put it around the `<str-render>` (or `<str-post>`) of an entity page.
It looks the post type up by id or address (registered, else relays, an id by any author) and opens a `<str-post>` composing it with the pages that have a field in it (`composeLinkedPrefill`); the pages without one are checkboxes above it ("Also show on", part `also`, named by their titles: `loadPageNames` of `@stufftr/posts`), each ticked one an `a` tag.
Publishing closes it, and the lists, numbers and galleries of the pages inside it load again (each element with a `refresh()`).
A post queued in the outbox (its files upload later) says so instead; the lists show it when they load next.
`open(request)` opens it for a request from elsewhere; `composeLinkedHandler(target, host, values)` is `<str-render>`'s handler (`values`: the viewed post's), for an app that builds its own.

Properties: `relays`, `messages` (`DEFAULT_COMPOSE_LINKED_MESSAGES`).
Parts: `message`, `error`, and the dialog's `dialog`, `header`, `button`.

### `<str-aggregate>`

The element of `StrAggregate`: each of `aggregate`'s numbers by its `as`, from `fetchAggregate`.
A count shows as "500+" when `maxEvents` was reached.
It loads again `AGGREGATE_DELAY` (400 ms) after its source stopped changing (a bound filter being typed).
`hideEmpty` hides it when there's nothing to count.
After each load it fires `str-aggregate-change` (`{ result }`), which a spec writes to state with `"result": { "$bindState": "/stats" }`.

Properties: `aggregate`, `postType`, `manifests`, `links`, `authors`, `kinds`, `tags`, `maxEvents`, `hideEmpty`, `relays`, `messages` (`DEFAULT_AGGREGATE_MESSAGES`); `result` (the numbers after a load).
Parts: `container`, `message`, `error`.

### `<str-note-text>`

Plain text as Nostr clients show a note's: links, images and videos, #hashtags and `nostr:` references in place, mentioned people by name.
A click on an image opens it in `<str-lightbox>` (loaded then), with the text's other images and videos before and after.
It is the view of the built-in `textarea` field (`StrTextarea`), so a kind 1 note drawn from its post type reads as it did in the card.

Properties: `value` (the text), `author` (their Blossom servers are tried when an image fails to load), `nostr-link-base` (where `nostr:` references link to; default `https://njump.me/`).
Parts: `media`, and the lightbox's `dialog` and `button`.

