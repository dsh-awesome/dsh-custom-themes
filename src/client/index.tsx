import * as React from 'react';
import { IconPersonalizationOutlineMedium } from '@deepseek-ai/dsh-client-ui-primitives/client';

import { name, type ThemeSettings } from '../shared';
import { Brand } from './components/Brand';
import { cordisRoot, type ClientContext } from './context';
import { createRuntime } from './lib/runtime';
import { bindLocale, localized, text } from './locale';
import { Settings } from './pages/Settings';

// Single slots go to the lowest priority. DSH's own brand sits at 0; a shared-session viewer's
// brand at -10 still wins over this one, since it shows whose session is being viewed.
const brandPriority = -5;

export const inject = ['slots', 'locale', 'uiWorkspace'];

export function apply(ctx: ClientContext) {
  bindLocale(ctx.locale);
  const runtime = createRuntime();
  ctx.effect(() => runtime.start());

  // DSH links module-owned sections from Components. Register at the root, but let this plugin dispose the section.
  ctx.slots.inject('settings.section', () =>
    ctx[cordisRoot].slots.register(
      { name: 'settings.section', id: name, registrant: name, order: 27, label: () => text.title },
      localized(({ close }: { close(): void }) => (
        <Settings
          runtime={runtime}
          onCreate={() => {
            close();
            ctx.uiWorkspace.startSession(undefined, { prompt: text.preset.prompt, whenDraftExists: 'append' });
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
}
