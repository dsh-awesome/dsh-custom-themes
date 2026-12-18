import { randomUUID } from 'node:crypto';
import { readFile, rename, unlink, writeFile } from 'node:fs/promises';

import { findTheme, presets, validName } from '../presets';
import {
  appearance,
  backdropCss,
  cleanVariables,
  emptySettings,
  heroCss,
  parseAppearance,
  parseSettings,
  type SavedTheme,
  type ThemeChange,
  requestHeader,
  resolveSelectors,
  styleMarker,
  variableCss,
  type Appearance,
  type SettingsError,
  type SettingsState,
  type ThemeSettings,
} from '../shared';
import type { createImages } from './images';

const headers = { 'Cache-Control': 'no-store' };

function failure(error: SettingsError, status = 400) {
  return Response.json({ error }, { status, headers });
}

type Saved = Omit<SettingsState, 'css'>;
type Contents = Pick<Saved, 'settings' | 'themes' | 'activeTheme' | 'presetVariables'>;
const initial = { settings: emptySettings, themes: [], presetVariables: {}, activeTheme: 'default' };

function parsePresets(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return;
  const overrides: Saved['presetVariables'] = {};
  for (const [id, values] of Object.entries(input)) {
    const variables = cleanVariables(values);
    if (!variables || !presets.some((preset) => preset.id === id)) return;
    overrides[id] = variables;
  }
  return overrides;
}

function parseThemes(input: unknown) {
  if (!Array.isArray(input)) return;
  const themes: SavedTheme[] = [];
  for (const item of input) {
    const appearance = parseAppearance(item?.appearance);
    if (!appearance || !validName(item.name) || findTheme(themes, item.name)) return;
    themes.push({ name: item.name, appearance });
  }
  return themes;
}

function changeThemes(themes: SavedTheme[], change: Exclude<ThemeChange, { action: 'variables' }>) {
  if (!validName(change.name)) return;
  const target = findTheme(themes, change.name);
  if (change.action === 'delete') return target && themes.filter((theme) => theme !== target);
  const appearance = parseAppearance(change.appearance);
  if (!appearance) return;
  if (change.action === 'create' && !target) return [...themes, { name: change.name, appearance }];
  if (change.action === 'edit' && target)
    return themes.map((theme) => (theme === target ? { ...theme, appearance } : theme));
}

function activeName({ themes, presetVariables, settings }: Contents, preferred: unknown) {
  const visual = JSON.stringify(appearance(settings));
  const variables = JSON.stringify(settings.variables);
  // Changing the background or logo separately keeps the selected card's variables active.
  const selected = themes.find((item) => item.name === preferred);
  if (selected && JSON.stringify(selected.appearance.variables) === variables) return selected.name;
  const builtins = presets.filter(
    ({ id, variables: base }) => JSON.stringify(presetVariables[id] ?? cleanVariables(base)) === variables,
  );
  return (
    builtins.find(({ id }) => id === preferred)?.id ??
    themes.find((item) => JSON.stringify(item.appearance) === visual)?.name ??
    builtins[0]?.id
  );
}

async function read(file: string): Promise<Saved> {
  try {
    const data = JSON.parse(await readFile(file, 'utf8'));
    const settings = parseSettings(data?.settings);
    const themes = parseThemes(data?.themes ?? []);
    const presetVariables = parsePresets(data?.presetVariables ?? {});
    if (typeof settings === 'object' && themes && presetVariables && typeof data.revision === 'string') {
      const content = { settings, themes, presetVariables };
      return { ...content, activeTheme: activeName(content, data.activeTheme), revision: data.revision };
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { ...initial, revision: 'new' };
    if (!(error instanceof SyntaxError)) return { ...initial, revision: 'read', issue: 'read' };
  }
  return { ...initial, revision: 'invalid', issue: 'invalid' };
}

async function write(file: string, content: Contents): Promise<Saved> {
  const next = { ...content, revision: randomUUID() };
  const temp = file + '.' + next.revision + '.tmp';
  try {
    await writeFile(temp, JSON.stringify(next, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    await rename(temp, file);
    return next;
  } catch (error) {
    await unlink(temp).catch(() => {});
    throw error;
  }
}

/** Variables, the background and the home screen first, then custom CSS, so the CSS can override them. */
export function compile(settings: ThemeSettings) {
  const parts = [variableCss(settings.variables), backdropCss(settings.backdrop), heroCss(settings.hero)];
  if (settings.css.enabled) parts.push(settings.css.text);
  return parts.filter((part) => part.trim()).join('\n');
}

/** The copy embedded in the index, before any plugin runs. Host classes are unknown there. */
export function bootCss(settings: ThemeSettings) {
  const css = compile(settings);
  if (!css) return '';
  // A style row must not contain "</style"; CSS reads "<\/style" the same way.
  return styleMarker + '\n' + resolveSelectors(css, () => undefined).replace(/<\/style/gi, '<\\/style');
}

export type Store = Awaited<ReturnType<typeof createSettings>>;

export async function createSettings(file: string, images: ReturnType<typeof createImages>) {
  let saved = await read(file);
  let queue: Promise<unknown> = Promise.resolve();
  const watchers = new Set<(close?: boolean) => void>();

  // Send only a revision, including on reconnect. Settings still go through the normal GET.
  function watch(signal: AbortSignal) {
    let detach: () => void;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const close = () => {
          detach();
          controller.close();
        };
        const notify = (done = false) => {
          if (done) return close();
          controller.enqueue(Buffer.from(`data: ${JSON.stringify(saved.revision)}\n\n`));
        };
        detach = () => {
          watchers.delete(notify);
          signal.removeEventListener('abort', close);
        };
        if (signal.aborted) return close();
        watchers.add(notify);
        signal.addEventListener('abort', close);
        notify();
      },
      cancel: () => detach(),
    });
    return new Response(stream, {
      headers: { ...headers, 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' },
    });
  }

  // A pending approval must never overwrite a newer edit from another window or tool.
  function save(
    input: { revision: unknown; settings?: unknown; change?: ThemeChange; activeTheme?: unknown },
    { upload, apply }: { upload?: () => Promise<void>; apply?: Appearance } = {},
  ) {
    const result = queue.then(async (): Promise<SettingsError | undefined> => {
      if (saved.issue === 'read') return 'read';
      if (input.revision !== saved.revision) return 'conflict';
      const { change } = input;
      if (change && (saved.issue || input.settings !== undefined)) return 'invalid';
      const settings = change ? saved.settings : parseSettings(input.settings);
      if (typeof settings === 'string') return settings;
      const next: Contents = { settings, themes: saved.themes, presetVariables: saved.presetVariables };
      let selected = saved.activeTheme;
      if (change?.action === 'variables') {
        const variables = cleanVariables(change.variables);
        if (!variables || typeof change.name !== 'string') return 'invalid';
        const preset = presets.find(({ id }) => id === change.name);
        if (preset) {
          next.presetVariables = { ...saved.presetVariables, [preset.id]: variables };
          if (JSON.stringify(variables) === JSON.stringify(cleanVariables(preset.variables)))
            delete next.presetVariables[preset.id];
        } else {
          const theme = saved.themes.find((item) => item.name === change.name);
          if (!theme) return 'invalid';
          next.themes = saved.themes.map((item) =>
            item === theme ? { ...theme, appearance: { ...theme.appearance, variables } } : item,
          );
        }
        if (change.name === selected) next.settings = { ...settings, variables };
      } else if (change) {
        const themes = changeThemes(saved.themes, change);
        if (!themes) return 'invalid';
        next.themes = themes;
        if (apply) {
          next.settings = { ...settings, ...apply };
          selected = findTheme(themes, change.name)?.name;
        }
      }
      next.activeTheme = activeName(next, change ? selected : (input.activeTheme ?? selected));
      const previous = saved;
      if (upload) await upload();
      try {
        saved = await write(file, next);
      } catch {
        return 'write';
      }
      for (const notify of watchers) notify();
      await images.prune(
        saved,
        change ? previous : undefined,
        change?.action === 'delete' ? change.draftImages : undefined,
      );
    });
    queue = result.catch(() => {});
    return result;
  }

  return {
    boot: () => bootCss(saved.settings),
    snapshot: () => saved,
    save,
    close() {
      for (const notify of watchers) notify(true);
    },
    async handle(request: Request) {
      if (request.method === 'GET' && new URL(request.url).searchParams.has('watch')) return watch(request.signal);
      if (request.method === 'POST') {
        if (request.headers.get(requestHeader) !== '1') return new Response(null, { status: 403 });
        const input = await request.json().catch(() => null);
        if (!input || typeof input !== 'object') return failure('invalid');
        const error = await save(input);
        if (error)
          return failure(error, error === 'conflict' ? 409 : error === 'read' || error === 'write' ? 500 : 400);
      }
      return Response.json({ ...saved, css: compile(saved.settings) }, { headers });
    },
  };
}
