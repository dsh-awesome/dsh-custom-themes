import * as React from 'react';

import { meta as enMeta } from '../../locale/en.json';
import { meta as zhMeta } from '../../locale/zh.json';
import type { ClientContext } from './context';
import type { ImageError } from '../shared';
import type { RuntimeError } from './lib/runtime';

const zh = {
  title: zhMeta.title,
  // Picks the matching title of a preset or variable, which carry both languages.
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
    reload: '重新加载',
    light: '浅色',
    dark: '深色',
  },

  preset: {
    title: '预设',
    hint: '选择预设会把下方的变量换成它的值，保存后生效',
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
    title: '变量',
    hint: '留空即使用 DSH 默认值，就是输入框里的灰字；颜色分浅色和深色两套',
    name: '名称',
    fallback: (value: string) => `DSH 默认值：${value}`,
    reset: '还原为 DSH 默认值',
    resetNamed: (name: string) => `把${name}还原为 DSH 默认值`,
    changed: (count: number) => `已修改 ${count} 项`,
    invalidValue: '值不能包含 { } ; 和注释',
  },

  css: {
    title: '自定义 CSS',
    hint: '在变量之后生效，可以用 :dsh(模块.类名) 选中 DSH 的组件',
    enable: '启用自定义 CSS',
  },

  js: {
    title: '自定义 JS',
    hint: '页面加载后运行，可以完全访问 DSH；用 dsh.onDispose(fn) 注册清理函数',
    enable: '启用自定义 JS',
    error: (message: string) => `脚本出错：${message}`,
    confirmTitle: '启用自定义 JS？',
    confirmBody: '自定义 JS 在 DSH 的页面中运行，可以读取和修改会话、文件与设置。只运行你自己写的或信任的代码。',
    confirm: '启用',
  },

  safeMode: {
    active: '安全模式：本页没有应用自定义主题',
    hint: (parameter: string, file: string) =>
      `界面被改坏时，在网页地址后加上 ?${parameter} 打开 DSH 可以临时停用自定义主题；桌面端可以删除配置目录中的 ${file} 后重启 DSH`,
  },

  errors: {
    invalid: '设置格式无效，请检查后重试',
    size: '内容过长，请精简后重试',
    conflict: '设置已在其他窗口更改，请重新加载',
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
    reload: 'Reload',
    light: 'Light',
    dark: 'Dark',
  },

  preset: {
    title: 'Preset',
    hint: 'Choosing a preset replaces the variables below with its values; save to apply',
  },

  decor: {
    title: 'Background and logo',
    hint: 'The background image sits behind the sidebar and the conversation; the logo replaces the mark at the top left of the sidebar; the home settings change the icon, headline and code background of a new session',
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
    uploaded: 'Uploaded; you can enter an image address instead',
    invalidAddress: 'Image addresses start with http:// or https:// and cannot contain spaces, quotes or brackets.',
  },

  variables: {
    title: 'Variables',
    hint: 'Leave a field empty to keep the DSH default shown in gray. Colors have a light and a dark value',
    name: 'Name',
    fallback: (value) => `DSH default: ${value}`,
    reset: 'Reset to the DSH default',
    resetNamed: (name) => `Reset ${name} to the DSH default`,
    changed: (count) => `${count} changed`,
    invalidValue: 'Values cannot contain { } ; or comments.',
  },

  css: {
    title: 'Custom CSS',
    hint: 'Applies after the variables; :dsh(module.class) selects DSH components',
    enable: 'Enable custom CSS',
  },

  js: {
    title: 'Custom JS',
    hint: 'Runs after the page loads with full access to DSH; register cleanup with dsh.onDispose(fn)',
    enable: 'Enable custom JS',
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

  errors: {
    invalid: 'These settings are not valid. Check them and try again.',
    size: 'This is too long. Shorten it and try again.',
    conflict: 'Settings changed in another window. Reload to continue.',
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

// Reassigned when the host language changes; modules read it at render time.
export let text = select(document.documentElement.lang);

export function bindLocale(locale: Locale) {
  source = locale;
  current();
  // Slot labels read `text` outside React, so keep it current even when no view re-renders.
  locale.subscribe(current);
}

function current() {
  if (source) text = select(source.getSnapshot().active);
  return text;
}

function subscribe(notify: () => void) {
  return source ? source.subscribe(notify) : () => {};
}

/** Re-renders a slot view when the host language changes. */
export function localized<P extends object>(View: React.ComponentType<P>) {
  return function Localized(props: P) {
    React.useSyncExternalStore(subscribe, current);
    return React.createElement(View, props);
  };
}
