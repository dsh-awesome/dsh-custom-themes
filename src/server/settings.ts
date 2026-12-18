import { randomUUID } from 'node:crypto';
import { readFile, rename, unlink, writeFile } from 'node:fs/promises';

import {
  backdropCss,
  emptySettings,
  heroCss,
  parseSettings,
  requestHeader,
  resolveSelectors,
  styleMarker,
  variableCss,
  type SettingsError,
  type SettingsState,
  type ThemeSettings,
} from '../shared';

const headers = { 'Cache-Control': 'no-store' };

function failure(error: SettingsError, status = 400) {
  return Response.json({ error }, { status, headers });
}

interface Saved {
  settings: ThemeSettings;
  revision: string;
  issue?: 'invalid' | 'read';
}

async function read(file: string): Promise<Saved> {
  try {
    const data = JSON.parse(await readFile(file, 'utf8'));
    const settings = parseSettings(data?.settings);
    if (typeof settings === 'object' && typeof data.revision === 'string') return { settings, revision: data.revision };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { settings: emptySettings, revision: 'new' };
    if (!(error instanceof SyntaxError)) return { settings: emptySettings, revision: 'read', issue: 'read' };
  }
  return { settings: emptySettings, revision: 'invalid', issue: 'invalid' };
}

async function write(file: string, settings: ThemeSettings): Promise<Saved> {
  const next = { settings, revision: randomUUID() };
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

export async function createSettings(file: string, onSaved: (settings: ThemeSettings) => Promise<void>) {
  let saved = await read(file);
  // Serialize the revision check and write across open settings pages.
  let queue: Promise<unknown> = Promise.resolve();

  function state(): SettingsState {
    return { ...saved, css: compile(saved.settings) };
  }

  async function handle(request: Request) {
    if (request.method !== 'POST') return Response.json(state(), { headers });
    if (request.headers.get(requestHeader) !== '1') return new Response(null, { status: 403 });
    if (saved.issue === 'read') return failure('read', 500);
    let input: { settings?: unknown; revision?: unknown };
    try {
      input = JSON.parse(await request.text());
    } catch {
      return failure('invalid');
    }
    const settings = parseSettings(input?.settings);
    if (typeof settings === 'string') return failure(settings);
    if (input.revision !== saved.revision) return failure('conflict', 409);
    try {
      saved = await write(file, settings);
    } catch {
      return failure('write', 500);
    }
    await onSaved(settings);
    return Response.json(state(), { headers });
  }

  return {
    boot: () => bootCss(saved.settings),
    handle(request: Request) {
      const result = queue.then(() => handle(request));
      queue = result.catch(() => {});
      return result;
    },
  };
}
