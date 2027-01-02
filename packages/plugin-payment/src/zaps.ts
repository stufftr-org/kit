/**
 * @stufftr/plugin-payment - Who zapped something, and how much
 *
 * Anyone can publish an event that looks like a zap receipt, so only those count that the payee's
 * Lightning service signed (NIP-57): reading zaps asks that service for its key first.
 */

import { addressParts, linkAddressOf } from '@stufftr/core/nostr/address';
import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { decodeNaddr, encodeNpub } from '@stufftr/core/nostr/nip19';
import type { Result } from '@stufftr/plugins/types';
import { type LightningError, lightningFail } from './lightningError';
import { parseLightningTarget } from './lnurl';
import { canZap, type PayDeps, receiptRelays, resolvePayee } from './pay';
import { checkedZap, type NostrEventLike, ZAP_RECEIPT_KIND } from './zap';

/** What is zapped: a person, or something of theirs */
export interface ZapTarget {
  /** Hex pubkey of who gets the sats */
  recipient: string;
  /** Their page or post by its address (`<kind>:<pubkey>:<d-tag>`), or else by its id */
  address?: string;
  eventId?: string;
  kind?: number;
}

/** A zap, from its receipt */
export interface Zap {
  /** The receipt's id */
  id: string;
  /** Hex pubkey of the payer */
  payer: string;
  sats: number;
  /** The payer's message */
  comment: string;
  /** Unix seconds */
  at: number;
}

/** Receipts read at most: enough for a post, a start for a well-known person */
const MAX_RECEIPTS = 500;

/** The target of a post: its address if it has one, so its edits keep their zaps, else its id */
export const zapTargetOf = (event: DisplayableEvent): ZapTarget => {
  const { pubkey: recipient, kind, id } = event;
  const address = linkAddressOf(event);
  return { recipient, kind, ...(address ? { address } : id ? { eventId: id } : {}) };
};

/** The target a page names: an `npub1…` or `nprofile1…` for a person, an `naddr1…` for a page */
export const zapTargetFrom = (text: string): ZapTarget | undefined => {
  const address = decodeNaddr(text.trim().replace(/^nostr:/, ''));
  const parts = address ? addressParts(address) : undefined;
  if (address && parts) return { recipient: parts.pubkey, kind: parts.kind, address };
  const person = parseLightningTarget(text);
  return person?.type === 'pubkey' ? { recipient: person.pubkey } : undefined;
};

/** The filter for the zap receipts of a target */
export const zapsFilter = ({ recipient, address, eventId }: ZapTarget) => ({
  kinds: [ZAP_RECEIPT_KIND],
  ...(address ? { '#a': [address] } : eventId ? { '#e': [eventId] } : { '#p': [recipient] }),
  limit: MAX_RECEIPTS,
});

const isAbout = (receipt: NostrEventLike, { address, eventId }: ZapTarget): boolean => {
  const names = (name: string, value: string) =>
    receipt.tags.some((tag) => tag[0] === name && tag[1] === value);
  if (address) return names('a', address);
  return !eventId || names('e', eventId);
};

/** The zaps among receipts signed by the payee's service (`nostrPubkey`), the largest first */
export const readZaps = (
  receipts: readonly NostrEventLike[],
  target: ZapTarget,
  nostrPubkey: string
): Zap[] => {
  const check = { recipient: target.recipient, nostrPubkey };
  const zaps = receipts.flatMap((receipt): [string, Zap][] => {
    const zap = isAbout(receipt, target) ? checkedZap(receipt, check) : undefined;
    if (!zap?.paidMsat) return [];
    const { pubkey: payer, content: comment } = zap.request;
    const sats = Math.floor(zap.paidMsat / 1000);
    return [[receipt.id, { id: receipt.id, payer, sats, comment, at: receipt.created_at }]];
  });
  return [...new Map(zaps).values()].sort((a, b) => b.sats - a.sats || b.at - a.at);
};

/** The sum of zaps, in sats */
export const zapTotal = (zaps: readonly Zap[]): number =>
  zaps.reduce((sum, { sats }) => sum + sats, 0);

/** The zaps of a target, checked with the payee's service; an error when they can't get any */
export const fetchZaps = async (
  target: ZapTarget,
  deps: PayDeps
): Promise<Result<Zap[], LightningError>> => {
  const payee = await resolvePayee(encodeNpub(target.recipient) ?? '', undefined, deps);
  if (!payee.success) return payee;
  const { nostrPubkey } = payee.data.params;
  if (!canZap(payee.data) || !nostrPubkey) return { success: true, data: [] };
  try {
    const relays = await receiptRelays(target.recipient, deps);
    const receipts = await deps.fetchReceipts(zapsFilter(target), relays);
    return { success: true, data: readZaps(receipts, target, nostrPubkey) };
  } catch {
    return lightningFail('network', 'The zaps could not be loaded');
  }
};
