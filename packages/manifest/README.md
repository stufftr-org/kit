# @stufftr/manifest

Everything about stufftr's manifests: the format, `extends` merging, mapping fields to events,
validation, storing manifests on Nostr (NIP-78) and finding a post's manifest. Framework-free: no
Lit, React or DOM, so any app (or a server) builds its own UI on it. It builds on
[`@stufftr/core`](../core/README.md) and uses `@stufftr/signer` to fetch from relays. The format
itself is described in [MANIFEST.md](../../MANIFEST.md).

Every module is its own subpath (there is no root entry):

| Module | What |
|---|---|
| `types` | `NostrPostManifest`, `PostField`, `NostrTarget`, `EventBundle`, … |
| `manifest` | `validateManifest`, parsing, field labels; `resolveManifest` |
| `manifestInheritance` | `extends`: merging a manifest over its parents |
| `manifestMappings` | Which fields go to which kinds and targets |
| `coordinator` | `coordinateEvents`: a manifest and form data → unsigned events |
| `enrichment` | `prepareFormData`: the field plugins' enrichments before coordinating |
| `fieldTypeValidation` | A value against its field's type |
| `enumOptions` | Enum options: values, labels, matching |
| `formJson` | A manifest's form data as JSON Schema, and back |
| `postRoles` | References with a role in posts |
| `eventUpdates` | `update:<field>:<value>` comments applied to an event |
| `nip78` | Manifests as NIP-78 events: d-tags, `a` tags, labels |
| `lookup` | `fetchManifestByATag`, `fetchManifestsByATags`, `fetchManifestForEvent`, the manifest cache |

```ts
import { coordinateEvents } from '@stufftr/manifest/coordinator';
import { fetchManifestForEvent } from '@stufftr/manifest/lookup';
```
