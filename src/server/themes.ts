import { catalog } from '../catalog';
import { findTheme, presets, validName } from '../presets';
import {
  appearance,
  cleanVariables,
  emptySettings,
  limits,
  parseAppearance,
  type Appearance,
  type ThemeChange,
} from '../shared';
import type { createImages } from './images';
import type { Store } from './settings';

const image = { type: 'string', description: 'HTTP(S) URL, uploaded image ID or empty to remove.' };
const fields = {
  variables: {
    type: 'object',
    additionalProperties: true,
    description: 'Use catalog keys. Colors use {light, dark}, other values are strings. Empty strings reset values.',
  },
  backdrop: {
    type: 'object',
    additionalProperties: false,
    properties: {
      image,
      fit: { type: 'string', enum: ['cover', 'contain', 'tile'] },
      blur: { type: 'integer', description: '0–50 px' },
      opacity: { type: 'integer', description: 'UI opacity, 0–100 percent' },
    },
  },
  brand: {
    type: 'object',
    additionalProperties: false,
    properties: {
      image,
      name: { type: 'string' },
      hideName: { type: 'boolean' },
      nameStyle: { type: 'string', enum: ['text', 'badge'] },
    },
  },
  hero: {
    type: 'object',
    additionalProperties: false,
    properties: { image, headline: { type: 'string' }, hideCode: { type: 'boolean' } },
  },
};

export const tool = {
  name: 'custom_themes',
  description:
    'Create and immediately apply a DSH theme. Use catalog for variable names. Edit merges fields and upload attaches an image. Both update the active theme live. Built-ins are read-only.',
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['action'],
    properties: {
      action: { type: 'string', enum: ['list', 'get', 'catalog', 'create', 'edit', 'upload', 'delete'] },
      name: {
        type: 'string',
        description: 'Required except for list and catalog. Get current for the active theme.',
      },
      base: { type: 'string', description: 'Create only. default (empty), parchment, current or a saved name.' },
      ...fields,
      target: { type: 'string', enum: ['background', 'logo', 'hero'], description: 'Upload only.' },
      image: {
        type: 'string',
        description: 'Upload only. A base64 image data URL (PNG, JPEG, GIF, WebP, SVG) or inline SVG, up to 20 MB.',
      },
    },
  },
};

class Invalid extends Error {}
function check(value: unknown, message = 'Invalid arguments for this action.'): asserts value {
  if (!value) throw new Invalid(message);
}
export function failure(error: unknown) {
  return error instanceof Invalid ? error.message : 'Unable to save theme.';
}

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function edit(base: Appearance, patch: Record<string, unknown>) {
  for (const [key, value] of Object.entries(patch)) {
    check(object(value) && Object.hasOwn(fields, key));
    if (key !== 'variables') check(Object.keys(value).every((k) => Object.hasOwn(base[key as keyof Appearance], k)));
  }
  const variables = { ...base.variables };
  if (patch.variables !== undefined) {
    check(
      object(patch.variables) && cleanVariables(patch.variables),
      'Invalid variable. Check catalog for names and value types.',
    );
    for (const [key, value] of Object.entries(patch.variables)) {
      const prior = variables[key];
      variables[key] =
        typeof value === 'string' ? value : { ...(typeof prior === 'object' && prior), ...(value as object) };
    }
  }
  const next = parseAppearance({
    variables,
    backdrop: { ...base.backdrop, ...(patch.backdrop as object) },
    brand: { ...base.brand, ...(patch.brand as object) },
    hero: { ...base.hero, ...(patch.hero as object) },
  });
  check(next, 'Invalid theme values. Check image, text lengths, blur and opacity.');
  return next;
}

function decode(input: unknown) {
  check(typeof input === 'string' && input.length <= Math.ceil(limits.image / 3) * 4 + 64);
  if (input.trimStart().startsWith('<svg')) return { bytes: Buffer.from(input), type: 'image/svg+xml' };
  const match = /^data:(image\/[a-z+]+);base64,([A-Za-z0-9+/]+={0,2})$/.exec(input);
  check(match, 'Provide an image data URL or SVG.');
  return { bytes: Buffer.from(match[2], 'base64'), type: match[1] };
}

export interface Plan {
  prompt?: { en: string; zh: string };
  run(): Promise<unknown>;
}

export function createThemes(store: Store, images: ReturnType<typeof createImages>) {
  return function prepare(input: unknown): Plan {
    check(object(input));
    const { action, name, ...args } = input;
    const { themes, presetVariables, activeTheme, settings, revision, issue } = store.snapshot();
    check(!issue, 'Check the theme settings file before continuing.');
    function lookup(key: unknown) {
      check(typeof key === 'string');
      if (key === 'current') return appearance(settings);
      const preset = presets.find((preset) => preset.id === key);
      if (preset) return { ...appearance(emptySettings), variables: presetVariables[preset.id] ?? preset.variables };
      const saved = findTheme(themes, key);
      check(saved, 'Theme not found. Use list for available names.');
      return saved.appearance;
    }
    if (action === 'list' || action === 'catalog') {
      check(name === undefined && !Object.keys(args).length);
      return {
        run: async () =>
          action === 'list'
            ? { builtins: presets.map((p) => p.id), themes: themes.map((t) => t.name), activeTheme }
            : catalog.map(({ name, title, schemes }) => ({
                name,
                label: title.en,
                value: schemes ? 'light/dark' : 'string',
              })),
      };
    }
    if (action === 'get') {
      check(!Object.keys(args).length);
      const data = lookup(name);
      return { run: async () => data };
    }
    check(validName(name), 'Choose a non-reserved theme name of 1–40 characters.');
    const existing = findTheme(themes, name);
    check(
      action === 'create' ? !existing : existing,
      action === 'create' ? 'Name already exists.' : 'Saved theme not found.',
    );
    let change: ThemeChange;
    let apply: Appearance | undefined;
    const active = existing && existing.name === activeTheme;
    let upload: (() => Promise<void>) | undefined;
    let prompt: Plan['prompt'];
    if (action === 'delete') {
      check(!Object.keys(args).length);
      change = { action, name };
      prompt = { en: `Delete theme “${name}”?`, zh: `删除主题“${name}”？` };
    } else if (action === 'upload') {
      const { target, image, ...extra } = args;
      check(!Object.keys(extra).length && (target === 'background' || target === 'logo' || target === 'hero'));
      const { bytes, type } = decode(image);
      const file = images.prepare(bytes, type);
      check(typeof file !== 'string', 'Invalid or oversized image.');
      const section = { background: 'backdrop', logo: 'brand', hero: 'hero' }[target];
      const patch = { [section]: { image: file.id } };
      change = { action: 'edit', name, appearance: edit(lookup(name), patch) };
      if (active) apply = edit(appearance(settings), patch);
      upload = file.store;
      const label = { background: '背景', logo: 'Logo', hero: '首页图标' }[target];
      prompt = { en: `Replace the ${target} image for “${name}”?`, zh: `替换主题“${name}”的${label}？` };
    } else {
      check(action === 'create' || action === 'edit');
      const { base, ...patch } = args;
      check(action === 'create' || (base === undefined && Object.keys(patch).length));
      const source = action === 'edit' ? name : base;
      change = { action, name, appearance: edit(lookup(source === undefined ? 'default' : source), patch) };
      if (action === 'create') apply = change.appearance;
      else if (active) apply = edit(appearance(settings), patch);
      prompt =
        action === 'create'
          ? { en: `Create and apply theme “${name}”?`, zh: `创建并应用主题“${name}”？` }
          : { en: `Edit theme “${name}”?`, zh: `修改主题“${name}”？` };
    }
    return {
      prompt,
      async run() {
        const error = await store.save({ revision, change }, { upload, apply });
        check(!error, error === 'conflict' ? 'Themes changed. Read again before retrying.' : 'Unable to save theme.');
        return { ok: true, action, name, applied: !!apply };
      },
    };
  };
}
