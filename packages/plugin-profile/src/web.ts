/**
 * @stufftr/plugin-profile/web
 *
 * Importing this module:
 * 1. Defines <str-profile-input> and <str-profile-view> custom elements
 * 2. Registers the profile plugin (with tag names)
 *    with `registerField` of `@stufftr/plugins/fields`
 */

import { registerAction } from '@stufftr/plugins/actions';
import { profileActions, profilePlugin } from './core';

import './web/profileInput';
import './web/profileView';
import { registerField } from '@stufftr/plugins/fields';

registerField({
  ...profilePlugin,
  inputTagName: 'str-profile-input',
  viewTagName: 'str-profile-view',
});

for (const action of profileActions) registerAction(action);

export { StrProfileInput } from './web/profileInput';
export { StrProfileView } from './web/profileView';
export { DEFAULT_PROFILE_MESSAGES, type ProfileMessages } from './web/profileMessages';
export { profilePlugin } from './core';
