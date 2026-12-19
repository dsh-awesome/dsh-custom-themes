import type { ComponentType } from 'react';

export const cordisRoot = Symbol.for('cordis.root');

export interface ClientContext {
  readonly [cordisRoot]: Pick<ClientContext, 'slots'>;
  uiWorkspace: {
    startSession(workspaceId: undefined, options: { prompt: string; whenDraftExists: 'append' }): void;
  };
  locale: {
    getSnapshot(): { active: string };
    subscribe(notify: () => void): () => void;
  };
  slots: {
    inject(slot: string, register: () => () => void): () => void;
    register<P>(
      options: {
        name: string;
        id?: string;
        order?: number;
        priority?: number;
        registrant?: string;
        label?: () => string;
      },
      view: ComponentType<P>,
    ): () => void;
  };
  effect(register: () => () => void): void;
}
