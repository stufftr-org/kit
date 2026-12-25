/**
 * @stufftr/plugin-media - Core entrypoint
 *
 * Import this for headless usage (validation, serialization).
 * Import '@stufftr/plugin-media/web' for Lit web components.
 */
export {
  mediaActions,
  mediaFromText,
  mediaPlugin,
  type MediaPluginConfig,
  maxFiles,
  toArray,
  isImageUrl,
  isMediaUrl,
  mediaShownAs,
  isVideoUrl,
  extractMediaUrls,
  type MediaQuality,
  MEDIA_QUALITIES,
  MEDIA_QUALITY_PRESETS,
  isMediaQuality,
  isCompressibleImage,
  acceptsType,
  scaledSize,
  type UploadFailureKind,
  UPLOAD_STALL_MS,
  UPLOAD_RETRY_DELAYS_MS,
  isRetryableUpload,
} from './core';
export {
  blossomResult,
  blossomUploadUrl,
  ANY_FILE_SERVERS,
  NOSTR_BUILD_UPLOAD,
  nip96Result,
  nip98AuthEvent,
  readNip96Response,
  targetHost,
  tryNextServer,
  type UploadAnswer,
  type UploadFailure,
  uploadFailure,
  uploadFailureKind,
  type UploadTarget,
  uploadTargets,
} from './uploadServers';
export {
  imetaUrls,
  mediaFileOf,
  mediaImetaTags,
  readsImeta,
  rememberMediaFile,
  writesImeta,
} from './mediaFiles';
export {
  decryptFile,
  encryptFile,
  type FileSecret,
  fileSecretOf,
  fileSecretTags,
} from '@stufftr/core/nostr/encryptedFile';
export { sha256Hex } from '@stufftr/core/helpers/hex';
export {
  applyEdits,
  type ByteEdit,
  bmffMetadataEdits,
  isBmff,
  stripBmffMetadata,
} from './bmffMetadata';
export { exifOrientation, stripJpegMetadata } from './exif';
export {
  type Stripped,
  stripFileMetadata,
  stripPngMetadata,
  stripWebpMetadata,
} from './fileMetadata';
export {
  eventMedia,
  isImageFileUrl,
  isVideoFileUrl,
  type MediaItem,
  type MediaSource,
  mediaOfEvents,
  PICTURE_KIND,
  SHORT_VIDEO_KIND,
  VIDEO_KIND,
} from './eventMedia';
export { chooseLabel } from './mediaMessages';
export { keepLocationConsent, mediaConsent, uploadServersConsent } from './consent';
// The photos and videos post type, the parent of post types of photos and videos of something
export { MEDIA_POST_ENVELOPE } from './mediaPost';
