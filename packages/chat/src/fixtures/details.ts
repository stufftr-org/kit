/** Test helper: the details a chat element shows */

import { expect } from 'vitest';
import type { StrChatDetails } from '../web/detailsElement';

/** Runs `open`, then waits for the panel */
export async function detailsOf(host: HTMLElement, open: () => unknown) {
  await open();
  const find = () => host.shadowRoot?.querySelector<StrChatDetails>('str-chat-details');
  await expect.poll(() => find()?.shadowRoot?.querySelector('str-dialog')).toBeTruthy();
  const element = find() as StrChatDetails;
  // Its settings are loaded
  await new Promise((resolve) => setTimeout(resolve, 10));
  await element.updateComplete;
  const root = element.shadowRoot as ShadowRoot;
  const rows = () =>
    [...root.querySelectorAll<HTMLButtonElement>('button.str-list-item')].map((button) => ({
      button,
      label: button.querySelector('.label')?.textContent?.trim() ?? '',
    }));
  return {
    element,
    root,
    heading: () => root.querySelector('str-dialog')?.getAttribute('heading'),
    labels: () => rows().map((r) => r.label),
    click: (label: string) => {
      const row = rows().find((r) => r.label === label);
      if (!row) throw new Error(`No ${label} in ${rows().map((r) => r.label)}`);
      row.button.click();
    },
    /** Says yes to what it asks */
    answer: () => {
      const asked = element._asking;
      if (!asked) throw new Error('Nothing asked');
      element._asking = undefined;
      asked.run();
    },
  };
}
