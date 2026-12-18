import { join } from 'node:path';

import { imagePath, name, settingsPath } from '../shared';
import { createImages } from './images';
import { createSettings } from './settings';

export { name };
export const inject = ['profileContext'];

// The tests load the built bundle, so what they check is exported from here.
export { bootCss, compile } from './settings';
export { catalog, hostDefault } from '../catalog';
export { presets } from '../presets';
export { cleanVariables } from '../shared';

type IndexInjection = { kind: 'style'; text: string };

interface ServerContext {
  connection: {
    fetch: {
      register(route: {
        path: string;
        methods: string[];
        requestBody: 'buffered';
        fetch(request: Request): Promise<Response>;
      }): unknown;
    };
  };
}

interface HostContext {
  profileContext: { dir: string };
  on(event: 'webserver/index-inject', listener: (table: IndexInjection[]) => void): unknown;
  inject(services: string[], register: (scope: ServerContext) => void): void;
}

export async function apply(ctx: HostContext) {
  const images = createImages(join(ctx.profileContext.dir, name));
  const settings = await createSettings(join(ctx.profileContext.dir, name + '.json'), images.prune);

  // The theme is in the page before any script runs, so the first frame is already themed.
  ctx.on('webserver/index-inject', (table) => {
    const text = settings.boot();
    if (text) table.push({ kind: 'style', text });
  });

  ctx.inject(['connection'], ({ connection }) => {
    connection.fetch.register({
      path: settingsPath,
      methods: ['GET', 'POST'],
      requestBody: 'buffered',
      fetch: (request) => settings.handle(request),
    });
    connection.fetch.register({
      path: imagePath,
      methods: ['GET', 'HEAD', 'POST'],
      requestBody: 'buffered',
      fetch: (request) => images.handle(request),
    });
  });
}
