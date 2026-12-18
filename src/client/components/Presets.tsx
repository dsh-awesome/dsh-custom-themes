import * as React from 'react';
import {
  Button,
  IconEditOutlineRegular,
  IconNewChatOutlineRegular,
  IconPlusOutlineRegular,
  IconTrashOutlineRegular,
  Input,
  Modal,
  Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives/client';

import { hostDefault, entries, type Scheme } from '../../catalog';
import { presets, validName, findTheme } from '../../presets';
import { limits, parseAppearance, type ThemeSettings, type Variables as Values } from '../../shared';
import type { useThemeSettings } from '../hooks/use-theme-settings';
import { text } from '../locale';
import { Variables } from './Variables';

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

type Dialog = { kind: 'add' } | { kind: 'delete'; name: string } | { kind: 'leave' };
interface Props {
  theme: ReturnType<typeof useThemeSettings>;
  settings: ThemeSettings;
  onCreate(): void;
}

export function Presets({ theme, settings, onCreate }: Props) {
  const t = text.preset;
  const [dialog, setDialog] = React.useState<Dialog>();
  const [name, setName] = React.useState('');
  const [editing, setEditing] = React.useState<string>();
  const current = parseAppearance(settings);
  const options = [
    ...presets.map(({ id, title, variables }) => ({
      custom: false,
      key: id,
      label: title[text.language],
      values: { variables: theme.presetVariables[id] ?? variables },
      original: variables,
    })),
    ...theme.themes.map(({ name, appearance }) => ({
      custom: true,
      key: name,
      label: name,
      values: appearance,
      original: undefined,
    })),
  ];
  const editor = options.find((o) => o.key === editing);
  const adding = dialog?.kind === 'add';
  const deleting = dialog?.kind === 'delete';
  const title = name.trim();
  const problem = !title ? '' : !validName(title) ? t.invalid : findTheme(theme.themes, title) ? t.taken : '';
  const error = (adding && problem) || (theme.error && text.errors[theme.error]);
  const disabled = theme.saving || (adding && (!current || !title || !!problem));
  const close = () => {
    if (!theme.saving) setDialog(undefined);
  };

  async function confirm() {
    if (disabled || !dialog) return;
    if (dialog.kind === 'leave') return onCreate();
    if (dialog.kind === 'delete') {
      if (await theme.changeTheme({ action: 'delete', name: dialog.name })) setDialog(undefined);
    } else if (current && (await theme.changeTheme({ action: 'create', name: title, appearance: current }))) {
      setDialog(undefined);
    }
  }

  return (
    <section className="dsh-custom-themes-card" aria-labelledby="dsh-custom-themes-preset">
      <header className="dsh-custom-themes-head">
        <div>
          <h3 id="dsh-custom-themes-preset">{t.title}</h3>
          <p>{t.hint}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          icon={<IconNewChatOutlineRegular size={13} />}
          disabled={theme.saving}
          onClick={() => (theme.dirty ? setDialog({ kind: 'leave' }) : onCreate())}
        >
          {t.ai}
        </Button>
      </header>
      <div className="dsh-custom-themes-presets" role="group" aria-labelledby="dsh-custom-themes-preset">
        {options.map((option) => (
          <div className="dsh-custom-themes-option" key={option.key}>
            <button
              type="button"
              aria-pressed={theme.activeTheme === option.key}
              disabled={theme.saving}
              className="dsh-custom-themes-preset"
              onClick={() => {
                theme.update((value) => ({ ...value, ...option.values }), option.key);
              }}
            >
              <span className="dsh-custom-themes-preset-colours">
                <Swatches variables={option.values.variables} scheme="light" />
                <Swatches variables={option.values.variables} scheme="dark" />
              </span>
              <span className="dsh-custom-themes-preset-name" title={option.label}>
                {option.label}
              </span>
            </button>
            <Tooltip label={t.editLabel(option.label)}>
              <Button
                className="dsh-custom-themes-edit"
                variant="ghost"
                size="sm"
                aria-label={t.editLabel(option.label)}
                disabled={theme.saving || !!theme.issue}
                onClick={() => setEditing(option.key)}
                icon={<IconEditOutlineRegular size={16} />}
              />
            </Tooltip>
            {option.custom && (
              <Tooltip label={t.deleteLabel(option.label)}>
                <Button
                  className="dsh-custom-themes-delete"
                  variant="ghost"
                  size="sm"
                  aria-label={t.deleteLabel(option.label)}
                  disabled={theme.saving || !!theme.issue}
                  onClick={() => setDialog({ kind: 'delete', name: option.key })}
                  icon={<IconTrashOutlineRegular size={16} />}
                />
              </Tooltip>
            )}
          </div>
        ))}
        <button
          type="button"
          className="dsh-custom-themes-preset dsh-custom-themes-add"
          disabled={!current || theme.saving || !!theme.issue}
          onClick={() => {
            setName('');
            setDialog({ kind: 'add' });
          }}
        >
          <span>
            <IconPlusOutlineRegular size={18} />
          </span>
          <span>{t.add}</span>
        </button>
      </div>
      {editor && (
        <Variables
          theme={theme}
          name={editor.key}
          label={editor.label}
          initial={editor.values.variables}
          original={editor.original}
          onClose={() => setEditing(undefined)}
        />
      )}
      <Modal
        open={!!dialog}
        title={adding ? t.add : deleting ? t.deleteTitle(dialog.name) : t.leave}
        description={adding ? t.details : deleting ? t.deleteHint : t.leaveHint}
        tone={adding ? undefined : 'warning'}
        closeLabel={text.common.close}
        onClose={close}
        backdropBlur={false}
        footer={
          <>
            <Button
              variant="outline"
              data-modal-autofocus={adding ? undefined : ''}
              onClick={close}
              disabled={theme.saving}
            >
              {text.common.cancel}
            </Button>
            <Button variant="primary" disabled={disabled} onClick={() => void confirm()}>
              {adding ? t.add : deleting ? t.remove : t.continue}
            </Button>
          </>
        }
      >
        {adding && (
          <Input
            aria-label={t.name}
            placeholder={t.name}
            data-modal-autofocus=""
            maxLength={limits.name}
            value={name}
            aria-invalid={!!problem}
            onChange={(e) => setName(e.target.value)}
            disabled={theme.saving}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void confirm();
              }
            }}
          />
        )}
        {error && (
          <div className="dsh-custom-themes-dialog-error" role="alert">
            {error}
          </div>
        )}
      </Modal>
    </section>
  );
}
