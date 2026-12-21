import * as React from 'react';

import { meta as enMeta } from '../../locale/en.json';
import { meta as zhMeta } from '../../locale/zh.json';
import type { ClientContext } from './context';
import type { ImageError } from '../shared';
import type { RuntimeError } from './lib/runtime';

const zh = {
  title: zhMeta.title,
  language: 'zh' as 'zh' | 'en',

  common: {
    loading: '加载中',
    save: '保存',
    saving: '保存中…',
    saved: '已保存',
    discard: '放弃更改',
    cancel: '取消',
    close: '关闭',
    retry: '重试',
    light: '浅色',
    dark: '深色',
  },

  preset: {
    title: '预设',
    hint: '选好主题后点击“保存”，用 AI 创建的主题会自动应用',
    ai: '用 AI 创建',
    prompt: '请用 custom_themes 工具帮我创建并应用一个主题，我想要的风格是…',
    add: '添加主题',
    name: '主题名称',
    details: '新主题会保存当前配色、间距、背景、Logo 和首页设置，不包含自定义 CSS 和 JS。',
    invalid: '请换一个主题名称',
    taken: '这个名称已被使用，请换一个',
    remove: '删除',
    editLabel: (name: string) => `编辑主题“${name}”的变量`,
    deleteLabel: (name: string) => `删除主题“${name}”`,
    deleteTitle: (name: string) => `删除主题“${name}”？`,
    deleteHint: '删除后无法恢复，当前界面保持不变。',
    leave: '放弃更改并前往对话？',
    leaveHint: '还没保存的设置会丢失。',
    continue: '放弃并继续',
  },

  decor: {
    title: '背景与 Logo',
    hint: '背景图片铺在侧栏和对话后面，Logo 替换侧栏左上角的标志，首页修改新会话页的图标、标题和代码背景',
    background: '背景',
    backgroundImage: '背景图片',
    fit: '填充方式',
    fits: { cover: '铺满', contain: '完整显示', tile: '平铺' },
    blur: '模糊',
    opacity: '界面不透明度',
    logo: 'Logo',
    logoImage: 'Logo 图片',
    name: '名称',
    namePlaceholder: '留空使用 DSH 的名称',
    namePlaceholderWithLogo: '留空只显示 Logo',
    hideName: '隐藏名称',
    nameStyle: '名称样式',
    nameStyles: { text: '文字', badge: '铭牌' },
    home: '首页',
    icon: '图标',
    homeImage: '首页图标',
    headline: '标题',
    headlinePlaceholder: '留空使用 DSH 的标题',
    code: '代码背景',
    hideCode: '隐藏首页的代码背景',
    image: '图片',
    upload: '上传图片…',
    uploading: '上传中…',
    remove: '移除',
    address: (label: string) => `${label}网址`,
    uploaded: '已上传，也可以改填图片网址',
    invalidAddress: '图片网址以 http:// 或 https:// 开头，不能包含空格、引号和括号',
  },

  variables: {
    title: (name: string) => `编辑“${name}”的变量`,
    restore: '还原预设',
    hint: '浅色和深色模式可以分别配色，留空则沿用灰字显示的 DSH 默认值。',
    name: '名称',
    fallback: (value: string) => `DSH 默认值：${value}`,
    reset: '还原为 DSH 默认值',
    resetNamed: (name: string) => `把${name}还原为 DSH 默认值`,
    changed: (count: number) => `已修改 ${count} 项`,
    invalidValue: '值不能包含花括号、分号、注释或未闭合的括号与引号',
  },

  css: {
    title: '自定义 CSS',
    hint: '在变量之后生效，可以用 :dsh(模块.类名) 选中 DSH 的组件',
    enable: '启用自定义 CSS',
    tooLong: '自定义 CSS 不能超过 256 KB，请精简后再保存',
  },

  js: {
    title: '自定义 JS',
    hint: '脚本在页面加载后运行，拥有 DSH 的全部访问权限，可用 dsh.onDispose(fn) 注册清理函数',
    enable: '启用自定义 JS',
    tooLong: '自定义 JS 不能超过 256 KB，请精简后再保存',
    error: (message: string) => `脚本出错：${message}`,
    confirmTitle: '启用自定义 JS？',
    confirmBody: '自定义 JS 能读取和修改会话、文件与设置，请只运行你自己编写或信任的代码。',
    confirm: '启用',
  },

  safeMode: {
    active: '安全模式：本页没有应用自定义主题',
    hint: (parameter: string, file: string) =>
      `如果界面无法正常使用，可在网页地址后加上 ?${parameter} 临时停用主题，或在桌面端删除配置目录中的 ${file} 后重启 DSH`,
  },

  issues: {
    invalid: (file: string) =>
      file
        ? `配置文件已损坏，暂不能保存。请修复或删除 ${file} 后重试`
        : '配置文件已损坏，暂不能保存。请修复或删除配置文件后重试',
    read: (file: string) =>
      file
        ? `无法读取配置文件，暂不能保存。请检查 ${file} 的文件权限后重试`
        : '无法读取配置文件，暂不能保存。请检查配置文件权限后重试',
  } satisfies Record<'invalid' | 'read', (file: string) => string>,

  errors: {
    invalid: '设置格式无效，请检查后重试',
    size: '内容过长，请精简后重试',
    read: '无法读取设置文件，请检查文件权限',
    write: '保存失败，请检查文件权限',
    network: '无法连接 DSH，请重试',
  } satisfies Record<RuntimeError, string>,

  imageErrors: {
    type: '只支持 PNG、JPEG、GIF、WebP 和 SVG 图片',
    size: '图片不能超过 20 MB',
    write: '无法保存图片，请检查文件权限',
    network: '无法连接 DSH，请重试',
  } satisfies Record<ImageError | 'network', string>,
};

const en: typeof zh = {
  title: enMeta.title,
  language: 'en',

  common: {
    loading: 'Loading',
    save: 'Save',
    saving: 'Saving…',
    saved: 'Saved',
    discard: 'Discard changes',
    cancel: 'Cancel',
    close: 'Close',
    retry: 'Retry',
    light: 'Light',
    dark: 'Dark',
  },

  preset: {
    title: 'Preset',
    hint: 'Save to apply your selection. Themes created with AI apply automatically',
    ai: 'Create with AI',
    prompt: 'Please use the custom_themes tool to create and apply a theme in this style… ',
    add: 'Add theme',
    name: 'Theme name',
    details:
      'Save the current colors, spacing, background, logo and home screen as a theme. Custom CSS and JS stay separate.',
    invalid: 'Choose another theme name.',
    taken: 'This name is taken. Choose another.',
    remove: 'Delete',
    editLabel: (name) => `Edit variables for “${name}”`,
    deleteLabel: (name: string) => `Delete theme “${name}”`,
    deleteTitle: (name: string) => `Delete theme “${name}”?`,
    deleteHint: 'This cannot be undone. Your current appearance will stay the same.',
    leave: 'Discard changes and open chat?',
    leaveHint: 'Your unsaved changes will be lost.',
    continue: 'Discard and continue',
  },

  decor: {
    title: 'Background and logo',
    hint: 'Customize the background behind the sidebar and conversation, the sidebar logo and the home screen for new sessions',
    background: 'Background',
    backgroundImage: 'Background image',
    fit: 'Fit',
    fits: { cover: 'Fill', contain: 'Fit', tile: 'Tile' },
    blur: 'Blur',
    opacity: 'Interface opacity',
    logo: 'Logo',
    logoImage: 'Logo image',
    name: 'Name',
    namePlaceholder: 'Leave empty for the DSH name',
    namePlaceholderWithLogo: 'Leave empty to show only the logo',
    hideName: 'Hide name',
    nameStyle: 'Name style',
    nameStyles: { text: 'Text', badge: 'Nameplate' },
    home: 'Home',
    icon: 'Icon',
    homeImage: 'Home icon',
    headline: 'Headline',
    headlinePlaceholder: 'Leave empty for the DSH headline',
    code: 'Code background',
    hideCode: 'Hide the code background on the home screen',
    image: 'Image',
    upload: 'Upload image…',
    uploading: 'Uploading…',
    remove: 'Remove',
    address: (label) => `${label} address`,
    uploaded: 'Image uploaded. You can also enter an image URL',
    invalidAddress: 'Image addresses start with http:// or https:// and cannot contain spaces, quotes or brackets.',
  },

  variables: {
    title: (name) => `Edit variables for “${name}”`,
    restore: 'Reset preset',
    hint: 'Leave a field empty to keep the DSH default shown in gray. Colors have a light and a dark value.',
    name: 'Name',
    fallback: (value) => `DSH default: ${value}`,
    reset: 'Reset to the DSH default',
    resetNamed: (name) => `Reset ${name} to the DSH default`,
    changed: (count) => `${count} changed`,
    invalidValue: 'Values cannot contain braces, semicolons, comments or unclosed brackets or quotes.',
  },

  css: {
    title: 'Custom CSS',
    hint: 'Use :dsh(module.class) to style DSH components after applying the variables',
    enable: 'Enable custom CSS',
    tooLong: 'Custom CSS cannot exceed 256 KB. Shorten it to save.',
  },

  js: {
    title: 'Custom JS',
    hint: 'Runs after page load with full access to DSH. Use dsh.onDispose(fn) to register cleanup',
    enable: 'Enable custom JS',
    tooLong: 'Custom JS cannot exceed 256 KB. Shorten it to save.',
    error: (message) => `Script error: ${message}`,
    confirmTitle: 'Enable custom JS?',
    confirmBody:
      'Custom JS runs inside DSH and can read and change sessions, files and settings. Only run code you wrote or trust.',
    confirm: 'Enable',
  },

  safeMode: {
    active: 'Safe mode: the custom theme is not applied on this page',
    hint: (parameter, file) =>
      `If a change breaks the interface, open DSH in the browser with ?${parameter} after the address to turn the custom theme off for that page. In the desktop app, delete ${file} from the profile folder and restart DSH`,
  },

  issues: {
    invalid: (file) =>
      file
        ? `Could not load the settings file because it is corrupted. Saving is disabled until you fix or remove ${file} and try again.`
        : 'Could not load the settings file because it is corrupted. Saving is disabled until you fix or remove it and try again.',
    read: (file) =>
      file
        ? `Could not read the settings file. Check permissions for ${file} and try again.`
        : 'Could not read the settings file. Check file permissions and try again.',
  },

  errors: {
    invalid: 'These settings are not valid. Check them and try again.',
    size: 'This is too long. Shorten it and try again.',
    read: 'Could not read the settings file. Check file permissions.',
    write: 'Could not save. Check file permissions.',
    network: 'Could not reach DSH. Try again.',
  },

  imageErrors: {
    type: 'Only PNG, JPEG, GIF, WebP and SVG images are supported.',
    size: 'Images cannot be larger than 20 MB.',
    write: 'Could not save the image. Check file permissions.',
    network: 'Could not reach DSH. Try again.',
  },
};

type Locale = ClientContext['locale'];

const select = (language: string) => (language.startsWith('zh') ? zh : en);
let source: Locale | undefined;

export let text = select(document.documentElement.lang);

export function bindLocale(locale: Locale) {
  source = locale;
  current();
  // Slot labels read `text` outside React, so keep it current even when no view re-renders.
  const unsubscribe = locale.subscribe(current);
  return () => {
    unsubscribe();
    if (source === locale) source = undefined;
  };
}

function current() {
  if (source) text = select(source.getSnapshot().active);
  return text;
}

function subscribe(notify: () => void) {
  return source ? source.subscribe(notify) : () => {};
}

export function localized<P extends object>(View: React.ComponentType<P>) {
  return function Localized(props: P) {
    React.useSyncExternalStore(subscribe, current);
    return React.createElement(View, props);
  };
}
