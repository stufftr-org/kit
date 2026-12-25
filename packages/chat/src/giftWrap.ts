/**
 * Gift wraps (NIP-59): a rumor sealed by its author (kind 13) and wrapped by a one-time key
 * (kind 1059), so relays see neither the author nor the text.
 */

import { ok, type Result } from '@stufftr/core/helpers/result';
import type { SignedEvent } from '@stufftr/signer';
import * as nip44 from 'nostr-tools/nip44';
import { finalizeEvent, generateSecretKey, verifyEvent } from 'nostr-tools/pure';
import { now, parseRumor } from './rumor';
import type { ChatSigner, Rumor } from './types';

export const SEAL_KIND = 13;
export const GIFT_WRAP_KIND = 1059;

const TWO_DAYS = 2 * 24 * 60 * 60;

/** A time up to two days ago, so the moment of sending doesn't show (NIP-59) */
const blurredTime = (): number => now() - Math.floor(Math.random() * TWO_DAYS);

export async function giftWrap(
  rumor: Rumor,
  recipient: string,
  signer: ChatSigner,
  /** The wrap's own tags besides `p`, e.g. its expiry (NIP-40) */
  tags: string[][] = []
): Promise<SignedEvent> {
  const seal = await signer.signEvent({
    kind: SEAL_KIND,
    created_at: blurredTime(),
    tags: [],
    content: await signer.nip44.encrypt(recipient, JSON.stringify(rumor)),
  });
  const key = generateSecretKey();
  return finalizeEvent(
    {
      kind: GIFT_WRAP_KIND,
      created_at: blurredTime(),
      tags: [['p', recipient], ...tags],
      content: nip44.encrypt(JSON.stringify(seal), nip44.getConversationKey(key, recipient)),
    },
    key
  ) as unknown as SignedEvent;
}

/** Why a wrap can't be read: the signer refused or failed (try later), or it isn't valid */
export type UnwrapError = Error & { code: 'signer' | 'invalid' };

const unwrapError = (code: UnwrapError['code'], message: string): UnwrapError =>
  Object.assign(new Error(message), { code });

const decrypt = async (signer: ChatSigner, pubkey: string, text: string): Promise<string> => {
  try {
    return await signer.nip44.decrypt(pubkey, text);
  } catch (error) {
    throw unwrapError('signer', error instanceof Error ? error.message : String(error));
  }
};

/** The rumor inside, once its seal is signed by the rumor's author */
export async function unwrapGift(
  wrap: SignedEvent,
  signer: ChatSigner
): Promise<Result<Rumor, UnwrapError>> {
  try {
    const seal = JSON.parse(
      await decrypt(signer, wrap.pubkey, wrap.content)
    ) as unknown as SignedEvent;
    if (seal.kind !== SEAL_KIND || !verifyEvent(seal)) {
      throw unwrapError('invalid', 'The seal is not signed');
    }
    const rumor = parseRumor(await decrypt(signer, seal.pubkey, seal.content));
    // Anyone can seal a message that claims another author
    if (!rumor || rumor.pubkey !== seal.pubkey) {
      throw unwrapError('invalid', 'The message is not from the author of its seal');
    }
    return ok(rumor);
  } catch (error) {
    const known = error as Partial<UnwrapError>;
    return {
      success: false,
      error: known.code ? (error as UnwrapError) : unwrapError('invalid', 'Not a gift wrap'),
    };
  }
}

export const isWrapFor = (event: SignedEvent, pubkey: string): boolean =>
  event.kind === GIFT_WRAP_KIND && event.tags.some((t) => t[0] === 'p' && t[1] === pubkey);
