/**
 * Several devices of an account in one group. In Marmot each device is a member with keys of its
 * own and the account's identity ("Devices" in its spec; Amethyst does it too). marmot-ts takes
 * a second device for the same member and refuses it, so here members are compared by their
 * device's key. TODO(#536): remove when marmot-ts does.
 */

import { defaultMarmotClientConfig } from '@internet-privacy/marmot-ts/core';

interface Leaf {
  signaturePublicKey: Uint8Array;
}

const sameKey = (a: Leaf, b: Leaf): boolean =>
  a.signaturePublicKey.length === b.signaturePublicKey.length &&
  a.signaturePublicKey.every((byte, i) => byte === b.signaturePublicKey[i]);

/** Lets groups have several devices of an account */
export function allowSeveralDevices(): void {
  const config = defaultMarmotClientConfig as { keyPackageEqualityConfig: object };
  config.keyPackageEqualityConfig = {
    compareKeyPackages: (a: { leafNode: Leaf }, b: { leafNode: Leaf }) =>
      sameKey(a.leafNode, b.leafNode),
    compareKeyPackageToLeafNode: (a: { leafNode: Leaf }, b: Leaf) => sameKey(a.leafNode, b),
  };
}
