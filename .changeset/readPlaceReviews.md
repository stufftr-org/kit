---
"@stufftr/core": patch
"@stufftr/map": patch
"@stufftr/place-review": patch
"@stufftr/plugins": patch
"@stufftr/web": patch
"@stufftr/cdn": patch
---

New package `@stufftr/place-review`: with its `/components`, feeds, maps and place cards also show place reviews of other apps (kind 30360, as the Marco maps app drafts them): their scores, text and visit. They are read, not published. A kind reader's `place` registers any kind as posts about places. Places on the map whose posts give no name get OpenStreetMap's.

A shown post gives a choice by its label, not its stored value, and labels fields that are only parts of a JSON content (e.g. a café review's WiFi score).
