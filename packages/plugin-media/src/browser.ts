/**
 * @stufftr/plugin-media/browser - Photos in the browser, without UI (no Lit, no elements):
 * shrinking them, uploading (Blossom, then NIP-96 / nostr.build) now or later, and pasting or
 * dropping them into a text field, or keeping them for an app that sends them itself (`deferFile`). For any UI: the `/web` input, React, an app's own.
 */

export { pastedFiles } from './browser/clipboard';
export { compressImage, preferredQuality, rememberQuality } from './browser/compress';
export { deferFile, deferredFile, releaseDeferred } from './browser/deferred';
export { type KeptFiles, keepFiles } from './browser/keep';
export { otherServersOf } from './browser/otherServers';
export { mediaTextActions } from './browser/textActions';
export {
  type ContentUploadContext,
  handleMediaDrop,
  handleMediaPaste,
  uploadIntoContent,
} from './browser/upload';
export { uploadEncrypted } from './browser/uploadEncrypted';
export {
  prepareUploadLater,
  previewUrl,
  UPLOAD_LATER_AUTH_SECONDS,
  uploadLaterServer,
  uploadPrepared,
} from './browser/uploadLater';
export {
  BLOSSOM_AUTH_SECONDS,
  imageDim,
  mediaDim,
  type UploadMediaOptions,
  uploadMedia,
  withoutMetadata,
} from './browser/uploadMedia';
export {
  createNip98AuthToken,
  NOSTR_BUILD_UPLOAD,
  type RetryOptions,
  sendUpload,
  signerPubkey,
  signWithBrowser,
  type UploadFailure,
  type UploadOptions,
  uploadBlossom,
  uploadFailureKind,
  uploadNip96,
  uploadToNostrBuild,
  uploadWithProgress,
  uploadWithRetry,
  withRetries,
} from './browser/uploadRequest';
export { type WaitOffers, waitsFor } from './browser/waitsFor';
