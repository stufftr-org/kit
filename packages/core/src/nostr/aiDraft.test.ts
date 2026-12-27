import { describe, expect, it } from 'vitest';
import { AI_DRAFT_TAGS, isAiDraft } from './aiDraft';

describe('isAiDraft (#509)', () => {
  it('reads the label a post gets', () => {
    expect(isAiDraft({ tags: [['d', 'x'], ...AI_DRAFT_TAGS] })).toBe(true);
  });

  it('takes no other label for it', () => {
    expect(isAiDraft({ tags: [['l', 'ai-draft', 'other.app']] })).toBe(false);
    expect(isAiDraft({ tags: [] })).toBe(false);
  });
});
