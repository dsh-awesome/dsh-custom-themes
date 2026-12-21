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

  function update(change: (settings: ThemeSettings) => ThemeSettings, choice?: string) {
    setDraft((current) => {
      const savedState = runtime.getSnapshot().state;
      const base = current?.settings ?? savedState?.settings;
      if (!base || !savedState) return current;
      const next = change(base);
      const nextChoice = choice === undefined ? (current?.activeTheme ?? savedState.activeTheme) : choice;
      const same =
        nextChoice === savedState.activeTheme && JSON.stringify(next) === JSON.stringify(savedState.settings);
      return same ? undefined : { settings: next, activeTheme: nextChoice };
    });
    setSaved(false);
  }

  async function save() {
    if (!draft || typeof parsed !== 'object' || saving || state?.issue) return;
    const submitted = draft;
    setSaving(true);
    const ok = await runtime.save({ settings: parsed, activeTheme });
    setSaving(false);
    if (ok) {
      setDraft((current) => {
        if (!current || current === submitted) return undefined;
        const savedState = runtime.getSnapshot().state;
        if (
          savedState &&
          current.activeTheme === savedState.activeTheme &&
          JSON.stringify(current.settings) === JSON.stringify(savedState.settings)
        ) {
          return undefined;
        }
        return current;
      });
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
      if (saving || state?.issue) return false;
      setSaving(true);
      setSaved(false);
      const ok = await runtime.save({ change });
      if (ok && change.action === 'variables') {
        setDraft((current) => {
          if (!current || change.name !== current.activeTheme) return current;
          const next = { ...current.settings, variables: change.variables };
          const savedState = runtime.getSnapshot().state;
          const same =
            savedState &&
            current.activeTheme === savedState.activeTheme &&
            JSON.stringify(next) === JSON.stringify(savedState.settings);
          return same ? undefined : { ...current, settings: next };
        });
      }
      setSaving(false);
      return ok;
    },
    issue: state?.issue,
    file: state?.file,
    loading: !state && !error,
    safeMode: snapshot.safeMode,
    scriptError: snapshot.scriptError,
    error,
    retry: error === 'network' || error === 'read' || !!state?.issue ? retry : undefined,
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
