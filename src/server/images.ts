import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { imageTypes, isImageId, limits, requestHeader, type ImageError, type ThemeSettings } from '../shared';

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

  async function upload(request: Request) {
    if (request.headers.get(requestHeader) !== '1') return new Response(null, { status: 403 });
    const type = (request.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase();
    const extension = Object.keys(imageTypes).find((key) => imageTypes[key] === type);
    if (Number(request.headers.get('Content-Length')) > limits.image) return failure('size', 413);
    const bytes = Buffer.from(await request.arrayBuffer());
    if (bytes.length > limits.image) return failure('size', 413);
    if (!extension || !bytes.length || !signatures[extension](bytes)) return failure('type', 415);
    const id = createHash('sha256').update(bytes).digest('hex').slice(0, 32) + '.' + extension;
    const file = join(dir, id);
    const temp = file + '.tmp';
    try {
      await mkdir(dir, { recursive: true, mode: 0o700 });
      await writeFile(temp, bytes, { mode: 0o600 });
      await rename(temp, file);
    } catch {
      await unlink(temp).catch(() => {});
      return failure('write', 500);
    }
    return Response.json({ id }, { headers: { 'Cache-Control': 'no-store' } });
  }

  return {
    handle: (request: Request) => (request.method === 'POST' ? upload(request) : serve(request)),
    /** Deletes the uploads the saved settings no longer use. */
    async prune(settings: ThemeSettings) {
      const keep = new Set([settings.backdrop.image, settings.brand.image, settings.hero.image]);
      const files = await readdir(dir).catch(() => [] as string[]);
      await Promise.all(files.filter((file) => !keep.has(file)).map((file) => unlink(join(dir, file)).catch(() => {})));
    },
  };
}
