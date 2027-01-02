/**
 * @stufftr/ui - main entry (framework-free)
 *
 * Design tokens as data and as CSS, the shared primitives as CSS, class and part names,
 * and the style overrides registry. No Lit, React or DOM: `/web` builds the Lit side on it.
 */

export { copyText } from './clipboard';
export {
  type ColorScheme,
  colorSchemes,
  isDarkScheme,
  parseColorScheme,
} from './colorScheme';
export { iconSvg, NP_ICON_VIEW_BOX, type StrIconName, strIcons } from './icons';
export { strClass, strExportParts, strModifier, type StrPart, strPart } from './names';
export { getLocale, onLocaleChange, setLocale } from './locale';
export { overrideDeclarations, overridesCss } from './overridesCss';
export {
  type PanelAlign,
  type PanelPlace,
  panelPlaceCss,
  type PlaceRect,
  type PlaceSize,
  placePanel,
} from './panelPlace';
export { primitiveRules, primitivesCss, primitivesLayer } from './primitivesCss';
export { type SeedName, seedNames } from './palette';
export {
  type BoxSearch,
  exactPick,
  isSearched,
  NOTHING_SEARCHED,
  type SearchPick,
  type SearchResult,
  type SearchState,
  searchLookup,
  searchRows,
} from './searchLookup';
export { colorTokens, mixColors, roleColors } from './roleColors';
export {
  type ResolvedTokens,
  resolveTokens,
  type TokenOverrides,
} from './resolveTokens';
export { saveFile } from './saveFile';
export { slideIndex } from './slides';
export {
  allComponents,
  clearStyles,
  type OverrideMode,
  onStylesChange,
  type ResolvedOverrides,
  registerStyles,
  type StyleOverride,
  stylesFor,
  unstyled,
} from './styleOverrides';
export {
  type DesignSystem,
  defaultSeeds,
  designSystems,
  parseTheme,
  type StrTheme,
  type ThemeParts,
  type ThemeSize,
  themeCss,
  themeSeeds,
  themeSizes,
} from './theme';
export {
  parseThemeJson,
  setThemeSeed,
  setThemeValue,
  type ThemeControls,
  type ThemeJsonResult,
  type ThemeValueKey,
  themeControls,
  themeDefaults,
  themeFonts,
  themeIndex,
  themeJson,
} from './themeEdit';
export { THEME_KIND, THEME_TAG, themeEventTags, themeFromTags } from './themeEvent';
export {
  addLook,
  hasLook,
  isHardToRead,
  parseLooks,
  type ThemePreset,
  type ThemePresetAt,
} from './themeLooks';
export {
  type AccentRole,
  accentRoles,
  type BaseColorRole,
  baseColorRoles,
  type ColorMode,
  type ColorRole,
  type ContainerRole,
  containerMix,
  elevationTokens,
  motionTokens,
  type RadiusStep,
  radiusScale,
  radiusSteps,
  type SpaceStep,
  shapeTokens,
  spaceScale,
  type TypeStep,
  tokenName,
  tokenVar,
  typeScale,
  typeSteps,
  typeTokens,
} from './tokens';
export { tokenLayer, tokenRules, tokensCss } from './tokensCss';

/** Tokens and primitives together: the global stylesheet for apps and plain HTML (`ui.css`) */
export { uiCss } from './uiCss';
