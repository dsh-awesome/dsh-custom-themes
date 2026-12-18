import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { imageTypes, isImageId, limits, requestHeader, type ImageError, type SettingsState } from '../shared';

// What each type starts with, so a renamed file cannot pass as an image.
const signatures: Record<string, (bytes: Buffer) => boolean> = {
  png: (bytes) => bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  jpg: (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  gif: (bytes) => /^GIF8[79]a/.test(bytes.subarray(0, 6).toString('latin1')),
  webp: (bytes) =>
    bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP',
  svg: (bytes) => /<svg[\s>]/.test(bytes.subarray(0, 4096).toString('utf8')),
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

  function prepare(bytes: Buffer, type: string) {
    const extension = Object.keys(imageTypes).find((key) => imageTypes[key] === type);
    if (bytes.length > limits.image) return 'size';
    if (!extension || !bytes.length || !signatures[extension](bytes)) return 'type';
    const id = createHash('sha256').update(bytes).digest('hex').slice(0, 32) + '.' + extension;
    const file = join(dir, id);
    async function store() {
      const temp = file + '.' + randomUUID() + '.tmp';
      try {
        await mkdir(dir, { recursive: true, mode: 0o700 });
        await writeFile(temp, bytes, { mode: 0o600 });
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
    if (Number(request.headers.get('Content-Length')) > limits.image) return failure('size', 413);
    const type = (request.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase();
    const image = prepare(Buffer.from(await request.arrayBuffer()), type);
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
    // Library edits only release their own images. A settings draft may have new uploads.
    async prune(current: Contents, previous?: Contents, draftImages?: string[]) {
      const keep = references(current);
      if (Array.isArray(draftImages)) for (const id of draftImages.slice(0, 3)) keep.add(id);
      const files = previous ? [...references(previous)] : await readdir(dir).catch(() => [] as string[]);
      await Promise.all(
        files
          .filter((file) => isImageId(file) && !keep.has(file))
          .map((file) => unlink(join(dir, file)).catch(() => {})),
      );
    },
  };
}
