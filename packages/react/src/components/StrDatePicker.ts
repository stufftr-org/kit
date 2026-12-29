import { type StrComponent, strComponent } from '@stufftr/ui/react';
import type { StrDatePicker as StrDatePickerElement } from '@stufftr/ui/web/date-picker';

const EVENTS = { onChange: 'str-change' } as const;

/** A date field with a calendar */
export const StrDatePicker: StrComponent<StrDatePickerElement, typeof EVENTS> =
  /* @__PURE__ */ strComponent<StrDatePickerElement, typeof EVENTS>(
    'str-date-picker',
    () => import('@stufftr/ui/web/date-picker'),
    EVENTS
  );
