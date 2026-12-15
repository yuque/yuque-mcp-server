import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { createRequire } from 'node:module';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { YuqueClient } from './services/yuque-client.js';
import type { YuqueMdEngine } from './config.js';
import { userTools } from './tools/user.js';
import { bookTools } from './tools/book.js';
import { docTools } from './tools/doc.js';
import { tocTools } from './tools/toc.js';
import { searchTools } from './tools/search.js';
import { noteTools } from './tools/note.js';
import { resourceTools } from './tools/resource.js';
import type { RegisteredTool } from './tools/define.js';

const require = createRequire(import.meta.url);
const packageJson = require('../package.json');

export const MCP_SERVER_VERSION = packageJson.version;

export function createServer(
  token: string,
  baseURL?: string,
  options?: { mdEngine?: YuqueMdEngine }
) {
  const client = new YuqueClient(token, baseURL, options);
  const server = new Server(
    {
      name: 'yuque-mcp',
      version: MCP_SERVER_VERSION,
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  const allTools: Record<string, RegisteredTool> = {
    ...userTools,
    ...bookTools,
    ...docTools,
    ...tocTools,
    ...searchTools,
    ...noteTools,
    ...resourceTools,
  };

  // Register list_tools handler
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: Object.entries(allTools).map(([name, tool]) => ({
        name,
        description: tool.description,
        inputSchema: zodToJsonSchema(tool.inputSchema),
      })),
    };
  });

  // Register call_tool handler
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const toolName = request.params.name;
    const tool = Object.hasOwn(allTools, toolName) ? allTools[toolName] : undefined;

    if (!tool) {
      throw new Error(`Unknown tool: ${toolName}`);
    }

    try {
      return await tool.run(client, request.params.arguments);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        content: [{ type: 'text' as const, text: `Tool execution failed: ${message}` }],
        isError: true,
      };
    }
  });

  return server;
}

export async function runStdioServer(
  token: string,
  baseURL?: string,
  options?: { mdEngine?: YuqueMdEngine }
) {
  const server = createServer(token, baseURL, options);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('Yuque MCP Server running on stdio');
}
