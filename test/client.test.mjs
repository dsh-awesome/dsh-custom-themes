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

function createRenderer() {
  const hooks = new Map();
  let currentPath = '';
  let hookIndex = 0;
  const react = {
    Fragment: Symbol('Fragment'),
    useState(initial) {
      const key = `${currentPath}#${hookIndex++}`;
      if (!hooks.has(key)) hooks.set(key, typeof initial === 'function' ? initial() : initial);
      return [
        hooks.get(key),
        (next) => {
          const prev = hooks.get(key);
          hooks.set(key, typeof next === 'function' ? next(prev) : next);
        },
      ];
    },
    useRef(initial) {
      const key = `${currentPath}#${hookIndex++}`;
      if (!hooks.has(key)) hooks.set(key, { current: initial });
      return hooks.get(key);
    },
    useSyncExternalStore: (_, read) => read(),
    createElement(type, props, ...children) {
      const next = { ...props };
      if (children.length === 1) next.children = children[0];
      else if (children.length > 1) next.children = children;
      return { type, props: next };
    },
  };
  function render(node, path = 'root') {
    if (node == null || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map((child, i) => render(child, `${path}.${i}`));
    if (typeof node.type === 'function') {
      const prevPath = currentPath;
      const prevIndex = hookIndex;
      currentPath = `${path}/${node.type.name || 'fn'}`;
      hookIndex = 0;
      const rendered = node.type(node.props ?? {});
      currentPath = prevPath;
      hookIndex = prevIndex;
      return render(rendered, `${path}/${node.type.name || 'fn'}`);
    }
    const children = node.props?.children;
    return children === undefined
      ? node
      : { ...node, props: { ...node.props, children: render(children, `${path}.c`) } };
  }
  return { react, render };
}

function findAll(node, predicate, out = []) {
  if (node == null || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const child of node) findAll(child, predicate, out);
    return out;
  }
  if (predicate(node)) out.push(node);
  if (node.props?.children !== undefined) findAll(node.props.children, predicate, out);
  return out;
}

function setup(
  t,
  {
    css = '',
    js = { enabled: false, text: '' },
    brand = noBrand,
    hero = noHero,
    search = '',
    lang = 'en',
    includeButtonStyle = true,
    issue,
    file,
    onFetch,
  } = {},
) {
  const head = [];
  const remove = (element) => head.splice(head.indexOf(element), 1);
  const add = (element) => head.push(Object.assign(element, { remove: () => remove(element) }));
  add(style({}, '/* dsh-custom-themes */\nbody { --boot: 1 }'));
  if (includeButtonStyle) {
    add(
      style(
        { plugin: '@deepseek-ai/dsh-client-ui-primitives', path: 'src/client/Button.module.css' },
        '.B-2tda_button{gap:4px}.B-2tda_primary{color:red}.B-2tda_md{height:36px}',
      ),
    );
  }
  const requests = [];
  const document = Object.assign(new EventTarget(), {
    baseURI: 'http://localhost/dsh/',
    documentElement: { lang, dataset: {} },
    head: { append: add, querySelectorAll: () => [...head] },
    querySelectorAll: (selector) =>
      head.filter((element) => selector !== 'style[data-plugin][data-path]' || element.dataset.path),
    createElement: () => style({}, ''),
  });
  const state = {
    themes: [],
    presetVariables: {},
    activeTheme: 'default',
    settings: {
      variables: {},
      backdrop: { image: '', fit: 'cover', blur: 0, opacity: 80 },
      brand,
      hero,
      css: { enabled: true, text: css },
      js,
    },
    css,
    ...(issue ? { issue } : {}),
    ...(file ? { file } : {}),
  };
  const disposers = [];
  const views = new Map();
  const navigation = [];
  const localeListeners = new Set();
  const { react, render } = createRenderer();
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
      constructor(callback) {
        sandbox.observer = callback;
      }
      observe() {}
      disconnect() {}
    },
    console,
    calls: [],
    async fetch(url, init) {
      requests.push({ url: String(url), init });
      if (onFetch) return onFetch(String(url), init, state);
      return { ok: true, json: async () => structuredClone(state) };
    },
  };
  vm.runInNewContext(code, sandbox);
  const register = (options, view) => {
    views.set(options.name, { ...options, view });
    return () => views.delete(options.name);
  };
  sandbox.plugin.apply({
    [Symbol.for('cordis.root')]: { slots: { register } },
    uiWorkspace: { startSession: (id, options) => navigation.push({ id, ...options }) },
    locale: {
      getSnapshot: () => ({ active: lang }),
      subscribe(fn) {
        localeListeners.add(fn);
        return () => localeListeners.delete(fn);
      },
    },
    slots: {
      inject: (_, register) => register(),
      register: (options, view) => register({ ...options, module: '@dsh-awesome/dsh-custom-themes' }, view),
    },
    effect: (register) => disposers.push(register()),
  });
  t.after(() => disposers.forEach((dispose) => dispose()));
  const renderSettings = () => render(react.createElement(views.get('settings.section').view, { close: () => {} }));
  return {
    head,
    add,
    requests,
    views,
    navigation,
    sandbox,
    state,
    localeListeners,
    renderSettings,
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

test('themes using only :dsh-last() resolve once host stylesheets mount later', async (t) => {
  const { head, add, sandbox } = setup(t, {
    css: ':dsh-last(ui-primitives/Button.md) { height: 32px }',
    includeButtonStyle: false,
  });
  await flush();
  assert.equal(own(head).textContent, ':not(*) { height: 32px }');
  add(
    style(
      { plugin: '@deepseek-ai/dsh-client-ui-primitives', path: 'src/client/Button.module.css' },
      '.B-2tda_md{height:36px}',
    ),
  );
  sandbox.observer();
  assert.equal(
    own(head).textContent,
    ':is(.B-2tda_md, #dsh-custom-themes):is([class="B-2tda_md"], [class$=" B-2tda_md"]) { height: 32px }',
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
  const { head, sandbox, views } = setup(t, {
    css: 'body { color: red }',
    js: { enabled: true, text: 'calls.push("run")' },
    brand: { image: '', name: 'Mine', hideName: false, nameStyle: 'badge' },
    search: '?dsh-safe-theme',
  });
  await flush();
  assert.equal(own(head), undefined);
  assert.ok(!head.some((element) => element.textContent.startsWith('/* dsh-custom-themes */')));
  assert.deepEqual(sandbox.calls, []);
  assert.ok(!views.has('sidebar.brand.name'));
});

test('theme controls appear in Settings without a plugin form or component link', (t) => {
  const { views } = setup(t);
  assert.deepEqual([...views.keys()], ['settings.section', 'settings.section.icon']);
  assert.equal(views.get('settings.section').module, undefined);
});

test('locale subscription is cleaned up on plugin unload', (t) => {
  const { localeListeners, stop } = setup(t);
  assert.equal(localeListeners.size, 1);
  stop();
  assert.equal(localeListeners.size, 0);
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
  assert.equal(custom.views.get('sidebar.brand.mark').priority, -5);
  assert.equal(custom.views.get('sidebar.brand.name').priority, -5);
  custom.stop();
  assert.ok(!custom.views.has('sidebar.brand.mark') && !custom.views.has('sidebar.brand.name'));
});

test('the home icon seat is taken only while a home icon is set', async (t) => {
  const plain = setup(t);
  await flush();
  assert.ok(!plain.views.has('conversation.hero.brand.mark'));
  const custom = setup(t, { hero: { image: 'https://example.com/icon.png', headline: '', hideCode: false } });
  await flush();
  assert.equal(custom.views.get('conversation.hero.brand.mark').priority, -5);
});

test('creating with AI closes Settings and appends an editable draft', (t) => {
  const { views, navigation } = setup(t);
  const section = views.get('settings.section').view({ close: () => navigation.push('close') });
  assert.deepEqual(navigation, []);
  section.type(section.props).props.onCreate();
  assert.equal(navigation.length, 2);
  assert.equal(navigation[0], 'close');
  const { id, prompt, whenDraftExists } = navigation[1];
  assert.equal(id, undefined);
  assert.equal(whenDraftExists, 'append');
  assert.match(prompt, /custom_themes/);
});

test('a change event updates open windows without rerunning unchanged JavaScript', async (t) => {
  const { sandbox, head, state, views, stop } = setup(t, {
    js: { enabled: true, text: 'calls.push("loaded")' },
  });
  await flush();
  const events = sandbox.events;
  assert.equal(events.url, 'http://localhost/dsh/api/dsh-custom-themes/settings?watch=1');
  state.css = 'body { color: orange }';
  state.settings.brand = { ...noBrand, name: 'Example' };
  events.onmessage({ data: 'changed' });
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

test('typing a trailing space in a saved brand name is preserved', async (t) => {
  const { renderSettings } = setup(t, { brand: { ...noBrand, name: 'My' } });
  await flush();
  let tree = renderSettings();
  const nameInput = () => findAll(tree, (n) => n.type === 'Input' && n.props['aria-label'] === 'Name')[0];
  assert.equal(nameInput().props.value, 'My');
  nameInput().props.onChange({ target: { value: 'My ' } });
  tree = renderSettings();
  assert.equal(nameInput().props.value, 'My ');
  nameInput().props.onChange({ target: { value: 'My S' } });
  tree = renderSettings();
  assert.equal(nameInput().props.value, 'My S');
});

test('edits made while a save request is in flight are preserved when save finishes', async (t) => {
  let resolveSave;
  const { renderSettings, state } = setup(t, {
    onFetch(url, init) {
      if (init?.method === 'POST') {
        const body = JSON.parse(init.body);
        return new Promise((resolve) => {
          resolveSave = () => {
            state.settings = body.settings;
            state.css = body.settings.css.text;
            resolve({ ok: true, json: async () => structuredClone(state) });
          };
        });
      }
      return Promise.resolve({ ok: true, json: async () => structuredClone(state) });
    },
  });
  await flush();
  let tree = renderSettings();
  const cssArea = () => findAll(tree, (n) => n.type === 'textarea' && n.props['aria-label'] === 'Custom CSS')[0];
  const saveButton = () => findAll(tree, (n) => n.type === 'Button' && n.props.variant === 'primary')[0];

  cssArea().props.onChange({ target: { value: 'body { color: red }' } });
  tree = renderSettings();
  cssArea().props.onKeyDown({
    metaKey: true,
    key: 's',
    nativeEvent: { isComposing: false },
    preventDefault() {},
  });
  tree = renderSettings();
  cssArea().props.onChange({ target: { value: 'body { color: red; margin: 0 }' } });
  tree = renderSettings();
  resolveSave();
  await flush();
  tree = renderSettings();
  assert.equal(cssArea().props.value, 'body { color: red; margin: 0 }');
  assert.equal(saveButton().props.disabled, false);

  saveButton().props.onClick();
  resolveSave();
  await flush();
  tree = renderSettings();
  assert.equal(saveButton().props.disabled, true);
  assert.equal(findAll(tree, (n) => n.type === 'span' && n.props.role === 'status')[0]?.props.children, 'Saved');
});

test('edits made while an image upload is in flight are not reverted when upload completes', async (t) => {
  let resolveUpload;
  const uploadedId = 'a'.repeat(32) + '.png';
  const { renderSettings, state } = setup(t, {
    onFetch(url) {
      if (url.includes('/image')) {
        return new Promise((resolve) => {
          resolveUpload = () => resolve({ ok: true, json: async () => ({ id: uploadedId }) });
        });
      }
      return Promise.resolve({ ok: true, json: async () => structuredClone(state) });
    },
  });
  await flush();
  let tree = renderSettings();
  const fileInputs = findAll(tree, (n) => n.type === 'input' && n.props.type === 'file');
  const logoPicker = fileInputs[1];
  logoPicker.props.onChange({ target: { files: [{ type: 'image/png' }], value: 'x' } });
  tree = renderSettings();

  const nameInput = () => findAll(tree, (n) => n.type === 'Input' && n.props['aria-label'] === 'Name')[0];
  const cssArea = () => findAll(tree, (n) => n.type === 'textarea' && n.props['aria-label'] === 'Custom CSS')[0];
  nameInput().props.onChange({ target: { value: 'Acme' } });
  tree = renderSettings();
  cssArea().props.onChange({ target: { value: 'body { color: green }' } });
  tree = renderSettings();

  resolveUpload();
  await flush();
  tree = renderSettings();
  assert.equal(nameInput().props.value, 'Acme');
  assert.equal(cssArea().props.value, 'body { color: green }');
  const logoAddress = findAll(tree, (n) => n.type === 'Input' && n.props['aria-label'] === 'Logo image address')[0];
  assert.equal(logoAddress.props.placeholder, 'Image uploaded. You can also enter an image URL');
});

test('oversized custom CSS and JS show bilingual validation hints instead of silently disabling Save', async (t) => {
  for (const [lang, cssTitle, jsTitle, cssHint, jsHint] of [
    [
      'en',
      'Custom CSS',
      'Custom JS',
      'Custom CSS cannot exceed 256 KB. Shorten it to save.',
      'Custom JS cannot exceed 256 KB. Shorten it to save.',
    ],
    [
      'zh',
      '自定义 CSS',
      '自定义 JS',
      '自定义 CSS 不能超过 256 KB，请精简后再保存',
      '自定义 JS 不能超过 256 KB，请精简后再保存',
    ],
  ]) {
    const { renderSettings } = setup(t, { lang });
    await flush();
    let tree = renderSettings();
    const cssArea = () => findAll(tree, (n) => n.type === 'textarea' && n.props['aria-label'] === cssTitle)[0];
    const jsArea = () => findAll(tree, (n) => n.type === 'textarea' && n.props['aria-label'] === jsTitle)[0];
    const alerts = () => findAll(tree, (n) => n.type === 'p' && n.props.role === 'alert').map((n) => n.props.children);
    const saveButton = () => findAll(tree, (n) => n.type === 'Button' && n.props.variant === 'primary')[0];

    cssArea().props.onChange({ target: { value: 'a'.repeat(256 * 1024 + 1) } });
    tree = renderSettings();
    assert.equal(cssArea().props['aria-invalid'], true);
    assert.ok(alerts().includes(cssHint));
    assert.equal(saveButton().props.disabled, true);

    jsArea().props.onChange({ target: { value: 'b'.repeat(256 * 1024 + 1) } });
    tree = renderSettings();
    assert.equal(jsArea().props['aria-invalid'], true);
    assert.ok(alerts().includes(jsHint));
  }
});

test('corrupted settings file shows path and Retry button and hides the settings form until recovered', async (t) => {
  const file = '/tmp/profile/dsh-custom-themes.json';
  const { renderSettings, state } = setup(t, { issue: 'invalid', file });
  await flush();
  let tree = renderSettings();
  const alerts = () => findAll(tree, (n) => n.type === 'p' && n.props.role === 'alert').map((n) => n.props.children);
  assert.equal(alerts().length, 1);
  assert.ok(alerts()[0].includes(file));
  assert.equal(findAll(tree, (n) => n.type === 'textarea').length, 0);
  const retryButton = findAll(tree, (n) => n.type === 'Button' && n.props.children === 'Retry')[0];
  assert.ok(retryButton);

  delete state.issue;
  delete state.file;
  await retryButton.props.onClick();
  tree = renderSettings();
  assert.equal(alerts().length, 0);
  assert.equal(findAll(tree, (n) => n.type === 'textarea').length, 2);
});
