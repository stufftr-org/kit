/**
 * What the previews' "On this device" popup manages: the offline cache, and sync (off until the
 * user turns it on). Started before the outbox is first used, so its drafts can sync.
 */

import { startEvolustrSync } from '@stufftr/local/evolustr';
import { startOfflineCache } from '@stufftr/local/idb';

if (typeof window !== 'undefined') {
  startOfflineCache();
  startEvolustrSync({ gateways: ['nsite.lol'] });
}
