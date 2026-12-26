# @stufftr/plugin-qr

QR codes for stufftr: a `lightning:` invoice, a `bitcoin:` address, a `nostr:` link or an `https:` link as a QR code, made locally (no requests, no image service).
Used by `@stufftr/plugin-payment` (invoices, Bitcoin addresses) and `@stufftr/plugin-links` (links' QR codes), and as the `qr` field plugin.

```bash
npm install @stufftr/plugin-qr
```

## Main entry (no UI)

```ts
import { isQrPayload, qrSvg } from '@stufftr/plugin-qr';

const svg = qrSvg('lightning:lnbc1…', { label: 'Invoice' });
if (svg.success) container.innerHTML = svg.data;
```

| Export | Does |
| --- | --- |
| `qrSvg(text, options?)` | The QR code as an SVG string (`Result`): one path of dark modules on a light square, scaled to any size. Options: `ecc` (`L`, `M` default, `Q`, `H`), `border` (light modules around it, default 2), `label` (accessible name), `dark` / `light` colors (default black on white: codes scan best that way, also in dark themes). Fails with `empty` or `too-long` |
| `qrMatrix(text, options?)` | The modules (`{ size, data: boolean[][] }`), to draw it yourself |
| `isQrPayload(text)`, `qrScheme(text)` | Whether text is a URI with one of `QR_SCHEMES` (`lightning:`, `bitcoin:`, `nostr:`, `https:`), and which |
| `qrPlugin`, `qrTexts(value)` | The field plugin (`check`: text that fits in a QR code) and the texts of a field's value |

Encoding uses [`uqr`](https://github.com/unjs/uqr) (MIT, no dependencies).

## `/web`

```ts
import '@stufftr/plugin-qr/web';

html`<str-qr .text=${'bitcoin:bc1q…'}></str-qr>`;
```

The composer and view load it for manifests with a `StrQr` field (`uiPlugin: 'qr'` in the post they load) once its stub is registered (`import '@stufftr/plugin-qr/stub'`, small: it loads `/web` when needed; the CDN bundle registers it).

- `<str-qr>`: the code, the text under it (long ones, like invoices, shortened in the middle; Copy copies all of it), Copy (`<str-copy>` of `@stufftr/ui`) and a link that opens it: "Open in wallet" for `lightning:`, `bitcoin:` and `nostr:` URIs, "Open link" for `https:` (new tab, `rel="noopener noreferrer"`).
  A tap on the code opens it full screen (large, on white) for scanning with another phone.
  Properties: `text`, `caption` (shown and copied instead of the text, e.g. the address of a `bitcoin:` URI), `show-text`, `show-link` (default true), `messages`.
  The image is a quarter rem a module, at least 12rem, so long invoices stay scannable, and never wider than its container (it shrinks to fit a card).
  Parts: `image`, `text`, `button`, `link`.
- `<str-qr-view>`, `<str-qr-input>`: the `qr` field (`.value`, `.field`; `string[]`, several codes unless `maxItems` is 1).
  The input shows each code under its text box.
- Messages (`QrMessages`, defaults `DEFAULT_QR_MESSAGES`): `qrCode`, `fullScreen`, `openInApp`, `openLink`, `tooLong`, `placeholder`, `add`, `remove`.

## `/react`

```tsx
import { StrQrInput } from '@stufftr/plugin-qr/react';
```

The elements as React components: their properties are props, their events `on…` props, and each loads when it is first shown ([how](https://github.com/stufftr-org/kit/blob/main/packages/react/README.md#wrappers)).

| Component | Element | Does | Events |
| --- | --- | --- | --- |
| `StrQrInput` | `<str-qr-input>` | The input of a `StrQr` field | `onChange` |
| `StrQrView` | `<str-qr-view>` | A `StrQr` field’s value |  |
| `StrQr` | `<str-qr>` | A QR code of any text |  |
