import { strComponent } from '@stufftr/ui/react';
import type { StrAccountSwitcher as StrAccountSwitcherElement } from '@stufftr/ui/web/account-switcher';

const EVENTS = {
  onSelect: 'account-select',
  onAdd: 'account-add',
  onRemove: 'account-remove',
} as const;

/** The active account, and a list to switch between them */
export const StrAccountSwitcher = /* @__PURE__ */ strComponent<
  StrAccountSwitcherElement,
  typeof EVENTS
>('str-account-switcher', () => import('@stufftr/ui/web/account-switcher'), EVENTS);
