---
"@stufftr/local": patch
"@stufftr/pwa": patch
"@stufftr/chat": patch
"@stufftr/ui": patch
"@stufftr/web": patch
"@stufftr/cdn": patch
"@stufftr/posts": patch
"@stufftr/plugin-media": patch
---

What is kept in the user's private space (a theme, an app's menu) shows once sync is ready and when another device changes it.
"Reload" for a new version of an app always ends in a reload, and new versions are also found while the app stays open.
A chat's draft is a draft of the outbox, as a post's is: it keeps its photos and files (`addDraftFiles`) and syncs with the other drafts, no longer with `chatSyncPart()`; `createChat` takes the `outbox`. `keepFiles` gives what the outbox keeps, and `<str-media-input defer>`, `deferFile` and `deferredFile` are gone.
A synced draft edited on another device keeps its photos. An outbox's listener also hears that something changed `elsewhere`, without an item.
`shareIntoPost` and `shareIntoChat` put what another app shared into a post or a chat's draft, the offer of a more secure chat can be closed, and the two kinds of encrypted chats have different signs.
An app with sync and group spaces no longer reloads itself while it isn't in front (from the CDN).
`StrButton` has the variant `icon`, and `StrChat` the slot `back`.
