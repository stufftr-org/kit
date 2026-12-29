/**
 * The list field's data and its saving, registered by the main entry; `/web` imports this too, so
 * its registration with the input comes later, which wins, in whichever order an app imports them
 */

import { registerAction } from '@stufftr/plugins/actions';
import { registerField } from '@stufftr/plugins/fields';
import { listFieldPlugin, listSaveAction } from './listField';

registerField(listFieldPlugin);
registerAction(listSaveAction);
