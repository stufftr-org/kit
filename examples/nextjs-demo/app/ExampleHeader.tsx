'use client';

import { followColorScheme } from '@stufftr/ui/browser';
import '@stufftr/ui/web/segmented';
import { useEffect, useRef } from 'react';
import { exampleHeader } from '../../shared/examplePage.js';

/** The bar of all examples' pages: back to the list, the source, the theme */
export function ExampleHeader() {
  const header = useRef<HTMLElement>(null);
  useEffect(() => {
    const all = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/../`;
    if (!header.current) return;
    exampleHeader(header.current, { folder: 'nextjs-demo', all, ui: { followColorScheme } });
  }, []);
  return <header ref={header} />;
}
