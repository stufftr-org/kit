/**
 * @stufftr/ui/web - Lit side of the design system
 *
 * Styles for shadow DOM (`strStyles`), the token installer and `StrElement`, the base class that
 * applies `registerStyles` overrides. The tokens, names and registry come from the main entry.
 */

export { avatar } from './web/avatar';
export { followColorScheme, setSignerColorScheme } from './web/colorScheme';
export { icon, iconOrText } from './web/icon';
export { isWithin } from './web/isWithin';
export { StrElement } from './web/strElement';
export { installTokens, strBase, strPrimitives, strStyles } from './web/styles';
