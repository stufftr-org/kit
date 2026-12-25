import { describe, expect, it } from 'vitest';
import { publishedReplyTo } from './postSettings';

describe('publishedReplyTo (Q21 on #698)', () => {
  it('drops editable before publishing, and an empty reply context altogether', () => {
    expect(publishedReplyTo({ replyToEventId: 'e', editable: true })).toEqual({
      replyToEventId: 'e',
    });
    expect(publishedReplyTo({ editable: true })).toBeUndefined();
    expect(publishedReplyTo(undefined)).toBeUndefined();
  });
});
