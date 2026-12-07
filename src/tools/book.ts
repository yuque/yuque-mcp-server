import { z } from 'zod';
import { formatRepo } from '../utils/format.js';
import { defineTool } from './define.js';

export const bookTools = {
  yuque_list_books: defineTool({
    description: 'List books (知识库) for a user (defaults to the current user)',
    inputSchema: z.object({
      login: z
        .string()
        .optional()
        .describe('User login name. Omit to list books for the current authenticated user.'),
      offset: z
        .number()
        .int()
        .min(0)
        .optional()
        .describe('Pagination offset (number of books to skip)'),
      limit: z.number().int().min(1).max(100).optional().describe('Number of books per page'),
    }),
    handler: async (client, args) => {
      const login = args.login ?? (await client.getUser()).login;
      const repos = await client.listUserRepos(login, {
        offset: args.offset,
        limit: args.limit,
      });
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(repos.map(formatRepo), null, 2),
          },
        ],
      };
    },
  }),

  yuque_get_book: defineTool({
    description: 'Get a specific book (知识库) by ID or namespace',
    inputSchema: z.object({
      repo_id: z
        .union([z.string(), z.number()])
        .describe('Book ID or namespace (e.g., "user/book_slug")'),
    }),
    handler: async (client, args) => {
      const repo = await client.getRepo(args.repo_id);
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(formatRepo(repo), null, 2),
          },
        ],
      };
    },
  }),

  yuque_create_book: defineTool({
    description: 'Create a new book (知识库) for the current user',
    inputSchema: z.object({
      login: z.string().describe('User login name'),
      name: z.string().describe('Book name'),
      slug: z.string().describe('Book slug (URL-friendly identifier)'),
      description: z.string().optional().describe('Book description'),
      public: z.number().optional().describe('Public visibility: 0 (private) or 1 (public)'),
      repo_type: z.string().optional().describe('Book type: Book, Design, etc.'),
    }),
    handler: async (client, args) => {
      const data = {
        name: args.name,
        slug: args.slug,
        description: args.description,
        public: args.public,
        type: args.repo_type,
      };
      const repo = await client.createUserRepo(args.login, data);
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(formatRepo(repo), null, 2),
          },
        ],
      };
    },
  }),

  yuque_update_book: defineTool({
    description: 'Update a book (知识库)',
    inputSchema: z.object({
      repo_id: z
        .union([z.string(), z.number()])
        .describe('Book ID or namespace (e.g., "user/book_slug")'),
      name: z.string().optional().describe('New book name'),
      slug: z.string().optional().describe('New book slug'),
      description: z.string().optional().describe('New book description'),
      public: z.number().optional().describe('Public visibility: 0 (private) or 1 (public)'),
    }),
    handler: async (client, args) => {
      const data = {
        name: args.name,
        slug: args.slug,
        description: args.description,
        public: args.public,
      };
      const repo = await client.updateRepo(args.repo_id, data);
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(formatRepo(repo), null, 2),
          },
        ],
      };
    },
  }),
};
