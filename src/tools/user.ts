import { z } from 'zod';
import { formatUser } from '../utils/format.js';
import { defineTool } from './define.js';

export const userTools = {
  yuque_get_user: defineTool({
    description: 'Get current authenticated user information',
    inputSchema: z.object({}),
    handler: async (client, _args) => {
      const user = await client.getUser();
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(formatUser(user), null, 2),
          },
        ],
      };
    },
  }),
};
