---
"@stufftr/local": minor
---

Users can move their synced storage to an Evolu relay of their own, under "Details" in `<str-post-sync>` or with `setRelays(relays)` of `startEvolustrSync()`: add it, and once it has everything, remove the old one. Their other devices follow, and a new device finds it. An app with its own `messages` gets new texts for it (`addRelay…`, `removeRelay…`, `relayProblem`); `details()` says with `hasAll` whether a relay has everything.
