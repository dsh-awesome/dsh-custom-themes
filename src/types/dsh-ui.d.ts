// The Desktop module loader supplies these components at runtime.
declare module '@deepseek-ai/dsh-client-ui-primitives/client' {
  import type { ComponentType, ComponentPropsWithRef, ReactElement, ReactNode } from 'react';

  export const Button: ComponentType<
    ComponentPropsWithRef<'button'> & {
      variant?: 'primary' | 'ghost' | 'outline' | 'toolbar';
      size?: 'sm' | 'md';
      icon?: ReactNode;
      'data-modal-autofocus'?: string;
    }
  >;
  export const Input: ComponentType<ComponentPropsWithRef<'input'>>;
  export const Switch: ComponentType<{
    label: string;
    checked: boolean;
    disabled?: boolean;
    describedBy?: string;
    onChange(checked: boolean): void;
  }>;
  export const Modal: ComponentType<{
    open: boolean;
    className?: string;
    title: string;
    closeLabel: string;
    onClose: () => void;
    description?: string;
    backdropBlur?: boolean;
    footer?: ReactNode;
    children?: ReactNode;
    tone?: 'warning';
  }>;
  export const StateDot: ComponentType<{ state: 'ongoing' }>;
  export const Tooltip: ComponentType<{ label: string; children: ReactElement }>;
  type Icon = ComponentType<{ size?: number }>;
  export const IconPersonalizationOutlineMedium: Icon;
  export const IconEditOutlineRegular: Icon;
  export const IconNewChatOutlineRegular: Icon;
  export const IconPlusOutlineRegular: Icon;
  export const IconRefreshOutlineRegular: Icon;
  export const IconUploadOutlineRegular: Icon;
  export const IconTrashOutlineRegular: Icon;
  export const IconWarningOutlineRegular: Icon;
}
