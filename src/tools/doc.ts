import { z } from 'zod';
import type { YuqueClient } from '../services/yuque-client.js';
import type { YuqueDoc, YuqueYmdDoc } from '../services/types.js';
import {
  formatDocSummary,
  formatDoc,
  formatYmdDoc,
  formatYmdDocCreateResult,
  formatYmdDocWriteResult,
  formatYmdSectionOutline,
  formatYmdSectionResult,
  formatDocVersion,
  formatDocVersionDetail,
} from '../utils/format.js';
import { YuqueError } from '../utils/error.js';
import {
  isNonMarkdownDoc,
  assertBodyWritable,
  assertCreateFormatSupported,
} from '../utils/doc-type.js';
import { defineTool } from './define.js';

async function appendDocToToc(
  client: YuqueClient,
  repoId: string | number,
  docId: number
): Promise<string | null> {
  try {
    const tocData = JSON.stringify({
      action: 'appendNode',
      action_mode: 'child',
      target_uuid: '',
      type: 'DOC',
      doc_id: docId,
    });
    await client.updateToc(repoId, tocData);
    return null; // success
  } catch {
    return 'Document created successfully but failed to auto-append to TOC. Please manually arrange it in the TOC via the Yuque web interface.';
  }
}

function isYmdEngineEnabled(client: YuqueClient): boolean {
  return (client.mdEngine ?? 'ymd') === 'ymd';
}

function shouldUseYmd(client: YuqueClient, format?: string): boolean {
  return isYmdEngineEnabled(client) && (!format || format === 'markdown');
}

function toYmdBookLocator(repoId: string | number): { book_id?: number; namespace?: string } {
  if (typeof repoId === 'number') return { book_id: repoId };
  if (/^\d+$/.test(repoId)) return { book_id: Number(repoId) };
  return { namespace: repoId };
}

function getRawApiErrorMessage(error: YuqueError): string {
  if (error.apiMessage !== undefined) return error.apiMessage;
  const original = error.originalError as
    | { response?: { data?: { message?: string } } }
    | undefined;
  return original?.response?.data?.message ?? error.message;
}

function isUnsupportedVersionYmdFormatError(error: unknown): boolean {
  if (!(error instanceof YuqueError)) return false;
  if (error.statusCode === 400) return true;
  if (error.statusCode === 422) {
    const rawMessage = getRawApiErrorMessage(error);
    if (/YMD_/i.test(rawMessage)) return false;
    return /validation|format|enum|invalid param/i.test(rawMessage);
  }
  return false;
}

/** The YMD API only accepts numeric doc IDs, so slugs need one extra lookup. */
async function resolveDoc(
  client: YuqueClient,
  repoId: string | number,
  docId: string | number
): Promise<{ id: number; doc?: YuqueDoc }> {
  if (typeof docId === 'number') return { id: docId };
  const doc = await client.getDoc(repoId, docId);
  return { id: doc.id, doc };
}

function toTextResult(payload: unknown) {
  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

export const docTools = {
  yuque_list_docs: defineTool({
    description: 'List documents in a repo/book with optional pagination',
    inputSchema: z.object({
      repo_id: z
        .union([z.string(), z.number()])
        .describe('Repo ID or namespace (e.g., "mygroup/mybook")'),
      offset: z
        .number()
        .int()
        .min(0)
        .optional()
        .describe('Pagination offset (number of docs to skip)'),
      limit: z
        .number()
        .int()
        .min(1)
        .max(100)
        .optional()
        .describe('Number of docs per page (default and max: 100)'),
    }),
    handler: async (client, args) => {
      const docs = await client.listDocs(args.repo_id, {
        offset: args.offset,
        limit: args.limit,
      });
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(docs.map(formatDocSummary), null, 2),
          },
        ],
      };
    },
  }),

  yuque_get_doc: defineTool({
    description:
      'Get a specific document with full content. By default (format omitted or markdown) the body is read through the YMD markdown API; use format lake/html or include_lake to read through the legacy document API instead. 表格 (Sheet) documents are returned as a Markdown table and 数据表 (Table) documents expose body_table, both read through the legacy document API.',
    inputSchema: z.object({
      repo_id: z
        .union([z.string(), z.number()])
        .describe('Repo ID or namespace (e.g., "mygroup/mybook")'),
      doc_id: z
        .union([z.string(), z.number()])
        .describe('Document ID or slug. A numeric ID saves one lookup call on the markdown path.'),
      format: z
        .enum(['markdown', 'lake', 'html'])
        .optional()
        .describe(
          'Content format to read. Omit or use markdown for the YMD markdown API; use lake/html for the legacy document API.'
        ),
      include_lake: z
        .boolean()
        .optional()
        .default(false)
        .describe(
          'Include raw Lake format body (preserves Mermaid source code, diagrams, etc.). Forces the legacy document API path.'
        ),
    }),
    handler: async (client, args) => {
      if (shouldUseYmd(client, args.format) && !args.include_lake) {
        const { id: docId, doc: resolvedDoc } = await resolveDoc(client, args.repo_id, args.doc_id);

        // Sheet / Table / Board / Thread documents have no markdown body: /yfm/docs
        // either fails or returns an empty document for them.
        let ymdDoc: YuqueYmdDoc | undefined;
        let ymdError: unknown;
        try {
          ymdDoc = await client.getYmdDoc(docId);
        } catch (error) {
          ymdError = error;
        }

        if (ymdDoc?.yfm?.trim()) {
          return toTextResult(formatYmdDoc(ymdDoc));
        }

        // Either the YMD read failed or it returned nothing: fall back to the legacy
        // document API so the sheet / table body stays visible.
        let doc = resolvedDoc;
        if (!doc) {
          try {
            doc = await client.getDoc(args.repo_id, docId);
          } catch (fallbackError) {
            throw ymdError ?? fallbackError;
          }
        }

        if (!isNonMarkdownDoc(doc)) {
          if (ymdDoc) return toTextResult(formatYmdDoc(ymdDoc));
          throw ymdError;
        }

        return toTextResult(formatDoc(doc, { includeLake: args.include_lake }));
      }

      const doc = await client.getDoc(args.repo_id, args.doc_id);
      return toTextResult(formatDoc(doc, { includeLake: args.include_lake }));
    },
  }),

  yuque_create_doc: defineTool({
    description:
      'Create a new document in a repo/book. By default (format omitted or markdown, when MD engine is ymd) the document is created through the YMD API; lake/html formats or legacy MD engine go through the legacy document API. Sheet (lakesheet) and Table (laketable) documents cannot be created through the Open API.',
    inputSchema: z.object({
      repo_id: z
        .union([z.string(), z.number()])
        .describe('Repo ID or namespace (e.g., "mygroup/mybook")'),
      title: z.string().describe('Document title'),
      slug: z.string().optional().describe('Document slug (URL-friendly identifier)'),
      body: z.string().optional().describe('Document content (markdown or lake format)'),
      format: z.string().optional().describe('Content format: markdown, lake, html'),
      public: z.number().optional().describe('Public visibility: 0 (private) or 1 (public)'),
    }),
    handler: async (client, args) => {
      assertCreateFormatSupported(args.format);

      const legacyData = {
        title: args.title,
        slug: args.slug,
        body: args.body,
        format: args.format,
        public: args.public,
      };

      let docId: number;
      let formattedPayload: unknown;

      if (shouldUseYmd(client, args.format)) {
        try {
          const ymdDoc = await client.createYmdDoc({
            ...toYmdBookLocator(args.repo_id),
            title: args.title,
            slug: args.slug,
            public: args.public,
            yfm: args.body ?? '',
          });
          docId = ymdDoc.doc_id;
          formattedPayload = formatYmdDocCreateResult(ymdDoc);
        } catch (error) {
          if (error instanceof YuqueError && error.statusCode === 404) {
            const doc = await client.createDoc(args.repo_id, legacyData);
            docId = doc.id;
            formattedPayload = formatDoc(doc);
          } else {
            throw error;
          }
        }
      } else {
        const doc = await client.createDoc(args.repo_id, legacyData);
        docId = doc.id;
        formattedPayload = formatDoc(doc);
      }

      // Auto-append to TOC
      const tocWarning = await appendDocToToc(client, args.repo_id, docId);

      const result: { type: 'text'; text: string }[] = [
        { type: 'text' as const, text: JSON.stringify(formattedPayload, null, 2) },
      ];
      if (tocWarning) {
        result.push({ type: 'text' as const, text: tocWarning });
      }
      return { content: result };
    },
  }),

  yuque_update_doc: defineTool({
    description:
      'Update an existing document. Exactly one Yuque write API is used per call: a markdown body (format omitted or markdown) goes through the YMD markdown API and cannot be combined with title/slug/public changes — update metadata in a separate call. Metadata-only updates and lake/html bodies go through the legacy document API. Sheet/Table/Board/Thread documents only accept metadata updates (title, slug, public); their body cannot be written through the Open API.',
    inputSchema: z.object({
      repo_id: z
        .union([z.string(), z.number()])
        .describe('Repo ID or namespace (e.g., "mygroup/mybook")'),
      doc_id: z
        .union([z.string(), z.number()])
        .describe('Document ID or slug. A numeric ID saves one lookup call on the markdown path.'),
      title: z.string().optional().describe('New document title'),
      slug: z.string().optional().describe('New document slug'),
      body: z.string().optional().describe('New document content'),
      format: z
        .enum(['markdown', 'lake', 'html'])
        .optional()
        .describe(
          'Content format for body. Omit or use markdown for the YMD markdown API; use lake/html for the legacy document API.'
        ),
      public: z.number().optional().describe('Public visibility: 0 (private) or 1 (public)'),
    }),
    handler: async (client, args) => {
      const metadata = {
        title: args.title,
        slug: args.slug,
        public: args.public,
      };
      const hasMetadataUpdate = Object.values(metadata).some((value) => value !== undefined);

      if (args.body !== undefined && shouldUseYmd(client, args.format)) {
        if (hasMetadataUpdate) {
          throw new Error(
            'A markdown body update goes through the YMD API and cannot change title/slug/public in the same call. ' +
              'Call yuque_update_doc twice: once with only metadata fields, once with only body.'
          );
        }
        const { id: docId, doc: resolvedDoc } = await resolveDoc(client, args.repo_id, args.doc_id);
        // A slug lookup already returned the document, so guard sheet/table bodies for free.
        if (resolvedDoc) assertBodyWritable(resolvedDoc);
        const writeResult = await client.updateYmdDoc(docId, args.body);
        return toTextResult(formatYmdDocWriteResult(writeResult));
      }

      const data = {
        ...metadata,
        body: args.body,
        format: args.format,
      };
      const doc = await client.updateDoc(args.repo_id, args.doc_id, data);
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(formatDoc(doc), null, 2),
          },
        ],
      };
    },
  }),

  yuque_get_doc_outline: defineTool({
    description:
      'Get the heading section outline of a document through the YMD API. Returns section refs (e.g., "section:...") for targeted section reads and updates.',
    inputSchema: z.object({
      doc_id: z
        .number()
        .int()
        .positive()
        .describe('Document ID (numeric). Resolve a slug with yuque_get_doc first.'),
    }),
    handler: async (client, args) => {
      const outline = await client.getYmdDocOutline(args.doc_id);
      return toTextResult(formatYmdSectionOutline(outline));
    },
  }),

  yuque_get_doc_section: defineTool({
    description:
      'Read a single heading section of a document through the YMD API. Returns the section body and its SHA-256 content_hash required by yuque_update_doc_section.',
    inputSchema: z.object({
      doc_id: z
        .number()
        .int()
        .positive()
        .describe('Document ID (numeric). Resolve a slug with yuque_get_doc first.'),
      ref: z
        .string()
        .trim()
        .min(1)
        .max(2048)
        .describe('Section reference returned by yuque_get_doc_outline (e.g., "section:...")'),
    }),
    handler: async (client, args) => {
      const section = await client.getYmdDocSection(args.doc_id, args.ref);
      return toTextResult(formatYmdSectionResult(section));
    },
  }),

  yuque_update_doc_section: defineTool({
    description:
      'Replace the body of a single heading section through the YMD API with optimistic concurrency control. Pass the expected_content_hash from yuque_get_doc_section; returns 409 if the section changed, the doc has an unpublished draft, or another write is in progress.',
    inputSchema: z.object({
      doc_id: z
        .number()
        .int()
        .positive()
        .describe('Document ID (numeric). Resolve a slug with yuque_get_doc first.'),
      ref: z
        .string()
        .trim()
        .min(1)
        .max(2048)
        .describe('Section reference returned by yuque_get_doc_outline (e.g., "section:...")'),
      body: z
        .string()
        .describe(
          'Replacement section body in YMD/Markdown (excluding the section heading line; pass empty string to clear the section body)'
        ),
      expected_content_hash: z
        .string()
        .trim()
        .min(1)
        .max(128)
        .describe(
          'SHA-256 content_hash from yuque_get_doc_section for optimistic concurrency validation'
        ),
    }),
    handler: async (client, args) => {
      const updated = await client.updateYmdDocSection(args.doc_id, args.ref, {
        body: args.body,
        expected_content_hash: args.expected_content_hash,
      });
      return toTextResult(formatYmdSectionResult(updated));
    },
  }),

  yuque_list_doc_versions: defineTool({
    description:
      'List the published version history of a document (up to 100 versions, newest first): version id, title, slug and publish time. Use yuque_get_doc_version to read a version body or diff.',
    inputSchema: z.object({
      doc_id: z
        .number()
        .int()
        .positive()
        .describe('Document ID (numeric). Resolve a slug with yuque_get_doc first.'),
    }),
    handler: async (client, args) => {
      const versions = await client.listDocVersions(args.doc_id);
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(versions.map(formatDocVersion), null, 2),
          },
        ],
      };
    },
  }),

  yuque_get_doc_version: defineTool({
    description:
      'Read one document version: YMD/markdown body (body_md, falling back to the raw body) plus the diff against the previous version. Uses format=ymd by default when MD engine is ymd.',
    inputSchema: z.object({
      version_id: z.number().int().positive().describe('Version ID from yuque_list_doc_versions'),
    }),
    handler: async (client, args) => {
      if (isYmdEngineEnabled(client)) {
        try {
          const version = await client.getDocVersion(args.version_id, { format: 'ymd' });
          return toTextResult(formatDocVersionDetail(version, { normalizeYmdImages: true }));
        } catch (error) {
          if (!isUnsupportedVersionYmdFormatError(error)) {
            throw error;
          }
        }
      }

      const version = await client.getDocVersion(args.version_id);
      return toTextResult(formatDocVersionDetail(version));
    },
  }),
};
