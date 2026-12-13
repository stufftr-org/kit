import { referencePlugin } from './core';
import './web/input';
import './web/view';
import { registerField } from '@stufftr/plugins/fields';

registerField({
  ...referencePlugin,
  inputTagName: 'str-reference-input',
  viewTagName: 'str-reference-view',
});

export { referencePlugin } from './core';
