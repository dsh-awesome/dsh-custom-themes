import { useState, useSyncExternalStore } from 'react';

import { parseSettings, type ThemeChange, type ThemeSettings } from '../../shared';
import type { Runtime } from '../lib/runtime';

interface Draft {
  settings: ThemeSettings;
  activeTheme?: string;
}

export function useThemeSettings(runtime: Runtime) {
  const snapshot = useSyncExternalStore(runtime.subscribe, runtime.getSnapshot);
  const [draft, setDraft] = useState<Draft>();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const { state, error } = snapshot;
  const settings = draft?.settings ?? state?.settings;
  const activeTheme = draft?.activeTheme ?? state?.activeTheme;
  const parsed = draft && parseSettings(draft.settings);

  function update(change: (settings: ThemeSettings) => ThemeSettings, choice = activeTheme) {
    if (!settings || !state) return;
    const next = change(settings);
    const clean = parseSettings(next);
    const same = choice === state.activeTheme && JSON.stringify(clean) === JSON.stringify(state.settings);
    setDraft(same ? undefined : { settings: next, activeTheme: choice });
    setSaved(false);
  }

  async function save() {
    if (!draft || typeof parsed !== 'object' || saving) return;
    setSaving(true);
    const ok = await runtime.save({ settings: parsed, activeTheme });
    setSaving(false);
    if (ok) {
      setDraft(undefined);
      setSaved(true);
    }
  }

  async function retry() {
    await runtime.load();
  }

  return {
    settings,
    activeTheme,
    themes: state?.themes ?? [],
    presetVariables: state?.presetVariables ?? {},
    async changeTheme(change: ThemeChange) {
      if (saving) return false;
      setSaving(true);
      setSaved(false);
      if (change.action === 'delete' && draft) {
        const { backdrop, brand, hero } = draft.settings;
        change = { ...change, draftImages: [backdrop.image, brand.image, hero.image] };
      }
      const ok = await runtime.save({ change });
      if (ok && draft) {
        const next =
          change.action === 'variables' && change.name === activeTheme
            ? { ...draft.settings, variables: change.variables }
            : draft.settings;
        setDraft({ ...draft, settings: next });
      }
      setSaving(false);
      return ok;
    },
    issue: state?.issue,
    loading: !state && !error,
    safeMode: snapshot.safeMode,
    scriptError: snapshot.scriptError,
    error,
    retry: error === 'network' || error === 'read' ? retry : undefined,
    dirty: !!draft,
    invalid: typeof parsed === 'string',
    saving,
    saved: saved && !draft,
    update,
    save,
    discard() {
      setDraft(undefined);
      setSaved(false);
    },
  };
}
