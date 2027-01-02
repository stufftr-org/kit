---
"@stufftr/local": minor
---

Loading the user's own events ahead misses none when one relay holds more than another. `precacheOwnEvents` takes `answerOf(relay, filters)`, one relay's events, in place of `query`. Spaced publishing counts a refusal as "a newer version is there" only when the relay says so.
