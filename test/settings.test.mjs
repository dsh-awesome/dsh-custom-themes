import assert from 'node:assert/strict';
import { chmod, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { apply, bootCss, catalog, cleanVariables, compile, hostDefault, name, presets } from '../dist/index.js';

const url = 'http://localhost/dsh/api/dsh-custom-themes/settings';
const imageUrl = 'http://localhost/dsh/api/dsh-custom-themes/image';
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('rest')]);
const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('jpegdata')]);

async function setup(t, existing, host = {}) {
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
    ...(host.get ? { get: host.get } : {}),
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
  async function prepare(args, prior = 'allow', agent) {
    const exec = {
      name: tool.name,
      arguments: args,
      signal: new AbortController().signal,
      ...(agent ? { agent } : {}),
    };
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
  const { index, get } = await setup(t);
  const state = await get();
  assert.deepEqual(state.settings, settings());
  assert.equal(state.css, '');
  assert.deepEqual(index(), []);
});

test('saving needs the plugin header', async (t) => {
  const { post } = await setup(t);
  const response = await post({ settings: settings({ variables: { '--dsw-radius-md': '8px' } }) }, {});
  assert.equal(response.status, 403);
});

test('saved settings reach the file and the first frame', async (t) => {
  const { dir, index, post } = await setup(t);
  const next = settings({
    variables: { '--dsw-alias-bg-base': { light: '#fff' }, '--dsw-radius-md': '8px' },
    css: { enabled: true, text: ':dsh(ui-primitives/Button.primary) { color: red }' },
    js: { enabled: true, text: 'void 0' },
  });
  const response = await post({ settings: next });
  assert.equal(response.status, 200);
  const state = await response.json();
  assert.match(state.css, /:dsh\(ui-primitives\/Button\.primary\)/);

  const [row] = index();
  assert.equal(row.kind, 'style');
  assert.ok(row.text.startsWith('/* dsh-custom-themes */'));
  assert.match(row.text, /--dsw-alias-bg-base: #fff;\n  background-color: var\(--dsw-alias-bg-base\)/);
  assert.match(row.text, /body:not\(#dsh-custom-themes\) \{\n  --dsw-radius-md: 8px;\n\}/);
  assert.doesNotMatch(row.text, /:dsh\(/);
  assert.match(row.text, /:not\(\*\) \{ color: red \}/);
  assert.doesNotMatch(row.text, /void 0/);

  const file = JSON.parse(await readFile(join(dir, name + '.json'), 'utf8'));
  assert.deepEqual(file.settings, next);
  const restarted = await setup(t, dir);
  assert.deepEqual((await restarted.get()).settings, next);
  assert.equal(restarted.index()[0].text, row.text);
});

test('unknown variables, unknown scheme keys and wrong shapes are refused', async (t) => {
  const { post } = await setup(t);
  for (const variables of [
    { '--anything': '1px' },
    { '--dsw-alias-bg-base': { light: '#fff', other: '#000' } },
    { '--dsw-alias-bg-base': '#fff' },
    { '--dsw-radius-md': { light: '8px' } },
    [],
  ]) {
    const response = await post({ settings: settings({ variables }) });
    assert.equal(response.status, 400, JSON.stringify(variables));
    assert.deepEqual(await response.json(), { error: 'invalid' });
  }
});

test('a value that would leave its declaration or has unbalanced brackets is refused', async (t) => {
  const { post } = await setup(t);
  for (const value of [
    'red; } body { display: none',
    'red /* x */',
    '</style><script>',
    'calc(8px',
    'calc(8px))',
    '[1px',
    'calc([8px)',
    "'unclosed",
    '8px\\',
  ]) {
    const variables = { '--dsw-alias-bg-base': { light: value } };
    const response = await post({ settings: settings({ variables }) });
    assert.equal(response.status, 400, value);
    assert.deepEqual(await response.json(), { error: 'invalid' });
  }
  for (const value of ['calc(8px + 2px)', 'color-mix(in srgb, var(--a) 50%, transparent)', "'Font (Pro)', serif"]) {
    const variables = { '--dsw-font-family': value };
    const response = await post({ settings: settings({ variables }) });
    assert.equal(response.status, 200, value);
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

test('image uploads sniff type from bytes alone and reject non-images', async (t) => {
  const { upload, image } = await setup(t);
  const jpegRes = await upload(jpg, 'image/png');
  assert.equal(jpegRes.status, 200);
  const { id: jpegId } = await jpegRes.json();
  assert.match(jpegId, /^[a-f0-9]{32}\.jpg$/);
  assert.equal((await image(jpegId)).headers.get('Content-Type'), 'image/jpeg');

  const pngRes = await upload(png, 'text/html');
  assert.equal(pngRes.status, 200);
  const { id: pngId } = await pngRes.json();
  assert.match(pngId, /^[a-f0-9]{32}\.png$/);

  const svgRes = await upload(Buffer.from('<svg></svg>'), 'image/jpeg');
  assert.equal(svgRes.status, 200);
  const { id: svgId } = await svgRes.json();
  assert.match(svgId, /^[a-f0-9]{32}\.svg$/);
  assert.equal((await image(svgId)).headers.get('Content-Type'), 'image/svg+xml');

  for (const [body, type] of [
    [Buffer.from('<html></html>'), 'image/png'],
    [Buffer.from('<html><body><svg></svg></body></html>'), 'image/svg+xml'],
    [Buffer.alloc(0), 'image/png'],
  ]) {
    const response = await upload(body, type);
    assert.equal(response.status, 415, type);
    assert.deepEqual(await response.json(), { error: 'type' });
  }
});

test('unreferenced uploads stay during saves and are pruned on startup', async (t) => {
  const { dir, post, upload, image } = await setup(t);
  const { id } = await (await upload(png)).json();
  const { id: draftOnly } = await (await upload(Buffer.concat([png, Buffer.from('2')]))).json();
  const backdrop = { image: id, fit: 'cover', blur: 0, opacity: 80 };
  await post({ settings: settings({ backdrop }) });
  assert.equal((await image(draftOnly)).status, 200);
  assert.deepEqual((await readdir(join(dir, name))).sort(), [draftOnly, id].sort());
  await setup(t, dir);
  assert.deepEqual(await readdir(join(dir, name)), [id]);
  await post({ settings: settings() });
  assert.deepEqual(await readdir(join(dir, name)), [id]);
  await setup(t, dir);
  assert.deepEqual(await readdir(join(dir, name)), []);
});

test('a background image brings its layer and see-through columns', () => {
  assert.doesNotMatch(compile(settings()), /::before/);
  const css = compile(settings({ backdrop: { image: 'a'.repeat(32) + '.png', fit: 'tile', blur: 8, opacity: 60 } }));
  assert.match(css, /body:not\(#dsh-custom-themes\)::before \{/);
  assert.match(css, /background: url\("api\/dsh-custom-themes\/image\?id=a{32}\.png"\)/);
  assert.match(css, /:dsh\(ui-layout\/AppFrame\.frame\)[^{]*\{\n  background: transparent;/);
  assert.match(css, /color-mix\(in srgb, var\(--dsw-alias-bg-base\) 60%, transparent\)/);
  assert.match(
    css,
    /ConversationRoot\.root\), :dsh\(ui-layout\/AppFrame\.mainPanel\)\[data-global-panel\] \{\n  background: color-mix/,
  );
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
  const { post } = await setup(t);
  for (const image of ['javascript:alert(1)', 'https://x.test/a.png") ; x', 'https://x.test/a b.png', 'file:///etc']) {
    const backdrop = { image, fit: 'cover', blur: 0, opacity: 80 };
    assert.equal((await post({ settings: settings({ backdrop }) })).status, 400, image);
  }
});

test('a home headline replaces the DSH one and cannot leave its CSS string', () => {
  assert.doesNotMatch(compile(settings()), /HeroShell|PixelWhale/);
  const css = compile(settings({ hero: { image: '', headline: 'Hi "there" </style>', hideCode: true } }));
  assert.match(css, /:dsh\(ui-conversation\/skeleton\/HeroShell\.titleGroup\) > \* \{\n  display: none;/);
  assert.match(css, /content: "Hi \\22 there\\22  \\3c \/style>";/);
  assert.match(css, /:dsh\(ui-brand-official\/home-whale\/PixelWhale\.canvas\) \{\n  display: none;/);
});

test('theme library is shared between settings and the tool, survives restart and keeps code separate', async (t) => {
  const app = await setup(t);
  const appearance = settings({
    js: { enabled: true, text: 'example()' },
    variables: { '--dsw-alias-bg-base': { dark: '#123' } },
  });
  const change = { action: 'create', name: 'Paper', appearance };
  assert.equal((await app.post({ change })).status, 200);
  const after = await app.get();
  assert.equal(after.themes[0].appearance.js, undefined);
  assert.deepEqual(after.settings, settings());
  assert.equal((await app.post({ change })).status, 400);
  const edit = await app.prepare({
    action: 'edit',
    name: 'Paper',
    variables: { '--dsw-alias-bg-base': { light: '#abc' } },
    brand: { name: 'Studio' },
  });
  assert.equal(edit.decision.kind, 'allow');
  assert.equal((await edit.run()).ok, true);
  const restarted = await setup(t, app.dir);
  const read = await restarted.prepare({ action: 'get', name: 'Paper' });
  assert.equal(read.decision.kind, 'allow');
  const theme = await read.run();
  assert.deepEqual(theme.variables['--dsw-alias-bg-base'], { dark: '#123', light: '#abc' });
  assert.equal(theme.brand.name, 'Studio');
  const del = await restarted.prepare({ action: 'delete', name: 'Paper' });
  assert.equal(del.decision.kind, 'ask');
  assert.equal((await restarted.post({ change: { action: 'delete', name: 'Paper' } })).status, 200);
  assert.deepEqual((await restarted.get()).themes, []);
});

test('invalid edits, typos, protected presets, code and local files throw tool errors', async (t) => {
  const { prepare } = await setup(t);
  const args = { action: 'create', name: 'Mist', base: 'parchment' };
  const denied = await prepare(args, 'deny');
  assert.equal(denied.decision.kind, 'deny');
  assert.equal((await (await prepare(args)).run()).ok, true);
  for (const value of [
    args,
    { ...args, name: '默认' },
    { action: 'delete', name: 'parchment' },
    { action: 'edit', name: 'Mist', js: { enabled: true } },
    { action: 'edit', name: 'Mist', brand: { image: 'file:///private' } },
    { action: 'edit', name: 'Mist', variables: { '--dsw-radius-mdd': '8px' } },
    { action: 'edit', name: 'Mist', variables: { '--dsw-radius-md': 'calc(8px' } },
    { action: 'upload', target: 'logo', name: 'Mist', image: 'data:image/png;base64,YWJj' },
  ]) {
    const call = await prepare(value);
    assert.equal(call.decision.kind, 'allow', JSON.stringify(value));
    await assert.rejects(() => call.run(), Error, JSON.stringify(value));
  }
  assert.equal((await prepare({ action: 'delete', name: 'Mist', extra: true })).decision.kind, 'ask');
});

test('delete confirmation asks in normal modes and allows in danger-full-access', async (t) => {
  const session = { id: 's1' };
  let mode = 'workspace-write';
  const viaPresets = await setup(t, undefined, {
    get: (key) => (key === 'permissionPresets' ? { current: (s) => (s === session ? mode : undefined) } : undefined),
  });
  await (await viaPresets.prepare({ action: 'create', name: 'Temp' })).run();
  assert.equal(
    (await viaPresets.prepare({ action: 'delete', name: 'Temp' }, 'allow', { session })).decision.kind,
    'ask',
  );
  mode = 'auto';
  assert.equal(
    (await viaPresets.prepare({ action: 'delete', name: 'Temp' }, 'allow', { session })).decision.kind,
    'ask',
  );
  mode = 'danger-full-access';
  const allowed = await viaPresets.prepare({ action: 'delete', name: 'Temp' }, 'allow', { session });
  assert.equal(allowed.decision.kind, 'allow');
  assert.equal((await allowed.run()).ok, true);

  let sandboxMode = 'read-only';
  const viaSandbox = await setup(t, undefined, {
    get: (key) =>
      key === 'sandboxPolicy'
        ? { resolve: ({ session: s }) => ({ mode: s === session ? sandboxMode : '' }) }
        : undefined,
  });
  await (await viaSandbox.prepare({ action: 'create', name: 'Temp2' })).run();
  assert.equal(
    (await viaSandbox.prepare({ action: 'delete', name: 'Temp2' }, 'allow', { session })).decision.kind,
    'ask',
  );
  sandboxMode = 'danger-full-access';
  assert.equal(
    (await viaSandbox.prepare({ action: 'delete', name: 'Temp2' }, 'allow', { session })).decision.kind,
    'allow',
  );
});

test('uploads stay while any saved or active theme references them and prune on restart', async (t) => {
  const { dir, prepare, post, image } = await setup(t);
  const run = async (args) => (await prepare(args)).run();
  assert.equal((await run({ action: 'create', name: 'Blue' })).ok, true);
  for (const target of ['background', 'logo', 'hero']) {
    assert.equal(
      (
        await run({
          action: 'upload',
          name: 'Blue',
          target,
          image: 'data:image/png;charset=utf-8;base64,\n ' + png.toString('base64') + ' \n',
        })
      ).ok,
      true,
    );
  }
  const theme = await run({ action: 'get', name: 'Blue' });
  const id = theme.brand.image;
  assert.equal(theme.backdrop.image, id);
  assert.equal(theme.hero.image, id);
  assert.deepEqual(await run({ action: 'get', name: 'current' }), theme);
  assert.equal((await post({ settings: settings() })).status, 200);
  const restarted1 = await setup(t, dir);
  assert.equal((await restarted1.image(id)).status, 200);
  await restarted1.post({ settings: settings(theme) });
  await (await restarted1.prepare({ action: 'delete', name: 'Blue' })).run();
  const restarted2 = await setup(t, dir);
  assert.equal((await restarted2.image(id)).status, 200);
  await restarted2.post({ settings: settings() });
  assert.equal((await restarted2.image(id)).status, 200);
  const restarted3 = await setup(t, dir);
  assert.equal((await restarted3.image(id)).status, 404);
});

test('owner MCP supports initialization, tool discovery and calls without Content-Type restriction', async (t) => {
  const { mcp, get } = await setup(t);
  const send = (payload, headers = {}) =>
    mcp.fetch(
      new Request('http://localhost' + mcp.path, {
        method: 'POST',
        headers: { 'Content-Type': 'Application/JSON; charset=utf-8', 'X-DSH-Custom-Themes': '1', ...headers },
        body: JSON.stringify({ jsonrpc: '2.0', ...payload }),
      }),
    );
  const call = async (method, params) => (await (await send({ id: 1, method, params })).json()).result;
  assert.equal((await send({ id: 1, method: 'ping' }, { 'X-DSH-Custom-Themes': '0' })).status, 403);
  assert.equal((await send({ id: 1, method: 'ping' }, { 'Content-Type': 'text/plain' })).status, 200);
  assert.equal((await send({ id: null, method: 'ping' })).status, 200);
  assert.equal((await send({ id: 1, method: 'ping' }, { 'MCP-Protocol-Version': '2099-01-01' })).status, 200);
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

test('creating a theme applies it immediately, notifies watchers on connect and save, and keeps code separate', async (t) => {
  const app = await setup(t);
  const css = { enabled: true, text: 'body { color: red }' };
  const js = { enabled: true, text: 'void 0' };
  await app.post({ settings: settings({ css, js }) });
  const abort = new AbortController();
  const response = await app.route.fetch(new Request(url + '?watch=1', { signal: abort.signal }));
  const reader = response.body.getReader();
  const event = async () => Buffer.from((await reader.read()).value).toString();
  assert.equal(await event(), 'data: changed\n\n');
  const create = await app.prepare({ action: 'create', name: 'Gold', base: 'parchment', hero: { headline: 'Sun' } });
  assert.equal(create.decision.kind, 'allow');
  assert.equal((await create.run()).applied, true);
  const saved = await app.get();
  assert.equal(await event(), 'data: changed\n\n');
  abort.abort();
  assert.equal((await reader.read()).done, true);
  assert.equal(saved.activeTheme, 'Gold');
  assert.deepEqual(saved.settings, { ...saved.themes[0].appearance, css, js });
  assert.equal(saved.settings.hero.headline, 'Sun');
  saved.settings.backdrop.blur = 7;
  await app.post({ settings: saved.settings, activeTheme: 'Gold' });
  const restarted = await setup(t, app.dir);
  const edit = await restarted.prepare({ action: 'edit', name: 'gold', brand: { name: 'Studio' } });
  assert.equal(edit.decision.kind, 'allow');
  assert.equal((await edit.run()).applied, true);
  assert.equal((await restarted.get()).settings.backdrop.blur, 7);
  assert.equal((await restarted.get()).settings.brand.name, 'Studio');
  await (await restarted.prepare({ action: 'create', name: 'Sea' })).run();
  await (await restarted.prepare({ action: 'edit', name: 'Gold', brand: { name: 'Moon' } })).run();
  assert.equal((await restarted.get()).settings.brand.name, '');
  await (await restarted.prepare({ action: 'delete', name: 'Sea' })).run();
  assert.equal((await restarted.get()).activeTheme, undefined);
});

test('editing a card changes only its variables and applies only to the active theme', async (t) => {
  const app = await setup(t);
  const edit = async (name, variables) => app.post({ change: { action: 'variables', name, variables } });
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
  const update = async (name, variables) => live.post({ change: { action: 'variables', name, variables } });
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

test('SVG signature is checked past the first 4096 bytes', async (t) => {
  const { upload } = await setup(t);
  const svg = Buffer.from('<!--' + 'a'.repeat(5000) + '--><svg></svg>');
  assert.equal((await upload(svg, 'image/svg+xml')).status, 200);
});

test('corrupted settings file refuses all writes, preserves uploads and recovers on reload after fix', async (t) => {
  const app = await setup(t);
  const { id } = await (await app.upload(png)).json();
  const saved = settings({ backdrop: { image: id, fit: 'cover', blur: 0, opacity: 80 } });
  await app.post({ change: { action: 'create', name: 'Keep', appearance: saved } });
  const file = join(app.dir, name + '.json');
  const goodRaw = await readFile(file, 'utf8');
  const brokenRaw = JSON.stringify({
    settings: settings({ variables: { '--dsw-radius-md': '8px; x' } }),
    themes: [{ name: 'Keep', appearance: saved }],
    presetVariables: {},
  });
  await writeFile(file, brokenRaw);

  const broken = await setup(t, app.dir);
  const state = await broken.get();
  assert.equal(state.issue, 'invalid');
  assert.equal(state.file, file);
  assert.equal((await broken.image(id)).status, 200);
  const saveRes = await broken.post({ settings: settings() });
  assert.equal(saveRes.status, 409);
  assert.deepEqual(await saveRes.json(), { error: 'invalid', file });
  assert.equal((await broken.post({ change: { action: 'create', name: 'New', appearance: settings() } })).status, 409);
  await assert.rejects(
    () => broken.prepare({ action: 'list' }).then((c) => c.run()),
    (err) => err.message.includes(file),
  );
  assert.equal(await readFile(file, 'utf8'), brokenRaw);

  await writeFile(file, goodRaw);
  const recovered = await broken.get();
  assert.equal(recovered.issue, undefined);
  assert.equal(recovered.themes.length, 1);
  assert.equal(recovered.themes[0].name, 'Keep');
});

test('unknown variables, unknown presets or missing fields mark the settings file invalid', async (t) => {
  for (const data of [
    { settings: settings({ variables: { '--removed-var': '1px' } }), themes: [], presetVariables: {} },
    { settings: settings(), themes: [], presetVariables: { removedPreset: { '--dsw-radius-md': '4px' } } },
    { settings: settings() },
    { settings: settings(), themes: [], presetVariables: {}, activeTheme: 'missing' },
  ]) {
    const dir = await mkdtemp(join(tmpdir(), 'custom-themes-'));
    t.after(() => rm(dir, { recursive: true, force: true }));
    await writeFile(join(dir, name + '.json'), JSON.stringify(data));
    const { get } = await setup(t, dir);
    assert.equal((await get()).issue, 'invalid', JSON.stringify(data));
  }
});

test('unreadable settings file refuses writes and recovers once permissions are fixed', async (t) => {
  if (process.getuid?.() === 0) return;
  const app = await setup(t);
  await app.post({ change: { action: 'create', name: 'Perm', appearance: settings() } });
  const file = join(app.dir, name + '.json');
  await chmod(file, 0o000);
  t.after(() => chmod(file, 0o644).catch(() => {}));

  const unreadable = await setup(t, app.dir);
  const state = await unreadable.get();
  assert.equal(state.issue, 'read');
  assert.equal(state.file, file);
  const saveRes = await unreadable.post({ settings: settings() });
  assert.equal(saveRes.status, 500);
  assert.deepEqual(await saveRes.json(), { error: 'read', file });

  await chmod(file, 0o644);
  const recovered = await unreadable.get();
  assert.equal(recovered.issue, undefined);
  assert.deepEqual(
    recovered.themes.map((item) => item.name),
    ['Perm'],
  );
});
