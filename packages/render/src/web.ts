/**
 * @stufftr/render/web - <str-render>, the Lit renderer of json-render specs with stufftr's
 * components (#692); by default with the registered ones (#693)
 */

import { registryLookup } from './registry';
import { setDefaultLookup } from './web/renderElement';

// <str-render> draws the registered components unless given its own `components`
setDefaultLookup(registryLookup);

export { DEFAULT_RENDER_MESSAGES, type RenderMessages } from './web/renderMessages';
export {
  defaultLookup,
  type StateChangeDetail,
  StrRender,
  setDefaultLookup,
} from './web/renderElement';
