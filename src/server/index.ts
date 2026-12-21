import { join } from 'node:path';

import { imagePath, name, settingsPath } from '../shared';
import { createImages } from './images';
import type { HostContext } from './context';
import { serveMcp, registerTool } from './tools';
import { createThemes } from './themes';
import { createSettings } from './settings';

export { name };
export const inject = ['profileContext', 'tools'];

// The tests load the built bundle, so what they check is exported from here.
export { bootCss, compile } from './settings';
export { catalog, hostDefault } from '../catalog';
export { presets } from '../presets';
export { cleanVariables } from '../shared';

export async function apply(ctx: HostContext) {
  const images = createImages(join(ctx.profileContext.dir, name));
  const settings = await createSettings(join(ctx.profileContext.dir, name + '.json'), images);
  const themes = createThemes(settings, images);
  registerTool(ctx, themes);

  ctx.on('webserver/index-inject', (table) => {
    const text = settings.boot();
    if (text) table.push({ kind: 'style', text });
  });

  ctx.inject(['connection'], (scope) => {
    const { connection } = scope;
    scope.effect(() => settings.close);
    connection.fetch.register({
      path: '/api/dsh-custom-themes/mcp',
      methods: ['GET', 'POST'],
      requestBody: 'buffered',
      fetch: (request) => serveMcp(request, themes),
    });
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
