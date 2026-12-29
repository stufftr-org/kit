/**
 * @stufftr/react - Elements that place other components (posts, pages) need the registry of
 * `@stufftr/web` and the fields of a standard note. Loaded with the element, not with the module:
 * a page without one of them doesn't load it.
 */

import { loadComponent } from '@stufftr/plugins/components';

/** A loader that has the registry filled first */
export const withRegistry = (load: () => Promise<unknown>) => () =>
  Promise.all([import('@stufftr/web/components'), import('@stufftr/web/standard-fields')]).then(
    load
  );

/** The loader of a registered component's element */
export const registered = (id: string) => withRegistry(() => loadComponent(id));
