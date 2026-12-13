# Manifest Creator Tool

A visual tool for creating and testing stufftr manifests.

**🌐 Live Demo:** https://stufftr-org.github.io/kit/manifest-creator/

## Features

- 📝 Visual manifest builder with form UI
- 🔍 Real-time JSON preview
- ✅ Manifest validation
- 💾 Import/Export manifests as JSON
- 🎨 Live field configuration
- 🔗 Automatic event coordination testing
- 🧪 Test mode (header toggle): events are signed but not published (the log survives a reload);
  the banner lists them as JSON, each with "Publish for real" (with the logged pages it created
  or links), and feeds, pickers and the wiki panel include them (uses the signer's `setDryRun`)
- 📤 Outbox (under the composer): drafts ("Save draft"), timed posts ("Publish at") and posts
  whose photos upload later, kept in this browser; Edit reopens a draft in the composer
- 📚 Example manifests (posts, reviews, beer/brewery/venue wiki entities)
- 🧾 Wiki entity manifests: title/d-tag templates, the entity type of picker fields
  (`entityManifest`) and of venue fields' wiki page (`wikiEntity`)
- 🔎 Wiki panel for entity manifests: find an entity, view it, edit it (from the newest or any
  older version) and publish it with your signer (or into the test log in test mode), browse its
  versions and find its reviews
- 🌗 Light, dark or the system's theme (header switch), for the page and every component in it
- 🔗 Embed panel: the post type as a snippet for any website, or as a page to share
- 🖌️ Theme and styling panel: try the three levels of customization of `@stufftr/ui` live on
  the previews (tokens, `::part()` rules, `registerStyles` overrides, unstyled components), copy
  the CSS, and see every shared primitive in light and dark
- 🗂️ Sections editor (`view.sections`): what the page of an event made with the manifest lists, e.g. its
  reviews by manifest, photos and videos, gigs, or wiki entities of another type in a role, each with
  its view and an optional "Add"

## Usage

### Online

Visit the live demo at https://stufftr-org.github.io/kit/manifest-creator/

### Local Development

```bash
cd tools/manifest-creator
pnpm dev   # optional: NEXT_PUBLIC_WEB3AUTH_CLIENT_ID=<your client id> pnpm dev
```

Visit http://localhost:3000/ to access the tool.

User sign-in uses [nostr-shard-signer](https://github.com/saintego/nostr-shard-signer).
Without a client ID it offers Nostr-only sign-in (NIP-07 extension or NIP-46 bunker such as Amber).
We recommend setting `NEXT_PUBLIC_WEB3AUTH_CLIENT_ID` to a Web3Auth client ID: it adds Google/Apple/X sign-in, so people
without a Nostr key can start too. Register it for your origin in the
[portal](https://saintego.github.io/nostr-shard-signer/portal/) (localhost cannot be registered).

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
  - `examples.test.ts` - Validates example manifests
  - `FieldEditor.test.tsx` - Component tests for field editor

- **E2E Tests**: Located in `tests/e2e/`
  - `manifestWorkflow.test.ts` - Complete manifest creation workflows
  - `nostrPublishing.test.ts` - Mock Nostr integration tests

All tests use mocked Nostr functionality to avoid requiring a real Nostr extension or relay connections.

## Creating a Manifest

1. **Add Fields**: Click "Add Field" and configure:
   - Field ID and type
   - UI plugin to use
   - Target event kind and location (content/tag)
   - Validation rules (required, options)

2. **Configure Metadata**: Set field-specific options like:
   - Star ratings: min/max values
   - Enums: available options
   - Geo: default location

3. **Preview**: See live JSON output as you build

4. **Export**: Copy the JSON manifest for use in your app

5. **Test**: The tool validates your manifest structure

## Example Manifests

The tool includes example manifests for:

- Simple text posts (Kind 1)
- Reviews with ratings
- Location-based posts
- Media posts with images

## Manifest Structure

```json
{
  "id": "my-manifest",
  "name": "My Post Type",
  "description": "Description of what this creates",
  "version": "1.0.0",
  "fields": [
    {
      "id": "title",
      "type": "string",
      "uiPlugin": "text",
      "mapTo": [{
        "kind": 1,
        "target": "tag",
        "tagName": "title"
      }],
      "required": true
    }
  ]
}
```

## Integration

Export your manifest and use it with `@stufftr/web`:

```html
<str-post-composer></str-post-composer>
<script>
  const composer = document.querySelector("str-post-composer");
  composer.manifest = yourManifestJson;
</script>
```
