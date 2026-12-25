import { describe, expect, it } from 'vitest';
import { actionForMessage, stepMessage } from './keyboardNav';
import { FILE_KIND } from './messages';
import type { TimelineEntry } from './timeline';
import type { ChatMessage } from './types';

const entry = (
  id: string,
  pubkey: string,
  extra?: Partial<ChatMessage>,
  deleted = false
): TimelineEntry => ({
  message: {
    id,
    pubkey,
    created_at: 1000,
    kind: 14,
    tags: [],
    content: `msg ${id}`,
    conversation: 'c1',
    ...extra,
  },
  text: `msg ${id}`,
  edited: false,
  deleted,
  reactions: [],
  replies: 0,
});

describe('keyboard message navigation (#637)', () => {
  const self = 'a'.repeat(64);
  const other = 'b'.repeat(64);
  const list = [entry('m1', other), entry('m2', self, {}, true), entry('m3', self)];

  it('steps up from newest, skips deleted, and returns to input on down', () => {
    expect(stepMessage(list, undefined, 'up')).toBe('m3');
    expect(stepMessage(list, 'm3', 'up')).toBe('m1');
    expect(stepMessage(list, 'm1', 'up')).toBe('m1');
    expect(stepMessage(list, 'm1', 'down')).toBe('m3');
    expect(stepMessage(list, 'm3', 'down')).toBeUndefined();
    expect(stepMessage(list, undefined, 'down')).toBeUndefined();
  });

  it('edits own editable private text messages and replies to others or non-editable ones', () => {
    const ownText = entry('m1', self);
    const otherText = entry('m2', other);
    const ownFile = entry('m3', self, { kind: FILE_KIND });

    expect(actionForMessage(ownText, { pubkey: self, level: 'high', hasAttachments: false })).toBe(
      'edit'
    );
    expect(
      actionForMessage(ownText, { pubkey: self, level: 'public', hasAttachments: false })
    ).toBe('reply');
    expect(actionForMessage(ownFile, { pubkey: self, level: 'high', hasAttachments: true })).toBe(
      'reply'
    );
    expect(
      actionForMessage(otherText, { pubkey: self, level: 'high', hasAttachments: false })
    ).toBe('reply');
  });
});
