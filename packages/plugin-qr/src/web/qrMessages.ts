/**
 * User-facing text of <str-qr> and the QR field's input, with English defaults. Apps override any
 * of it with the `messages` property (e.g. translations).
 */
export interface QrMessages {
  /** The image's accessible name */
  qrCode: string;
  /** Opens the code large, for scanning */
  fullScreen: string;
  /** Opens a `lightning:`, `bitcoin:` or `nostr:` URI in the app that handles it (a wallet) */
  openInApp: string;
  /** Opens an `https:` link */
  openLink: string;
  tooLong: string;
  /** The input's placeholder */
  placeholder: string;
  add: string;
  remove: string;
}

/** User-facing text of <str-qr-scan> */
export interface QrScanMessages {
  /** Over the camera's picture */
  aim: string;
  /** The camera can't be used: not allowed, none there, or not on this page */
  noCamera: string;
  chooseImage: string;
  noCode: string;
  paste: string;
  use: string;
}

export const DEFAULT_QR_SCAN_MESSAGES: QrScanMessages = {
  aim: 'Point the camera at a QR code',
  noCamera: 'The camera can’t be used here. Choose a picture of the code, or paste its text.',
  chooseImage: 'Choose an image',
  noCode: 'No QR code was found in this image',
  paste: 'Or paste its text',
  use: 'Use',
};

export const DEFAULT_QR_MESSAGES: QrMessages = {
  qrCode: 'QR code',
  fullScreen: 'Show the QR code full screen',
  openInApp: 'Open in wallet',
  openLink: 'Open link',
  tooLong: 'Too long for a QR code',
  placeholder: 'lightning:…, bitcoin:…, nostr:… or https://…',
  add: 'Add',
  remove: 'Remove',
};
