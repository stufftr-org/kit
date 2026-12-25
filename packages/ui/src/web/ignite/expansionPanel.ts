/** Ignite UI's elements behind the disclosure wrapper; loaded on demand (`load.ts`) */

import {
  defineComponents,
  IgcExpansionPanelComponent,
  IgcThemeProviderComponent,
} from 'igniteui-webcomponents';

defineComponents(IgcExpansionPanelComponent, IgcThemeProviderComponent);

export { setLibraryLocale } from './libraryLocale';
export { igniteStyles } from './styles';
