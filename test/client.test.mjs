import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { setImmediate as flush } from 'node:timers/promises';
import vm from 'node:vm';

const code = readFileSync(new URL('../dist/client.js', import.meta.url), 'utf8');

function style(dataset, text) {
  return { tagName: 'STYLE', dataset: { ...dataset }, textContent: text };
}

const noBrand = { image: '', name: '', hideName: false, nameStyle: 'badge' };

const noHero = { image: '', headline: '', hideCode: false };

function setup(t, { css = '', js = { enabled: false, text: '' }, brand = noBrand, hero = noHero, search = '' } = {}) {
  const head = [];
  const remove = (element) => head.splice(head.indexOf(element), 1);
  const add = (element) => head.push(Object.assign(element, { remove: () => remove(element) }));
  // What the index embedded, and a host module style as the renderer mounts it.
  add(style({}, '/* dsh-custom-themes */\nbody { --boot: 1 }'));
  add(
    style(
      { plugin: '@deepseek-ai/dsh-client-ui-primitives', path: 'src/client/Button.module.css' },
      '.B-2tda_button{gap:4px}.B-2tda_primary{color:red}',
    ),
  );
  const requests = [];
  const document = Object.assign(new EventTarget(), {
    baseURI: 'http://localhost/dsh/',
    documentElement: { lang: 'en' },
    head: { append: add, querySelectorAll: () => [...head] },
    querySelectorAll: (selector) =>
      head.filter((element) => selector !== 'style[data-plugin][data-path]' || element.dataset.path),
    createElement: () => style({}, ''),
  });
  const state = {
    settings: {
      variables: {},
      backdrop: { image: '', fit: 'cover', blur: 0, opacity: 80 },
      brand,
      hero,
      css: { enabled: true, text: css },
      js,
    },
    revision: 'r1',
    css,
  };
  const disposers = [];
  const views = new Map();
  const navigation = [];
  const react = {
    useSyncExternalStore: (_, read) => read(),
    createElement: (type, props) => ({ type, props }),
  };
  const sandbox = {
    window: {
      __ModuleLoader__: {
        load(def) {
          sandbox.plugin = def.factory((id) => (id === 'react' ? react : new Proxy({}, { get: (_, key) => key })));
        },
      },
    },
    document,
    location: { search },
    URL,
    URLSearchParams,
    AbortController,
    setTimeout,
    clearTimeout,
    EventSource: class {
      constructor(url) {
        this.url = String(url);
        sandbox.events = this;
      }
      close() {
        this.closed = true;
      }
    },
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
    console,
    calls: [],
    async fetch(url, init) {
      requests.push({ url: String(url), init });
      return { ok: true, json: async () => structuredClone(state) };
    },
  };
  vm.runInNewContext(code, sandbox);
  sandbox.plugin.apply({
    uiWorkspace: { startSession: (id, options) => navigation.push({ id, ...options }) },
    locale: { getSnapshot: () => ({ active: 'en' }), subscribe: () => () => {} },
    slots: {
      inject: (_, register) => register(),
      register: (options, view) => {
        views.set(options.name, { ...options, view });
        return () => views.delete(options.name);
      },
    },
    effect: (register) => disposers.push(register()),
  });
  t.after(() => disposers.forEach((dispose) => dispose()));
  return {
    head,
    requests,
    views,
    navigation,
    sandbox,
    state,
    stop: () => disposers.splice(0).forEach((dispose) => dispose()),
  };
}

const own = (head) => head.find((element) => 'customThemes' in element.dataset);

test('settings are read relative to the document', async (t) => {
  const { requests } = setup(t);
  await flush();
  assert.equal(requests[0].url, 'http://localhost/dsh/api/dsh-custom-themes/settings');
  assert.equal(requests[0].init.method, 'GET');
});

test('the client replaces the embedded copy and resolves host classes', async (t) => {
  const { head } = setup(t, { css: ':dsh(ui-primitives/Button.primary) { color: blue }' });
  assert.ok(head.some((element) => element.textContent.startsWith('/* dsh-custom-themes */')));
  await flush();
  assert.ok(!head.some((element) => element.textContent.startsWith('/* dsh-custom-themes */')));
  assert.equal(own(head).textContent, ':is(.B-2tda_primary, #dsh-custom-themes) { color: blue }');
});

test('a last-class selector matches only elements that end with that host class', async (t) => {
  const { head } = setup(t, { css: ':dsh-last(ui-primitives/Button.primary) { x: y }' });
  await flush();
  assert.equal(
    own(head).textContent,
    ':is(.B-2tda_primary, #dsh-custom-themes):is([class="B-2tda_primary"], [class$=" B-2tda_primary"]) { x: y }',
  );
});

test('a module that is not on the page matches nothing', async (t) => {
  const { head } = setup(t, { css: ':dsh(ui-primitives/Missing.button), :dsh(ui-primitives/Button.missing) { x: y }' });
  await flush();
  assert.equal(own(head).textContent, ':not(*), :not(*) { x: y }');
});

test('custom JS runs once enabled and is cleaned up on unload', async (t) => {
  const { sandbox, stop } = setup(t, {
    js: { enabled: true, text: 'calls.push("run"); dsh.onDispose(() => calls.push("dispose"));' },
  });
  await flush();
  assert.deepEqual(sandbox.calls, ['run']);
  stop();
  assert.deepEqual(sandbox.calls, ['run', 'dispose']);
});

test('disabled custom JS does not run', async (t) => {
  const { sandbox } = setup(t, { js: { enabled: false, text: 'calls.push("run")' } });
  await flush();
  assert.deepEqual(sandbox.calls, []);
});

test('safe mode applies nothing and drops the embedded copy', async (t) => {
  const { head, sandbox } = setup(t, {
    css: 'body { color: red }',
    js: { enabled: true, text: 'calls.push("run")' },
    search: '?dsh-safe-theme',
  });
  await flush();
  assert.equal(own(head), undefined);
  assert.ok(!head.some((element) => element.textContent.startsWith('/* dsh-custom-themes */')));
  assert.deepEqual(sandbox.calls, []);
});

test('the settings section and the plugin page are registered', (t) => {
  const { views } = setup(t);
  assert.deepEqual(
    [...views.keys()],
    ['settings.section', 'settings.section.icon', 'plugins.bundle.config', 'plugins.row.config'],
  );
});

test('the logo seats are taken only while the settings replace them', async (t) => {
  const plain = setup(t);
  await flush();
  assert.ok(!plain.views.has('sidebar.brand.mark') && !plain.views.has('sidebar.brand.name'));

  const custom = setup(t, {
    brand: { image: 'https://example.com/logo.png', name: '', hideName: false, nameStyle: 'badge' },
  });
  assert.ok(!custom.views.has('sidebar.brand.mark'));
  await flush();
  // Below DSH's own brand at 0, so this one wins.
  assert.equal(custom.views.get('sidebar.brand.mark').priority, -5);
  // DSH's name goes with DSH's mark.
  assert.equal(custom.views.get('sidebar.brand.name').priority, -5);
  custom.stop();
  assert.ok(!custom.views.has('sidebar.brand.mark') && !custom.views.has('sidebar.brand.name'));
});

test('safe mode keeps the DSH logo', async (t) => {
  const { views } = setup(t, {
    brand: { image: '', name: 'Mine', hideName: false, nameStyle: 'badge' },
    search: '?dsh-safe-theme',
  });
  await flush();
  assert.ok(!views.has('sidebar.brand.name'));
});

test('the home icon seat is taken only while a home icon is set', async (t) => {
  const plain = setup(t);
  await flush();
  assert.ok(!plain.views.has('conversation.hero.brand.mark'));
  const custom = setup(t, { hero: { image: 'https://example.com/icon.png', headline: '', hideCode: false } });
  await flush();
  assert.equal(custom.views.get('conversation.hero.brand.mark').priority, -5);
});

test('creating with AI closes settings and appends an editable draft from both configuration surfaces', (t) => {
  const { views, navigation } = setup(t);
  const section = views.get('settings.section').view({ close: () => navigation.push('close') });
  const page = views.get('plugins.row.config').view({ view: 'page' });
  assert.deepEqual(navigation, []);
  section.type(section.props).props.onCreate();
  page.type(page.props).props.onCreate();
  assert.equal(navigation.length, 3);
  assert.equal(navigation[0], 'close');
  for (const { id, prompt, whenDraftExists } of navigation.slice(1)) {
    assert.equal(id, undefined);
    assert.equal(whenDraftExists, 'append');
    assert.match(prompt, /custom_themes/);
  }
});

test('a new revision updates open windows without rerunning unchanged JavaScript', async (t) => {
  const { sandbox, head, requests, state, views, stop } = setup(t, {
    js: { enabled: true, text: 'calls.push("loaded")' },
  });
  await flush();
  const events = sandbox.events;
  assert.equal(events.url, 'http://localhost/dsh/api/dsh-custom-themes/settings?watch=1');
  events.onmessage({ data: JSON.stringify(state.revision) });
  assert.equal(requests.length, 1);
  state.revision = 'r2';
  state.css = 'body { color: orange }';
  state.settings.brand = { ...noBrand, name: 'Example' };
  events.onmessage({ data: JSON.stringify(state.revision) });
  await flush();
  assert.equal(own(head).textContent, state.css);
  assert.ok(views.has('sidebar.brand.name'));
  assert.deepEqual(sandbox.calls, ['loaded']);
  sandbox.document.hidden = true;
  sandbox.document.dispatchEvent(new Event('visibilitychange'));
  assert.ok(events.closed);
  sandbox.document.hidden = false;
  sandbox.document.dispatchEvent(new Event('visibilitychange'));
  assert.notEqual(sandbox.events, events);
  stop();
  assert.ok(sandbox.events.closed);
});
