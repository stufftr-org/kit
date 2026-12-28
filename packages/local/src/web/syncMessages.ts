/**
 * User-facing text of <str-post-sync>, with English defaults. Apps override any of it through
 * its `messages` property (e.g. translations).
 */

import type { ConnectStep } from '../evolustr/connectSteps';
import type { SyncRelay, SyncState, VaultChoice } from '../evolustr/syncTypes';

type NeedsAction = Extract<SyncState, { state: 'needsUserAction' }>['action'];
type ChangeReason = Extract<SyncState, { state: 'vaultChanged' }>['reason'];

type RelayStatus = SyncRelay['status'];

export interface SyncMessages {
  heading: string;
  /** Sync is off: what turning it on does */
  off: string;
  turnOn: string;
  /** Under it, off and synced: what the relay in between is and isn't */
  notBackup: string;
  /** On, waiting for someone to sign in */
  signedOut: string;
  connecting: string;
  /** Still connecting after a while: the signer may be waiting for the user */
  slow: string;
  /** What connecting waits on now, under "Connecting…" (a signer request, the relays, …) */
  steps: Record<ConnectStep, string>;
  /** Sync runs in another tab; this one takes over when that closes */
  otherTab: string;
  /** Synced; `strong`: only the user can read it (strict mode) */
  ready: (strong: boolean) => string;
  turnOff: string;
  /** Opens what sync uses: the storage's code and the relays */
  details: string;
  /** Beside the code */
  storage: string;
  storageHint: string;
  relays: string;
  /** How a relay does; `since`: this device is up to date with it since then */
  relayStatus: (status: RelayStatus, since: Date | undefined, error?: string) => string;
  /** Instead of `ready` when no relay takes the data; `full`: it is over the relay's limit */
  notPassed: (full: boolean) => string;
  /** The storage's size, e.g. "1.2 MB" */
  size: (size: string) => string;
  noRelays: string;
  keyRelays: string;
  /** Above the parts the user can switch off */
  partsHeading: string;
  /** Above the secret settings (API keys, passwords), each synced or kept on this device */
  secretsHeading: string;
  /** What syncing a secret means; `strong`: strict mode (only the user can read it) */
  secretsWarning: (strong: boolean) => string;
  thisDevice: string;
  allDevices: string;
  /** What the user is asked to do */
  actions: Record<NeedsAction, string>;
  unlock: string;
  phraseLabel: string;
  reasons: Record<ChangeReason, string>;
  /** How many relays answered the lookup for the vault (`unreachable`, `missing`) */
  relaysAnswered: (answered: number, total: number) => string;
  /** Nothing on this device can restore it: use a device still signed in */
  useAnotherDevice: string;
  choices: Record<VaultChoice, string>;
  /** Before starting over: what it throws away */
  startNewWarning: string;
  /** Confirms starting over */
  startNewConfirm: string;
  cancel: string;
  retry: string;
}

export const DEFAULT_SYNC_MESSAGES: SyncMessages = {
  heading: 'Sync between your devices',
  off: 'Drafts and settings stay on this device. Turn sync on to have them on every device you sign in on (photos stay where they were added).',
  turnOn: 'Turn sync on',
  notBackup:
    'Your data lives on your devices; sync only passes it between them, encrypted. The relay in between isn’t a backup and may delete it, so keep the app on a second device.',
  signedOut: 'Sync starts once you sign in.',
  connecting: 'Connecting…',
  slow: 'Still connecting. Your signer may be waiting for you: check its window or app (e.g. Amber), then wait, or turn sync off and on again.',
  steps: {
    publicKey: 'Waiting for your signer to say who you are.',
    signerInfo: 'Asking your signer what it supports.',
    signerKey: 'Waiting for your signer’s key for this app. It may ask you to approve.',
    signature: 'Waiting for your signer to sign. Approve it in your signer.',
    encryption: 'Waiting for your signer to encrypt or decrypt. Approve it in your signer.',
    passkey: 'Waiting for your passkey.',
    lookingUpVault: 'Looking for your synced data on the relays.',
    creatingVault: 'Setting up sync for this app.',
    publishingVault: 'Saving the sync setup to the relays.',
    openingDatabase: 'Opening the synced data on this device.',
  },
  otherTab: 'Sync is on in another tab of this app. It continues here when you close that tab.',
  ready: (strong) =>
    strong
      ? 'Synced. Only you can read it.'
      : 'Synced. As private as your Nostr direct messages: apps you let decrypt can read it.',
  turnOff: 'Turn sync off on this device',
  partsHeading: 'What syncs',
  details: 'Details',
  storage: 'Storage',
  storageHint:
    'Devices with the same code share one storage. The code is safe to show: it opens nothing.',
  relays: 'Passed between your devices by (Evolu)',
  relayStatus: (status, since, error) => {
    if (status === 'Synced')
      return since ? `up to date since ${since.toLocaleString()}` : 'up to date';
    if (status === 'Syncing') return 'connecting…';
    if (error === 'ProtocolQuotaError') return 'full: it takes no more data from you';
    if (status === 'Error') return `refuses the data (${error ?? 'no reason given'})`;
    return since ? `not connected, last up to date ${since.toLocaleString()}` : 'not connected';
  },
  notPassed: (full) =>
    full
      ? 'Your devices don’t get each other’s changes: the relay between them takes no more data from you. Everything is still on this device.'
      : 'Your devices don’t get each other’s changes: the relay between them refuses the data (see Details). Everything is still on this device.',
  size: (size) => `${size}, with every change so far`,
  noRelays: 'No relay: this device syncs with no other.',
  keyRelays: 'Its encrypted key is kept on (Nostr)',
  secretsHeading: 'Keys and passwords',
  secretsWarning: (strong) =>
    strong
      ? 'They sync encrypted: only you can read them. Keep one on this device if you never want it elsewhere.'
      : 'They sync encrypted, readable with your Nostr sign-in: an app or device that has your signer could read them. Keep one on this device if that’s too much.',
  thisDevice: 'This device',
  allDevices: 'All devices',
  actions: {
    confirmWeak:
      'First time on this device: your data opens through your Nostr signer. If you made it strict on another device, use your passkey or recovery phrase instead.',
    signerUnlock: 'Your signer opens your synced data.',
    passkey: 'Use your passkey to open your synced data.',
    recoveryPhrase: 'Enter your recovery phrase to open your synced data on this device.',
    setupStrong: 'Set up a passkey or recovery phrase to continue.',
  },
  unlock: 'Unlock',
  phraseLabel: 'Recovery phrase (12 words)',
  reasons: {
    replaced:
      "Your synced data's key on the relays was replaced by something this device doesn't trust.",
    ambiguous:
      "Your synced data's key on the relays changed, and this device can't verify the change.",
    missing: "None of the relays has your synced data's key.",
    unreachable:
      "Not every relay answered, so your synced data's key wasn't found yet. Nothing is lost: check your connection and try again.",
  },
  relaysAnswered: (answered, total) => {
    if (answered === 0) return `No relay answered (of ${total}).`;
    if (answered === total) return `All ${total} relays answered; none has your key.`;
    return `${answered} of ${total} relays answered; none of them has your key.`;
  },
  useAnotherDevice:
    'Open the app on a device that is still signed in: it restores the key. Then sign in here again.',
  choices: {
    republishCopy: "Restore this device's copy",
    followRelay: 'Use the version on the relays',
    restorePhrase: 'Use recovery phrase',
    startNew: 'Start over (empty)',
  },
  startNewWarning:
    'Starting over makes a new, empty synced database. What you synced before (drafts, settings) is no longer opened here or on your other devices. Only do this if the data is lost for good.',
  startNewConfirm: 'Start over and leave the old data',
  cancel: 'Cancel',
  retry: 'Try again',
};
