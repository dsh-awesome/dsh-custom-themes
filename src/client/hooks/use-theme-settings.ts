import { useState, useSyncExternalStore } from 'react';

import { parseSettings, type ThemeSettings } from '../../shared';
import type { Runtime } from '../lib/runtime';

/** What saving would store, or undefined while a value is malformed. */
function tidy(settings: ThemeSettings): ThemeSettings | undefined {
  const parsed = parseSettings(settings);
  return typeof parsed === 'object' ? parsed : undefined;
}

export function useThemeSettings(runtime: Runtime) {
  const snapshot = useSyncExternalStore(runtime.subscribe, runtime.getSnapshot);
  const [draft, setDraft] = useState<ThemeSettings>();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const stored = snapshot.state?.settings;
  const settings = draft ?? stored;
  const tidied = draft && tidy(draft);
  const invalid = Boolean(draft && !tidied);
  const dirty = Boolean(draft && stored && JSON.stringify(tidied ?? draft) !== JSON.stringify(stored));

  function update(change: (settings: ThemeSettings) => ThemeSettings) {
    if (!settings) return;
    setDraft(change(settings));
    setSaved(false);
  }

  async function save() {
    if (!tidied || !dirty || saving) return;
    setSaving(true);
    const ok = await runtime.save(tidied);
    setSaving(false);
    if (ok) {
      setDraft(undefined);
      setSaved(true);
    }
  }

  const error = snapshot.error;
  return {
    settings,
    issue: snapshot.state?.issue,
    loading: !snapshot.state && !error,
    safeMode: snapshot.safeMode,
    scriptError: snapshot.scriptError,
    error,
    // A conflict needs the current revision before saving again; the draft is kept.
    retry: error === 'conflict' || error === 'network' || error === 'read' ? () => void runtime.load() : undefined,
    dirty,
    invalid,
    saving,
    saved: saved && !dirty,
    update,
    save,
    discard() {
      setDraft(undefined);
      setSaved(false);
    },
  };
}
