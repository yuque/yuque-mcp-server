import { z } from 'zod';
import { formatSearchResult } from '../utils/format.js';
import { defineTool } from './define.js';

export const searchTools = {
  yuque_search: defineTool({
    description: 'Search for documents or repos in Yuque',
    inputSchema: z.object({
      query: z.string().describe('Search query string'),
      type: z
        .enum(['doc', 'repo'])
        .describe('Search type: doc (documents), repo (knowledge bases)'),
      page: z.number().int().min(1).optional().describe('Page number (default: 1)'),
    }),
    handler: async (client, args) => {
      const result = await client.search(args.query, args.type, args.page);
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(formatSearchResult(result), null, 2),
          },
        ],
      };
    },
  }),
};
