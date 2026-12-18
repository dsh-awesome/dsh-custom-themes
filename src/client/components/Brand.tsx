import * as React from 'react';

import { imageSource } from '../../shared';
import type { Runtime } from '../lib/runtime';

/** Fills a brand seat from the saved settings: the sidebar logo or name, or the home screen icon. */
export function Brand({ runtime, part, size }: { runtime: Runtime; part: 'mark' | 'name' | 'hero'; size?: number }) {
  const { state } = React.useSyncExternalStore(runtime.subscribe, runtime.getSnapshot);
  const brand = state?.settings.brand;
  const hero = state?.settings.hero;
  if (!brand || !hero) return null;
  if (part === 'name')
    return brand.hideName || !brand.name ? null : (
      <span className="dsh-custom-themes-brand-name" data-badge={brand.nameStyle === 'badge' ? '' : undefined}>
        {brand.name}
      </span>
    );
  return (
    <img
      className="dsh-custom-themes-brand-mark"
      src={new URL(imageSource(part === 'hero' ? hero.image : brand.image), document.baseURI).href}
      alt=""
      style={{ height: size }}
      draggable={false}
    />
  );
}
