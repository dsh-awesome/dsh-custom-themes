// Writes src/host-defaults.ts: DSH's own value, in each colour scheme and on macOS, for every
// --dsw-* and --ds-* token that src/catalog.ts lists. Values come from the theme sheets inside the
// installed app and are resolved to plain values. Run it after the supported DSH version changes:
//
//   node scripts/host-defaults.mjs          (set DSH_ASAR to read another app archive)
import { openSync, readFileSync, readSync, writeFileSync } from 'node:fs';
import { format, resolveConfig } from 'prettier';

const asar = process.env.DSH_ASAR ?? '/Applications/DeepSeek Harness.app/Contents/Resources/app.asar';
const styles = 'dsh/node_modules/@deepseek-ai/dsh-client-ui-theme/src/styles/';
const sheets = ['base.css', 'design-platform.css', 'focus.css'];

const fd = openSync(asar, 'r');
const read = (offset, size) => {
  const buffer = Buffer.alloc(size);
  readSync(fd, buffer, 0, size, offset);
  return buffer;
};
const head = read(0, 16);
const header = JSON.parse(read(16, head.readUInt32LE(12)).toString('utf8'));
const base = 8 + head.readUInt32LE(4);
const file = (path) => {
  const entry = path.split('/').reduce((node, part) => node?.files?.[part], header);
  if (!entry || entry.files) throw new Error('not in the app archive: ' + path);
  return read(base + Number(entry.offset), entry.size).toString('utf8');
};

// Where each rule applies, by its selector. Higher ranks win, as their specificity does; :root
// sits on html, so body's own declarations replace it.
const ranks = {
  ':root': 0,
  body: 1,
  'body[data-ds-dark-theme]': 2,
  "html[data-platform='darwin'] body": 3,
  "html[data-platform='darwin'] body[data-ds-dark-theme]": 4,
};
const rules = [];
for (const sheet of sheets) {
  const css = file(styles + sheet).replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const rank = ranks[selector.trim().replace(/\s+/g, ' ')];
    if (rank === undefined) continue;
    const declarations = {};
    for (const [, name, value] of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g)) {
      declarations[name] = value.trim().replace(/\s+/g, ' ');
    }
    rules.push({ rank, declarations });
  }
}

const contexts = {
  light: [0, 1],
  dark: [0, 1, 2],
  macLight: [0, 1, 3],
  macDark: [0, 1, 2, 3, 4],
};
const declared = (ranksIn) => {
  const values = {};
  for (const rank of ranksIn)
    for (const rule of rules) if (rule.rank === rank) Object.assign(values, rule.declarations);
  return values;
};

// The index of the parenthesis that closes the one opened just before `from`.
function close(text, from) {
  let depth = 1;
  for (let at = from; at < text.length; at++) {
    if (text[at] === '(') depth++;
    if (text[at] === ')' && !--depth) return at;
  }
  throw new Error('unbalanced: ' + text);
}

function split(text) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let at = 0; at < text.length; at++) {
    if (text[at] === '(') depth++;
    if (text[at] === ')') depth--;
    if (text[at] === ',' && !depth) {
      parts.push(text.slice(start, at).trim());
      start = at + 1;
    }
  }
  return [...parts, text.slice(start).trim()];
}

function resolve(value, values, seen = []) {
  let out = '';
  let at = 0;
  for (let found = value.indexOf('var(', at); found >= 0; found = value.indexOf('var(', at)) {
    const end = close(value, found + 4);
    const inner = value.slice(found + 4, end);
    const comma = inner.indexOf(',');
    const name = (comma < 0 ? inner : inner.slice(0, comma)).trim();
    const fallback = comma < 0 ? undefined : inner.slice(comma + 1).trim();
    if (seen.includes(name)) throw new Error('cycle: ' + [...seen, name].join(' → '));
    const next = values[name] !== undefined ? resolve(values[name], values, [...seen, name]) : fallback;
    out += value.slice(at, found) + (next === undefined ? '' : resolve(next, values, seen));
    at = end + 1;
  }
  return out + value.slice(at);
}

// The body font lists repeat the built-in stack after an unset user list; keep each family once.
const tidy = (name, value) => (name.includes('font-family') ? [...new Set(split(value))].join(', ') : value);

const catalog = readFileSync('src/catalog.ts', 'utf8');
const names = [...new Set([...catalog.matchAll(/'(--dsw?-[\w-]+)'/g)].map((match) => match[1]))].sort();

const scopes = Object.fromEntries(Object.entries(contexts).map(([key, list]) => [key, declared(list)]));
const output = {};
for (const name of names) {
  // The macOS sidebar tokens exist only on macOS; elsewhere they stay empty.
  if (scopes.macLight[name] === undefined) throw new Error('the DSH theme does not declare ' + name);
  const value = (key) => (scopes[key][name] === undefined ? '' : tidy(name, resolve(scopes[key][name], scopes[key])));
  const entry = { light: value('light'), dark: value('dark') };
  if (value('macLight') !== entry.light) entry.macLight = value('macLight');
  if (value('macDark') !== entry.dark) entry.macDark = value('macDark');
  output[name] = entry;
}

const version = JSON.parse(file('package.json')).version;
const target = 'src/host-defaults.ts';
const source = `// Generated by scripts/host-defaults.mjs from DSH ${version}. Do not edit.
export const hostDefaults: Record<string, { light: string; dark: string; macLight?: string; macDark?: string }> = ${JSON.stringify(output)};
`;
writeFileSync(target, await format(source, { ...(await resolveConfig(target)), filepath: target }));
console.log(`${target}: ${names.length} tokens from DSH ${version}`);
