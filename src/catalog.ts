import { hostDefaults } from './host-defaults';

/**
 * Every variable the settings page lists. Three kinds:
 * - DSH tokens (--dsw-*, --ds-*): declared on body, where DSH declares them. Their DSH values are
 *   generated into host-defaults.ts by scripts/host-defaults.mjs.
 * - DSH component variables (--dsh-*, --dsl-*): DSH declares them on a component, so `on` names
 *   that component and the value is declared there.
 * - The plugin's own (--custom-themes-*): declared on body and read by `rules`, which reach DSH's
 *   components through :dsh() selectors.
 * `rules` are written only while the variable has a value, so an unset variable leaves DSH's own
 * styles untouched, including the ones that change by platform or state.
 */

export type Group =
  | 'surface'
  | 'text'
  | 'accent'
  | 'mac'
  | 'type'
  | 'shape'
  | 'sidebar'
  | 'chat'
  | 'composer'
  | 'button';
export type Localized = { zh: string; en: string };

export interface Entry {
  name: string;
  group: Group;
  title: Localized;
  /** One value for the light scheme and one for the dark scheme. */
  schemes?: true;
  /** DSH's value when host-defaults.ts has none: taken from the component's own CSS, or described. */
  fallback?: string | Localized;
  /** The component the declaration goes on instead of body. */
  on?: string;
  /** CSS that reads the variable; written only while it has a value. */
  rules?: string;
}

export const groups: { id: Group; title: Localized }[] = [
  { id: 'surface', title: { zh: '底色', en: 'Surfaces' } },
  { id: 'text', title: { zh: '文字与边框', en: 'Text and borders' } },
  { id: 'accent', title: { zh: '强调色与交互', en: 'Accent and states' } },
  { id: 'mac', title: { zh: 'macOS 侧栏', en: 'macOS sidebar' } },
  { id: 'type', title: { zh: '字体', en: 'Fonts' } },
  { id: 'shape', title: { zh: '圆角与动效', en: 'Corners and motion' } },
  { id: 'sidebar', title: { zh: '侧栏布局', en: 'Sidebar layout' } },
  { id: 'chat', title: { zh: '对话', en: 'Conversation' } },
  { id: 'composer', title: { zh: '输入框', en: 'Composer' } },
  { id: 'button', title: { zh: '按钮', en: 'Buttons' } },
];

const sidebar = ':dsh(ui-sidebar/SidebarRoot.root)';
const markdown = ':dsh(ui-chat/chat/AssistantMarkdown.root) :dsh(ui-primitives/markdown/MarkdownText.markdown)';

const colour = (group: Group, name: string, zh: string, en: string): Entry => ({
  name,
  group,
  title: { zh, en },
  schemes: true,
});

export const catalog: Entry[] = [
  colour('surface', '--dsw-alias-bg-base', '页面', 'Page'),
  colour('surface', '--dsw-specific-sidebar-fill', '侧栏', 'Sidebar'),
  colour('surface', '--dsw-specific-sidebar-nav-item-active', '侧栏选中项', 'Sidebar selection'),
  colour('surface', '--dsw-specific-input-major', '输入框', 'Composer'),
  colour('surface', '--dsw-specific-bubble', '用户消息气泡', 'User message'),
  colour('surface', '--dsw-alias-bg-layer-1', '卡片层 1', 'Layer 1'),
  colour('surface', '--dsw-alias-bg-layer-2', '卡片层 2', 'Layer 2'),
  colour('surface', '--dsw-alias-bg-layer-3', '卡片层 3', 'Layer 3'),
  colour('surface', '--dsw-alias-bg-module-platform', '模块底色', 'Module'),
  colour('surface', '--dsw-alias-bg-overlay', '浮层', 'Overlay'),
  colour('surface', '--dsw-specific-menu', '菜单', 'Menu'),
  colour('surface', '--dsw-specific-selector', '选择器', 'Selector'),
  colour('surface', '--dsw-specific-tip', '提示条', 'Tip'),
  colour('surface', '--dsw-alias-bg-skeleton', '加载占位', 'Skeleton'),

  colour('text', '--dsw-alias-label-primary', '主要文字', 'Primary text'),
  colour('text', '--dsw-alias-label-primary-dimmed', '主要文字（弱）', 'Primary text, dimmed'),
  colour('text', '--dsw-alias-label-secondary', '次要文字', 'Secondary text'),
  colour('text', '--dsw-alias-label-tertiary', '辅助文字', 'Tertiary text'),
  colour('text', '--dsw-alias-label-caption', '说明文字', 'Caption'),
  colour('text', '--dsw-alias-label-primary-foreground', '主按钮文字', 'Text on primary buttons'),
  colour('text', '--dsw-alias-border-l1', '边框 1', 'Border 1'),
  colour('text', '--dsw-alias-border-l2', '边框 2', 'Border 2'),
  colour('text', '--dsw-alias-border-l3', '边框 3', 'Border 3'),
  colour('text', '--dsw-alias-border-l4', '边框 4', 'Border 4'),

  colour('accent', '--dsw-alias-brand-primary', '品牌色', 'Brand'),
  colour('accent', '--dsw-alias-button-primary-fill', '主按钮', 'Primary button'),
  colour('accent', '--dsw-alias-button-primary-hover', '主按钮悬停', 'Primary button, hover'),
  colour('accent', '--dsw-alias-button-info-fill', '强调按钮', 'Accent button'),
  colour('accent', '--dsw-alias-button-info-hover', '强调按钮悬停', 'Accent button, hover'),
  colour('accent', '--dsw-alias-state-business-primary', '强调文字与光标', 'Accent text and caret'),
  colour('accent', '--dsw-alias-state-business-tertiary', '强调底色', 'Accent tint'),
  colour('accent', '--dsw-alias-interactive-bg-hover', '悬停', 'Hover'),
  colour('accent', '--dsw-alias-interactive-bg-active', '按下', 'Pressed'),
  colour('accent', '--dsw-alias-interactive-bg-hover-solid', '悬停（不透明）', 'Hover, opaque'),
  colour('accent', '--dsw-alias-button-ghost-active-fill', '选中', 'Selected'),
  colour('accent', '--dsw-alias-button-ghost-active-hover', '选中悬停', 'Selected, hover'),
  colour('accent', '--dsw-alias-button-ghost-active-border', '选中描边', 'Selected border'),

  colour('mac', '--dsw-specific-sidebar-tint', '侧栏着色', 'Sidebar tint'),
  colour('mac', '--dsw-specific-sidebar-glass-fill', '侧栏按钮', 'Sidebar button'),
  colour('mac', '--dsw-specific-sidebar-glass-hover', '侧栏按钮悬停', 'Sidebar button, hover'),
  colour('mac', '--dsw-specific-sidebar-wash-top', '顶部光晕', 'Top wash'),
  colour('mac', '--dsw-specific-sidebar-wash-top-clear', '顶部光晕末端', 'Top wash, end'),
  colour('mac', '--dsw-specific-sidebar-wash-bottom', '底部光晕', 'Bottom wash'),
  colour('mac', '--dsw-specific-sidebar-wash-bottom-clear', '底部光晕末端', 'Bottom wash, end'),

  { name: '--dsw-font-family', group: 'type', title: { zh: '界面字体', en: 'Interface font' } },
  {
    name: '--custom-themes-reply-font',
    group: 'type',
    title: { zh: '回复字体', en: 'Reply font' },
    fallback: { zh: '同界面字体', en: 'Same as the interface font' },
    // Code keeps the code font: only text elements take the reply font.
    rules: `${markdown}, ${markdown} :is(h1, h2, h3, h4, h5, h6, p, li, blockquote, td, th) { font-family: var(--custom-themes-reply-font); }`,
  },
  {
    name: '--custom-themes-heading-weight',
    group: 'type',
    title: { zh: '回复标题字重', en: 'Reply heading weight' },
    fallback: '700',
    rules: `${markdown} :is(h1, h2, h3, h4) { font-weight: var(--custom-themes-heading-weight); }`,
  },
  { name: '--ds-font-family-code', group: 'type', title: { zh: '代码字体', en: 'Code font' } },

  { name: '--dsw-radius-xs', group: 'shape', title: { zh: '圆角 XS', en: 'Corner XS' } },
  { name: '--dsw-radius-sm', group: 'shape', title: { zh: '圆角 S', en: 'Corner S' } },
  { name: '--dsw-radius-md', group: 'shape', title: { zh: '圆角 M（按钮、侧栏行）', en: 'Corner M (buttons, rows)' } },
  { name: '--dsw-radius-lg', group: 'shape', title: { zh: '圆角 L', en: 'Corner L' } },
  { name: '--dsw-radius-xl', group: 'shape', title: { zh: '圆角 XL', en: 'Corner XL' } },
  { name: '--dsw-radius-panel', group: 'shape', title: { zh: '面板圆角', en: 'Panel corners' } },
  { name: '--ds-transition-duration', group: 'shape', title: { zh: '动画时长', en: 'Transition' } },

  {
    name: '--custom-themes-sidebar-row-height',
    group: 'sidebar',
    title: { zh: '行高', en: 'Row height' },
    fallback: '32px',
    rules: `:dsh(ui-workspace/rows/Rows.sessionRow) { height: var(--custom-themes-sidebar-row-height); }
:dsh(ui-sidebar/SidebarRoot.panelRow) { min-height: var(--custom-themes-sidebar-row-height); padding-block: 0; }`,
  },
  {
    name: '--dsh-sidebar-inline-padding',
    group: 'sidebar',
    title: { zh: '侧栏左右留白', en: 'Side padding' },
    fallback: '8px',
    on: sidebar,
  },
  {
    name: '--dsh-sidebar-row-padding',
    group: 'sidebar',
    title: { zh: '行首缩进', en: 'Row indent' },
    fallback: '12px',
    on: sidebar,
  },
  {
    name: '--dsh-sidebar-label-gap',
    group: 'sidebar',
    title: { zh: '图标与文字间距', en: 'Icon to label' },
    fallback: '6px',
    on: sidebar,
  },
  {
    name: '--custom-themes-new-session-height',
    group: 'sidebar',
    title: { zh: '新建会话按钮高度', en: 'New session height' },
    fallback: '38px',
    // The host pads the 38px button by 8px; the label is centred, so a shorter one drops the padding.
    rules:
      ':dsh(ui-sidebar/SidebarRoot.newSession) { height: var(--custom-themes-new-session-height); padding-block: 0; }',
  },
  {
    name: '--custom-themes-new-session-border',
    group: 'sidebar',
    title: { zh: '新建会话按钮描边', en: 'New session border' },
    fallback: '0.5px solid var(--dsw-alias-border-l3)',
    rules: ':dsh(ui-sidebar/SidebarRoot.newSession) { border: var(--custom-themes-new-session-border); }',
  },
  {
    name: '--custom-themes-new-session-fill',
    group: 'sidebar',
    title: { zh: '新建会话按钮底色', en: 'New session fill' },
    fallback: { zh: '浮起按钮色，macOS 使用侧栏按钮色', en: 'Elevated button (sidebar button on macOS)' },
    // Hover keeps the sidebar's row hover, so a transparent button still answers the pointer.
    rules: `:dsh(ui-sidebar/SidebarRoot.newSession) { background: var(--custom-themes-new-session-fill); }
@media (hover: hover) {
  :dsh(ui-sidebar/SidebarRoot.newSession):hover { background: var(--dsw-alias-interactive-bg-hover); }
}`,
  },

  {
    name: '--dsh-chat-user-width',
    group: 'chat',
    title: { zh: '内容宽度', en: 'Content width' },
    fallback: { zh: '随窗口在 680–880px 之间', en: '680–880px with the window' },
    // DSH registers it as not inherited. A width dragged in the conversation still wins: DSH writes
    // that one on the element itself.
    on: ':dsh(ui-conversation/skeleton/ConversationRoot.body)',
  },
  {
    name: '--dsl-markdown-paragraph-gap',
    group: 'chat',
    title: { zh: '回复段落间距', en: 'Reply paragraph gap' },
    fallback: '16px',
    on: markdown,
    rules: `${markdown} p { margin-block: var(--dsl-markdown-paragraph-gap); }`,
  },
  {
    name: '--dsh-assistant-block-gap',
    group: 'chat',
    title: { zh: '回复块间距', en: 'Reply block gap' },
    fallback: '16px',
    // Reasoning rows keep DSH's tighter gap.
    on: ':dsh(ui-chat/chat/AssistantMarkdown.body):not([data-chat-group-part="reasoning"] *)',
  },
  {
    name: '--custom-themes-bubble-radius',
    group: 'chat',
    title: { zh: '用户消息圆角', en: 'User message corners' },
    fallback: '20px',
    rules: ':dsh(ui-primitives/UserMessageBubble.bubble) { border-radius: var(--custom-themes-bubble-radius); }',
  },
  {
    name: '--custom-themes-bubble-padding',
    group: 'chat',
    title: { zh: '用户消息内边距', en: 'User message padding' },
    fallback: '10px 16px',
    rules: ':dsh(ui-primitives/UserMessageBubble.bubble) { padding: var(--custom-themes-bubble-padding); }',
  },

  {
    name: '--custom-themes-composer-radius',
    group: 'composer',
    title: { zh: '输入框圆角', en: 'Composer corners' },
    fallback: '28px',
    rules: ':dsh(ui-conversation/skeleton/InputBar.card) { border-radius: var(--custom-themes-composer-radius); }',
  },
  {
    name: '--custom-themes-send-size',
    group: 'composer',
    title: { zh: '发送按钮尺寸', en: 'Send button size' },
    fallback: '32px',
    rules:
      ':dsh(ui-conversation/skeleton/InputBar.primary) { width: var(--custom-themes-send-size); height: var(--custom-themes-send-size); }',
  },
  {
    name: '--custom-themes-send-radius',
    group: 'composer',
    title: { zh: '发送按钮圆角', en: 'Send button corners' },
    fallback: '999px',
    rules: ':dsh(ui-conversation/skeleton/InputBar.primary) { border-radius: var(--custom-themes-send-radius); }',
  },

  // DSH's Button lists its own classes first and a caller's className last, so `:dsh-last()` skips
  // buttons another component restyles (cards whose text wraps, square icon buttons) and resizes
  // only plain ones.
  {
    name: '--custom-themes-button-height',
    group: 'button',
    title: { zh: '按钮高度', en: 'Button height' },
    fallback: '36px',
    rules: ':dsh-last(ui-primitives/Button.md) { height: var(--custom-themes-button-height); }',
  },
  {
    name: '--custom-themes-small-button-height',
    group: 'button',
    title: { zh: '小按钮高度', en: 'Small button height' },
    fallback: '28px',
    rules: ':dsh-last(ui-primitives/Button.sm) { height: var(--custom-themes-small-button-height); }',
  },
  {
    name: '--custom-themes-button-padding',
    group: 'button',
    title: { zh: '按钮左右内边距', en: 'Button side padding' },
    fallback: '14px',
    rules: ':dsh-last(ui-primitives/Button.md) { padding-inline: var(--custom-themes-button-padding); }',
  },
  {
    name: '--custom-themes-button-weight',
    group: 'button',
    title: { zh: '按钮字重', en: 'Button weight' },
    fallback: '400',
    rules: ':dsh(ui-primitives/Button.button) { font-weight: var(--custom-themes-button-weight); }',
  },
];

export const entries = new Map(catalog.map((entry) => [entry.name, entry]));

export type Scheme = 'light' | 'dark';

/** DSH's own value, as text for the page; a localized description when it has no single value. */
export function hostDefault(entry: Entry, scheme: Scheme, mac: boolean): string | Localized {
  const value = hostDefaults[entry.name];
  if (!value) return entry.fallback ?? '';
  if (mac) return (scheme === 'light' ? value.macLight : value.macDark) ?? value[scheme];
  return value[scheme];
}
