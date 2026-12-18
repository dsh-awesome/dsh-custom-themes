import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { apply, bootCss, catalog, cleanVariables, compile, hostDefault, name, presets } from '../dist/index.js';

const url = 'http://localhost/dsh/api/dsh-custom-themes/settings';
const imageUrl = 'http://localhost/dsh/api/dsh-custom-themes/image';
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('rest')]);

async function setup(t, existing) {
  const dir = existing ?? (await mkdtemp(join(tmpdir(), 'custom-themes-')));
  if (!existing) t.after(() => rm(dir, { recursive: true, force: true }));
  const routes = {};
  let inject, tool, pre;
  const ctx = {
    profileContext: { dir },
    tools: {
      register(t) {
        tool = t;
      },
    },
    on: (event, listener) => {
      if (event === 'webserver/index-inject') inject = listener;
      if (event === 'tools/pre-execute') pre = listener;
    },
    inject: (_, register) =>
      register({
        effect: (setup) => t.after(setup()),
        connection: { fetch: { register: (entry) => (routes[entry.path] = entry) } },
      }),
  };
  await apply(ctx);
  const route = routes['/api/dsh-custom-themes/settings'];
  const images = routes['/api/dsh-custom-themes/image'];
  const upload = (body, type = 'image/png', headers = { 'X-DSH-Custom-Themes': '1' }) =>
    images.fetch(new Request(imageUrl, { method: 'POST', headers: { ...headers, 'Content-Type': type }, body }));
  const image = (id, method = 'GET') => images.fetch(new Request(imageUrl + '?id=' + id, { method }));
  const index = () => {
    const table = [];
    inject(table);
    return table;
  };
  const get = async () => (await route.fetch(new Request(url))).json();
  const post = (body, headers = { 'X-DSH-Custom-Themes': '1' }) =>
    route.fetch(new Request(url, { method: 'POST', headers, body: JSON.stringify(body) }));
  async function prepare(args, prior = 'allow') {
    const exec = { name: tool.name, arguments: args, signal: new AbortController().signal };
    const decision = await pre(exec, async () => ({ kind: prior }));
    return { decision, run: async () => JSON.parse(await tool.execute(args, exec)) };
  }
  const mcp = routes['/api/dsh-custom-themes/mcp'];
  return { dir, route, index, get, post, upload, image, prepare, tool, mcp };
}

const settings = (change = {}) => ({
  variables: {},
  backdrop: { image: '', fit: 'cover', blur: 0, opacity: 80 },
  brand: { image: '', name: '', hideName: false, nameStyle: 'badge' },
  hero: { image: '', headline: '', hideCode: false },
  css: { enabled: true, text: '' },
  js: { enabled: false, text: '' },
  ...change,
});

test('a new profile has no theme', async (t) => {
  const { route, index, get } = await setup(t);
  assert.deepEqual(route.methods, ['GET', 'POST']);
  const state = await get();
  assert.deepEqual(state.settings, settings());
  assert.equal(state.css, '');
  assert.deepEqual(index(), []);
});

test('saving needs the plugin header', async (t) => {
  const { get, post } = await setup(t);
  const { revision } = await get();
  const response = await post({ settings: settings({ variables: { '--dsw-radius-md': '8px' } }), revision }, {});
  assert.equal(response.status, 403);
});

test('saved settings reach the file and the first frame', async (t) => {
  const { dir, index, get, post } = await setup(t);
  const { revision } = await get();
  const next = settings({
    variables: { '--dsw-alias-bg-base': { light: '#fff' }, '--dsw-radius-md': '8px' },
    css: { enabled: true, text: ':dsh(ui-primitives/Button.primary) { color: red }' },
    js: { enabled: true, text: 'void 0' },
  });
  const response = await post({ settings: next, revision });
  assert.equal(response.status, 200);
  const state = await response.json();
  assert.notEqual(state.revision, revision);
  assert.match(state.css, /:dsh\(ui-primitives\/Button\.primary\)/);

  const [row] = index();
  assert.equal(row.kind, 'style');
  assert.ok(row.text.startsWith('/* dsh-custom-themes */'));
  assert.match(row.text, /--dsw-alias-bg-base: #fff;\n  background-color: var\(--dsw-alias-bg-base\)/);
  assert.match(row.text, /body:not\(#dsh-custom-themes\) \{\n  --dsw-radius-md: 8px;\n\}/);
  // Host classes are unknown before the page loads, so those rules match nothing yet.
  assert.doesNotMatch(row.text, /:dsh\(/);
  assert.match(row.text, /:not\(\*\) \{ color: red \}/);
  // Scripts never go into the index.
  assert.doesNotMatch(row.text, /void 0/);

  const file = JSON.parse(await readFile(join(dir, name + '.json'), 'utf8'));
  assert.deepEqual(file.settings, next);
  const restarted = await setup(t, dir);
  assert.deepEqual((await restarted.get()).settings, next);
  assert.equal(restarted.index()[0].text, row.text);
});

test('values are trimmed and empty ones dropped', async (t) => {
  const { get, post } = await setup(t);
  const { revision } = await get();
  const variables = {
    '--dsw-radius-md': ' 8px ',
    '--dsw-radius-sm': '',
    '--dsw-alias-bg-base': { light: '', dark: ' #000' },
  };
  const state = await (await post({ settings: settings({ variables }), revision })).json();
  assert.deepEqual(state.settings.variables, { '--dsw-alias-bg-base': { dark: '#000' }, '--dsw-radius-md': '8px' });
});

test('a stale revision is refused', async (t) => {
  const { get, post } = await setup(t);
  const { revision } = await get();
  assert.equal((await post({ settings: settings(), revision })).status, 200);
  const response = await post({ settings: settings({ variables: { '--dsw-radius-md': '8px' } }), revision });
  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), { error: 'conflict' });
});

test('a variable outside the list or of the wrong shape is refused', async (t) => {
  const { get, post } = await setup(t);
  const { revision } = await get();
  for (const variables of [
    { '--anything': '1px' },
    { '--dsw-alias-bg-base': '#fff' },
    { '--dsw-radius-md': { light: '8px' } },
    { '--dsw-alias-bg-base': { light: '#fff', other: '#000' } },
    [],
  ]) {
    const response = await post({ settings: settings({ variables }), revision });
    assert.equal(response.status, 400, JSON.stringify(variables));
  }
});

test('a value that would leave its declaration is refused', async (t) => {
  const { get, post } = await setup(t);
  const { revision } = await get();
  for (const value of ['red; } body { display: none', 'red /* x */', '</style><script>']) {
    const variables = { '--dsw-alias-bg-base': { light: value } };
    const response = await post({ settings: settings({ variables }), revision });
    assert.equal(response.status, 400, value);
    assert.deepEqual(await response.json(), { error: 'invalid' });
  }
});

test('each side of a colour applies only in its own colour scheme', () => {
  const css = bootCss(
    settings({
      variables: { '--dsw-alias-label-primary': { light: '#111' }, '--dsw-alias-label-secondary': { dark: '#222' } },
    }),
  );
  assert.match(
    css,
    /body:not\(\[data-ds-dark-theme\], #dsh-custom-themes\) \{\n  --dsw-alias-label-primary: #111;\n\}/,
  );
  assert.match(
    css,
    /body\[data-ds-dark-theme\]:not\(#dsh-custom-themes\) \{\n  --dsw-alias-label-secondary: #222;\n\}/,
  );
});

test('component variables go on their component and bring their rules only when set', () => {
  assert.doesNotMatch(bootCss(settings({ variables: { '--dsw-radius-md': '8px' } })), /InputBar|:not\(\*\)/);
  const css = compile(
    settings({ variables: { '--dsh-sidebar-label-gap': '10px', '--custom-themes-send-radius': '8px' } }),
  );
  assert.match(css, /:dsh\(ui-sidebar\/SidebarRoot\.root\) \{\n  --dsh-sidebar-label-gap: 10px;\n\}/);
  assert.match(css, /body:not\(#dsh-custom-themes\) \{\n  --custom-themes-send-radius: 8px;\n\}/);
  assert.match(
    css,
    /:dsh\(ui-conversation\/skeleton\/InputBar\.primary\) \{ border-radius: var\(--custom-themes-send-radius\); \}/,
  );
});

test('disabled custom CSS stays out of the page', () => {
  assert.equal(bootCss(settings({ css: { enabled: false, text: 'body { color: red }' } })), '');
});

test('custom CSS cannot close the style element of the index', () => {
  const css = bootCss(settings({ css: { enabled: true, text: 'a { content: "</style>" }' } }));
  assert.doesNotMatch(css, /<\/style/i);
});

test('every variable shows a DSH default', () => {
  for (const entry of catalog) {
    for (const scheme of ['light', 'dark']) {
      // The macOS sidebar tokens exist only there.
      const value = hostDefault(entry, scheme, entry.group === 'mac');
      assert.ok(typeof value === 'object' ? value.zh && value.en : value, `${entry.name} ${scheme}`);
    }
  }
});

test('presets use only listed variables in their own shape', () => {
  for (const preset of presets) assert.deepEqual(cleanVariables(preset.variables), preset.variables, preset.id);
});

test('an uploaded image is stored by content and served back', async (t) => {
  const { upload, image } = await setup(t);
  assert.equal((await upload(png, 'image/png', {})).status, 403);
  const { id } = await (await upload(png)).json();
  assert.match(id, /^[a-f0-9]{32}\.png$/);
  const response = await image(id);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Content-Type'), 'image/png');
  assert.match(response.headers.get('Content-Security-Policy'), /sandbox/);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), png);
  assert.equal((await image(id, 'HEAD')).status, 200);
  assert.equal((await image('../' + id)).status, 404);
});

test('an upload that is not the image it claims to be is refused', async (t) => {
  const { upload } = await setup(t);
  for (const [body, type] of [
    [png, 'text/html'],
    [Buffer.from('<html></html>'), 'image/png'],
    [Buffer.from('<svg></svg>'), 'image/jpeg'],
  ]) {
    const response = await upload(body, type);
    assert.equal(response.status, 415, type);
    assert.deepEqual(await response.json(), { error: 'type' });
  }
});

test('saving drops the uploads the settings no longer use', async (t) => {
  const { dir, get, post, upload } = await setup(t);
  const { id } = await (await upload(png)).json();
  const other = (await (await upload(Buffer.concat([png, Buffer.from('2')]))).json()).id;
  let { revision } = await get();
  const backdrop = { image: id, fit: 'cover', blur: 0, opacity: 80 };
  ({ revision } = await (await post({ settings: settings({ backdrop }), revision })).json());
  assert.deepEqual(await readdir(join(dir, name)), [id]);
  await post({ settings: settings(), revision });
  assert.deepEqual(await readdir(join(dir, name)), []);
  assert.ok(other);
});

test('a background image brings its layer and see-through columns', () => {
  assert.doesNotMatch(compile(settings()), /::before/);
  const css = compile(settings({ backdrop: { image: 'a'.repeat(32) + '.png', fit: 'tile', blur: 8, opacity: 60 } }));
  assert.match(css, /body:not\(#dsh-custom-themes\)::before \{/);
  // Relative to the document, like every request, so a path prefix still works.
  assert.match(css, /background: url\("api\/dsh-custom-themes\/image\?id=a{32}\.png"\) top left \/ auto repeat;/);
  assert.match(css, /inset: -16px;/);
  assert.match(css, /filter: blur\(8px\);/);
  assert.match(css, /:dsh\(ui-layout\/AppFrame\.frame\)[^{]*\{\n  background: transparent;/);
  assert.match(css, /color-mix\(in srgb, var\(--dsw-alias-bg-base\) 60%, transparent\)/);
  // Plugin pages and DSH's own pages open in place of the conversation and get the same cover.
  assert.match(
    css,
    /ConversationRoot\.root\), :dsh\(ui-layout\/AppFrame\.mainPanel\)\[data-global-panel\] \{\n  background: color-mix/,
  );
  // A remote conversation sits inside a panel that already supplies the background.
  assert.match(
    css,
    /AppFrame\.mainPanel\)\[data-global-panel\] :dsh\(ui-conversation\/skeleton\/ConversationRoot\.root\) \{\n  background: transparent;/,
  );
});

test('button sizes leave alone buttons another component restyles', () => {
  const variables = {
    '--custom-themes-button-height': '32px',
    '--custom-themes-small-button-height': '26px',
    '--custom-themes-button-padding': '12px',
  };
  const css = compile(settings({ variables }));
  assert.doesNotMatch(css, /:dsh\(ui-primitives\/Button\.(md|sm)\)/);
  assert.equal(css.match(/:dsh-last\(ui-primitives\/Button\.(md|sm)\)/g).length, 3);
});

test('an image address that could leave its url() is refused', async (t) => {
  const { get, post } = await setup(t);
  const { revision } = await get();
  for (const image of ['javascript:alert(1)', 'https://x.test/a.png") ; x', 'https://x.test/a b.png', 'file:///etc']) {
    const backdrop = { image, fit: 'cover', blur: 0, opacity: 80 };
    assert.equal((await post({ settings: settings({ backdrop }), revision })).status, 400, image);
  }
});

test('a home headline replaces the DSH one and cannot leave its CSS string', () => {
  assert.doesNotMatch(compile(settings()), /HeroShell|PixelWhale/);
  const css = compile(settings({ hero: { image: '', headline: 'Hi "there" </style>', hideCode: true } }));
  assert.match(css, /:dsh\(ui-conversation\/skeleton\/HeroShell\.titleGroup\) > \* \{\n  display: none;/);
  assert.match(css, /content: "Hi \\22 there\\22  \\3c \/style>";/);
  assert.match(css, /:dsh\(ui-brand-official\/home-whale\/PixelWhale\.canvas\) \{\n  display: none;/);
});

test('a home headline longer than the limit is refused', async (t) => {
  const { get, post } = await setup(t);
  const { revision } = await get();
  const hero = { image: '', headline: 'x'.repeat(61), hideCode: false };
  assert.equal((await post({ settings: settings({ hero }), revision })).status, 400);
});

test('a name style outside text and badge is refused', async (t) => {
  const { get, post } = await setup(t);
  const { revision } = await get();
  const brand = { image: '', name: 'X', hideName: false, nameStyle: 'pill' };
  assert.equal((await post({ settings: settings({ brand }), revision })).status, 400);
});

test('theme library is shared between settings and the tool, survives restart and keeps code separate', async (t) => {
  const app = await setup(t);
  assert.equal(app.tool.name, 'custom_themes');
  const { revision } = await app.get();
  const appearance = settings({
    js: { enabled: true, text: 'example()' },
    variables: { '--dsw-alias-bg-base': { dark: '#123' } },
  });
  const change = { action: 'create', name: 'Paper', appearance };
  assert.equal((await app.post({ revision, change })).status, 200);
  const after = await app.get();
  assert.equal(after.themes[0].appearance.js, undefined);
  assert.deepEqual(after.settings, settings());
  assert.equal((await app.post({ revision: after.revision, change })).status, 400);
  const edit = await app.prepare({
    action: 'edit',
    name: 'Paper',
    variables: { '--dsw-alias-bg-base': { light: '#abc' } },
    brand: { name: 'Studio' },
  });
  assert.equal(edit.decision.kind, 'ask');
  assert.equal((await edit.run()).ok, true);
  assert.equal((await edit.run()).error, 'permission');
  const restarted = await setup(t, app.dir);
  const read = await restarted.prepare({ action: 'get', name: 'Paper' });
  assert.equal(read.decision.kind, 'allow');
  const theme = await read.run();
  assert.deepEqual(theme.variables['--dsw-alias-bg-base'], { dark: '#123', light: '#abc' });
  assert.equal(theme.brand.name, 'Studio');
  assert.equal(
    (await restarted.post({ revision: (await restarted.get()).revision, change: { action: 'delete', name: 'Paper' } }))
      .status,
    200,
  );
  assert.deepEqual((await restarted.get()).themes, []);
});

test('approval binds one revision. Invalid edits, protected presets, code and local files are rejected', async (t) => {
  const { prepare } = await setup(t);
  const args = { action: 'create', name: 'Mist', base: 'parchment' };
  const denied = await prepare(args, 'deny');
  assert.equal(denied.decision.kind, 'deny');
  assert.equal((await denied.run()).error, 'permission');
  const other = await prepare({ ...args, name: 'Sand' });
  assert.equal((await (await prepare(args)).run()).ok, true);
  assert.match((await other.run()).error, /changed/);
  for (const value of [
    args,
    { ...args, name: '默认' },
    { action: 'delete', name: 'parchment' },
    { action: 'edit', name: 'Mist', js: { enabled: true } },
    { action: 'edit', name: 'Mist', variables: { '--unknown': 'x' } },
    { action: 'edit', name: 'Mist', brand: { image: 'file:///private' } },
    { action: 'upload', target: 'logo', name: 'Mist', image: 'data:image/png;base64,YWJj' },
    { action: 'delete', name: 'Mist', base: 'default' },
  ]) {
    assert.equal((await prepare(value)).decision.kind, 'deny');
  }
  assert.equal((await (await prepare({ action: 'catalog' })).run()).length, catalog.length);
});

test('uploads stay while any saved or active theme references them', async (t) => {
  const { prepare, get, post, image } = await setup(t);
  const run = async (args) => (await prepare(args)).run();
  assert.equal((await run({ action: 'create', name: 'Blue' })).ok, true);
  for (const target of ['background', 'logo', 'hero']) {
    assert.equal(
      (await run({ action: 'upload', name: 'Blue', target, image: 'data:image/png;base64,' + png.toString('base64') }))
        .ok,
      true,
    );
  }
  const theme = await run({ action: 'get', name: 'Blue' });
  const id = theme.brand.image;
  assert.equal(theme.backdrop.image, id);
  assert.equal(theme.hero.image, id);
  assert.deepEqual(await run({ action: 'get', name: 'current' }), theme);
  assert.equal((await post({ revision: (await get()).revision, settings: settings() })).status, 200);
  assert.equal((await image(id)).status, 200);
  await post({ revision: (await get()).revision, settings: settings(theme) });
  await run({ action: 'delete', name: 'Blue' });
  assert.equal((await image(id)).status, 200);
  await post({ revision: (await get()).revision, settings: settings() });
  assert.equal((await image(id)).status, 404);
});

test('owner MCP supports initialization, tool discovery and calls with origin and header checks', async (t) => {
  const { mcp, get } = await setup(t);
  const send = (payload, headers = {}) =>
    mcp.fetch(
      new Request('http://localhost' + mcp.path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-DSH-Custom-Themes': '1', ...headers },
        body: JSON.stringify({ jsonrpc: '2.0', ...payload }),
      }),
    );
  const call = async (method, params) => (await (await send({ id: 1, method, params })).json()).result;
  assert.equal((await send({ id: 1, method: 'ping' }, { Origin: 'https://other.invalid' })).status, 403);
  assert.equal((await send({ id: 1, method: 'ping' }, { 'X-DSH-Custom-Themes': '0' })).status, 403);
  assert.equal((await call('initialize', { protocolVersion: '2025-11-25' })).protocolVersion, '2025-11-25');
  assert.equal((await send({ method: 'notifications/initialized' })).status, 202);
  assert.deepEqual(
    (await call('tools/list')).tools.map((t) => t.name),
    ['custom_themes'],
  );
  const params = { name: 'custom_themes', arguments: { action: 'create', name: 'Cloud' } };
  assert.equal((await call('tools/call', params)).isError, false);
  assert.equal((await call('tools/call', params)).isError, true);
  assert.equal((await get()).activeTheme, 'Cloud');
});

test('deleting a library entry leaves a selected draft image available until save', async (t) => {
  const { post, get, upload, image } = await setup(t);
  const { id } = await (await upload(png)).json();
  const values = settings();
  values.brand.image = id;
  const change = { action: 'create', name: 'Draft', appearance: values };
  assert.equal((await post({ revision: (await get()).revision, change })).status, 200);
  assert.equal(
    (await post({ revision: (await get()).revision, change: { action: 'delete', name: 'Draft', draftImages: [id] } }))
      .status,
    200,
  );
  assert.equal((await image(id)).status, 200);
  await post({ revision: (await get()).revision, settings: settings() });
  assert.equal((await image(id)).status, 404);
});

test('creating a theme applies it in one revision and keeps custom code separate', async (t) => {
  const app = await setup(t);
  const css = { enabled: true, text: 'body { color: red }' };
  const js = { enabled: true, text: 'void 0' };
  await app.post({ revision: 'new', settings: settings({ css, js }) });
  const abort = new AbortController();
  const response = await app.route.fetch(new Request(url + '?watch=1', { signal: abort.signal }));
  const reader = response.body.getReader();
  const event = async () => Buffer.from((await reader.read()).value).toString();
  assert.equal(await event(), 'data: ' + JSON.stringify((await app.get()).revision) + '\n\n');
  const create = await app.prepare({ action: 'create', name: 'Gold', base: 'parchment', hero: { headline: 'Sun' } });
  assert.match(create.decision.displayReason.zh, /应用/);
  assert.equal((await create.run()).applied, true);
  const saved = await app.get();
  assert.equal(await event(), 'data: ' + JSON.stringify(saved.revision) + '\n\n');
  abort.abort();
  assert.equal((await reader.read()).done, true);
  assert.equal(saved.activeTheme, 'Gold');
  assert.deepEqual(saved.settings, { ...saved.themes[0].appearance, css, js });
  assert.equal(saved.settings.hero.headline, 'Sun');
  saved.settings.backdrop.blur = 7;
  await app.post({ revision: saved.revision, settings: saved.settings, activeTheme: 'Gold' });
  const restarted = await setup(t, app.dir);
  const edit = await restarted.prepare({ action: 'edit', name: 'gold', brand: { name: 'Studio' } });
  assert.equal(edit.decision.kind, 'ask');
  assert.equal((await edit.run()).applied, true);
  assert.equal((await restarted.get()).settings.backdrop.blur, 7);
  assert.equal((await restarted.get()).settings.brand.name, 'Studio');
  await (await restarted.prepare({ action: 'create', name: 'Sea' })).run();
  await (await restarted.prepare({ action: 'edit', name: 'Gold', brand: { name: 'Moon' } })).run();
  assert.equal((await restarted.get()).settings.brand.name, '');
});

test('editing a card changes only its variables and applies only to the active theme', async (t) => {
  const app = await setup(t);
  const edit = async (name, variables) =>
    app.post({ revision: (await app.get()).revision, change: { action: 'variables', name, variables } });
  const values = { '--dsw-radius-md': '10px' };
  const other = { '--dsw-radius-md': '5px' };
  assert.equal((await edit('default', values)).status, 200);
  assert.deepEqual((await app.get()).settings.variables, values);
  await edit('parchment', other);
  assert.deepEqual((await app.get()).settings.variables, values);
  const live = await setup(t, app.dir);
  const run = async (args) => (await live.prepare(args)).run();
  assert.deepEqual((await run({ action: 'get', name: 'parchment' })).variables, other);
  await run({ action: 'create', name: 'Lake', base: 'parchment', brand: { name: 'Lake logo' } });
  await run({ action: 'create', name: 'Hill', base: 'Lake' });
  const update = async (name, variables) =>
    live.post({ revision: (await live.get()).revision, change: { action: 'variables', name, variables } });
  await update('Lake', values);
  assert.deepEqual((await live.get()).settings.variables, other);
  await update('Hill', {});
  const current = await live.get();
  assert.equal(current.activeTheme, 'Hill');
  assert.deepEqual(current.settings.variables, {});
  assert.equal(current.settings.brand.name, 'Lake logo');
  assert.deepEqual(current.themes[0].appearance.variables, values);
  assert.equal((await update('Hill', { '--unknown': 'foo' })).status, 400);
  assert.equal((await update('missing', {})).status, 400);
  await update('default', {});
  assert.equal((await live.get()).presetVariables.default, undefined);
  assert.equal((await live.get()).activeTheme, 'Hill');
});
