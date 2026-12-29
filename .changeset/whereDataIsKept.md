---
"@stufftr/local": minor
"@stufftr/core": minor
"@stufftr/plugins": minor
"@stufftr/manifest": patch
"@stufftr/render": minor
"@stufftr/web": minor
"@stufftr/ui": minor
"@stufftr/ai": minor
"@stufftr/map": minor
"@stufftr/posts": minor
"@stufftr/chat": minor
"@stufftr/cdn": minor
---

The user chooses where each sort of their data is kept, by path: this device, all their devices, or shared with a group (`<str-store-settings>`, `StrStoreSettings`; ADR-0033). Sync is on by default once someone signs in, on their other devices too without "Unlock", as far as the signer can open it; `autoStart: false` keeps it off until the user turns it on.

Sync parts are gone (`parts`, `setPart`, `secrets`, `setSynced`, `DEFAULT_SYNC_PARTS`, `aiSyncPart`, `presetSyncPart`, `chatSyncPart`, `chatHistoryPart`): packages register their data themselves, an app registers its own with `registerStores`. Users choose again; a key kept on one device stays there. `keptLabel` and the `move` question of a keep prompt are gone too.

A contract names the reader's own data in `stores`, and a prop that takes some of it says `stores: '<name>'` instead of `[PRIVATE]: true`.

Map addresses with a key keep `{key}`; the key is kept apart, as a secret.
