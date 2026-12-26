/**
 * Logging in to relays that ask for it (NIP-42), e.g. the inbox relays of private messages: they
 * only show them to the people they're for. A relay learns who logs in, so nothing logs in unless
 * the caller gives a `RelayLogin`.
 */

import type { SignedEvent } from './index';

/** Who logs in, when a relay asks for it */
export interface RelayLogin {
  pubkey: string;
  /** Signs the login (kind 22242) */
  sign: (event: {
    kind: number;
    created_at: number;
    tags: string[][];
    content: string;
  }) => Promise<SignedEvent>;
}

const LOGIN_KIND = 22242;

/** After so many refused or failed logins a relay isn't asked again (the user may have said no) */
const MAX_FAILED = 2;

// Module state: failed logins, by relay and account
const failed = new Map<string, number>();

/** The signed login for a relay's challenge; undefined when the signer refuses */
export async function signRelayLogin(
  relay: string,
  challenge: string,
  login: RelayLogin
): Promise<SignedEvent | undefined> {
  const key = `${relay} ${login.pubkey}`;
  if ((failed.get(key) ?? 0) >= MAX_FAILED) return undefined;
  try {
    return await login.sign({
      kind: LOGIN_KIND,
      created_at: Math.floor(Date.now() / 1000),
      tags: [
        ['relay', relay],
        ['challenge', challenge],
      ],
      content: '',
    });
  } catch {
    failed.set(key, (failed.get(key) ?? 0) + 1);
    return undefined;
  }
}
