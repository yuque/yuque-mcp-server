import type { z } from 'zod';
import type { YuqueClient } from '../services/yuque-client.js';

export type ToolResult = {
  content: { type: 'text'; text: string }[];
  isError?: boolean;
};

type ToolSpec<S extends z.ZodTypeAny> = {
  description: string;
  inputSchema: S;
  handler: (client: YuqueClient, args: z.output<S>) => Promise<ToolResult>;
};

/** Schema-agnostic view of a tool, used by the server registry. */
export type RegisteredTool = {
  description: string;
  inputSchema: z.ZodTypeAny;
  run: (client: YuqueClient, rawArgs: unknown) => Promise<ToolResult>;
};

/**
 * Ties the handler's args type to the inputSchema so the two cannot drift apart,
 * and exposes `run`, which validates raw MCP arguments before calling the handler.
 */
export function defineTool<S extends z.ZodTypeAny>(
  tool: ToolSpec<S>
): ToolSpec<S> & RegisteredTool {
  return {
    ...tool,
    run: (client, rawArgs) => tool.handler(client, tool.inputSchema.parse(rawArgs)),
  };
}
