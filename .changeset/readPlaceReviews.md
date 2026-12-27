---
"@stufftr/core": patch
"@stufftr/map": patch
"@stufftr/plugin-venue": patch
"@stufftr/web": patch
"@stufftr/cdn": patch
---

Maps and place cards also show place reviews of other apps (kind 30360, as the Marco maps app drafts them): their scores, text and visit. They are read, not published. Places on the map whose posts give no name get OpenStreetMap's.

A shown post gives a choice by its label, not its stored value, and labels fields that are only parts of a JSON content (e.g. a café review's WiFi score).
