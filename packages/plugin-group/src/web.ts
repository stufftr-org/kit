/**
 * @stufftr/plugin-group/web - Defines <str-group-input> and <str-group-view> and registers the
 * `group` field with them
 */

import { registerAction } from '@stufftr/plugins/actions';
import { registerField } from '@stufftr/plugins/fields';
import { groupPlugin, groupResolveAction } from './core';
import './web/input';
import './web/view';

registerField({ ...groupPlugin, inputTagName: 'str-group-input', viewTagName: 'str-group-view' });
registerAction(groupResolveAction);

export { DEFAULT_GROUP_MESSAGES, type GroupMessages } from './web/groupMessages';
export { StrGroupInput } from './web/input';
export { StrGroupView } from './web/view';
export { groupPlugin } from './core';
