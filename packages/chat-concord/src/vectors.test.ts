/**
 * The key derivations against the vectors of the spec (CORD-02, Appendix A.6), as quartz tests
 * them: ConcordAppendixAVectorTest.kt and ConcordInviteLinkTest.kt,
 * Copyright (c) 2025 Vitor Pamplona, MIT, https://github.com/vitorpamplona/quartz
 *
 * A vector that changes means that a new version of the library finds none of the older events.
 */

import * as concord from '@applesauce/concord/helpers';
import { describe, expect, it } from 'vitest';

const filled = (value: number) => new Uint8Array(32).fill(value);
const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

const [community, member] = [filled(1), hex(filled(3))];
const channel = hex(filled(2));
const secret = Uint8Array.from({ length: 32 }, (_, i) => i);
const id = Uint8Array.from({ length: 32 }, (_, i) => 0xff - i);
const other = filled(0x11);

describe('CORD-02 Appendix A.6', () => {
  it.each([
    [
      'grant',
      concord.grantLocator(community, member),
      '087cc31d524f398b0810e36aa18b9d135427514c3788382c39c50c0bc50381f3',
    ],
    [
      'banlist',
      concord.banlistLocator(community),
      'cf2767777adcceb8a2ce51d5c3d3c20de9c74bf4867bc2373e5b12eacb5c73d8',
    ],
    [
      'edition binding',
      concord.editionBinding(community),
      'd09129fb5961dc61a181cdfaa2c6588396465ebbdb2c45d79b3fae0b9ad71955',
    ],
    [
      'writers',
      concord.writersLocator(community, channel),
      'f79c6f82f7076ca71112846c985a42acee711f95e2b37aaf05ed4777b0779324',
    ],
    [
      'pins',
      concord.pinsLocator(community, channel),
      '6e1aa2cb6c78baed7d417d2f6432b1b651b8b605db58515d0749f400b0593a00',
    ],
    [
      'channel',
      concord.channelGroupKey(secret, id, 0).pk,
      '7a5c5dff759a63f1fc2779864487432bae3d1ea72c4ffabd39f4c1fdaf62097a',
    ],
    [
      'control',
      concord.controlGroupKey(secret, id, 0).pk,
      'c43df20bf4d6eeaea5149619662ffe9b211f31e11bb4a59f56b6e906f702d46f',
    ],
    [
      'control signer',
      concord.controlSignerGroupKey(secret, id, 0).pk,
      '718aef388257f3fd9f1bfae5cf2cbd0594a2ffc31adb5c1fe22c502c046acaee',
    ],
    [
      'guestbook',
      concord.guestbookGroupKey(secret, id, 0).pk,
      'ad09de582026fa7a052db18bb5827fa24c15e929d59aadcc91efb8508f5368ad',
    ],
    [
      'channel access',
      concord.channelAccessGroupKey(secret, id, 0).pk,
      '901126284c4d1dfd5e753aa866e28b498825c3382611d1f5d5e929de0bcae15e',
    ],
    [
      'channel writer',
      concord.writerGroupKey(secret, id, 1).pk,
      '7a5b45238020c162ffb7237c680934cf088ddfa47e1d5e2d630450672bc32555',
    ],
    [
      'channel rekey',
      concord.channelRekeyGroupKey(secret, id, 1).pk,
      '7c55cdb957e9db2b4800d687b2a07d3f7066b1a35824a1e86ba871f55e87e8b5',
    ],
    [
      'community rekey',
      concord.baseRekeyGroupKey(secret, id, 1).pk,
      'fb2fa44fba66ba15595f784255a1cb569531db8784432ac0e4fe838498dd9dea',
    ],
    [
      'dissolved',
      concord.dissolvedGroupKey(id).pk,
      '4d3d55d88fdf9d9c2089651e5cbb0dfa93b6b9b10cdcb2319b0dce1a1398096a',
    ],
    [
      'invite bundle',
      hex(concord.inviteBundleKey(new Uint8Array(16).fill(7))),
      '94bf8b0d89e579ddaeccf8d9db3f5de5c86a1259c597f2560ff0120173bc5e1f',
    ],
    [
      'community id',
      hex(concord.communityId(hex(secret), other)),
      '2b790bd59df98bdc52092b74ebd6933a89ef8eaeecc9030861cbdeae7c814c46',
    ],
    [
      'epoch commitment',
      hex(concord.epochKeyCommitment(2, secret)),
      '3e6d6a3c9973c16d1ca7c5602d36979927c55c21a7e2c840f883af3f047e80a4',
    ],
  ])('%s', (_name, derived, vector) => {
    expect(derived).toBe(vector);
  });
});

describe('invite links (CORD-05 §3)', () => {
  const token = Uint8Array.from({ length: 16 }, (_, i) => i);
  const link = (relays: string[]) =>
    concord.parseInviteLink(concord.buildInviteLink('https://vector.chat', member, token, relays));

  it('keep the link signer, the token and the relays', () => {
    const relays = [
      'wss://relay.ditto.pub',
      'wss://my.example.com/nostr',
      'ws://plain.example.com',
    ];
    expect(link(relays)).toEqual({ linkSigner: member, token, bootstrapRelays: relays });
  });

  it('carry at most three relays', () => {
    const relays = ['one', 'two', 'three', 'four'].map((name) => `wss://${name}.example.com`);
    expect(link(relays).bootstrapRelays).toEqual(relays.slice(0, 3));
  });

  it('of another version are refused', () => {
    const fragment = btoa(String.fromCharCode(3, 1, ...token)).replace(/=+$/, '');
    expect(() => concord.decodeFragment(fragment)).toThrow();
  });
});
