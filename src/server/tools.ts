import { mcp } from './mcp';
import type { Execution, HostContext } from './context';
import { failure, tool, type createThemes } from './themes';

type Themes = ReturnType<typeof createThemes>;

function fullAccess(ctx: HostContext, exec: Execution) {
  const session = exec.agent?.session;
  if (!session) return false;
  const presets = ctx.get?.('permissionPresets');
  if (presets) return presets.current(session) === 'danger-full-access';
  return ctx.get?.('sandboxPolicy')?.resolve({ session })?.mode === 'danger-full-access';
}

export function registerTool(ctx: HostContext, themes: Themes) {
  ctx.on(
    'tools/pre-execute',
    async (exec, next) => {
      const prior = await next();
      if (exec.name !== tool.name || prior.kind === 'deny' || prior.kind === 'cancel') return prior;
      if (fullAccess(ctx, exec)) return prior;
      const prompt = await themes.deletePrompt(exec.arguments);
      return prompt ? { kind: 'ask', reason: prompt.en, displayReason: prompt } : prior;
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
      exec.signal.throwIfAborted();
      try {
        return JSON.stringify(await themes.run(input));
      } catch (error) {
        throw new Error(failure(error));
      }
    },
  });
}

export function serveMcp(request: Request, themes: Themes) {
  return mcp(request, tool, async (args) => {
    try {
      return await themes.run(args);
    } catch (error) {
      return { error: failure(error) };
    }
  });
}
