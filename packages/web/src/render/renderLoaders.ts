/**
 * @stufftr/web/render - How the renderer's own components load (#695, #696): `@stufftr/render`
 * registers their contracts (`StrPost`, `StrDashboard`, `StrAggregate`); here each gets the import
 * of its element, so a page loads it only where a spec places one (Q15 on #698)
 */

import '@stufftr/render/renderComponents';
import { getComponent, registerComponent } from '@stufftr/plugins/components';

const LOADERS: Readonly<Record<string, () => Promise<unknown>>> = {
  'str-post': () => import('./postElement'),
  'str-dashboard': () => import('./dashboardElement'),
  'str-aggregate': () => import('./aggregateElement'),
};

for (const [id, load] of Object.entries(LOADERS)) {
  const contract = getComponent(id);
  if (contract && !contract.load) registerComponent({ ...contract, load });
}
