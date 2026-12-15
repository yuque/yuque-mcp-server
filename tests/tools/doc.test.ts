import { describe, it, expect, vi, beforeEach } from 'vitest';
import { docTools } from '../../src/tools/doc.js';
import type { YuqueClient } from '../../src/services/yuque-client.js';
import { YuqueError, handleYuqueError } from '../../src/utils/error.js';

const mockClient = {
  mdEngine: 'ymd',
  listDocs: vi.fn(),
  getDoc: vi.fn(),
  getYmdDoc: vi.fn(),
  createDoc: vi.fn(),
  createYmdDoc: vi.fn(),
  updateDoc: vi.fn(),
  updateYmdDoc: vi.fn(),
  getYmdDocOutline: vi.fn(),
  getYmdDocSection: vi.fn(),
  updateYmdDocSection: vi.fn(),
  updateToc: vi.fn(),
  listDocVersions: vi.fn(),
  getDocVersion: vi.fn(),
} as unknown as YuqueClient;

const legacyClient = {
  ...mockClient,
  mdEngine: 'legacy',
} as unknown as YuqueClient;

beforeEach(() => vi.clearAllMocks());

describe('docTools', () => {
  describe('yuque_list_docs', () => {
    it('should list docs for a repo', async () => {
      (mockClient.listDocs as ReturnType<typeof vi.fn>).mockResolvedValue([
        {
          id: 1,
          slug: 'doc1',
          title: 'Doc 1',
          format: 'markdown',
          created_at: '2024-01-01',
          updated_at: '2024-01-02',
          word_count: 100,
        },
      ]);
      const result = await docTools.yuque_list_docs.handler(mockClient, { repo_id: 1 } as never);
      const parsed = JSON.parse(result.content[0].text);
      expect(parsed).toHaveLength(1);
      expect(parsed[0]).toHaveProperty('title', 'Doc 1');
      expect(mockClient.listDocs).toHaveBeenCalledWith(1, { offset: undefined, limit: undefined });
    });

    it('should accept namespace string', async () => {
      (mockClient.listDocs as ReturnType<typeof vi.fn>).mockResolvedValue([]);
      await docTools.yuque_list_docs.handler(mockClient, { repo_id: 'user/repo' } as never);
      expect(mockClient.listDocs).toHaveBeenCalledWith('user/repo', {
        offset: undefined,
        limit: undefined,
      });
    });

    it('should pass pagination options through', async () => {
      (mockClient.listDocs as ReturnType<typeof vi.fn>).mockResolvedValue([]);
      await docTools.yuque_list_docs.handler(mockClient, {
        repo_id: 1,
        offset: 100,
        limit: 50,
      } as never);
      expect(mockClient.listDocs).toHaveBeenCalledWith(1, { offset: 100, limit: 50 });
    });
  });

  describe('yuque_get_doc', () => {
    it('should read only through the YMD API by default with a numeric doc id', async () => {
      (mockClient.getYmdDoc as ReturnType<typeof vi.fn>).mockResolvedValue({
        doc_id: 1,
        title: 'Doc 1',
        url: '/user/repo/doc1',
        yfm: '# Hello from YMD',
        updated_at: '2024-01-03',
      });
      const result = await docTools.yuque_get_doc.handler(mockClient, {
        repo_id: 1,
        doc_id: 1,
        include_lake: false,
      } as never);
      const parsed = JSON.parse(result.content[0].text);
      expect(parsed).toHaveProperty('body', '# Hello from YMD');
      expect(parsed).toHaveProperty('format', 'markdown');
      expect(parsed).toHaveProperty('updated_at', '2024-01-03');
      expect(parsed).not.toHaveProperty('body_lake');
      expect(mockClient.getYmdDoc).toHaveBeenCalledWith(1);
      expect(mockClient.getDoc).not.toHaveBeenCalled();
    });

    it('should expose image links from the YMD body as Markdown images', async () => {
      (mockClient.getYmdDoc as ReturnType<typeof vi.fn>).mockResolvedValue({
        doc_id: 1,
        title: 'Doc 1',
        url: '/user/repo/doc1',
        yfm: '<img src="https://cdn.nlark.com/a.png" width="353" height="471" />',
        updated_at: '2024-01-03',
      });

      const result = await docTools.yuque_get_doc.handler(mockClient, {
        repo_id: 1,
        doc_id: 1,
        include_lake: false,
      } as never);

      const parsed = JSON.parse(result.content[0].text);
      expect(parsed.body).toBe('![](https://cdn.nlark.com/a.png)');
      expect(parsed.body).not.toContain('<img');
    });

    it('should resolve a slug to a numeric id before the YMD read', async () => {
      (mockClient.getDoc as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 7,
        slug: 'doc-slug',
        title: 'Doc 7',
        body: '# Legacy body',
        format: 'markdown',
      });
      (mockClient.getYmdDoc as ReturnType<typeof vi.fn>).mockResolvedValue({
        doc_id: 7,
        title: 'Doc 7',
        url: '/user/repo/doc-slug',
        yfm: '# Hello from YMD',
        updated_at: '2024-01-03',
      });
      const result = await docTools.yuque_get_doc.handler(mockClient, {
        repo_id: 'user/repo',
        doc_id: 'doc-slug',
        include_lake: false,
      } as never);
      const parsed = JSON.parse(result.content[0].text);
      expect(parsed).toHaveProperty('body', '# Hello from YMD');
      expect(mockClient.getDoc).toHaveBeenCalledWith('user/repo', 'doc-slug');
      expect(mockClient.getYmdDoc).toHaveBeenCalledWith(7);
    });

    it('should use only the legacy API when include_lake is true', async () => {
      (mockClient.getDoc as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 1,
        slug: 'doc1',
        title: 'Doc 1',
        body: '# Hello',
        body_html: '<h1>Hello</h1>',
        body_lake: '<!doctype lake><p>Hello</p>',
        format: 'markdown',
        created_at: '2024-01-01',
        updated_at: '2024-01-02',
        word_count: 100,
      });
      const result = await docTools.yuque_get_doc.handler(mockClient, {
        repo_id: 1,
        doc_id: 1,
        include_lake: true,
      } as never);
      const parsed = JSON.parse(result.content[0].text);
      expect(parsed).toHaveProperty('body', '# Hello');
      expect(parsed).toHaveProperty('body_lake', '<!doctype lake><p>Hello</p>');
      expect(mockClient.getYmdDoc).not.toHaveBeenCalled();
    });

    it('should use only the legacy API when read format is lake', async () => {
      (mockClient.getDoc as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 1,
        slug: 'doc1',
        title: 'Doc 1',
        body: '# Hello',
        body_html: '<h1>Hello</h1>',
        format: 'lake',
        created_at: '2024-01-01',
        updated_at: '2024-01-02',
        word_count: 100,
      });

      const result = await docTools.yuque_get_doc.handler(mockClient, {
        repo_id: 1,
        doc_id: 1,
        format: 'lake',
        include_lake: false,
      } as never);

      const parsed = JSON.parse(result.content[0].text);
      expect(parsed).toHaveProperty('body', '# Hello');
      expect(parsed).toHaveProperty('format', 'lake');
      expect(mockClient.getYmdDoc).not.toHaveBeenCalled();
    });

    it('should fall back to the legacy API and render a sheet when the YMD read is empty', async () => {
      (mockClient.getYmdDoc as ReturnType<typeof vi.fn>).mockResolvedValue({
        doc_id: 2,
        title: 'Sheet 1',
        url: '/user/repo/sheet1',
        yfm: '   ',
        updated_at: '2024-01-03',
      });
      (mockClient.getDoc as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 2,
        type: 'Sheet',
        slug: 'sheet1',
        title: 'Sheet 1',
        format: 'lakesheet',
        body: '',
        body_sheet: JSON.stringify({
          version: '1.0',
          data: [
            {
              name: 'Sheet1',
              table: [
                ['参数名', '类型'],
                ['name', 'string'],
              ],
            },
          ],
        }),
        body_html: '',
        created_at: '2024-01-01',
        updated_at: '2024-01-02',
        word_count: 0,
      });

      const result = await docTools.yuque_get_doc.handler(mockClient, {
        repo_id: 1,
        doc_id: 2,
        include_lake: false,
      } as never);

      const parsed = JSON.parse(result.content[0].text);
      expect(parsed).toHaveProperty('type', 'Sheet');
      expect(parsed.body).toContain('| 参数名 | 类型 |');
      expect(parsed).toHaveProperty('format_note', 'Sheet formatted as a Markdown table');
      expect(mockClient.getDoc).toHaveBeenCalledTimes(1);
      expect(mockClient.getDoc).toHaveBeenCalledWith(1, 2);
    });

    it('should fall back to the legacy API when the YMD read fails on a table doc', async () => {
      (mockClient.getYmdDoc as ReturnType<typeof vi.fn>).mockRejectedValue(
        new Error('unsupported document type')
      );
      const bodyTable = JSON.stringify({
        totalCount: 1,
        records: [{ values: [{ value: '进行中' }] }],
      });
      (mockClient.getDoc as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 3,
        type: 'Table',
        slug: 'table1',
        title: '数据表',
        format: 'laketable',
        body: '{"meta":{}}',
        body_table: bodyTable,
        body_html: '',
        created_at: '2024-01-01',
        updated_at: '2024-01-02',
        word_count: 0,
      });

      const result = await docTools.yuque_get_doc.handler(mockClient, {
        repo_id: 1,
        doc_id: 3,
        include_lake: false,
      } as never);

      const parsed = JSON.parse(result.content[0].text);
      expect(parsed).toHaveProperty('type', 'Table');
      expect(parsed).toHaveProperty('body_table', bodyTable);
    });

    it('should keep the YMD view for a regular doc whose YMD body is empty', async () => {
      (mockClient.getYmdDoc as ReturnType<typeof vi.fn>).mockResolvedValue({
        doc_id: 1,
        title: 'Doc 1',
        url: '/user/repo/doc1',
        yfm: '',
        updated_at: '2024-01-03',
      });
      (mockClient.getDoc as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 1,
        type: 'Doc',
        slug: 'doc1',
        title: 'Doc 1',
        format: 'markdown',
        body: '',
        body_html: '',
        created_at: '2024-01-01',
        updated_at: '2024-01-02',
        word_count: 0,
      });

      const result = await docTools.yuque_get_doc.handler(mockClient, {
        repo_id: 1,
        doc_id: 1,
        include_lake: false,
      } as never);

      const parsed = JSON.parse(result.content[0].text);
      expect(parsed).toMatchObject({ id: 1, title: 'Doc 1', body: '', format: 'markdown' });
    });

    it('should surface the YMD error when the fallback doc is a regular doc', async () => {
      (mockClient.getYmdDoc as ReturnType<typeof vi.fn>).mockRejectedValue(
        new Error('YMD temporarily unavailable')
      );
      (mockClient.getDoc as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 1,
        type: 'Doc',
        slug: 'doc1',
        title: 'Doc 1',
        format: 'markdown',
        body: 'legacy body',
        body_html: '',
        created_at: '2024-01-01',
        updated_at: '2024-01-02',
        word_count: 2,
      });

      await expect(
        docTools.yuque_get_doc.handler(mockClient, {
          repo_id: 1,
          doc_id: 1,
          include_lake: false,
        } as never)
      ).rejects.toThrow('YMD temporarily unavailable');
    });
  });

  describe('yuque_list_doc_versions', () => {
    it('should list versions for a numeric doc id', async () => {
      (mockClient.listDocVersions as ReturnType<typeof vi.fn>).mockResolvedValue([
        {
          id: 11,
          doc_id: 2,
          slug: 'doc',
          title: 'Doc',
          user_id: 1,
          created_at: '2024-03-01T00:00:00.000Z',
          updated_at: '2024-03-01T00:00:00.000Z',
        },
      ]);

      const result = await docTools.yuque_list_doc_versions.handler(mockClient, {
        doc_id: 2,
      } as never);

      const parsed = JSON.parse(result.content[0].text);
      expect(parsed).toHaveLength(1);
      expect(parsed[0]).toMatchObject({ id: 11, doc_id: 2, title: 'Doc' });
      expect(mockClient.listDocVersions).toHaveBeenCalledWith(2);
    });
  });

  describe('yuque_get_doc_version', () => {
    it('should request format=ymd by default and normalize HTML image tags', async () => {
      (mockClient.getDocVersion as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 11,
        doc_id: 2,
        slug: 'doc',
        title: 'Doc',
        user_id: 1,
        format: 'markdown',
        body: '# Raw',
        body_md: '# YMD\n<img src="https://cdn.nlark.com/v1.png" width="100" />',
        body_html: '<h1>Raw</h1>',
        body_asl: '',
        diff: '+# YMD',
        created_at: '2024-03-01T00:00:00.000Z',
        updated_at: '2024-03-01T00:00:00.000Z',
      });

      const result = await docTools.yuque_get_doc_version.handler(mockClient, {
        version_id: 11,
      } as never);

      const parsed = JSON.parse(result.content[0].text);
      expect(parsed).toMatchObject({
        id: 11,
        body: '# YMD\n![](https://cdn.nlark.com/v1.png)',
        diff: '+# YMD',
      });
      expect(mockClient.getDocVersion).toHaveBeenCalledWith(11, { format: 'ymd' });
    });

    it.each([
      [400, 'Bad request: invalid format'],
      [422, 'Validation Failed: format must be markdown'],
    ])(
      'should fall back once to legacy getDocVersion on HTTP %s format enum error',
      async (status, message) => {
        (mockClient.getDocVersion as ReturnType<typeof vi.fn>)
          .mockRejectedValueOnce(new YuqueError(message, status))
          .mockResolvedValueOnce({
            id: 11,
            doc_id: 2,
            slug: 'doc',
            title: 'Doc',
            user_id: 1,
            format: 'markdown',
            body: '# Raw',
            body_md: '# Legacy Markdown',
            body_html: '<h1>Raw</h1>',
            body_asl: '',
            diff: '+# Legacy Markdown',
            created_at: '2024-03-01T00:00:00.000Z',
            updated_at: '2024-03-01T00:00:00.000Z',
          });

        const result = await docTools.yuque_get_doc_version.handler(mockClient, {
          version_id: 11,
        } as never);

        const parsed = JSON.parse(result.content[0].text);
        expect(parsed).toMatchObject({ id: 11, body: '# Legacy Markdown' });
        expect(mockClient.getDocVersion).toHaveBeenNthCalledWith(1, 11, { format: 'ymd' });
        expect(mockClient.getDocVersion).toHaveBeenNthCalledWith(2, 11);
      }
    );

    it('should not swallow YMD conversion 422 errors on getDocVersion', async () => {
      (mockClient.getDocVersion as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new YuqueError('YMD_UNSUPPORTED_LAKE_CONTENT: unsupported card', 422)
      );

      await expect(
        docTools.yuque_get_doc_version.handler(mockClient, { version_id: 11 } as never)
      ).rejects.toThrow(/YMD_UNSUPPORTED_LAKE_CONTENT/);
      expect(mockClient.getDocVersion).toHaveBeenCalledTimes(1);
    });

    it('should not fall back on non-enum 422 errors wrapped by handleYuqueError (hint contains "format")', async () => {
      let wrappedError: unknown;
      try {
        handleYuqueError({
          response: {
            status: 422,
            data: { message: 'Unsupported node in document' },
          },
        });
      } catch (err) {
        wrappedError = err;
      }

      (mockClient.getDocVersion as ReturnType<typeof vi.fn>).mockRejectedValueOnce(wrappedError);

      await expect(
        docTools.yuque_get_doc_version.handler(mockClient, { version_id: 11 } as never)
      ).rejects.toThrow(/Unsupported node in document/);
      expect(mockClient.getDocVersion).toHaveBeenCalledTimes(1);
    });

    it('should call legacy getDocVersion directly when mdEngine is legacy', async () => {
      (legacyClient.getDocVersion as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 11,
        doc_id: 2,
        slug: 'doc',
        title: 'Doc',
        user_id: 1,
        format: 'markdown',
        body: '# Raw',
        body_md: '# Legacy',
        body_html: '',
        body_asl: '',
        diff: '',
        created_at: '2024-03-01T00:00:00.000Z',
        updated_at: '2024-03-01T00:00:00.000Z',
      });

      const result = await docTools.yuque_get_doc_version.handler(legacyClient, {
        version_id: 11,
      } as never);
      expect(JSON.parse(result.content[0].text)).toMatchObject({ id: 11, body: '# Legacy' });
      expect(legacyClient.getDocVersion).toHaveBeenCalledWith(11);
    });
  });

  describe('yuque_create_doc', () => {
    it.each(['lakesheet', 'laketable'])(
      'should reject the %s create format before calling the API',
      async (format) => {
        await expect(
          docTools.yuque_create_doc.handler(mockClient, {
            repo_id: 1,
            title: 'Sheet',
            format,
          } as never)
        ).rejects.toThrow(/Cannot create/);

        expect(mockClient.createDoc).not.toHaveBeenCalled();
        expect(mockClient.createYmdDoc).not.toHaveBeenCalled();
      }
    );

    it('should create markdown doc through YMD API by default with numeric repo_id', async () => {
      (mockClient.createYmdDoc as ReturnType<typeof vi.fn>).mockResolvedValue({
        doc_id: 2,
        book_id: 1,
        slug: 'new-doc',
        title: 'New Doc',
        url: '/user/repo/new-doc',
        public: 1,
        created_at: '2024-01-01',
        updated_at: '2024-01-01',
      });
      (mockClient.updateToc as ReturnType<typeof vi.fn>).mockResolvedValue([]);
      const result = await docTools.yuque_create_doc.handler(mockClient, {
        repo_id: 1,
        title: 'New Doc',
        body: 'Content',
      } as never);
      const parsed = JSON.parse(result.content[0].text);
      expect(parsed).toMatchObject({ id: 2, title: 'New Doc', format: 'markdown', public: true });
      expect(mockClient.createYmdDoc).toHaveBeenCalledWith({
        book_id: 1,
        title: 'New Doc',
        slug: undefined,
        public: undefined,
        yfm: 'Content',
      });
      expect(mockClient.createDoc).not.toHaveBeenCalled();
      expect(mockClient.updateToc).toHaveBeenCalledWith(1, expect.stringContaining('"doc_id":2'));
    });

    it('should pass namespace to createYmdDoc when repo_id is a namespace string', async () => {
      (mockClient.createYmdDoc as ReturnType<typeof vi.fn>).mockResolvedValue({
        doc_id: 5,
        book_id: 10,
        slug: 'ns-doc',
        title: 'NS Doc',
        url: '/user/repo/ns-doc',
        public: 0,
        created_at: '2024-01-01',
        updated_at: '2024-01-01',
      });
      (mockClient.updateToc as ReturnType<typeof vi.fn>).mockResolvedValue([]);
      await docTools.yuque_create_doc.handler(mockClient, {
        repo_id: 'user/repo',
        title: 'NS Doc',
        body: '# Hello',
      } as never);
      expect(mockClient.createYmdDoc).toHaveBeenCalledWith({
        namespace: 'user/repo',
        title: 'NS Doc',
        slug: undefined,
        public: undefined,
        yfm: '# Hello',
      });
    });

    it('should fall back once to legacy createDoc when POST /yfm/docs returns 404', async () => {
      (mockClient.createYmdDoc as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new YuqueError('Not Found', 404)
      );
      (mockClient.createDoc as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 8,
        slug: 'fallback-doc',
        title: 'Fallback Doc',
        body: 'Content',
        format: 'markdown',
        created_at: '2024-01-01',
        updated_at: '2024-01-01',
        word_count: 1,
      });
      (mockClient.updateToc as ReturnType<typeof vi.fn>).mockResolvedValue([]);

      const result = await docTools.yuque_create_doc.handler(mockClient, {
        repo_id: 1,
        title: 'Fallback Doc',
        body: 'Content',
      } as never);

      expect(JSON.parse(result.content[0].text)).toMatchObject({ id: 8, title: 'Fallback Doc' });
      expect(mockClient.createDoc).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ title: 'Fallback Doc', body: 'Content' })
      );
      expect(mockClient.updateToc).toHaveBeenCalledWith(1, expect.stringContaining('"doc_id":8'));
    });

    it('should not swallow YMD 422 errors on createDoc', async () => {
      (mockClient.createYmdDoc as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new YuqueError('YMD syntax invalid', 422)
      );

      await expect(
        docTools.yuque_create_doc.handler(mockClient, {
          repo_id: 1,
          title: 'Bad YMD',
          body: 'bad',
        } as never)
      ).rejects.toThrow(/YMD syntax invalid/);
      expect(mockClient.createDoc).not.toHaveBeenCalled();
    });

    it('should use legacy createDoc when format is lake or mdEngine is legacy', async () => {
      (legacyClient.createDoc as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 9,
        slug: 'legacy-doc',
        title: 'Legacy Doc',
        body: 'Content',
        format: 'markdown',
        created_at: '2024-01-01',
        updated_at: '2024-01-01',
        word_count: 1,
      });
      (legacyClient.updateToc as ReturnType<typeof vi.fn>).mockResolvedValue([]);

      await docTools.yuque_create_doc.handler(legacyClient, {
        repo_id: 1,
        title: 'Legacy Doc',
        body: 'Content',
      } as never);

      expect(legacyClient.createDoc).toHaveBeenCalledTimes(1);
      expect(legacyClient.createYmdDoc).not.toHaveBeenCalled();
    });

    it('should auto-append created doc to TOC', async () => {
      (mockClient.createYmdDoc as ReturnType<typeof vi.fn>).mockResolvedValue({
        doc_id: 2,
        book_id: 1,
        slug: 'new-doc',
        title: 'New Doc',
        url: '/user/repo/new-doc',
        public: 0,
        created_at: '2024-01-01',
        updated_at: '2024-01-01',
      });
      (mockClient.updateToc as ReturnType<typeof vi.fn>).mockResolvedValue([]);
      const result = await docTools.yuque_create_doc.handler(mockClient, {
        repo_id: 1,
        title: 'New Doc',
        body: 'Content',
      } as never);
      expect(mockClient.updateToc).toHaveBeenCalledWith(1, expect.stringContaining('"appendNode"'));
      expect(result.content).toHaveLength(1); // no warning
    });

    it('should return warning when TOC append fails', async () => {
      (mockClient.createYmdDoc as ReturnType<typeof vi.fn>).mockResolvedValue({
        doc_id: 3,
        book_id: 1,
        slug: 'doc3',
        title: 'Doc 3',
        url: '/user/repo/doc3',
        public: 0,
        created_at: '2024-01-01',
        updated_at: '2024-01-01',
      });
      (mockClient.updateToc as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('TOC error'));
      const result = await docTools.yuque_create_doc.handler(mockClient, {
        repo_id: 1,
        title: 'Doc 3',
      } as never);
      expect(result.content).toHaveLength(2); // doc + warning
      expect(result.content[1].text).toContain('failed to auto-append to TOC');
    });
  });

  describe('section tools', () => {
    it('should read document outline via YMD API', async () => {
      (mockClient.getYmdDocOutline as ReturnType<typeof vi.fn>).mockResolvedValue({
        doc_id: 1,
        title: 'Doc 1',
        url: '/user/repo/doc1',
        updated_at: '2024-01-03',
        sections: [{ ref: 'section:abc', title: 'Overview', level: 2 }],
      });

      const result = await docTools.yuque_get_doc_outline.handler(mockClient, {
        doc_id: 1,
      } as never);

      expect(JSON.parse(result.content[0].text)).toMatchObject({
        id: 1,
        sections: [{ ref: 'section:abc', title: 'Overview', level: 2 }],
      });
      expect(mockClient.getYmdDocOutline).toHaveBeenCalledWith(1);
    });

    it('should read a single section and normalize HTML images', async () => {
      (mockClient.getYmdDocSection as ReturnType<typeof vi.fn>).mockResolvedValue({
        doc_id: 1,
        title: 'Doc 1',
        url: '/user/repo/doc1',
        updated_at: '2024-01-03',
        section: {
          ref: 'section:abc',
          title: 'Overview',
          level: 2,
          body: 'Text <img src="https://cdn.nlark.com/sec.png" />',
          content_hash: 'sha256-hash',
        },
      });

      const result = await docTools.yuque_get_doc_section.handler(mockClient, {
        doc_id: 1,
        ref: 'section:abc',
      } as never);

      expect(JSON.parse(result.content[0].text)).toMatchObject({
        id: 1,
        section: {
          ref: 'section:abc',
          body: 'Text ![](https://cdn.nlark.com/sec.png)',
          content_hash: 'sha256-hash',
        },
      });
      expect(mockClient.getYmdDocSection).toHaveBeenCalledWith(1, 'section:abc');
    });

    it('should update a single section with expected_content_hash', async () => {
      (mockClient.updateYmdDocSection as ReturnType<typeof vi.fn>).mockResolvedValue({
        doc_id: 1,
        title: 'Doc 1',
        url: '/user/repo/doc1',
        updated_at: '2024-01-04',
        section: {
          ref: 'section:abc',
          title: 'Overview',
          level: 2,
          body: '- updated',
          content_hash: 'sha256-next',
        },
      });

      const result = await docTools.yuque_update_doc_section.handler(mockClient, {
        doc_id: 1,
        ref: 'section:abc',
        body: '- updated',
        expected_content_hash: 'sha256-hash',
      } as never);

      expect(JSON.parse(result.content[0].text)).toMatchObject({
        id: 1,
        section: { ref: 'section:abc', body: '- updated', content_hash: 'sha256-next' },
      });
      expect(mockClient.updateYmdDocSection).toHaveBeenCalledWith(1, 'section:abc', {
        body: '- updated',
        expected_content_hash: 'sha256-hash',
      });
    });
  });

  describe('legacy mdEngine escape hatch on get/update', () => {
    it('should route yuque_get_doc and yuque_update_doc through legacy API when mdEngine is legacy', async () => {
      (legacyClient.getDoc as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 1,
        slug: 'doc1',
        title: 'Doc 1',
        body: '# Legacy Read',
        format: 'markdown',
        created_at: '2024-01-01',
        updated_at: '2024-01-02',
        word_count: 2,
      });
      (legacyClient.updateDoc as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 1,
        slug: 'doc1',
        title: 'Doc 1',
        body: '# Legacy Write',
        format: 'markdown',
        created_at: '2024-01-01',
        updated_at: '2024-01-03',
        word_count: 2,
      });

      await docTools.yuque_get_doc.handler(legacyClient, {
        repo_id: 1,
        doc_id: 1,
        include_lake: false,
      } as never);
      await docTools.yuque_update_doc.handler(legacyClient, {
        repo_id: 1,
        doc_id: 1,
        title: 'Doc 1',
        body: '# Legacy Write',
      } as never);

      expect(legacyClient.getDoc).toHaveBeenCalledWith(1, 1);
      expect(legacyClient.getYmdDoc).not.toHaveBeenCalled();
      expect(legacyClient.updateDoc).toHaveBeenCalledWith(
        1,
        1,
        expect.objectContaining({ title: 'Doc 1', body: '# Legacy Write' })
      );
      expect(legacyClient.updateYmdDoc).not.toHaveBeenCalled();
    });
  });

  describe('yuque_update_doc', () => {
    it('should update doc metadata without YMD body update', async () => {
      (mockClient.updateDoc as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 1,
        slug: 'doc1',
        title: 'Updated',
        body: 'New content',
        format: 'markdown',
        created_at: '2024-01-01',
        updated_at: '2024-01-02',
        word_count: 2,
      });
      const result = await docTools.yuque_update_doc.handler(mockClient, {
        repo_id: 1,
        doc_id: 1,
        title: 'Updated',
      } as never);
      const parsed = JSON.parse(result.content[0].text);
      expect(parsed).toHaveProperty('title', 'Updated');
      expect(mockClient.updateDoc).toHaveBeenCalledWith(
        1,
        1,
        expect.objectContaining({ title: 'Updated' })
      );
      expect(mockClient.updateYmdDoc).not.toHaveBeenCalled();
    });

    it.each([undefined, 'markdown'] as const)(
      'should update a markdown body only through the YMD API when format is %s',
      async (format) => {
        (mockClient.updateYmdDoc as ReturnType<typeof vi.fn>).mockResolvedValue({
          doc_id: 1,
          title: 'Doc 1',
          url: '/user/repo/doc1',
          updated_at: '2024-01-03',
        });

        const result = await docTools.yuque_update_doc.handler(mockClient, {
          repo_id: 1,
          doc_id: 1,
          body: '# Updated YMD',
          format,
        } as never);

        const parsed = JSON.parse(result.content[0].text);
        expect(parsed).toMatchObject({
          id: 1,
          title: 'Doc 1',
          url: '/user/repo/doc1',
          updated_at: '2024-01-03',
        });
        expect(mockClient.updateYmdDoc).toHaveBeenCalledWith(1, '# Updated YMD');
        expect(mockClient.getDoc).not.toHaveBeenCalled();
        expect(mockClient.getYmdDoc).not.toHaveBeenCalled();
        expect(mockClient.updateDoc).not.toHaveBeenCalled();
      }
    );

    it('should resolve a slug to a numeric id before the YMD write', async () => {
      (mockClient.getDoc as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 7,
        slug: 'doc-slug',
        title: 'Doc 7',
        format: 'markdown',
      });
      (mockClient.updateYmdDoc as ReturnType<typeof vi.fn>).mockResolvedValue({
        doc_id: 7,
        title: 'Doc 7',
        url: '/user/repo/doc-slug',
        updated_at: '2024-01-03',
      });

      await docTools.yuque_update_doc.handler(mockClient, {
        repo_id: 'user/repo',
        doc_id: 'doc-slug',
        body: '# Updated YMD',
      } as never);

      expect(mockClient.getDoc).toHaveBeenCalledWith('user/repo', 'doc-slug');
      expect(mockClient.updateYmdDoc).toHaveBeenCalledWith(7, '# Updated YMD');
      expect(mockClient.updateDoc).not.toHaveBeenCalled();
    });

    it('should reject mixed metadata + markdown body updates', async () => {
      await expect(
        docTools.yuque_update_doc.handler(mockClient, {
          repo_id: 1,
          doc_id: 1,
          title: 'Updated',
          body: '# Updated YMD',
        } as never)
      ).rejects.toThrow('cannot change title/slug/public in the same call');

      expect(mockClient.updateDoc).not.toHaveBeenCalled();
      expect(mockClient.updateYmdDoc).not.toHaveBeenCalled();
    });

    it('should reject body writes when a slug lookup reveals a sheet doc', async () => {
      (mockClient.getDoc as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 2,
        type: 'Sheet',
        slug: 'sheet1',
        title: 'Sheet 1',
        format: 'lakesheet',
        body: '',
        body_sheet: '{}',
        body_html: '',
        created_at: '2024-01-01',
        updated_at: '2024-01-02',
        word_count: 0,
      });

      await expect(
        docTools.yuque_update_doc.handler(mockClient, {
          repo_id: 'user/repo',
          doc_id: 'sheet1',
          body: '# nope',
        } as never)
      ).rejects.toThrow(/Cannot update the body of a "Sheet" document/);

      expect(mockClient.updateYmdDoc).not.toHaveBeenCalled();
      expect(mockClient.updateDoc).not.toHaveBeenCalled();
    });

    it('should use legacy doc update when body format is lake', async () => {
      (mockClient.updateDoc as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 1,
        slug: 'doc1',
        title: 'Updated',
        body: '<!doctype lake><p>Updated</p>',
        format: 'lake',
        created_at: '2024-01-01',
        updated_at: '2024-01-02',
        word_count: 2,
      });

      const result = await docTools.yuque_update_doc.handler(mockClient, {
        repo_id: 1,
        doc_id: 1,
        body: '<!doctype lake><p>Updated</p>',
        format: 'lake',
      } as never);

      const parsed = JSON.parse(result.content[0].text);
      expect(parsed).toHaveProperty('format', 'lake');
      expect(mockClient.updateDoc).toHaveBeenCalledWith(
        1,
        1,
        expect.objectContaining({
          body: '<!doctype lake><p>Updated</p>',
          format: 'lake',
        })
      );
      expect(mockClient.updateYmdDoc).not.toHaveBeenCalled();
      expect(mockClient.getYmdDoc).not.toHaveBeenCalled();
    });
  });
});
