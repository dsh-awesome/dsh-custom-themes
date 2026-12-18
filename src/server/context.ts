export interface Execution {
  name: string;
  arguments: unknown;
  signal: AbortSignal;
}

type Decision = {
  kind: 'allow' | 'deny' | 'ask' | 'cancel';
  reason?: string;
  displayReason?: { en: string; zh: string };
};

type IndexInjection = { kind: 'style'; text: string };

interface ServerContext {
  effect(register: () => () => void): void;
  connection: {
    fetch: {
      register(route: {
        path: string;
        methods: string[];
        requestBody: 'buffered';
        fetch(request: Request): Promise<Response>;
      }): unknown;
    };
  };
}

export interface HostContext {
  profileContext: { dir: string };
  tools: { register(tool: object): () => void };
  on(
    event: 'tools/pre-execute',
    listener: (exec: Execution, next: () => Promise<Decision>) => Promise<Decision>,
    options: { prepend: boolean },
  ): void;
  on(event: 'webserver/index-inject', listener: (table: IndexInjection[]) => void): unknown;
  inject(services: string[], register: (scope: ServerContext) => void): void;
}
