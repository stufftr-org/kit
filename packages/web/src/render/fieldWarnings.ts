/**
 * What a field says doesn't block publishing (#560): its input fires this (detail
 * `{ warnings }`, texts, bubbling and composed); `<str-field-frame>` shows them under the field and
 * `StrPost` asks before publishing with them.
 */
export const FIELD_WARNINGS_EVENT = 'str-field-warnings';
