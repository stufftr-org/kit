/**
 * @stufftr/cdn - plugins: the field plugins' helpers (geohashes, people, link players, dates,
 * Markdown, media upload and galleries, QR codes, payments). The plugins' inputs and views load on demand without
 * this; import it for their functions.
 */

// Date field (NIP-52 date tags)
export {
  ALL_DAY_EVENT_KIND,
  type DateValue,
  datePlugin,
  dateValueFromTags,
  dayNumbers,
  formatDateValue,
  guessTimeZone,
  guessTimeZoneOfTags,
  TIMED_EVENT_KIND,
} from '@stufftr/plugin-date';
// Geo helpers
export {
  decodeGeohash,
  encodeGeohash,
  type GeoCoordinates,
  type GeoPluginConfig,
  geoPlugin,
} from '@stufftr/plugin-geo';
// Links: players (YouTube, Spotify, SoundCloud, Vimeo, Bandcamp), sites' buttons, QR codes, by rules
export {
  canonicalLink,
  checkLink,
  checkSuggestedLinks,
  configureLinks,
  DEFAULT_EMBED_HOSTS,
  DEFAULT_LINK_RULES,
  type Embed,
  embedFor,
  isCheckableLink,
  keepKnownLinks,
  type LinkCheck,
  type LinkEntry,
  type LinkRule,
  linkEntries,
  linkFromEmbedCode,
  linkProvider,
  linksInText,
  linksPlugin,
  namesMatch,
  normalizeLink,
  profileLink,
  viewLink,
} from '@stufftr/plugin-links';
// Markdown as safe HTML (raw HTML shown as text, no script links)
export {
  DEFAULT_MARKDOWN_TOOLBAR_MESSAGES,
  formatMarkdown,
  MARKDOWN_FORMAT_INFO,
  MARKDOWN_FORMATS,
  renderMarkdown,
  shortcutFormat,
} from '@stufftr/plugin-markdown';
// Photos and videos of posts (galleries), and the posts referencing events
export {
  eventMedia,
  MEDIA_POST_ENVELOPE,
  type MediaItem,
  mediaOfEvents,
  PICTURE_KIND,
  SHORT_VIDEO_KIND,
  VIDEO_KIND,
} from '@stufftr/plugin-media';
// Media upload (the user's Blossom servers, then nostr.build) and its text (Add media, photo
// quality, progress)
export {
  prepareUploadLater,
  type UploadMediaOptions,
  uploadMedia,
  uploadPrepared,
} from '@stufftr/plugin-media/browser';
export {
  DEFAULT_MEDIA_GALLERY_MESSAGES,
  DEFAULT_MEDIA_MESSAGES,
  type MediaGalleryMessages,
  type MediaMessages,
  setMediaMessages,
} from '@stufftr/plugin-media/web';
// Payments: Lightning (LNURL-pay, NIP-57 zaps, WebLN), on-chain Bitcoin, and methods apps add
export {
  bitcoinAddress,
  bolt11AmountMsat,
  buildZapRequest,
  canZap,
  checkInvoice,
  type DetectedPayment,
  defaultPayDeps,
  detectPayment,
  fetchPayParams,
  fetchZaps,
  findZapReceipt,
  hasWebln,
  isZapReceiptFor,
  type LightningTarget,
  lightningAddressUrl,
  type Payee,
  type Payment,
  type PaymentMethod,
  parseLightningTarget,
  paymentMethods,
  payWithWebln,
  registerPaymentMethod,
  requestInvoice,
  requestPayment,
  resolvePayee,
  type Zap,
  type ZapTarget,
  zapTotal,
} from '@stufftr/plugin-payment';
// People fields: `p` tags with roles, profile search (NIP-50)
export {
  DEFAULT_SEARCH_RELAYS,
  type FoundProfile,
  fetchFollows,
  findPeople,
  mentionsIn,
  nearPeople,
  type PeopleSearchOptions,
  type PeopleSources,
  type Person,
  peopleFromTags,
  peopleSearch,
  personFromText,
  personTag,
  profileName,
  profilePlugin,
  searchProfiles,
} from '@stufftr/plugin-profile';
// QR codes of payment and share URIs (lightning:, bitcoin:, nostr:, https:), made locally
export { isQrPayload, QR_SCHEMES, qrSvg } from '@stufftr/plugin-qr';
// The general review, for post types that extend it
export { REVIEW_ENVELOPE } from '@stufftr/plugin-stars';
