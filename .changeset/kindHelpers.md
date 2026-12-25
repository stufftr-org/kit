---
"@stufftr/core": patch
"@stufftr/plugin-wiki-entity": patch
---

`@stufftr/core/nostr/address` has `isReplaceableKind`, `isAddressableKind`, `isEphemeralKind`, `addressOfEvent`, `linkAddressOf` and `addressParts`, which every package uses. A wiki entity's address is only read with a full (64-character) pubkey.
