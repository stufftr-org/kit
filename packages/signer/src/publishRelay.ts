/** Sending one event to one relay, over its shared connection (`relayConnections`) */

import { isDryRun, logDryRunEvent } from './dryRun';
import type { SignedEvent } from './index';
import { publishCapture } from './publishSigned';
import { sendEvent } from './relayConnections';
import type { RelayLogin } from './relayLogin';

/** Options of publishing */
export interface PublishOptions {
  /** Send to the relays also in dry-run mode (publishing logged events for real) */
  ignoreDryRun?: boolean;
  /** Send to the relays also while a capture is on (`setPublishCapture`) */
  ignoreCapture?: boolean;
  /** Logs in when the relay asks for it (NIP-42); without it such a relay refuses the event */
  login?: RelayLogin;
}

/** Hands the event to the capture, if one is on: true when it took it */
export const captured = (
  event: SignedEvent,
  relays: string[],
  options: PublishOptions
): boolean => {
  const handler = options.ignoreCapture ? undefined : publishCapture();
  handler?.(event, relays);
  return !!handler;
};

/**
 * Publish a signed event to a single relay. In dry-run mode it is only logged.
 */
export function publishToRelay(
  event: SignedEvent,
  relayUrl: string,
  options: PublishOptions = {}
): Promise<boolean> {
  if (captured(event, [relayUrl], options)) return Promise.resolve(true);
  if (isDryRun() && !options.ignoreDryRun) {
    logDryRunEvent(event, [relayUrl]);
    return Promise.resolve(true);
  }
  return sendEvent(event, relayUrl, options.login);
}
