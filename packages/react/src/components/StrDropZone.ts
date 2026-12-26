import { strComponent } from '@stufftr/ui/react';
import type { StrDropZone as StrDropZoneElement } from '@stufftr/ui/web/drop-zone';

const EVENTS = { onFiles: 'files', onChoose: 'choose' } as const;

/** Takes files dropped on its children */
export const StrDropZone = /* @__PURE__ */ strComponent<StrDropZoneElement, typeof EVENTS>(
  'str-drop-zone',
  () => import('@stufftr/ui/web/drop-zone'),
  EVENTS
);
