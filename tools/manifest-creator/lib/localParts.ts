/**
 * What the previews' "On this device" popup manages: the offline cache, and sync (from the
 * sign-in on, not in test mode). Started before the outbox is first used, so its drafts can sync.
 */

import { startEvolustrSync } from '@stufftr/local/evolustr';
import { startOfflineCache } from '@stufftr/local/idb';
import { setDryRun } from '@stufftr/signer';
import { readTestMode } from './testMode';

if (typeof window !== 'undefined') {
  setDryRun(readTestMode());
  startOfflineCache();
  startEvolustrSync({ gateways: ['nsite.lol'] });
}
