import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { imageTypes, isImageId, limits, requestHeader, type ImageError, type SettingsState } from '../shared';

function isSvg(bytes: Buffer) {
  let i = 0;
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) i = 3;
  while (i < bytes.length && (bytes[i] === 0x20 || bytes[i] === 0x09 || bytes[i] === 0x0a || bytes[i] === 0x0d)) i++;
  if (bytes[i] !== 0x3c) return false;
  const text = bytes.subarray(i).toString('utf8');
  let pos = 0;
  while (pos < text.length) {
    while (pos < text.length && /\s/.test(text[pos])) pos++;
    if (text.startsWith('<!--', pos)) {
      const end = text.indexOf('-->', pos + 4);
      if (end < 0) return false;
      pos = end + 3;
    } else if (text.startsWith('<?', pos)) {
      const end = text.indexOf('?>', pos + 2);
      if (end < 0) return false;
      pos = end + 2;
    } else if (/^<!DOCTYPE\s+svg\b/i.test(text.slice(pos, pos + 20))) {
      const end = text.indexOf('>', pos);
      if (end < 0) return false;
      pos = end + 1;
    } else {
      return /^<svg[\s>]/i.test(text.slice(pos, pos + 5));
    }
  }
  return false;
}

const signatures: Record<string, (bytes: Buffer) => boolean> = {
  png: (bytes) => bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  jpg: (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  gif: (bytes) => /^GIF8[79]a/.test(bytes.subarray(0, 6).toString('latin1')),
  webp: (bytes) =>
    bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP',
  svg: isSvg,
};

const failure = (error: ImageError, status: number) =>
  Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });

type Contents = Pick<SettingsState, 'settings' | 'themes'>;

function references({ settings, themes }: Contents) {
  return new Set(
    [settings, ...themes.map((theme) => theme.appearance)].flatMap(({ backdrop, brand, hero }) =>
      [backdrop.image, brand.image, hero.image].filter(isImageId),
    ),
  );
}

export function createImages(dir: string) {
  async function serve(request: Request) {
    const id = new URL(request.url).searchParams.get('id') ?? '';
    if (!isImageId(id)) return new Response(null, { status: 404 });
    let bytes: Buffer;
    try {
      bytes = await readFile(join(dir, id));
    } catch {
      return new Response(null, { status: 404 });
    }
    return new Response(request.method === 'HEAD' ? null : new Uint8Array(bytes), {
      headers: {
        'Content-Type': imageTypes[id.slice(id.indexOf('.') + 1)],
        'Content-Length': String(bytes.length),
        // The id is the content hash, so a stored image never changes.
        'Cache-Control': 'private, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
        // An SVG opened on its own must not run scripts on DSH's origin.
        'Content-Security-Policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'",
      },
    });
  }

  function prepare(bytes: Buffer) {
    if (bytes.length > limits.image) return 'size';
    const extension = bytes.length ? Object.keys(signatures).find((key) => signatures[key](bytes)) : undefined;
    if (!extension) return 'type';
    const id = createHash('sha256').update(bytes).digest('hex').slice(0, 32) + '.' + extension;
    const file = join(dir, id);
    async function store() {
      const temp = file + '.' + randomUUID() + '.tmp';
      try {
        await mkdir(dir, { recursive: true });
        await writeFile(temp, bytes);
        await rename(temp, file);
      } catch (error) {
        await unlink(temp).catch(() => {});
        throw error;
      }
    }
    return { id, store };
  }

  async function upload(request: Request) {
    if (request.headers.get(requestHeader) !== '1') return new Response(null, { status: 403 });
    const image = prepare(Buffer.from(await request.arrayBuffer()));
    if (typeof image === 'string') return failure(image, image === 'size' ? 413 : 415);
    try {
      await image.store();
    } catch {
      return failure('write', 500);
    }
    return Response.json({ id: image.id }, { headers: { 'Cache-Control': 'no-store' } });
  }

  return {
    prepare,
    handle: (request: Request) => (request.method === 'POST' ? upload(request) : serve(request)),
    async prune(current: Contents) {
      const keep = references(current);
      const files = await readdir(dir).catch(() => [] as string[]);
      await Promise.all(
        files
          .filter((file) => isImageId(file) && !keep.has(file))
          .map((file) => unlink(join(dir, file)).catch(() => {})),
      );
    },
  };
}
