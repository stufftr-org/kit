# Your own UI

Every component is built on packages without a UI: no Lit, no React, no DOM.
An app with its own design, another framework or a server uses them directly.

They are listed, with what each has, under [Base, without UI](/reference/packages.md#base-without-ui).
Packages that need the browser but no UI framework have a `/browser` entry; Lit is in `/web`, React in `/react`.

## A post's events from its values

<!--@include: ../../packages/manifest/README.md#coordinate-->

## Publishing as the components do

`publishPost` does what a form's Publish button does: signs the user in if needed, checks the values, builds the events, runs the post's actions and the plugins' publish hooks, and signs and sends:

<!--@include: ../../packages/posts/README.md#publish-post-->

## Reading

Reading events, profiles and relay lists is `@stufftr/signer`'s ([Sign-in](/guide/sign-in.md#in-code)).
`fetchManifestForEvent(event)` (`@stufftr/manifest/lookup`) finds the manifest a post was made with, to show its fields.

Each package's README lists all it exports.
