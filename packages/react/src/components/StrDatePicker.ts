import type { StrDatePicker as StrDatePickerElement } from '@stufftr/ui/web/date-picker';
import { type StrComponent, strComponent } from './strComponent';

const EVENTS = { onChange: 'str-change' } as const;

/** A date field with a calendar */
export const StrDatePicker: StrComponent<StrDatePickerElement, typeof EVENTS> = strComponent<
  StrDatePickerElement,
  typeof EVENTS
>('str-date-picker', () => import('@stufftr/ui/web/date-picker'), EVENTS);
