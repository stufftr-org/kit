/**
 * Posts that wait in the outbox (for Wi-Fi, their time, a private space) are sent on every page that
 * shows a post, not only on one with a form or the queue (#467). Loaded with the renderer
 */

import { runOutboxWhenWaiting } from '@stufftr/local/browser';
import { composerDefaults } from '../composerDefaults';

runOutboxWhenWaiting(async () => {
  if (composerDefaults().sendWaiting === false) return false;
  // Signs the posts queued unsigned
  await import('../composerOutbox');
  return true;
});
