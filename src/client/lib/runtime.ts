import {
  imagePath,
  name,
  requestHeader,
  resolveSelectors,
  safeModeParameter,
  settingsPath,
  styleMarker,
  type ImageError,
  type SettingsError,
  type SettingsState,
  type ThemeSettings,
  type ThemeChange,
} from '../../shared';

export type RuntimeError = SettingsError | 'network';

export interface RuntimeSnapshot {
  state?: SettingsState;
  error?: RuntimeError;
  scriptError?: string;
  safeMode: boolean;
}

export type Runtime = ReturnType<typeof createRuntime>;

type Update = { settings: ThemeSettings; activeTheme?: string } | { change: ThemeChange };
type SaveRequest = { revision: string } & Update;

async function request(signal: AbortSignal, body?: SaveRequest) {
  // Relative to the document so a deployment under a path prefix still reaches DSH.
  const response = await fetch(new URL(settingsPath.slice(1), document.baseURI), {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json', [requestHeader]: '1' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    redirect: 'error',
    signal,
  });
  const result = await response.json();
  if (!response.ok && !result.error) throw new Error('network');
  return result as SettingsState | { error: SettingsError };
}

/** Stores an image on the server; the id goes into the settings draft. */
export async function uploadImage(file: File): Promise<{ id: string } | { error: ImageError | 'network' }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60_000);
  try {
    const response = await fetch(new URL(imagePath.slice(1), document.baseURI), {
      method: 'POST',
      headers: { 'Content-Type': file.type, [requestHeader]: '1' },
      body: file,
      cache: 'no-store',
      redirect: 'error',
      signal: controller.signal,
    });
    const result = await response.json();
    return typeof result?.id === 'string' || typeof result?.error === 'string' ? result : { error: 'network' };
  } catch {
    return { error: 'network' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Finds a hashed CSS module class through the style element the host mounted for that module:
 * `ui-primitives/Button` is `src/…/Button.module.css` of @deepseek-ai/dsh-client-ui-primitives.
 */
function moduleClass(module: string, local: string) {
  const slash = module.indexOf('/');
  if (slash < 1) return;
  const short = module.slice(0, slash);
  const plugins = ['@deepseek-ai/dsh-client-' + short, '@deepseek-ai/dsh-' + short];
  const suffix = '/' + module.slice(slash + 1) + '.module.css';
  const pattern = new RegExp(`\\.([\\w-]+_${local})(?![\\w-])`);
  for (const element of document.querySelectorAll<HTMLStyleElement>('style[data-plugin][data-path]')) {
    if (!plugins.includes(element.dataset.plugin ?? '') || !element.dataset.path?.endsWith(suffix)) continue;
    const match = pattern.exec(element.textContent ?? '');
    if (match) return match[1];
  }
}

function describe(error: unknown) {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

export function createRuntime() {
  const safeMode = new URLSearchParams(location.search).has(safeModeParameter);
  let snapshot: RuntimeSnapshot = { safeMode };
  const listeners = new Set<() => void>();
  let style: HTMLStyleElement | undefined;
  let script: { text: string; dispose(): void } | undefined;
  let pending: AbortController | undefined;
  let announced: string | undefined;

  function set(next: Partial<RuntimeSnapshot>) {
    snapshot = { ...snapshot, ...next };
    for (const listener of listeners) listener();
  }

  function removeBootCopy() {
    for (const element of document.head.querySelectorAll('style')) {
      if (element.textContent?.startsWith(styleMarker)) element.remove();
    }
  }

  function render() {
    const css = snapshot.state?.css ?? '';
    if (!style) {
      // The copy embedded in the index stays until this one is in place, so the theme never drops out.
      removeBootCopy();
      style = document.createElement('style');
      style.dataset.customThemes = '';
      document.head.append(style);
    }
    const text = resolveSelectors(css, moduleClass);
    if (style.textContent !== text) style.textContent = text;
  }

  function runScript() {
    const js = snapshot.state?.settings.js;
    const text = js?.enabled ? js.text : '';
    if ((script?.text ?? '') === text) return;
    script?.dispose();
    script = undefined;
    set({ scriptError: undefined });
    if (!text.trim()) return;
    const disposers: (() => void)[] = [];
    const report = (error: unknown) => set({ scriptError: describe(error) });
    script = {
      text,
      dispose() {
        for (const dispose of disposers.splice(0).reverse()) {
          try {
            dispose();
          } catch (error) {
            console.error(`[${name}]`, error);
          }
        }
      },
    };
    const api = Object.freeze({
      onDispose(dispose: unknown) {
        if (typeof dispose === 'function') disposers.push(dispose as () => void);
      },
    });
    try {
      // The user turned this on after a warning that it runs with full access to DSH.
      const result = new Function('dsh', text)(api);
      if (result && typeof result.then === 'function') result.then(undefined, report);
    } catch (error) {
      report(error);
    }
  }

  function apply() {
    if (safeMode) return;
    render();
    runScript();
  }

  async function send(body?: SaveRequest) {
    if (pending && !body) return false;
    pending?.abort();
    const controller = new AbortController();
    pending = controller;
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const result = await request(controller.signal, body);
      if (pending !== controller) return false;
      if ('error' in result) {
        set({ error: result.error });
        return false;
      }
      set({ state: result, error: undefined });
      apply();
      return true;
    } catch {
      // A failed request keeps the last settings and the theme already on the page.
      if (pending === controller) set({ error: 'network' });
      return false;
    } finally {
      clearTimeout(timer);
      if (pending === controller) {
        pending = undefined;
        const refresh = announced && announced !== snapshot.state?.revision;
        announced = undefined;
        if (refresh && !snapshot.error) void send();
      }
    }
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    load: () => send(),
    /**
     * Keeps `enable` in effect while the saved settings pass `wanted`, and never in safe mode.
     * `enable` returns its own disposer.
     */
    toggle(wanted: (settings: ThemeSettings) => boolean, enable: () => () => void) {
      let dispose: (() => void) | undefined;
      const update = () => {
        const on = !safeMode && Boolean(snapshot.state && wanted(snapshot.state.settings));
        if (on && !dispose) dispose = enable();
        if (!on && dispose) {
          dispose();
          dispose = undefined;
        }
      };
      listeners.add(update);
      update();
      return () => {
        listeners.delete(update);
        dispose?.();
      };
    },
    save(update: Update, revision = snapshot.state?.revision) {
      return revision ? send({ ...update, revision }) : Promise.resolve(false);
    },
    start() {
      if (safeMode) removeBootCopy();
      void send();
      let events: EventSource | undefined;
      function watch() {
        events?.close();
        if (document.hidden) return;
        events = new EventSource(new URL(settingsPath.slice(1) + '?watch=1', document.baseURI));
        events.onmessage = ({ data }) => {
          const revision = JSON.parse(data);
          if (pending) announced = revision;
          else if (revision !== snapshot.state?.revision) void send();
        };
      }
      watch();
      document.addEventListener('visibilitychange', watch);
      // Host modules mount their styles as they load, so :dsh() selectors resolve over time.
      const observer = new MutationObserver(() => {
        if (style && snapshot.state?.css.includes(':dsh(')) render();
      });
      observer.observe(document.head, { childList: true });
      return () => {
        observer.disconnect();
        document.removeEventListener('visibilitychange', watch);
        events?.close();
        pending?.abort();
        pending = undefined;
        announced = undefined;
        script?.dispose();
        script = undefined;
        style?.remove();
        style = undefined;
      };
    },
  };
}
