/**
 * @stufftr/manifest/kindPolicy - Which kinds a manifest may publish in normal mode (#598)
 *
 * A manifest maps fields to events (`mapTo`, `publishFormats`). In normal mode it may only make
 * an allowlist of kinds: notes, comments, pictures and videos, file metadata, highlights and
 * addressable data, without the NIP-51 sets, the old Cashu wallet and NIP-29 group metadata.
 * New kinds fail closed until they're added. Kinds outside it (profiles, contacts, deletions,
 * reactions, reports, zap requests, wallet and auth kinds) are what registered actions make, under
 * their own contracts, or what an app's advanced mode unlocks; the signer is the last check.
 *
 * Normal mode also forbids a custom `d` tag on kind 30078: such posts get the coordinator's
 * `stufftr:<manifest id>:<uuid>`, so a hidden field can't overwrite a published manifest or
 * another app's NIP-78 data.
 */

import { isAddressableKind } from '@stufftr/core/nostr/address';
import type { ManifestIssue } from './loader';
import type { NostrPostManifest } from './types';

/** NIP-51 sets inside the addressable range (30023/30024 articles etc. stay allowed) */
const NIP51_SETS = new Set([30000, 30001, 30002, 30003, 30004, 30005, 30006, 30007, 30015, 30030]);

/** The older Cashu wallet (NIP-60 before 17375) */
const CASHU_WALLET_OLD = 37375;

/** NIP-29 group metadata, signed by relays */
const isGroupMetadata = (kind: number): boolean => kind >= 39000 && kind <= 39009;

/** Whether a manifest may make events of this kind in normal mode */
export function allowedKind(kind: number): boolean {
  if (kind === 1 || kind === 1111 || kind === 1063 || kind === 9802) return true;
  if (kind >= 20 && kind <= 22) return true;
  return (
    isAddressableKind(kind) &&
    !NIP51_SETS.has(kind) &&
    kind !== CASHU_WALLET_OLD &&
    !isGroupMetadata(kind)
  );
}

/** The issue codes advanced mode lifts */
export const ADVANCED_CODES: ReadonlySet<string> = new Set(['kind-restricted', 'd-restricted']);

/** A list as written (the loader also sees malformed manifests: their schema issues say why) */
const listOf = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);

/** NIP-78's app data kind */
const APP_DATA_KIND = 30078;

/**
 * A manifest's kinds against normal mode: `kind-restricted` for a kind outside the allowlist
 * (in `mapTo` or a publish format), `d-restricted` for a `mapTo` writing the `d` tag of kind
 * 30078 or a `fixedTags` entry writing any `d`. Both are `event` issues; advanced mode lifts them (`ADVANCED_CODES`).
 */
export function kindIssues(manifest: NostrPostManifest): ManifestIssue[] {
  const issues: ManifestIssue[] = [];
  listOf<{ kinds?: unknown }>(manifest.publishFormats).forEach((format, i) => {
    listOf<unknown>(format?.kinds).forEach((kind, k) => {
      if (typeof kind === 'number' && !allowedKind(kind)) {
        issues.push({
          severity: 'event',
          code: 'kind-restricted',
          path: `/publishFormats/${i}/kinds/${k}`,
          detail: String(kind),
        });
      }
    });
  });
  listOf<{ mapTo?: unknown }>(manifest.fields).forEach((field, i) => {
    listOf<{ kind?: unknown; tagName?: unknown }>(field?.mapTo).forEach((target, t) => {
      const path = `/fields/${i}/mapTo/${t}`;
      if (typeof target?.kind !== 'number') return;
      if (!allowedKind(target.kind)) {
        issues.push({
          severity: 'event',
          code: 'kind-restricted',
          path: `${path}/kind`,
          detail: String(target.kind),
        });
      } else if (target.kind === APP_DATA_KIND && target.tagName === 'd') {
        issues.push({ severity: 'event', code: 'd-restricted', path: `${path}/tagName` });
      }
    });
  });
  listOf<{ kind?: unknown; tag?: unknown }>(manifest.fixedTags).forEach((fixed, i) => {
    const path = `/fixedTags/${i}`;
    if (typeof fixed?.kind === 'number' && !allowedKind(fixed.kind)) {
      const detail = String(fixed.kind);
      issues.push({ severity: 'event', code: 'kind-restricted', path: `${path}/kind`, detail });
    }
    // The same address for every post would replace the one before
    if (listOf<unknown>(fixed?.tag)[0] === 'd') {
      issues.push({ severity: 'event', code: 'd-restricted', path: `${path}/tag` });
    }
  });
  return issues;
}
