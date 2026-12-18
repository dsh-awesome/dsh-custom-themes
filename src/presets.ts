import type { Localized } from './catalog';
import { limits, type SavedTheme, type Variables } from './shared';

/** Choosing a preset replaces every variable with its values; anything it leaves out stays DSH's. */
export interface Preset {
  id: string;
  title: Localized;
  variables: Variables;
}

const pair = (light: string, dark: string) => ({ light, dark });

/**
 * Parchment follows the Claude desktop app: its warm palette and terracotta accent, serif replies,
 * a narrower transcript, 8px corners on rows and buttons, a flat new-session row, a squarer send
 * button and a 20px composer. Values the app shares with DSH are left out.
 */
const parchment: Variables = {
  '--dsw-alias-bg-base': pair('#faf9f5', '#262624'),
  '--dsw-alias-bg-layer-1': pair('#ffffff', '#30302e'),
  '--dsw-alias-bg-layer-2': pair('#ffffff', '#30302e'),
  '--dsw-alias-bg-layer-3': pair('#ffffff', '#3a3a37'),
  '--dsw-alias-bg-overlay': pair('#f0eee6', '#3a3a37'),
  '--dsw-alias-bg-module-platform': pair('#f5f4ed', '#1f1e1d'),
  '--dsw-specific-sidebar-fill': pair('#f5f4ed', '#1f1e1d'),
  '--dsw-specific-sidebar-nav-item-active': pair('#ebe9e0', '#30302e'),
  '--dsw-specific-input-major': pair('#ffffff', '#30302e'),
  '--dsw-specific-bubble': pair('#f0eee6', '#141413'),
  '--dsw-specific-menu': pair('rgba(255, 255, 255, 0.96)', 'rgba(48, 48, 46, 0.96)'),
  '--dsw-specific-selector': pair('#f0eee6', '#30302e'),
  '--dsw-specific-tip': pair('#f0eee6', '#30302e'),
  '--dsw-alias-bg-skeleton': pair('rgba(31, 30, 29, 0.05)', 'rgba(250, 249, 245, 0.06)'),

  '--dsw-alias-label-primary': pair('#141413', '#faf9f5'),
  '--dsw-alias-label-primary-dimmed': pair('#2b2a27', '#e8e6dc'),
  '--dsw-alias-label-secondary': pair('#3d3d3a', '#c2c0b6'),
  '--dsw-alias-label-tertiary': pair('#73726c', '#9c9a92'),
  '--dsw-alias-label-caption': pair('#9c9a92', '#73726c'),
  '--dsw-alias-label-primary-foreground': pair('#ffffff', '#141413'),
  '--dsw-alias-border-l1': pair('rgba(31, 30, 29, 0.05)', 'rgba(250, 249, 245, 0.05)'),
  '--dsw-alias-border-l2': pair('rgba(31, 30, 29, 0.1)', 'rgba(250, 249, 245, 0.1)'),
  '--dsw-alias-border-l3': pair('rgba(31, 30, 29, 0.14)', 'rgba(250, 249, 245, 0.14)'),
  '--dsw-alias-border-l4': pair('rgba(31, 30, 29, 0.18)', 'rgba(250, 249, 245, 0.18)'),

  '--dsw-alias-brand-primary': pair('#1f1e1d', '#faf9f5'),
  '--dsw-alias-button-primary-fill': pair('#1f1e1d', '#faf9f5'),
  '--dsw-alias-button-primary-hover': pair('#3d3d3a', '#e8e6dc'),
  '--dsw-alias-button-info-fill': pair('#c6613f', '#d97757'),
  '--dsw-alias-button-info-hover': pair('#b05730', '#e08a6d'),
  '--dsw-alias-state-business-primary': pair('#c6613f', '#d97757'),
  '--dsw-alias-state-business-tertiary': pair('#f5e3da', '#4a3129'),
  '--dsw-alias-interactive-bg-hover': pair('rgba(31, 30, 29, 0.05)', 'rgba(250, 249, 245, 0.06)'),
  '--dsw-alias-interactive-bg-active': pair('rgba(31, 30, 29, 0.09)', 'rgba(250, 249, 245, 0.1)'),
  '--dsw-alias-interactive-bg-hover-solid': pair('#f0eee6', '#3a3a37'),
  '--dsw-alias-button-ghost-active-fill': pair('#ebe9e0', '#3a3a37'),
  '--dsw-alias-button-ghost-active-hover': pair('#e5e2d8', '#44443f'),
  '--dsw-alias-button-ghost-active-border': pair('#b4b2a7', '#73726c'),

  // An opaque sidebar, as in the app, instead of the blue-tinted vibrancy.
  '--dsw-specific-sidebar-tint': pair('#f5f4ed', '#1f1e1d'),
  '--dsw-specific-sidebar-glass-fill': pair('rgba(255, 255, 255, 0.6)', 'rgba(250, 249, 245, 0.1)'),
  '--dsw-specific-sidebar-glass-hover': pair('rgba(255, 255, 255, 0.4)', 'rgba(250, 249, 245, 0.15)'),
  '--dsw-specific-sidebar-wash-top': pair('transparent', 'transparent'),
  '--dsw-specific-sidebar-wash-top-clear': pair('transparent', 'transparent'),
  '--dsw-specific-sidebar-wash-bottom': pair('transparent', 'transparent'),
  '--dsw-specific-sidebar-wash-bottom-clear': pair('transparent', 'transparent'),

  '--dsh-sidebar-label-gap': '10px',
  '--custom-themes-new-session-height': '32px',
  '--custom-themes-new-session-border': 'none',
  '--custom-themes-new-session-fill': 'transparent',

  '--dsh-chat-user-width': '768px',
  '--dsl-markdown-paragraph-gap': '12px',
  '--custom-themes-reply-font':
    "'Tiempos Text', 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', serif",
  '--custom-themes-heading-weight': '600',
  '--custom-themes-bubble-radius': '12px',

  '--custom-themes-composer-radius': '20px',
  '--custom-themes-send-radius': '8px',

  '--custom-themes-button-height': '32px',
  '--custom-themes-button-padding': '12px',
  '--custom-themes-button-weight': '500',

  '--dsw-radius-sm': '6px',
  '--dsw-radius-md': '8px',
  '--dsw-radius-lg': '12px',
  '--dsw-radius-xl': '16px',
  '--dsw-radius-panel': '20px',
};

export const presets: Preset[] = [
  { id: 'default', title: { zh: '默认', en: 'Default' }, variables: {} },
  { id: 'parchment', title: { zh: '暖纸', en: 'Parchment' }, variables: parchment },
];

export function validName(name: unknown): name is string {
  if (
    typeof name !== 'string' ||
    !name.trim() ||
    name !== name.trim() ||
    name.length > limits.name ||
    /[\p{Cc}\p{Cf}]/u.test(name)
  )
    return false;
  return (
    name.toLowerCase() !== 'current' &&
    !presets.some((preset) => [preset.id, preset.title.zh, preset.title.en.toLowerCase()].includes(name.toLowerCase()))
  );
}

export function findTheme(themes: SavedTheme[], name: string) {
  return themes.find((theme) => theme.name.toLowerCase() === name.toLowerCase());
}
