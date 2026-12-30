# Drafts, offline and sync

Besides the relays, `@stufftr/local` keeps events on the device: posts that aren't sent at once, an offline cache, and private spaces.
Each but drafts is off until the app turns it on; a page without them keeps nothing the user didn't save.
What it means for the people using the app is in [Your data](/users/your-data.md).

## Posts that wait: the outbox

A form offers them with attributes, or every form of the page with `setComposerDefaults` (`@stufftr/web/composer-defaults`):

```html
<str-post mode="compose" schedule upload-later></str-post>
<str-post-outbox></str-post-outbox>
```

- **`drafts`** is on: every form has "Save draft", replies too (`setComposerDefaults({ drafts: false })` turns it off). The values are kept on the device, unsigned, with their photos, which upload when the post is published. `<str-post-outbox>` lists them.
  Feeds and agendas show a draft where the post will be, marked "Draft" and only to its author, with edit, publish and delete; "My drafts" shows only them. One that can't be published yet is above the list, with what is missing. Drafts are added while drawing: they aren't in what `fetchEvents` returns.
- **`schedule`** adds "Publish at…": the post is signed now and sent at that time while the app is open, or when it opens next, on any page that shows a post. A page without posts calls `ensureOutboxRunner()` (`@stufftr/local/browser`) at its start; `setComposerDefaults({ sendWaiting: false })` leaves sending to the app.
- **`upload-later`** offers "On Wi-Fi only" at photo fields: the photos wait with the post and upload on wifi or when the user asks, and the post is published after.

<!--@include: ../../packages/local/README.md#open-draft-->

Beside the send button of a form with either of the last two, a line says how many posts wait and why, e.g. "Waiting: 1 post for Wi-Fi", and opens the queue.

In React: `<NostrPostOutbox onEdit={…} />`.

## Offline

`startOfflineCache()` (`@stufftr/local/idb`) keeps what the user reads anyway, so feeds and posts answer from the device when no relay does.
It keeps the user's own events, what they point to, the people they follow and open conversations, within a share of the browser's storage; the least recently read go first.
An installable app (`@stufftr/pwa`) also keeps the app itself for offline, and receives shares from other apps; see the [PWA README](https://github.com/stufftr-org/kit/blob/main/packages/pwa/README.md) and the [share example](https://stufftr.org/kit/examples/pwa-share/).

## Between the user's devices

`startEvolustrSync()` (`@stufftr/local/evolustr`; `split/sync.js` of the CDN) syncs drafts and settings between the user's devices through Evolu, which sees only encrypted changes.
Each sort of data has a place it starts with, the app can change it, and the user decides (`<str-store-settings>`): this device only, or their other devices too.
Photos never sync: a draft's photos stay on the device where they were added.

## Values a page keeps

A page's state (a reader's theme, a filter they chose) is kept where the manifest proposes (`persist`) or the app chooses: on the device, in the user's private sync, in their Nostr settings, or in a group's space.
The user is asked before a value goes anywhere but their own devices.

Everything above, and the relay helpers and relay health checks, is in the [local README](https://github.com/stufftr-org/kit/blob/main/packages/local/README.md).
