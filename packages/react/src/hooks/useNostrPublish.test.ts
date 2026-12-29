import { STANDARD_KIND1_POST_MANIFEST } from '@stufftr/manifest/standardPost';
import { describe, expect, it } from 'vitest';
import { publishRequestOf, refusalMessage } from './useNostrPublish';

describe('useNostrPublish (#784)', () => {
  it('asks publishPost with the hook’s options, one publish’s overrides and the values', () => {
    const onSuccess = () => undefined;
    const request = publishRequestOf(
      { relays: ['wss://r.example'], dTag: 'old', manifestRef: '30078:pk:stufftr:m', onSuccess },
      { content: 'hi' },
      { dTag: 'mine', format: 'long' }
    );
    expect(request).toEqual({
      post: STANDARD_KIND1_POST_MANIFEST,
      values: { content: 'hi' },
      relays: ['wss://r.example'],
      dTag: 'mine',
      format: 'long',
      manifestRef: '30078:pk:stufftr:m',
    });
  });

  it('says why a post was refused: its message, else its field errors', () => {
    expect(refusalMessage({ errors: {}, message: 'Sign in to publish' })).toBe(
      'Sign in to publish'
    );
    expect(refusalMessage({ errors: { title: 'Required', body: 'Too long' } })).toBe(
      'Required, Too long'
    );
  });
});
