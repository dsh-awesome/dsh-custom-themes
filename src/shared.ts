import { catalog, entries } from './catalog';

export const name = 'dsh-custom-themes';
export const settingsPath = '/api/dsh-custom-themes/settings';
export const imagePath = '/api/dsh-custom-themes/image';
export const requestHeader = 'X-DSH-Custom-Themes';
// Opens the style the index embeds, so the client can find and replace that copy.
export const styleMarker = '/* dsh-custom-themes */';
export const safeModeParameter = 'dsh-safe-theme';

export const limits = { text: 256 * 1024, image: 20 * 1024 * 1024, name: 40, headline: 60 };

// No element carries this id. Inside :not() and :is() it lifts a rule above the host's class
// selectors (including html[data-platform] body), so the order of style elements does not matter.
const anchor = '#' + name;
export const anyBody = `body:not(${anchor})`;
export const lightBody = `body:not([data-ds-dark-theme], ${anchor})`;
export const darkBody = `body[data-ds-dark-theme]:not(${anchor})`;

/** A colour has a value per scheme; every other variable has one value for both. */
export type Value = string | { light?: string; dark?: string };
export type Variables = Record<string, Value>;

export interface Code {
  enabled: boolean;
  text: string;
}

/** An uploaded image id, an http(s) address, or empty for none. */
export type Image = string;

export interface Backdrop {
  image: Image;
  fit: 'cover' | 'contain' | 'tile';
  /** Blur of the image, in px. */
  blur: number;
  /** How much of the sidebar and conversation colour covers the image, in percent. */
  opacity: number;
}

export interface Brand {
  image: Image;
  /** Replaces the name beside the logo; empty keeps DSH's. */
  name: string;
  hideName: boolean;
  /** Plain text, or a dark nameplate like the badge in DSH's own wordmark. */
  nameStyle: 'text' | 'badge';
}

/** The blank session's home screen. */
export interface Hero {
  /** Replaces the mark before the headline. */
  image: Image;
  /** Replaces the headline and its preview badge; empty keeps DSH's. */
  headline: string;
  /** Hides the code art the official build draws behind the home screen. */
  hideCode: boolean;
}

export interface Appearance {
  variables: Variables;
  backdrop: Backdrop;
  brand: Brand;
  hero: Hero;
}

export interface SavedTheme {
  name: string;
  appearance: Appearance;
}

export type ThemeChange =
  | { action: 'create' | 'edit'; name: string; appearance: Appearance }
  | { action: 'variables'; name: string; variables: Variables }
  | { action: 'delete'; name: string; draftImages?: string[] };

export interface ThemeSettings extends Appearance {
  css: Code;
  js: Code;
}

export interface SettingsState {
  themes: SavedTheme[];
  presetVariables: Record<string, Variables>;
  activeTheme?: string;
  settings: ThemeSettings;
  revision: string;
  /** Variables and custom CSS, with :dsh() selectors still unresolved. */
  css: string;
  issue?: 'invalid' | 'read';
}

export type SettingsError = 'invalid' | 'size' | 'conflict' | 'read' | 'write';
export type ImageError = 'type' | 'size' | 'write';

/** Uploads are stored by content hash; the extension carries the type. */
export const imageTypes: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
};
export const isImageId = (value: string) => /^[a-f0-9]{32}\.(png|jpg|gif|webp|svg)$/.test(value);

function isImageAddress(value: string) {
  // Quotes, brackets and spaces would end the CSS url() it is written into.
  if (value.length > 2048 || /["'()\\\s<>]/.test(value)) return false;
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

export const isImage = (value: string) => value === '' || isImageId(value) || isImageAddress(value);

/** Where the page loads an image from, relative to the document like every other request. */
export const imageSource = (image: Image) => (isImageId(image) ? `${imagePath.slice(1)}?id=${image}` : image);

export const emptySettings: ThemeSettings = {
  variables: {},
  backdrop: { image: '', fit: 'cover', blur: 0, opacity: 80 },
  brand: { image: '', name: '', hideName: false, nameStyle: 'badge' },
  hero: { image: '', headline: '', hideCode: false },
  css: { enabled: true, text: '' },
  js: { enabled: false, text: '' },
};

// A value must stay inside its declaration and its style element.
export const isVariableValue = (value: string) => !/[{};]|<\/|\/\*/.test(value);

function code(value: unknown): Code | undefined {
  const input = value as Partial<Code> | undefined;
  if (typeof input?.enabled !== 'boolean' || typeof input.text !== 'string') return;
  return { enabled: input.enabled, text: input.text };
}

/**
 * Trims every value and drops the empty ones, in catalog order, so two equal themes serialize the
 * same. Undefined when a name is not in the catalog or a value is malformed.
 */
export function cleanVariables(value: unknown): Variables | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some((key) => !entries.has(key))) return;
  const text = (item: unknown) => (typeof item === 'string' && isVariableValue(item) ? item.trim() : undefined);
  const output: Variables = {};
  for (const entry of catalog) {
    const item = input[entry.name];
    if (item === undefined) continue;
    if (entry.schemes) {
      const pair = item as { light?: unknown; dark?: unknown };
      if (!pair || typeof pair !== 'object' || Object.keys(pair).some((key) => key !== 'light' && key !== 'dark')) {
        return;
      }
      const light = pair.light === undefined ? '' : text(pair.light);
      const dark = pair.dark === undefined ? '' : text(pair.dark);
      if (light === undefined || dark === undefined) return;
      const kept: { light?: string; dark?: string } = {};
      if (light) kept.light = light;
      if (dark) kept.dark = dark;
      if (light || dark) output[entry.name] = kept;
    } else {
      const single = text(item);
      if (single === undefined) return;
      if (single) output[entry.name] = single;
    }
  }
  return output;
}

const whole = (value: unknown, max: number): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max;

function backdrop(value: unknown): Backdrop | undefined {
  const input = value as Partial<Backdrop> | undefined;
  if (typeof input?.image !== 'string' || !isImage(input.image.trim())) return;
  if (!['cover', 'contain', 'tile'].includes(input.fit as string)) return;
  if (!whole(input.blur, 50) || !whole(input.opacity, 100)) return;
  return { image: input.image.trim(), fit: input.fit!, blur: input.blur, opacity: input.opacity };
}

function brand(value: unknown): Brand | undefined {
  const input = value as Partial<Brand> | undefined;
  if (typeof input?.image !== 'string' || !isImage(input.image.trim())) return;
  if (typeof input.name !== 'string' || input.name.trim().length > limits.name) return;
  if (typeof input.hideName !== 'boolean' || !['text', 'badge'].includes(input.nameStyle as string)) return;
  return { image: input.image.trim(), name: input.name.trim(), hideName: input.hideName, nameStyle: input.nameStyle! };
}

function hero(value: unknown): Hero | undefined {
  const input = value as Partial<Hero> | undefined;
  if (typeof input?.image !== 'string' || !isImage(input.image.trim())) return;
  if (typeof input.headline !== 'string' || input.headline.trim().length > limits.headline) return;
  if (typeof input.hideCode !== 'boolean') return;
  return { image: input.image.trim(), headline: input.headline.trim(), hideCode: input.hideCode };
}

export function appearance({ variables, backdrop, brand, hero }: Appearance): Appearance {
  return { variables, backdrop, brand, hero };
}

export function parseAppearance(value: unknown): Appearance | undefined {
  const input = value as Partial<Appearance> | undefined;
  const variables = cleanVariables(input?.variables);
  const backdropValue = backdrop(input?.backdrop);
  const brandValue = brand(input?.brand);
  const heroValue = hero(input?.hero);
  if (!variables || !backdropValue || !brandValue || !heroValue) return;
  return { variables, backdrop: backdropValue, brand: brandValue, hero: heroValue };
}

/** Accepts only a complete settings object; anything else reads as invalid. */
export function parseSettings(value: unknown): ThemeSettings | 'invalid' | 'size' {
  const input = value as Partial<ThemeSettings> | undefined;
  const visual = parseAppearance(value);
  const css = code(input?.css);
  const js = code(input?.js);
  if (!visual || !css || !js) return 'invalid';
  if (css.text.length > limits.text || js.text.length > limits.text) return 'size';
  return { ...visual, css, js };
}

const fits: Record<Backdrop['fit'], string> = {
  cover: 'center / cover no-repeat',
  contain: 'center / contain no-repeat',
  tile: 'top left / auto repeat',
};

/**
 * The background image sits on a fixed layer behind the whole window. The window frame and the
 * columns stop painting their own colour, and the sidebar and conversation paint theirs at the
 * chosen opacity, so the image shows through once rather than once per stacked layer.
 */
export function backdropCss({ image, fit, blur, opacity }: Backdrop) {
  if (!image) return '';
  const layer = [
    "content: ''",
    'position: fixed',
    // A blurred edge fades into the window colour; the overhang keeps it outside the window.
    `inset: ${-2 * blur}px`,
    'z-index: -1',
    'pointer-events: none',
    `background: url("${imageSource(image)}") ${fits[fit]}`,
  ];
  if (blur) layer.push(`filter: blur(${blur}px)`);
  const tint = (colour: string) => `color-mix(in srgb, var(${colour}) ${opacity}%, transparent)`;
  const conversation = ':dsh(ui-conversation/skeleton/ConversationRoot.root)';
  const panel = ':dsh(ui-layout/AppFrame.mainPanel)[data-global-panel]';
  return (
    block(`${anyBody}::before`, layer) +
    block(':dsh(ui-layout/AppFrame.frame), :dsh(ui-layout/AppFrame.centerCol), :dsh(ui-sidebar/SidebarRoot.root)', [
      'background: transparent',
    ]) +
    block(':dsh(ui-layout/AppFrame.sidebarCol)', [`background: ${tint('--dsw-specific-sidebar-fill')}`]) +
    block(`${conversation}, ${panel}`, [`background: ${tint('--dsw-alias-bg-base')}`]) +
    // The panel already paints the tint behind an embedded conversation and its header.
    block(`${panel} ${conversation}`, ['background: transparent'])
  );
}

function block(selector: string, declarations: string[]) {
  return declarations.length ? `${selector} {\n${declarations.map((line) => `  ${line};`).join('\n')}\n}\n` : '';
}

/** Declarations for every variable with a value, then the rules those variables drive. */
export function variableCss(variables: Variables) {
  const shared: string[] = [];
  const light: string[] = [];
  const dark: string[] = [];
  const placed = new Map<string, string[]>();
  const rules: string[] = [];
  for (const entry of catalog) {
    const value = variables[entry.name];
    if (value === undefined) continue;
    if (typeof value === 'object') {
      if (value.light) light.push(`${entry.name}: ${value.light}`);
      if (value.dark) dark.push(`${entry.name}: ${value.dark}`);
    } else if (entry.on) {
      placed.set(entry.on, [...(placed.get(entry.on) ?? []), `${entry.name}: ${value}`]);
    } else {
      shared.push(`${entry.name}: ${value}`);
    }
    if (entry.rules) rules.push(entry.rules + '\n');
  }
  // The index paints before DSH's sheets load; the page colour has to come with the variable.
  const page = variables['--dsw-alias-bg-base'];
  if (typeof page === 'object') {
    if (page.light) light.push('background-color: var(--dsw-alias-bg-base)');
    if (page.dark) dark.push('background-color: var(--dsw-alias-bg-base)');
  }
  return (
    block(anyBody, shared) +
    block(lightBody, light) +
    block(darkBody, dark) +
    [...placed].map(([selector, declarations]) => block(selector, declarations)).join('') +
    rules.join('')
  );
}

/**
 * Turns `:dsh(<package>/<module>.<class>)` into the host's hashed CSS module class, for example
 * `:dsh(ui-primitives/Button.primary)`. `:dsh-last()` matches only where that class comes last in
 * the element's class list, so no other component added a class after it. Anything it cannot find
 * matches nothing.
 */
export function resolveSelectors(css: string, resolve: (module: string, local: string) => string | undefined) {
  return css.replace(
    /:dsh(-last)?\(\s*([\w./-]+)\.([A-Za-z][\w-]*)\s*\)/g,
    (_, last: string | undefined, module: string, local: string) => {
      const found = resolve(module, local);
      if (!found) return ':not(*)';
      // `found` is copied from the host's own selector text, so it is already a valid class token.
      const own = `:is(.${found}, ${anchor})`;
      return last ? `${own}:is([class="${found}"], [class$=" ${found}"])` : own;
    },
  );
}

// Backslashes, quotes and line breaks would end a CSS string; "<" could close the style element.
const cssString = (text: string) =>
  '"' + text.replace(/[\\"<\n\r]/g, (char) => `\\${char.charCodeAt(0).toString(16)} `) + '"';

/**
 * DSH gives plugins no way to set the home headline, so a replacement hides the headline and its
 * badge and draws the text in their place. The code art belongs to DSH's official brand package.
 */
export function heroCss({ headline, hideCode }: Hero) {
  const title = ':dsh(ui-conversation/skeleton/HeroShell.titleGroup)';
  return (
    (headline
      ? block(`${title} > *`, ['display: none']) + block(`${title}::after`, [`content: ${cssString(headline)}`])
      : '') + (hideCode ? block(':dsh(ui-brand-official/home-whale/PixelWhale.canvas)', ['display: none']) : '')
  );
}
