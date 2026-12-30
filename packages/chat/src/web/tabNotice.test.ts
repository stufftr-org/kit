// @vitest-environment happy-dom
import { render } from 'lit';
import { expect, it, vi } from 'vitest';
import type { Chat } from '../chat';
import { DEFAULT_CHAT_MESSAGES } from '../chatMessages';
import type { TabState } from '../types';
import { tabNotice } from './tabNotice';

it('says where the chats are or why they didn’t start, and takes over (#1007)', () => {
  const takeOver = vi.fn();
  const shown = (state: TabState): HTMLElement => {
    const root = document.createElement('div');
    const chat = { tab: () => ({ state: () => state, takeOver }) } as unknown as Chat;
    render(tabNotice(chat, 'marmot', DEFAULT_CHAT_MESSAGES), root);
    return root;
  };
  expect(shown({ state: 'here' }).textContent).toBe('');
  expect(shown({ state: 'starting' }).textContent).toBe('');
  const elsewhere = shown({ state: 'elsewhere' });
  expect(elsewhere.textContent).toContain('in use in another tab');
  elsewhere.querySelector('button')?.click();
  expect(takeOver).toHaveBeenCalledOnce();
  const failed = shown({ state: 'failed', reason: 'No room left' });
  expect(failed.textContent).toContain("couldn't start: No room left");
  expect(failed.querySelector('button')?.textContent?.trim()).toBe('Try again');
});
