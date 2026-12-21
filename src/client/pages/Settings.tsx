import * as React from 'react';
import { Button, IconWarningOutlineRegular, Modal, StateDot } from '@deepseek-ai/dsh-client-ui-primitives/client';

import { limits, name, safeModeParameter } from '../../shared';
import { Presets } from '../components/Presets';
import { BackgroundAndLogo } from '../components/BackgroundAndLogo';
import { CodeSection } from '../components/CodeSection';
import { useThemeSettings } from '../hooks/use-theme-settings';
import type { Runtime } from '../lib/runtime';
import { text } from '../locale';

const cssSample = ':dsh(ui-primitives/Button.primary) {\n  border-radius: 999px;\n}';
const jsSample = 'const timer = setInterval(() => {}, 1000);\ndsh.onDispose(() => clearInterval(timer));';

export function Settings({ runtime, onCreate }: { runtime: Runtime; onCreate(): void }) {
  const theme = useThemeSettings(runtime);
  const [confirming, setConfirming] = React.useState(false);
  const { settings } = theme;
  const editable = settings && !theme.issue;
  const alert = theme.error
    ? text.errors[theme.error]
    : theme.issue
      ? text.issues[theme.issue](theme.file ?? '')
      : undefined;
  const cssTooLong = Boolean(settings && settings.css.text.length > limits.text);
  const jsTooLong = Boolean(settings && settings.js.text.length > limits.text);

  return (
    <section className="dsh-custom-themes">
      <header className="dsh-custom-themes-title">
        <h2>{text.title}</h2>
        {editable && (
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
      {alert && (
        <div className="dsh-custom-themes-alert">
          <IconWarningOutlineRegular size={16} />
          <p role="alert">{alert}</p>
          {theme.retry && (
            <Button variant="outline" size="sm" onClick={theme.retry}>
              {text.common.retry}
            </Button>
          )}
        </div>
      )}

      {theme.loading && (
        <div className="dsh-custom-themes-loading" role="status" aria-label={text.common.loading}>
          <StateDot state="ongoing" />
        </div>
      )}

      {editable && (
        <>
          <Presets theme={theme} settings={settings} onCreate={onCreate} />

          <BackgroundAndLogo
            backdrop={settings.backdrop}
            brand={settings.brand}
            hero={settings.hero}
            onBackdrop={(change) =>
              theme.update((current) => ({ ...current, backdrop: { ...current.backdrop, ...change } }))
            }
            onBrand={(change) => theme.update((current) => ({ ...current, brand: { ...current.brand, ...change } }))}
            onHero={(change) => theme.update((current) => ({ ...current, hero: { ...current.hero, ...change } }))}
          />

          <CodeSection
            id="dsh-custom-themes-css"
            title={text.css.title}
            hint={text.css.hint}
            enable={text.css.enable}
            code={settings.css}
            placeholder={cssSample}
            invalid={cssTooLong}
            error={cssTooLong ? text.css.tooLong : undefined}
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
            invalid={jsTooLong}
            error={jsTooLong ? text.js.tooLong : theme.scriptError && text.js.error(theme.scriptError)}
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
