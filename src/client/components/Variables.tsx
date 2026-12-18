import * as React from 'react';
import { Button, IconRefreshOutlineRegular, Input, Modal, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client';

import { catalog, groups, hostDefault, type Entry, type Localized, type Scheme } from '../../catalog';
import { cleanVariables, isVariableValue, type Value, type Variables as Values } from '../../shared';
import type { useThemeSettings } from '../hooks/use-theme-settings';
import { text } from '../locale';

const local = (value: string | Localized) => (typeof value === 'string' ? value : value[text.language]);

const isSet = (value: Value | undefined) =>
  typeof value === 'object' ? Boolean(value.light?.trim() || value.dark?.trim()) : Boolean(value?.trim());

function Field({
  label,
  value,
  fallback,
  colour,
  onChange,
}: {
  label: string;
  value: string;
  fallback: string | Localized;
  colour?: boolean;
  onChange(value: string): void;
}) {
  const shown = local(fallback);
  // The swatch shows what applies: the value, or DSH's own colour while the field is empty.
  const current = value.trim() || (typeof fallback === 'string' ? fallback : '');
  const swatch = colour && current && CSS.supports('color', current) ? current : undefined;
  return (
    <span className="dsh-custom-themes-value" data-wide={colour ? undefined : ''}>
      {colour && (
        <span
          className="dsh-custom-themes-swatch"
          style={swatch ? { background: swatch } : undefined}
          aria-hidden="true"
        />
      )}
      <Input
        className="dsh-custom-themes-field"
        aria-label={label}
        aria-invalid={!isVariableValue(value)}
        spellCheck={false}
        placeholder={shown}
        title={shown && text.variables.fallback(shown)}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </span>
  );
}

function Row({
  entry,
  value,
  mac,
  onChange,
}: {
  entry: Entry;
  value: Value | undefined;
  mac: boolean;
  onChange(value: Value | undefined): void;
}) {
  const title = entry.title[text.language];
  const pair = typeof value === 'object' ? value : {};
  const invalid = typeof value === 'object' ? [value.light, value.dark] : [value];
  const scheme = (mode: Scheme) => (
    <Field
      label={`${title}, ${text.common[mode]}`}
      value={pair[mode] ?? ''}
      fallback={hostDefault(entry, mode, mac)}
      colour
      onChange={(next) => onChange({ ...pair, [mode]: next })}
    />
  );
  return (
    <div className="dsh-custom-themes-variable" role="row">
      <span className="dsh-custom-themes-variable-name" role="rowheader">
        <span>{title}</span>
        <code>{entry.name}</code>
      </span>
      {entry.schemes ? (
        <>
          {scheme('light')}
          {scheme('dark')}
        </>
      ) : (
        <Field
          label={title}
          value={typeof value === 'string' ? value : ''}
          fallback={hostDefault(entry, 'light', mac)}
          onChange={onChange}
        />
      )}
      <Tooltip label={text.variables.reset}>
        <Button
          variant="ghost"
          size="sm"
          className="dsh-custom-themes-icon"
          aria-label={text.variables.resetNamed(title)}
          disabled={!isSet(value)}
          onClick={() => onChange(undefined)}
        >
          <IconRefreshOutlineRegular size={14} />
        </Button>
      </Tooltip>
      {invalid.some((item) => item !== undefined && !isVariableValue(item)) && (
        <p className="dsh-custom-themes-invalid" role="alert">
          {text.variables.invalidValue}
        </p>
      )}
    </div>
  );
}

interface Props {
  theme: ReturnType<typeof useThemeSettings>;
  name: string;
  label: string;
  initial: Values;
  original?: Values;
  onClose(): void;
}

export function Variables({ theme, name, label, initial, original, onClose }: Props) {
  const [variables, setVariables] = React.useState(initial);
  const [revision] = React.useState(theme.revision);
  const clean = cleanVariables(variables);
  const stale = revision !== theme.revision;
  const disabled = stale || !clean || theme.saving || JSON.stringify(clean) === JSON.stringify(cleanVariables(initial));
  const error = stale ? text.variables.stale : theme.error && text.errors[theme.error];
  async function save() {
    if (!disabled && clean && (await theme.changeTheme({ action: 'variables', name, variables: clean }))) onClose();
  }
  const mac = document.documentElement.dataset.platform === 'darwin';
  const edit = (name: string, value: Value | undefined) => {
    const next = { ...variables };
    if (value === undefined) delete next[name];
    else next[name] = value;
    setVariables(next);
  };

  return (
    <Modal
      open
      className="dsh-custom-themes-editor"
      title={text.variables.title(label)}
      description={text.variables.hint}
      closeLabel={text.common.close}
      onClose={() => {
        if (!theme.saving) onClose();
      }}
      backdropBlur={false}
      footer={
        <>
          {original && (
            <Button
              variant="ghost"
              className="dsh-custom-themes-restore"
              disabled={theme.saving || JSON.stringify(clean) === JSON.stringify(cleanVariables(original))}
              onClick={() => setVariables(original)}
            >
              {text.variables.restore}
            </Button>
          )}
          <Button variant="outline" disabled={theme.saving} onClick={onClose}>
            {text.common.cancel}
          </Button>
          <Button variant="primary" disabled={disabled} onClick={() => void save()}>
            {theme.saving ? text.common.saving : text.common.save}
          </Button>
        </>
      }
    >
      <div className="dsh-custom-themes-editor-list">
        {groups
          // The macOS sidebar tokens do nothing on other platforms.
          .filter((group) => mac || group.id !== 'mac')
          .map((group) => {
            const rows = catalog.filter((entry) => entry.group === group.id);
            const changed = rows.filter((entry) => isSet(variables[entry.name])).length;
            const id = 'dsh-custom-themes-group-' + group.id;
            return (
              <div key={group.id} className="dsh-custom-themes-group">
                <h4 id={id}>
                  {group.title[text.language]}
                  {changed > 0 && <span>{text.variables.changed(changed)}</span>}
                </h4>
                <div className="dsh-custom-themes-variables" role="table" aria-labelledby={id}>
                  {rows[0].schemes && (
                    <div className="dsh-custom-themes-variable" role="row">
                      <span role="columnheader">{text.variables.name}</span>
                      <span role="columnheader">{text.common.light}</span>
                      <span role="columnheader">{text.common.dark}</span>
                    </div>
                  )}
                  {rows.map((entry) => (
                    <Row
                      key={entry.name}
                      entry={entry}
                      value={variables[entry.name]}
                      mac={mac}
                      onChange={(value) => edit(entry.name, value)}
                    />
                  ))}
                </div>
              </div>
            );
          })}
      </div>
      {error && (
        <div className="dsh-custom-themes-dialog-error" role="alert">
          {error}
        </div>
      )}
    </Modal>
  );
}
