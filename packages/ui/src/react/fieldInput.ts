import { type StrComponent, strComponent } from './strComponent';

/** What every field's input tells: `event.detail.value` is the new value */
const EVENTS = { onChange: 'str-value-changed' } as const;

/** A component of a field's input: `value`, `field` and its own properties; `onChange` */
export const fieldInput = <P extends object>(
  tagName: string,
  loadElement: () => Promise<unknown>
): StrComponent<P, typeof EVENTS> => strComponent(tagName, loadElement, EVENTS);
