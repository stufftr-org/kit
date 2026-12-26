# @stufftr/plugin-geo

Location field for stufftr: a point picked on a map, kept as a geohash in a `g` tag.
For a named place (a bar, a venue) use [`@stufftr/plugin-venue`](../plugin-venue/README.md).

```bash
npm install @stufftr/plugin-geo
```

## Main entry (no UI)

```ts
import { decodeGeohash, encodeGeohash, geoPlugin } from '@stufftr/plugin-geo';

const hash = encodeGeohash(50.0875, 14.4213, 6); // 'u2fkbn'
decodeGeohash(hash); // { lat, lon } of the middle of that area
geoPlugin.formatValue?.(hash); // '📍 50.08942, 14.41956'
```

| Export | Does |
| --- | --- |
| `encodeGeohash(lat, lon, precision?)` | A point as a geohash. The length says how exact it is: 4 about a city, 6 about 600 m, 8 about 20 m |
| `decodeGeohash(hash)` | The middle of a geohash's area, `{ lat, lon }` |
| `geoPlugin` | The field: checks a geohash, writes it, reads the most exact `g` tag of an event |

## `/web`

```ts
import '@stufftr/plugin-geo/web';

const input = document.createElement('str-geo-input');
input.addEventListener('str-value-changed', (event) => {
  console.log((event as CustomEvent<{ value: string }>).detail.value);
});
document.body.append(input);
```

- `<str-geo-input>`: a map to pick the point on, with a search. `.value` (geohash), `.field`, `.focusPoint` (a geohash the map starts at), `.messages`; dispatches `str-value-changed`.
- `<str-geo-view>`: `.value`, `.field`, `.messages`.

The map and its search ask OpenStreetMap services; the map is [`@stufftr/map`](../map/README.md)'s.

The composer and view load it for post types with a `StrGeo` field once its stub is registered: `import '@stufftr/plugin-geo/stub'` (small: it loads `/web` when needed). The CDN bundle registers it.

## `/react`

```tsx
import { StrGeoInput } from '@stufftr/plugin-geo/react';
```

The elements as React components: their properties are props, their events `on…` props, and each loads when it is first shown ([how](https://github.com/stufftr-org/kit/blob/main/packages/react/README.md#wrappers)).

| Component | Element | Does | Events |
| --- | --- | --- | --- |
| `StrGeoInput` | `<str-geo-input>` | The input of a `StrGeo` field | `onChange` |
| `StrGeoView` | `<str-geo-view>` | A `StrGeo` field’s value |  |

## `StrGeo` in a post type

<!-- #region manifest -->
A `StrGeo` element; `precision` is the geohash's length:

```json
"spot": {
  "type": "StrGeo",
  "props": {
    "label": "Where",
    "type": "geo",
    "precision": 6,
    "mapTo": [{ "kind": 1, "target": "tag", "tagName": "g" }]
  },
  "children": []
}
```

A point is published as its geohash and every shorter one down to two characters, `["g", "u2fkbn"]`, `["g", "u2fkb"]`, … `["g", "u2"]`, so a relay query for an area (`#g: ["u2fk"]`) finds it.
Reading takes the longest.
<!-- #endregion manifest -->

The props of `StrGeo` (`precision`, `defaultZoom`, `allowSearch`) are in [Manifest reference](https://stufftr.org/kit/docs/reference/manifest#component-props).
