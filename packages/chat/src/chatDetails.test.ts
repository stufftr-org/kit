import { describe, expect, it } from 'vitest';
import {
  endOf,
  endsWith,
  higherTransports,
  lowerTransports,
  muteChange,
  muteChoiceOf,
  muteChoices,
  quickChange,
} from './chatDetails';
import type { ChatTransport, Conversation } from './types';

const transport = (id: string, level: string, create: string[]) =>
  ({ id, level, capabilities: { create } }) as unknown as ChatTransport;
const conversation = (id: string, set: Partial<Conversation> = {}): Conversation => ({
  id,
  transport: 'town',
  target: id,
  members: [],
  ...set,
});
const town = { community: { id: 'town' } };

describe('what the details offer', () => {
  it('switches down only to transports for chats with people, where that is allowed', () => {
    const transports = [
      transport('marmot', 'high', ['dm', 'group']),
      transport('concord', 'basic', ['community']),
      transport('nip17', 'basic', ['dm', 'group']),
    ];
    const any = { minSecurity: 'public', allowDowngrade: true } as const;
    expect(lowerTransports({ transports }, 'high', any)).toEqual(['nip17']);
    expect(lowerTransports({ transports }, 'basic', any)).toEqual([]);
    expect(lowerTransports({ transports }, 'high', { ...any, allowDowngrade: false })).toEqual([]);
    expect(lowerTransports({ transports }, 'high', { ...any, minSecurity: 'high' })).toEqual([]);
  });

  it('switches up from a less secure private chat', () => {
    const transports = [transport('marmot', 'high', ['dm']), transport('nip17', 'basic', ['dm'])];
    expect(higherTransports({ transports }, 'basic')).toEqual(['marmot']);
    expect(higherTransports({ transports }, 'high')).toEqual([]);
    expect(higherTransports({ transports }, 'public')).toEqual([]);
  });

  it('leaves a community as a whole, and deletes what is closed', () => {
    expect(endOf({}, 'chat:conversation')).toBe('leave');
    expect(endOf(town, 'chat:conversation')).toBeUndefined();
    expect(endOf(town, 'chat:community')).toBe('leave');
    expect(endOf({ ...town, closed: 'deleted' }, 'chat:conversation')).toBe('delete');
    expect(endOf({ ...town, closed: 'deleted' }, 'chat:community')).toBe('leave');
    expect(endOf({ ...town, closed: 'removed' }, 'chat:community')).toBe('delete');
  });

  it('closes the open chat when its community is left, not when another channel is deleted', () => {
    const [a, b] = [conversation('a', town), conversation('b', town)];
    expect(endsWith(a, a)).toBe(true);
    expect(endsWith(a, b)).toBe(true);
    expect(endsWith({ ...a, closed: 'deleted' }, b)).toBe(false);
    expect(endsWith(conversation('c'), b)).toBe(false);
    expect(endsWith(a, undefined)).toBe(false);
  });

  it('mutes for a time, for good, or not', () => {
    expect(muteChoiceOf({}, 100)).toBe('off');
    expect(muteChoiceOf({ muted: true }, 100)).toBe('forever');
    expect(muteChoiceOf({ mutedUntil: 200 }, 100)).toBe('until');
    expect(muteChoiceOf({ mutedUntil: 200 }, 300)).toBe('off');
    expect(muteChoices({ mutedUntil: 200 }, 100)).toContain('until');
    expect(muteChoices({}, 100)).not.toContain('until');
    expect(muteChange(3600, 100)).toEqual({ mutedUntil: 3700 });
    expect(muteChange('off')).toEqual({ muted: false });
    expect(muteChange('forever')).toEqual({ muted: true });
    // The time chosen before stays
    expect(muteChange('until')).toBeUndefined();
  });

  it("the list's menu turns each setting around", () => {
    const muted = { mutedUntil: Date.now() / 1000 + 60 };
    expect(quickChange('pin', { pinned: true })).toEqual({ pinned: false });
    expect(quickChange('mute', muted)).toEqual({ muted: false });
    expect(quickChange('mute', {})).toEqual({ muted: true });
    expect(quickChange('archive', {})).toEqual({ archived: true });
    expect(quickChange('unread', {})).toEqual({ unread: true });
  });
});
