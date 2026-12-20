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
export {
  type Keeper,
  type KeepReach,
  type KeepResult,
  type KeepStorage,
  keeperOf,
  keeperTargets,
  LOCAL_KEEP_PREFIX,
  LOCAL_KEEPER,
  localKeeper,
  onKeepersChange,
  readKept,
  registerKeeper,
  writeKept,
  writeKeptAll,
} from './keep';
export {
  askKeep,
  availableKeepTarget,
  COMMUNITY_KEEPER,
  clearKeepChoices,
  communityTarget,
  hasKeepPrompt,
  KEEP_CHOICES_KEY,
  KEEP_FALLBACKS,
  type KeepAnswer,
  type KeepChoice,
  type KeepConsentQuestion,
  type KeepMoveQuestion,
  type KeepPrompt,
  type KeepQuestion,
  keepChoiceOf,
  keepChoices,
  keepPlace,
  keepReach,
  knownKeepPlace,
  onKeepChoicesChange,
  readKeptValue,
  setKeepChoice,
  setKeepPrompt,
  shareKept,
  writeKeptValue,
} from './keepConsent';
export {
  isSharedSetting,
  registerSharedSetting,
  type SharedSetting,
  sharedSettingOf,
  sharedSettings,
} from './sharedSettings';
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
export { colorTokens, mixColors, roleColors } from './roleColors';
export {
  type ResolvedTokens,
  resolveTokens,
  type TokenOverrides,
} from './resolveTokens';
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
export {
  readKeptTheme,
  registerThemeSettings,
  SHARED_SCHEME_KEY,
  SHARED_THEME_KEY,
  shareKeptTheme,
  themeFromSettings,
  themeSettings,
} from './themeKeep';
export { DEFAULT_THEME_KEEP_MESSAGES, type ThemeKeepMessages } from './themeKeepMessages';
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
