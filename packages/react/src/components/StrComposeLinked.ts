import type { StrComposeLinked as StrComposeLinkedElement } from '@stufftr/web/render';
import { withRegistry } from './registry';
import { type StrComponent, strComponent } from './strComponent';

/** A form for a post linked to another */
export const StrComposeLinked: StrComponent<StrComposeLinkedElement> =
  strComponent<StrComposeLinkedElement>(
    'str-compose-linked',
    withRegistry(() => import('@stufftr/web/render'))
  );
