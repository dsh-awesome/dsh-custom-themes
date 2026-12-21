import * as React from 'react';
import { Switch } from '@deepseek-ai/dsh-client-ui-primitives/client';

import type { Code } from '../../shared';

interface Props {
  id: string;
  title: string;
  hint: string;
  enable: string;
  code: Code;
  placeholder: string;
  invalid?: boolean;
  error?: string;
  onToggle(enabled: boolean): void;
  onText(text: string): void;
  onSave(): void;
}

export function CodeSection({
  id,
  title,
  hint,
  enable,
  code,
  placeholder,
  invalid,
  error,
  onToggle,
  onText,
  onSave,
}: Props) {
  function handleKey(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing) return;
    if ((event.metaKey || event.ctrlKey) && event.key === 's') {
      event.preventDefault();
      onSave();
    } else if (event.key === 'Tab' && !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey) {
      // Indentation instead of leaving the editor; Shift+Tab and Esc then Tab still move focus.
      event.preventDefault();
      const field = event.currentTarget;
      field.setRangeText('  ', field.selectionStart, field.selectionEnd, 'end');
      onText(field.value);
    }
  }

  return (
    <section className="dsh-custom-themes-card" aria-labelledby={id}>
      <header className="dsh-custom-themes-head">
        <div>
          <h3 id={id}>{title}</h3>
          <p id={id + '-hint'}>{hint}</p>
        </div>
        <Switch label={enable} describedBy={id + '-hint'} checked={code.enabled} onChange={onToggle} />
      </header>
      <textarea
        className="dsh-custom-themes-code"
        aria-label={title}
        aria-invalid={invalid || undefined}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        placeholder={placeholder}
        value={code.text}
        onChange={(event) => onText(event.target.value)}
        onKeyDown={handleKey}
      />
      {error && (
        <p className="dsh-custom-themes-invalid" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
