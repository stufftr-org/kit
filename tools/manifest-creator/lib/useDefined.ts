'use client';

import { useEffect, useState } from 'react';

/**
 * Loads custom elements on the client (`load`: a module-level function, e.g.
 * `() => import('@stufftr/ui/web/segmented')`) and says when they are defined. React sets an
 * element's object properties (`options`, `messages`) as properties only once it is defined, so a
 * page renders such an element after this turns true.
 */
export function useDefined(load: () => Promise<unknown>): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let mounted = true;
    void load().then(() => {
      if (mounted) setReady(true);
    });
    return () => {
      mounted = false;
    };
  }, [load]);
  return ready;
}
