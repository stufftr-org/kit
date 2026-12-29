import { registerAction } from '@stufftr/plugins/actions';
import { referenceActions, referencePlugin } from './core';
import './web/input';
import './web/view';
import { registerField } from '@stufftr/plugins/fields';

registerField({
  ...referencePlugin,
  inputTagName: 'str-reference-input',
  viewTagName: 'str-reference-view',
});

for (const action of referenceActions) registerAction(action);

export { referencePlugin } from './core';
export { StrReferenceInput } from './web/input';
export { StrReferenceView } from './web/view';
