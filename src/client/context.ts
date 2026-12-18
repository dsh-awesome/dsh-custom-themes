import type { ComponentType } from 'react';

export interface ClientContext {
  uiWorkspace: {
    startSession(workspaceId: undefined, options: { prompt: string; whenDraftExists: 'append' }): void;
  };
  locale: {
    getSnapshot(): { active: string };
    subscribe(notify: () => void): () => void;
  };
  slots: {
    inject(slot: string, register: () => unknown): () => void;
    register<P>(
      options: { name: string; id?: string; key?: string; order?: number; priority?: number; label?: () => string },
      view: ComponentType<P>,
    ): unknown;
  };
  effect(register: () => () => void): void;
}
