# Manifest Creator Tool

A visual tool for creating and testing stufftr manifests.

**🌐 Live Demo:** https://stufftr.org/kit/manifest-creator/

## Features

- 📝 One editor for post types and pages (#697, Q40.2 on #560): a post of the manifest form (`editManifest` of `@stufftr/web/manifest-editor`, the same parts plain-HTML pages use), its keys as fields and its body as the spec field: the manifest's elements as a tree (add, remove and order children; `visible`, `repeat`, `on`), and each element's props (picked in the tree, or on the page as it is drawn, #947) as a form generated from its component's contract, drawn with the same field components posts use
- 🔍 The manifest as JSON in the editor's ⋯ menu (Form / JSON), both ways; components changed since it was written are warned about at the body, with "Migrate"
- 📐 Panels by width: the editor beside the preview, its tree and element form side by side or stacked by its width; on a phone, Editor / Preview tabs and the field's own Tree / Page / Element tabs
- ✅ Issues while editing, shown at the element: the envelope's checks and the spec against the registered components' contracts
- 🧬 `extends`: what a manifest inherits from its parents, and only its changes written
- 👁️ Preview: one control sets the post's mode (new, edited, shown) with the values typed kept; a dashboard is drawn as written
- 🧪 Test mode (header toggle): events are signed but not published (the log survives a reload); the banner lists them as JSON, each with "Publish for real" (with the logged pages it created or links), and feeds, pickers and the wiki panel include them (uses the signer's `setDryRun`)
- 📤 Outbox (under the composer): drafts ("Save draft"), timed posts ("Publish at") and posts whose photos upload later, kept in this browser; Edit reopens a draft in the composer
- 📚 Example manifests (`lib/manifests/*.json`: posts, reviews, beer/brewery/venue wiki entities, saving places to lists)
- 🧾 Wiki entity manifests: `wikiConfig` on `StrPost`, and the entity type of picker fields (`entityManifest`) and of venue fields' wiki page (`wikiEntity`)
- 🔎 Wiki panel for entity manifests: find an entity, view it, edit it (from the newest or any older version) and publish it with your signer (or into the test log in test mode), browse its versions and find its reviews
- 🌗 Light, dark or the system's theme (the header's `<str-theme-editor mode="compact">`; Customize opens the full editor), for the page and every component in it, kept in this browser
- 🌐 Published post types and pages (Mine, Everyone's): a feed of their kind-30078 events, each as its name, description, version and author (`MANIFEST_LISTING` of `@stufftr/render`); Edit opens one in the editor, which says above Publish whether it publishes a new post type or replaces yours; Delete is in each one's ⋯ menu
- ✨ "Fill with AI" in the preview form's ⋯ menu (`@stufftr/ai/web`): fills it from a text or an image, with your own Claude or Gemini key, kept in this browser
- 🔗 Embed panel: the post type as a snippet for any website, or as a page to share
- 🗂️ Lists on an event's page: `StrFeed`, `StrGallery`, `StrAgenda`, `StrEntities` and `StrAggregate` elements after the fields, e.g. its reviews, photos and videos, gigs, or wiki entities of another type in a role, each with an optional "Add" button

## Usage

### Online

Visit the live demo at https://stufftr.org/kit/manifest-creator/

### Local Development

```bash
cd tools/manifest-creator
pnpm dev   # optional: NEXT_PUBLIC_WEB3AUTH_CLIENT_ID=<your client id> pnpm dev
```

Visit http://localhost:3000/ to access the tool.

User sign-in uses [nostr-shard-signer](https://github.com/saintego/nostr-shard-signer).
Without a client ID it offers Nostr-only sign-in (NIP-07 extension or NIP-46 bunker such as Amber).
We recommend setting `NEXT_PUBLIC_WEB3AUTH_CLIENT_ID` to a Web3Auth client ID: it adds Google/Apple/X sign-in, so people without a Nostr key can start too.
Register it for your origin in the [portal](https://saintego.github.io/nostr-shard-signer/portal/) (localhost cannot be registered).

## Testing

The manifest-creator includes comprehensive testing:

### Run Tests

```bash
# Run all tests
pnpm test

# Run tests in watch mode
pnpm test:watch

# Run tests with UI
pnpm test:ui

# Generate coverage report
pnpm test:coverage
```

### Test Structure

- **Unit Tests**: Located in `tests/unit/`
  - `examples.test.ts`: the example manifests load without issues
  - `creatorFlows.test.ts`: the main flows: create a post type, add fields, add lists, publish
  - `manifestEvents.test.ts`: every manifest converted from format 2 publishes the same events as before (#698), against `manifestEvents.fixture.json`

- **E2E Tests**: Located in `tests/e2e/`
  - `manifestWorkflow.test.ts` - Complete manifest creation workflows
  - `nostrPublishing.test.ts` - Mock Nostr integration tests

All tests use mocked Nostr functionality to avoid requiring a real Nostr extension or relay connections.

## Creating a Manifest

A manifest is an envelope around a json-render spec ([MANIFEST.md](../../MANIFEST.md)); a post type's spec has a `StrPost` at its root, with its fields as children.

1. **Start** from an example, or a new post type.
2. **Add fields**: add a child to `StrPost` and pick its component (`StrText`, `StrStars`, `StrVenue`, …).
3. **Set its props** in the form: its label, where it is stored (`mapTo`), its value's `schema`, `required`, and the component's own options.
4. **Check** the issues and the preview, then publish the manifest (kind 30078) with your signer.
   Publishing (and the event preview) records the versions of the components it uses above `"0.1"` in the envelope's `components` (`recordComponentVersions` of `@stufftr/render`, ADR-0024); with only unchanged components the manifest is published as written.
   A manifest opened (an example, one from Nostr) that records an older version of a component it uses than the app's is warned about in the editor, with "Migrate" where the component registered a migration; while those elements are unchanged, Publish asks first (Q32 on #698, ADR-0024).

A post type in the format:

```json
{
  "$schema": "stufftr:manifest@0.1.0",
  "id": "my-manifest",
  "version": "1.0.0",
  "metadata": { "name": "My Post Type", "description": "Description of what this creates" },
  "body": [
    {
      "format": "json-render@0.24",
      "spec": {
        "root": "post",
        "elements": {
          "post": { "type": "StrPost", "props": {}, "children": ["title"] },
          "title": {
            "type": "StrText",
            "props": {
              "label": "Title",
              "type": "string",
              "required": true,
              "mapTo": [{ "kind": 1, "target": "tag", "tagName": "title" }]
            },
            "children": []
          }
        }
      }
    }
  ]
}
```

## Integration

Compose a post with your manifest in `StrPost` (`<str-post>` of `@stufftr/web`), by its address once published, or registered under its id:

```html
<str-post post-type="your-manifest-id"></str-post>
<script type="module">
  import { registerManifestAt } from "https://stufftr.org/kit/stufftr.js";
  registerManifestAt(yourManifestJson.id, yourManifestJson);
</script>
```

The preview draws the manifest as written with `StrPost`'s `.manifest`, which registers it this way (#560).
Its New post / Editing / Viewing setting is the post's mode: New post composes one, with the outbox and an editable reply context; Editing and Viewing pick an existing post, an entity of a wiki type by its search (with its versions, each to open or edit from) and of any other type from its latest posts.
The event a post would publish, and its values as JSON, are in the post's ⋯ menu.
