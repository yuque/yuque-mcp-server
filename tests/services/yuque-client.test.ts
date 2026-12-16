import { describe, it, expect, vi, beforeEach } from 'vitest';
import { YuqueClient } from '../../src/services/yuque-client.js';
import axios from 'axios';

vi.mock('axios');
const mockedAxios = vi.mocked(axios, true);

describe('YuqueClient', () => {
  let client: YuqueClient;
  const mockToken = 'test-token';

  beforeEach(() => {
    vi.clearAllMocks();
    mockedAxios.create.mockReturnValue({
      get: vi.fn(),
      post: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    } as never);
    client = new YuqueClient(mockToken);
  });

  describe('constructor', () => {
    it('should use default base URL when not provided', () => {
      new YuqueClient(mockToken);
      expect(mockedAxios.create).toHaveBeenCalledWith(
        expect.objectContaining({
          baseURL: 'https://www.yuque.com/api/v2',
        })
      );
    });

    it('should use custom base URL when provided', () => {
      const customURL = 'https://yuque.internal.com/api/v2';
      new YuqueClient(mockToken, customURL);
      expect(mockedAxios.create).toHaveBeenCalledWith(
        expect.objectContaining({
          baseURL: customURL,
        })
      );
    });
  });

  describe('getUser', () => {
    it('should fetch user data', async () => {
      const mockUser = {
        id: 1,
        login: 'testuser',
        name: 'Test User',
        description: 'Test description',
        avatar_url: 'https://example.com/avatar.png',
        books_count: 5,
        followers_count: 10,
      };

      const mockClient = client['client'] as { get: ReturnType<typeof vi.fn> };
      mockClient.get.mockResolvedValue({ data: { data: mockUser } });

      const result = await client.getUser();
      expect(result).toEqual(mockUser);
      expect(mockClient.get).toHaveBeenCalledWith('/user');
    });
  });

  describe('search', () => {
    it('should search with query', async () => {
      const mockResult = {
        items: [
          {
            id: 1,
            type: 'doc',
            title: 'Test Doc',
            url: 'https://example.com/doc',
            body: 'Test content',
            created_at: '2024-01-01',
            updated_at: '2024-01-02',
          },
        ],
        total: 1,
      };

      const mockClient = client['client'] as { get: ReturnType<typeof vi.fn> };
      mockClient.get.mockResolvedValue({ data: { data: mockResult } });

      const result = await client.search('test query');
      expect(result).toEqual(mockResult);
      expect(mockClient.get).toHaveBeenCalledWith('/search', {
        params: { q: 'test query' },
      });
    });

    it('should search with type filter', async () => {
      const mockResult = { items: [], total: 0 };
      const mockClient = client['client'] as { get: ReturnType<typeof vi.fn> };
      mockClient.get.mockResolvedValue({ data: { data: mockResult } });

      await client.search('test', 'doc');
      expect(mockClient.get).toHaveBeenCalledWith('/search', {
        params: { q: 'test', type: 'doc' },
      });
    });

    it('should normalize array data with meta.total from the real v2 search API', async () => {
      const hits = [
        {
          id: 101,
          type: 'doc',
          title: '<em>YMD</em> Guide',
          summary: 'Intro to <em>YMD</em>',
          url: '/group/book/ymd-guide',
          info: 'group / book',
          target: {
            id: 101,
            book_id: 88,
            updated_at: '2026-12-16T00:00:00.000Z',
          },
        },
      ];
      const mockClient = client['client'] as { get: ReturnType<typeof vi.fn> };
      mockClient.get.mockResolvedValue({
        data: {
          meta: { total: 12, pageNo: 1, pageSize: 20 },
          data: hits,
        },
      });

      const result = await client.search('YMD', 'doc', 1);
      expect(result).toEqual({ total: 12, items: hits });
      expect(mockClient.get).toHaveBeenCalledWith('/search', {
        params: { q: 'YMD', type: 'doc', page: 1 },
      });
    });

    it('should fall back to array length when meta.total is absent', async () => {
      const hits = [{ id: 202, type: 'repo', title: '<em>YMD</em> Lab', url: '/group/ymd-lab' }];
      const mockClient = client['client'] as { get: ReturnType<typeof vi.fn> };
      mockClient.get.mockResolvedValue({ data: { data: hits } });

      const result = await client.search('ymd', 'repo');
      expect(result).toEqual({ total: 1, items: hits });
    });

    it('should return empty result when search response data is missing', async () => {
      const mockClient = client['client'] as { get: ReturnType<typeof vi.fn> };
      mockClient.get.mockResolvedValue({ data: {} });

      expect(await client.search('empty', 'doc')).toEqual({ total: 0, items: [] });
    });
  });

  describe('repo operations', () => {
    it('should list user repos', async () => {
      const mockRepos = [
        {
          id: 1,
          slug: 'test-repo',
          name: 'Test Repo',
          namespace: 'user/test-repo',
          description: 'Test',
          public: 1,
          items_count: 5,
        },
      ];

      const mockClient = client['client'] as { get: ReturnType<typeof vi.fn> };
      mockClient.get.mockResolvedValue({ data: { data: mockRepos } });

      const result = await client.listUserRepos('testuser');
      expect(result).toEqual(mockRepos);
      expect(mockClient.get).toHaveBeenCalledWith('/users/testuser/repos', { params: {} });
    });

    it('should list user repos with pagination', async () => {
      const mockClient = client['client'] as { get: ReturnType<typeof vi.fn> };
      mockClient.get.mockResolvedValue({ data: { data: [] } });

      await client.listUserRepos('testuser', { offset: 20, limit: 10 });
      expect(mockClient.get).toHaveBeenCalledWith('/users/testuser/repos', {
        params: { offset: 20, limit: 10 },
      });
    });

    it('should get repo by ID', async () => {
      const mockRepo = {
        id: 1,
        slug: 'test-repo',
        name: 'Test Repo',
        namespace: 'user/test-repo',
      };

      const mockClient = client['client'] as { get: ReturnType<typeof vi.fn> };
      mockClient.get.mockResolvedValue({ data: { data: mockRepo } });

      const result = await client.getRepo(1);
      expect(result).toEqual(mockRepo);
      expect(mockClient.get).toHaveBeenCalledWith('/repos/1');
    });

    it('should get repo by namespace', async () => {
      const mockRepo = {
        id: 1,
        slug: 'test-repo',
        name: 'Test Repo',
        namespace: 'user/test-repo',
      };

      const mockClient = client['client'] as { get: ReturnType<typeof vi.fn> };
      mockClient.get.mockResolvedValue({ data: { data: mockRepo } });

      const result = await client.getRepo('user/test-repo');
      expect(result).toEqual(mockRepo);
      expect(mockClient.get).toHaveBeenCalledWith('/repos/user/test-repo');
    });

    it('should create user repo', async () => {
      const mockRepo = { id: 1, name: 'New Repo', slug: 'new-repo' };
      const mockClient = client['client'] as { post: ReturnType<typeof vi.fn> };
      mockClient.post.mockResolvedValue({ data: { data: mockRepo } });

      const result = await client.createUserRepo('testuser', {
        name: 'New Repo',
        slug: 'new-repo',
      });
      expect(result).toEqual(mockRepo);
      expect(mockClient.post).toHaveBeenCalledWith('/users/testuser/repos', {
        name: 'New Repo',
        slug: 'new-repo',
      });
    });

    it('should update repo', async () => {
      const mockRepo = { id: 1, name: 'Updated Repo' };
      const mockClient = client['client'] as { put: ReturnType<typeof vi.fn> };
      mockClient.put.mockResolvedValue({ data: { data: mockRepo } });

      const result = await client.updateRepo('team/repo', { name: 'Updated Repo' });
      expect(result).toEqual(mockRepo);
      expect(mockClient.put).toHaveBeenCalledWith('/repos/team/repo', { name: 'Updated Repo' });
    });
  });

  describe('doc operations', () => {
    it('should list docs', async () => {
      const mockDocs = [
        {
          id: 1,
          slug: 'test-doc',
          title: 'Test Doc',
          format: 'markdown',
          body: 'Test content',
        },
      ];

      const mockClient = client['client'] as { get: ReturnType<typeof vi.fn> };
      mockClient.get.mockResolvedValue({ data: { data: mockDocs } });

      const result = await client.listDocs(1);
      expect(result).toEqual(mockDocs);
      expect(mockClient.get).toHaveBeenCalledWith('/repos/1/docs', { params: {} });
    });

    it('should list docs with pagination', async () => {
      const mockClient = client['client'] as { get: ReturnType<typeof vi.fn> };
      mockClient.get.mockResolvedValue({ data: { data: [] } });

      await client.listDocs(1, { offset: 100, limit: 50 });
      expect(mockClient.get).toHaveBeenCalledWith('/repos/1/docs', {
        params: { offset: 100, limit: 50 },
      });
    });

    it('should get doc', async () => {
      const mockDoc = {
        id: 1,
        slug: 'test-doc',
        title: 'Test Doc',
        body: 'Test content',
      };

      const mockClient = client['client'] as { get: ReturnType<typeof vi.fn> };
      mockClient.get.mockResolvedValue({ data: { data: mockDoc } });

      const result = await client.getDoc(1, 1);
      expect(result).toEqual(mockDoc);
      expect(mockClient.get).toHaveBeenCalledWith('/repos/1/docs/1');
    });

    it('should get YMD doc content', async () => {
      const mockYmdDoc = {
        doc_id: 1,
        title: 'Test Doc',
        url: '/user/repo/test-doc',
        yfm: '# Test Doc',
        updated_at: '2024-01-02',
      };

      const mockClient = client['client'] as { get: ReturnType<typeof vi.fn> };
      mockClient.get.mockResolvedValue({ data: { data: mockYmdDoc } });

      const result = await client.getYmdDoc(1);
      expect(result).toEqual(mockYmdDoc);
      expect(mockClient.get).toHaveBeenCalledWith('/yfm/docs', {
        params: { doc_id: 1 },
      });
    });

    it('should create doc', async () => {
      const mockDoc = { id: 1, title: 'New Doc', body: 'Content' };
      const mockClient = client['client'] as { post: ReturnType<typeof vi.fn> };
      mockClient.post.mockResolvedValue({ data: { data: mockDoc } });

      const result = await client.createDoc(1, {
        title: 'New Doc',
        body: 'Content',
      });
      expect(result).toEqual(mockDoc);
      expect(mockClient.post).toHaveBeenCalledWith('/repos/1/docs', {
        title: 'New Doc',
        body: 'Content',
      });
    });

    it('should update doc', async () => {
      const mockDoc = { id: 1, title: 'Updated Doc' };
      const mockClient = client['client'] as { put: ReturnType<typeof vi.fn> };
      mockClient.put.mockResolvedValue({ data: { data: mockDoc } });

      const result = await client.updateDoc(1, 1, { title: 'Updated Doc' });
      expect(result).toEqual(mockDoc);
      expect(mockClient.put).toHaveBeenCalledWith('/repos/1/docs/1', {
        title: 'Updated Doc',
      });
    });

    it('should update YMD doc content', async () => {
      const mockResult = {
        doc_id: 1,
        title: 'Updated Doc',
        url: '/user/repo/test-doc',
        updated_at: '2024-01-03',
      };

      const mockClient = client['client'] as { put: ReturnType<typeof vi.fn> };
      mockClient.put.mockResolvedValue({ data: { data: mockResult } });

      const result = await client.updateYmdDoc(1, '# Updated Doc');
      expect(result).toEqual(mockResult);
      expect(mockClient.put).toHaveBeenCalledWith('/yfm/docs', {
        doc_id: 1,
        yfm: '# Updated Doc',
      });
    });

    it('should get resource detail without forwarding resource_type', async () => {
      const mockResult = {
        doc_id: 1,
        title: 'Test Doc',
        url: '/user/repo/test-doc',
        updated_at: '2024-01-03',
        board: {
          page_ref: { src: 'board://board-1' },
          resource: { id: 'board-1', kind: 'mindmap' },
          dsl: { text: '- root', format: 'text', language: 'mindmap' },
          summary: {
            cell_count: 1,
            type_counts: {},
            shape_counts: {},
            has_viewport: false,
            has_search: false,
          },
        },
      };

      const mockClient = client['client'] as { get: ReturnType<typeof vi.fn> };
      mockClient.get.mockResolvedValue({ data: { data: mockResult } });

      const result = await client.getResource({
        resource_type: 'board',
        doc_id: 1,
        resource_id: 'board-1',
      });
      expect(result).toEqual(mockResult);
      expect(mockClient.get).toHaveBeenCalledWith('/yfm/boards', {
        params: { doc_id: 1, resource_id: 'board-1' },
      });
    });

    it('should create resource without forwarding resource_type or undefined fields', async () => {
      const mockResult = {
        doc_id: 1,
        title: 'Test Doc',
        url: '/user/repo/test-doc',
        updated_at: '2024-01-03',
        board: {
          page_ref: { src: 'board://board-1' },
          resource: { id: 'board-1', kind: 'mindmap' },
          dsl: { text: '- root', format: 'text', language: 'mindmap' },
          summary: {
            cell_count: 1,
            type_counts: {},
            shape_counts: {},
            has_viewport: false,
            has_search: false,
          },
        },
      };

      const mockClient = client['client'] as { post: ReturnType<typeof vi.fn> };
      mockClient.post.mockResolvedValue({ data: { data: mockResult } });

      const result = await client.createResource({
        resource_type: 'board',
        doc_id: 1,
        type: 'mindmap',
        dsl: '- root',
      });
      expect(result).toEqual(mockResult);
      expect(mockClient.post).toHaveBeenCalledWith('/yfm/boards', {
        doc_id: 1,
        type: 'mindmap',
        dsl: '- root',
      });
    });

    it('should update resource with JSON DSL body', async () => {
      const nextDsl = {
        value: {
          diagramData: {
            body: [],
          },
        },
        format: 'json',
        language: 'json',
      };
      const mockResult = {
        doc_id: 1,
        title: 'Test Doc',
        url: '/user/repo/test-doc',
        updated_at: '2024-01-03',
        board: {
          page_ref: { src: 'board://board-1' },
          resource: { id: 'board-1', kind: 'flowchart' },
          dsl: nextDsl,
          summary: {
            cell_count: 0,
            type_counts: {},
            shape_counts: {},
            has_viewport: false,
            has_search: false,
          },
        },
      };

      const mockClient = client['client'] as { put: ReturnType<typeof vi.fn> };
      mockClient.put.mockResolvedValue({ data: { data: mockResult } });

      const result = await client.updateResource({
        resource_type: 'board',
        url: 'https://www.yuque.com/user/repo/doc',
        resource_id: 'board-1',
        dsl: nextDsl,
      });
      expect(result).toEqual(mockResult);
      expect(mockClient.put).toHaveBeenCalledWith('/yfm/boards', {
        url: 'https://www.yuque.com/user/repo/doc',
        resource_id: 'board-1',
        dsl: nextDsl,
      });
    });
  });

  describe('doc version operations', () => {
    it('should list doc versions by doc id', async () => {
      const versions = [
        {
          id: 11,
          doc_id: 2,
          slug: 'doc',
          title: 'Doc',
          user_id: 1,
          created_at: '2024-03-01T00:00:00.000Z',
          updated_at: '2024-03-01T00:00:00.000Z',
        },
      ];
      const mockClient = client['client'] as { get: ReturnType<typeof vi.fn> };
      mockClient.get.mockResolvedValue({ data: { data: versions } });

      const result = await client.listDocVersions(2);

      expect(result).toEqual(versions);
      expect(mockClient.get).toHaveBeenCalledWith('/doc_versions', {
        params: { doc_id: 2 },
      });
    });

    it('should get a single doc version', async () => {
      const version = {
        id: 11,
        doc_id: 2,
        slug: 'doc',
        title: 'Doc',
        user_id: 1,
        format: 'markdown',
        body: '# Doc',
        body_md: '# Doc',
        body_html: '<h1>Doc</h1>',
        body_asl: '<!doctype lake><p>Doc</p>',
        diff: '+# Doc',
        created_at: '2024-03-01T00:00:00.000Z',
        updated_at: '2024-03-01T00:00:00.000Z',
      };
      const mockClient = client['client'] as { get: ReturnType<typeof vi.fn> };
      mockClient.get.mockResolvedValue({ data: { data: version } });

      const result = await client.getDocVersion(11);

      expect(result).toEqual(version);
      expect(mockClient.get).toHaveBeenCalledWith('/doc_versions/11');
    });
  });

  describe('toc operations', () => {
    it('should get toc', async () => {
      const mockToc = [{ title: 'Intro', uuid: 'u1', doc_id: 1 }];
      const mockClient = client['client'] as { get: ReturnType<typeof vi.fn> };
      mockClient.get.mockResolvedValue({ data: { data: mockToc } });

      const result = await client.getToc('team/repo');
      expect(result).toEqual(mockToc);
      expect(mockClient.get).toHaveBeenCalledWith('/repos/team/repo/toc');
    });

    it('should update toc', async () => {
      const mockToc = [{ title: 'Intro', uuid: 'u1', doc_id: 1 }];
      const mockClient = client['client'] as { put: ReturnType<typeof vi.fn> };
      mockClient.put.mockResolvedValue({ data: { data: mockToc } });

      const result = await client.updateToc(1, '{"action":"appendNode"}');
      expect(result).toEqual(mockToc);
      expect(mockClient.put).toHaveBeenCalledWith('/repos/1/toc', '{"action":"appendNode"}');
    });
  });

  describe('note operations', () => {
    it('should list notes with params', async () => {
      const mockNotes = { notes: [], pin_notes: [], has_more: false };
      const mockClient = client['client'] as { get: ReturnType<typeof vi.fn> };
      mockClient.get.mockResolvedValue({ data: { data: mockNotes } });

      const result = await client.listNotes({ status: 0, offset: 20, limit: 20 });
      expect(result).toEqual(mockNotes);
      expect(mockClient.get).toHaveBeenCalledWith('/notes', {
        params: { status: 0, offset: 20, limit: 20 },
      });
    });

    it('should get note', async () => {
      const mockNote = { id: 1, content: { source: 'note' } };
      const mockClient = client['client'] as { get: ReturnType<typeof vi.fn> };
      mockClient.get.mockResolvedValue({ data: { data: mockNote } });

      const result = await client.getNote(1);
      expect(result).toEqual(mockNote);
      expect(mockClient.get).toHaveBeenCalledWith('/notes/1');
    });

    it('should create note', async () => {
      const mockNote = { id: 1, slug: 'note' };
      const mockClient = client['client'] as { post: ReturnType<typeof vi.fn> };
      mockClient.post.mockResolvedValue({ data: { data: mockNote } });

      const result = await client.createNote({ body: 'hello' });
      expect(result).toEqual(mockNote);
      expect(mockClient.post).toHaveBeenCalledWith('/notes', { body: 'hello' });
    });

    it('should update note', async () => {
      const mockNote = { id: 1, content: { source: 'updated' } };
      const mockClient = client['client'] as { put: ReturnType<typeof vi.fn> };
      mockClient.put.mockResolvedValue({ data: { data: { data: mockNote } } });

      const result = await client.updateNote(1, {
        source: 'updated',
        html: '<p>updated</p>',
        abstract: 'updated',
      });
      expect(result).toEqual(mockNote);
      expect(mockClient.put).toHaveBeenCalledWith('/notes/1', {
        source: 'updated',
        html: '<p>updated</p>',
        abstract: 'updated',
      });
    });
  });

  describe('YMD create, sections & version format APIs', () => {
    it('should create YMD doc without forwarding undefined fields', async () => {
      const mockResult = {
        doc_id: 42,
        book_id: 1,
        slug: 'new-doc',
        title: 'New Doc',
        url: '/user/repo/new-doc',
        public: 0,
        created_at: '2024-01-01',
        updated_at: '2024-01-01',
      };
      const mockClient = client['client'] as { post: ReturnType<typeof vi.fn> };
      mockClient.post.mockResolvedValue({ data: { data: mockResult } });

      const result = await client.createYmdDoc({
        book_id: 1,
        title: 'New Doc',
        slug: undefined,
        yfm: '# Hello',
      });
      expect(result).toEqual(mockResult);
      expect(mockClient.post).toHaveBeenCalledWith('/yfm/docs', {
        book_id: 1,
        title: 'New Doc',
        yfm: '# Hello',
      });
    });

    it('should get YMD doc outline', async () => {
      const mockOutline = {
        doc_id: 42,
        title: 'Doc',
        url: '/user/repo/doc',
        updated_at: '2024-01-01',
        sections: [{ ref: 'section:abc', title: 'Intro', level: 2 }],
      };
      const mockClient = client['client'] as { get: ReturnType<typeof vi.fn> };
      mockClient.get.mockResolvedValue({ data: { data: mockOutline } });

      const result = await client.getYmdDocOutline(42);
      expect(result).toEqual(mockOutline);
      expect(mockClient.get).toHaveBeenCalledWith('/yfm/docs/42/outline');
    });

    it('should get and update YMD doc section with URL-encoded ref', async () => {
      const mockSection = {
        doc_id: 42,
        title: 'Doc',
        url: '/user/repo/doc',
        updated_at: '2024-01-02',
        section: {
          ref: 'section:abc',
          title: 'Intro',
          level: 2,
          body: 'Body',
          content_hash: 'hash1',
        },
      };
      const mockClient = client['client'] as {
        get: ReturnType<typeof vi.fn>;
        put: ReturnType<typeof vi.fn>;
      };
      mockClient.get.mockResolvedValue({ data: { data: mockSection } });
      mockClient.put.mockResolvedValue({ data: { data: mockSection } });

      expect(await client.getYmdDocSection(42, 'section:abc')).toEqual(mockSection);
      expect(mockClient.get).toHaveBeenCalledWith('/yfm/docs/42/sections/section%3Aabc');

      expect(
        await client.updateYmdDocSection(42, 'section:abc', {
          body: '- item',
          expected_content_hash: 'hash1',
        })
      ).toEqual(mockSection);
      expect(mockClient.put).toHaveBeenCalledWith('/yfm/docs/42/sections/section%3Aabc', {
        body: '- item',
        expected_content_hash: 'hash1',
      });
    });

    it('should pass format=ymd query param to getDocVersion when requested', async () => {
      const mockVersion = { id: 11, doc_id: 42, body_md: '# YMD' };
      const mockClient = client['client'] as { get: ReturnType<typeof vi.fn> };
      mockClient.get.mockResolvedValue({ data: { data: mockVersion } });

      expect(await client.getDocVersion(11, { format: 'ymd' })).toEqual(mockVersion);
      expect(mockClient.get).toHaveBeenCalledWith('/doc_versions/11', {
        params: { format: 'ymd' },
      });
    });

    it('should default mdEngine to ymd and accept legacy option', () => {
      expect(client.mdEngine).toBe('ymd');
      const legacy = new YuqueClient('token', undefined, { mdEngine: 'legacy' });
      expect(legacy.mdEngine).toBe('legacy');
    });
  });

  describe('error handling', () => {
    it('should normalize rejected API errors', async () => {
      const mockClient = client['client'] as { get: ReturnType<typeof vi.fn> };
      mockClient.get.mockRejectedValue({
        response: {
          status: 404,
          data: { message: 'Missing' },
        },
      });

      await expect(client.getUser()).rejects.toThrow('Missing');
      await expect(client.getUser()).rejects.toThrow('Not found');
    });
  });
});
