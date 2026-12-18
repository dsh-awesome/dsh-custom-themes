import { useState, useSyncExternalStore } from 'react';

import { parseSettings, type ThemeChange, type ThemeSettings } from '../../shared';
import type { Runtime } from '../lib/runtime';

interface Draft {
  settings: ThemeSettings;
  activeTheme?: string;
  revision: string;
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
    setDraft(same ? undefined : { settings: next, activeTheme: choice, revision: draft?.revision ?? state.revision });
    setSaved(false);
  }

  async function save() {
    if (!draft || typeof parsed !== 'object' || saving) return;
    setSaving(true);
    const ok = await runtime.save({ settings: parsed, activeTheme }, draft.revision);
    setSaving(false);
    if (ok) {
      setDraft(undefined);
      setSaved(true);
    }
  }

  // A live update must not silently give an older draft permission to overwrite it.
  async function retry() {
    if (!(await runtime.load())) return;
    const revision = runtime.getSnapshot().state?.revision;
    if (revision) setDraft((current) => current && { ...current, revision });
  }

  return {
    settings,
    activeTheme,
    revision: state?.revision,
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
      const ok = await runtime.save({ change }, draft?.revision ?? state?.revision);
      const current = runtime.getSnapshot().state;
      if (ok && draft && current) {
        const next =
          change.action === 'variables' && change.name === activeTheme
            ? { ...draft.settings, variables: change.variables }
            : draft.settings;
        setDraft({ ...draft, settings: next, revision: current.revision });
      }
      setSaving(false);
      return ok;
    },
    issue: state?.issue,
    loading: !state && !error,
    safeMode: snapshot.safeMode,
    scriptError: snapshot.scriptError,
    error,
    retry: error === 'conflict' || error === 'network' || error === 'read' ? retry : undefined,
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
