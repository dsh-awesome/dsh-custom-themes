import * as React from 'react';
import { IconPersonalizationOutlineMedium } from '@deepseek-ai/dsh-client-ui-primitives/client';

import { name, type ThemeSettings } from '../shared';
import { Brand } from './components/Brand';
import type { ClientContext } from './context';
import { createRuntime } from './lib/runtime';
import { bindLocale, localized, text } from './locale';
import { Settings } from './pages/Settings';

const packageName = '@dsh-awesome/' + name;

// Single slots go to the lowest priority. DSH's own brand sits at 0; a shared-session viewer's
// brand at -10 still wins over this one, since it shows whose session is being viewed.
const brandPriority = -5;

export const inject = ['slots', 'locale', 'uiWorkspace'];

export function apply(ctx: ClientContext) {
  bindLocale(ctx.locale);
  const runtime = createRuntime();
  ctx.effect(() => runtime.start());

  const start = () =>
    ctx.uiWorkspace.startSession(undefined, { prompt: text.preset.prompt, whenDraftExists: 'append' });

  // The plugins page draws its own title, so it gets the settings without the section heading.
  const PluginConfig = localized(({ view }: { view: 'page' | 'summary' }) =>
    view === 'page' ? <Settings runtime={runtime} heading={false} onCreate={start} /> : null,
  );

  ctx.slots.inject('settings.section', () =>
    ctx.slots.register(
      { name: 'settings.section', id: name, order: 27, label: () => text.title },
      localized(({ close }: { close(): void }) => (
        <Settings
          runtime={runtime}
          onCreate={() => {
            close();
            start();
          }}
        />
      )),
    ),
  );
  ctx.slots.inject('settings.section.icon', () =>
    ctx.slots.register({ name: 'settings.section.icon', id: name, order: 27 }, ({ size }: { size: number }) => (
      <IconPersonalizationOutlineMedium size={size} />
    )),
  );
  // The brand seats are taken only while the settings replace them, so DSH's own brand stays otherwise.
  const brandSeat = (slot: string, part: 'mark' | 'name' | 'hero', wanted: (settings: ThemeSettings) => boolean) =>
    ctx.effect(() =>
      runtime.toggle(wanted, () =>
        ctx.slots.inject(slot, () =>
          ctx.slots.register({ name: slot, priority: brandPriority }, ({ size }: { size?: number }) => (
            <Brand runtime={runtime} part={part} size={size} />
          )),
        ),
      ),
    );
  brandSeat('sidebar.brand.mark', 'mark', (settings) => Boolean(settings.brand.image));
  // A logo replaces DSH's whole brand, so DSH's name goes with its mark; the name seat then shows
  // only a name of the user's own.
  brandSeat('sidebar.brand.name', 'name', ({ brand }) => Boolean(brand.image || brand.name) || brand.hideName);
  brandSeat('conversation.hero.brand.mark', 'hero', (settings) => Boolean(settings.hero.image));

  ctx.slots.inject('plugins.bundle.config', () =>
    ctx.slots.register({ name: 'plugins.bundle.config', key: packageName }, PluginConfig),
  );
  ctx.slots.inject('plugins.row.config', () =>
    ctx.slots.register({ name: 'plugins.row.config', key: packageName + '#' + name }, PluginConfig),
  );
}
