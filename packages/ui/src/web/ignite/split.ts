/** Ignite UI's elements behind the split wrapper; loaded on demand (`load.ts`) */

import {
  defineComponents,
  IgcSplitterComponent,
  IgcThemeProviderComponent,
} from 'igniteui-webcomponents';

defineComponents(IgcSplitterComponent, IgcThemeProviderComponent);

export { setLibraryLocale } from './libraryLocale';
export { igniteStyles } from './styles';
