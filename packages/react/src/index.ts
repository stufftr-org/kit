/**
 * @stufftr/react
 *
 * React hooks and components for Nostr posts
 *
 * This package provides React-friendly wrappers around the universal
 * web components from @stufftr/web, ensuring consistent styling
 * and behavior across all frameworks.
 */

// Hooks
export {
  publishRequestOf,
  refusalMessage,
  useNostrAuth,
  useNostrEvents,
  useNostrPublish,
  type NostrAuthState,
  type NostrPublishRequest,
  type UseNostrAuthReturn,
  type UseNostrEventsOptions,
  type UseNostrEventsReturn,
  type UseNostrPublishOptions,
  type UseNostrPublishReturn,
} from './hooks';

// Components (React wrappers around web components)
export {
  NostrPostOutbox,
  NostrPostFeed,
  type NostrPostOutboxProps,
  type NostrPostFeedProps,
  type NostrPostFeedRef,
  StrAggregate,
  StrAccountSwitcher,
  StrChoiceList,
  StrConfirmDialog,
  StrCopy,
  StrDialog,
  StrDialogButton,
  StrDisclosure,
  StrDropZone,
  StrEventData,
  StrKeepPrompt,
  StrLightbox,
  StrMenuButton,
  StrPopoverPanel,
  StrPromptDialog,
  StrRemovableChip,
  StrReorder,
  StrSearchBox,
  StrSearchList,
  StrSegmented,
  StrSnackbar,
  StrSplitButton,
  StrTickList,
  StrTree,
  StrActivity,
  StrAppNav,
  StrPostAddress,
  StrDryRunPublish,
  StrPostFields,
  StrGallery,
  StrListFilters,
  StrPostMenu,
  StrButton,
  StrCombo,
  StrComposeLinked,
  StrDashboard,
  StrDatePicker,
  StrDrawer,
  StrGrid,
  StrNotice,
  StrKeptData,
  StrKeptPlace,
  StrKeptSettings,
  StrPost,
  StrRender,
  StrSpecEditor,
  StrSplit,
  StrSection,
  StrMenu,
  StrTabs,
  StrThemeEditor,
  type StrComponentBaseProps,
  type StrComponentProps,
  strComponent,
} from './components';

// For convenience. Not from `@stufftr/web`'s main entry: a bundler would keep all its elements (#814)
export { STANDARD_KIND1_POST_MANIFEST } from '@stufftr/manifest/standardPost';
export { runAfterPublish, runBeforePublish } from '@stufftr/plugins/publish';
export type { Nip07Provider, SignedEvent } from '@stufftr/signer';

// Publishing a submitted post yourself (the logic, from @stufftr/posts)
export { type NostrPostSubmitDetail, withTags } from '@stufftr/posts';

// Signer utilities (re-exported from @stufftr/signer)
export {
  signEvent,
  signAndPublish,
  publishToRelay,
  publishToRelays,
  getPublicKey,
  fetchEvents,
  fetchEventsFromRelay,
  fetchProfile,
  fetchProfiles,
  fetchUserRelays,
  getCachedProfile,
  INDEXER_RELAYS,
  getPublishRelays,
  hasNostrSigner,
  DEFAULT_RELAYS,
  setDryRun,
  SIGNING_EVENT,
  type SigningDetail,
  isDryRun,
  getDryRunEntries,
  clearDryRunEntries,
  dryRunBundle,
  dryRunEvents,
  newerOnRelays,
  publishDryRunEntries,
  removeDryRunEntries,
  type DryRunPublishResult,
  DRY_RUN_CHANGE_EVENT,
  type DryRunEntry,
  type NostrProfile,
  type ProfileOptions,
  type DryRunChangeDetail,
} from './signer';

// Drafts in the outbox: what a composer needs to edit one (`onEdit` of NostrPostOutbox)
export { openDraft } from '@stufftr/posts/browser';
export { setComposerDefaults } from '@stufftr/web/composer-defaults';
export type { OpenedDraft } from '@stufftr/posts';
export type { OutboxItem } from '@stufftr/local';
