import * as React from 'react';
import { Button, IconWarningOutlineRegular, Modal, StateDot } from '@deepseek-ai/dsh-client-ui-primitives/client';

import { hostDefault, entries, type Scheme } from '../../catalog';
import { presets, type Preset } from '../../presets';
import { cleanVariables, name, safeModeParameter, type Variables as Values } from '../../shared';
import { BackgroundAndLogo } from '../components/BackgroundAndLogo';
import { CodeSection } from '../components/CodeSection';
import { Variables } from '../components/Variables';
import { useThemeSettings } from '../hooks/use-theme-settings';
import type { Runtime } from '../lib/runtime';
import { text } from '../locale';

// Code samples, the same in every language.
const cssSample = ':dsh(ui-primitives/Button.primary) {\n  border-radius: 999px;\n}';
const jsSample = 'const timer = setInterval(() => {}, 1000);\ndsh.onDispose(() => clearInterval(timer));';

// Page, sidebar and accent: enough to tell the presets apart.
const swatchNames = ['--dsw-alias-bg-base', '--dsw-specific-sidebar-fill', '--dsw-alias-button-info-fill'];

function Swatches({ variables, scheme }: { variables: Values; scheme: Scheme }) {
  const mac = document.documentElement.dataset.platform === 'darwin';
  return (
    <span className="dsh-custom-themes-swatches" aria-hidden="true">
      {swatchNames.map((variable) => {
        const value = variables[variable];
        const colour = (typeof value === 'object' && value[scheme]) || hostDefault(entries.get(variable)!, scheme, mac);
        return <span key={variable} style={{ background: typeof colour === 'string' ? colour : undefined }} />;
      })}
    </span>
  );
}

const same = (a: Values, b: Values) => JSON.stringify(cleanVariables(a)) === JSON.stringify(cleanVariables(b));

function PresetOption({ preset, checked, onSelect }: { preset: Preset; checked: boolean; onSelect(): void }) {
  return (
    <button type="button" role="radio" aria-checked={checked} className="dsh-custom-themes-preset" onClick={onSelect}>
      <span className="dsh-custom-themes-preset-colours">
        <Swatches variables={preset.variables} scheme="light" />
        <Swatches variables={preset.variables} scheme="dark" />
      </span>
      <span>{preset.title[text.language]}</span>
    </button>
  );
}

export function Settings({ runtime, heading = true }: { runtime: Runtime; heading?: boolean }) {
  const theme = useThemeSettings(runtime);
  const [confirming, setConfirming] = React.useState(false);
  const { settings } = theme;
  const problem = theme.error ?? theme.issue;

  return (
    <section className="dsh-custom-themes">
      <header className="dsh-custom-themes-title">
        {heading && <h2>{text.title}</h2>}
        {settings && (
          <div className="dsh-custom-themes-actions">
            {theme.saved && <span role="status">{text.common.saved}</span>}
            {theme.dirty && (
              <Button variant="outline" size="sm" disabled={theme.saving} onClick={theme.discard}>
                {text.common.discard}
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              disabled={!theme.dirty || theme.invalid || theme.saving}
              onClick={() => void theme.save()}
            >
              {theme.saving ? text.common.saving : text.common.save}
            </Button>
          </div>
        )}
      </header>

      {theme.safeMode && <p className="dsh-custom-themes-notice">{text.safeMode.active}</p>}
      {problem && (
        <div className="dsh-custom-themes-alert">
          <IconWarningOutlineRegular size={16} />
          <p role="alert">{text.errors[problem]}</p>
          {theme.retry && (
            <Button variant="outline" size="sm" onClick={theme.retry}>
              {theme.error === 'conflict' ? text.common.reload : text.common.retry}
            </Button>
          )}
        </div>
      )}

      {theme.loading && (
        <div className="dsh-custom-themes-loading" role="status" aria-label={text.common.loading}>
          <StateDot state="ongoing" />
        </div>
      )}

      {settings && (
        <>
          <section className="dsh-custom-themes-card" aria-labelledby="dsh-custom-themes-preset">
            <header className="dsh-custom-themes-head">
              <div>
                <h3 id="dsh-custom-themes-preset">{text.preset.title}</h3>
                <p>{text.preset.hint}</p>
              </div>
            </header>
            <div className="dsh-custom-themes-presets" role="radiogroup" aria-labelledby="dsh-custom-themes-preset">
              {presets.map((preset) => (
                <PresetOption
                  key={preset.id}
                  preset={preset}
                  checked={same(settings.variables, preset.variables)}
                  onSelect={() => theme.update((current) => ({ ...current, variables: { ...preset.variables } }))}
                />
              ))}
            </div>
          </section>

          <BackgroundAndLogo
            backdrop={settings.backdrop}
            brand={settings.brand}
            hero={settings.hero}
            onBackdrop={(backdrop) => theme.update((current) => ({ ...current, backdrop }))}
            onBrand={(brand) => theme.update((current) => ({ ...current, brand }))}
            onHero={(hero) => theme.update((current) => ({ ...current, hero }))}
          />

          <Variables
            variables={settings.variables}
            onChange={(variables) => theme.update((current) => ({ ...current, variables }))}
          />

          <CodeSection
            id="dsh-custom-themes-css"
            title={text.css.title}
            hint={text.css.hint}
            enable={text.css.enable}
            code={settings.css}
            placeholder={cssSample}
            onToggle={(enabled) => theme.update((current) => ({ ...current, css: { ...current.css, enabled } }))}
            onText={(value) => theme.update((current) => ({ ...current, css: { ...current.css, text: value } }))}
            onSave={() => void theme.save()}
          />

          <CodeSection
            id="dsh-custom-themes-js"
            title={text.js.title}
            hint={text.js.hint}
            enable={text.js.enable}
            code={settings.js}
            placeholder={jsSample}
            error={theme.scriptError && text.js.error(theme.scriptError)}
            onToggle={(enabled) =>
              enabled
                ? setConfirming(true)
                : theme.update((current) => ({ ...current, js: { ...current.js, enabled } }))
            }
            onText={(value) => theme.update((current) => ({ ...current, js: { ...current.js, text: value } }))}
            onSave={() => void theme.save()}
          />

          <p className="dsh-custom-themes-footnote">{text.safeMode.hint(safeModeParameter, name + '.json')}</p>
        </>
      )}

      <Modal
        open={confirming}
        title={text.js.confirmTitle}
        description={text.js.confirmBody}
        closeLabel={text.common.close}
        onClose={() => setConfirming(false)}
        backdropBlur={false}
        footer={
          <>
            <Button variant="outline" data-modal-autofocus="" onClick={() => setConfirming(false)}>
              {text.common.cancel}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setConfirming(false);
                theme.update((current) => ({ ...current, js: { ...current.js, enabled: true } }));
              }}
            >
              {text.js.confirm}
            </Button>
          </>
        }
      />
    </section>
  );
}
