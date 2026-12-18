import { mcp } from './mcp';
import type { Execution, HostContext } from './context';
import { failure, tool, type createThemes, type Plan } from './themes';

type Prepare = ReturnType<typeof createThemes>;

export function registerTool(ctx: HostContext, prepare: Prepare) {
  const approved = new WeakMap<Execution, Plan>();
  ctx.on(
    'tools/pre-execute',
    async (exec, next) => {
      const prior = await next();
      if (exec.name !== tool.name || prior.kind === 'deny' || prior.kind === 'cancel') return prior;
      exec.signal.throwIfAborted();
      try {
        const plan = prepare(exec.arguments);
        approved.set(exec, plan);
        return plan.prompt ? { kind: 'ask', reason: plan.prompt.en, displayReason: plan.prompt } : prior;
      } catch (error) {
        return { kind: 'deny', reason: failure(error) };
      }
    },
    { prepend: true },
  );

  ctx.tools.register({
    name: tool.name,
    description: tool.description,
    parameters: tool.inputSchema,
    host: 'independent',
    output: { schema: { type: 'string' }, render: (_args: unknown, text: string) => [{ type: 'text', text }] },
    async execute(input: unknown, exec: Execution) {
      const plan = approved.get(exec);
      approved.delete(exec);
      exec.signal.throwIfAborted();
      if (!plan || exec.arguments !== input || exec.name !== tool.name) return JSON.stringify({ error: 'permission' });
      try {
        return JSON.stringify(await plan.run());
      } catch (error) {
        return JSON.stringify({ error: failure(error) });
      }
    },
  });
}

export function serveMcp(request: Request, prepare: Prepare) {
  return mcp(request, tool, async (args) => {
    try {
      return await prepare(args).run();
    } catch (error) {
      return { error: failure(error) };
    }
  });
}
