// Yuque API Type Definitions

export interface YuqueUser {
  id: number;
  type: string;
  login: string;
  name: string;
  description: string;
  avatar_url: string;
  books_count: number;
  public_books_count: number;
  followers_count: number;
  following_count: number;
  created_at: string;
  updated_at: string;
}

export interface YuqueRepo {
  id: number;
  type: string;
  slug: string;
  name: string;
  namespace: string;
  user_id: number;
  user?: YuqueUser;
  description: string;
  creator_id: number;
  public: number;
  items_count: number;
  likes_count: number;
  watches_count: number;
  content_updated_at: string;
  updated_at: string;
  created_at: string;
}

export interface YuqueDoc {
  id: number;
  slug: string;
  title: string;
  book_id: number;
  book?: YuqueRepo;
  user_id: number;
  user?: YuqueUser;
  /** Doc, Sheet, Table, Board, Thread or HtmlDoc. Absent on some list responses. */
  type?: string;
  format: string;
  body: string;
  /** Cell data of a 表格 (Sheet) document, as a JSON string. */
  body_sheet?: string;
  /** Record data of a 数据表 (Table) document, as a JSON string. */
  body_table?: string;
  body_draft: string;
  body_html: string;
  body_lake: string;
  creator_id: number;
  public: number;
  status: number;
  likes_count: number;
  comments_count: number;
  content_updated_at: string;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
  published_at: string;
  first_published_at: string;
  word_count: number;
  cover: string | null;
  description: string;
}

export interface YuqueYmdDoc {
  doc_id: number;
  title: string;
  url: string;
  yfm: string;
  updated_at: string;
}

export interface YuqueYmdDocWriteResult {
  doc_id: number;
  title: string;
  url: string;
  updated_at: string;
}

export interface CreateYmdDocData {
  book_id?: number;
  namespace?: string;
  slug?: string;
  title?: string;
  public?: number;
  yfm?: string;
}

export interface YuqueYmdDocCreateResult extends YuqueYmdDocWriteResult {
  book_id: number;
  slug: string;
  public: number;
  created_at: string;
}

export interface YuqueYmdSectionSummary {
  ref: string;
  title: string;
  level: number;
  heading_id?: string;
}

export interface YuqueYmdSectionOutline {
  doc_id: number;
  title: string;
  url: string;
  updated_at: string;
  sections: YuqueYmdSectionSummary[];
}

export interface YuqueYmdSectionDetail {
  ref: string;
  title: string;
  level: number;
  body: string;
  content_hash: string;
  heading_id?: string;
}

export interface YuqueYmdSectionResult {
  doc_id: number;
  title: string;
  url: string;
  updated_at: string;
  section: YuqueYmdSectionDetail;
}

export interface UpdateYmdDocSectionData {
  body: string;
  expected_content_hash: string;
}

export interface GetDocVersionOptions {
  format?: 'markdown' | 'ymd';
  sync?: boolean;
}

export type YuqueResourceType = 'board';
export type YuqueBoardType = 'mindmap' | 'flowchart' | 'architecturediagram';
export type YuqueBoardJsonScalar = string | number | boolean | null;
export type YuqueBoardJsonValue =
  | YuqueBoardJsonScalar
  | YuqueBoardJsonValue[]
  | { [key: string]: YuqueBoardJsonValue };
export type YuqueBoardDsl = Record<string, YuqueBoardJsonValue>;

export interface YuqueResourceLocatorData {
  resource_type: YuqueResourceType;
  doc_id?: number;
  url?: string;
}

export interface YuqueResourceGetData extends YuqueResourceLocatorData {
  resource_id: string;
}

export interface YuqueResourceCreateData extends YuqueResourceLocatorData {
  type: YuqueBoardType;
  dsl: string;
  insert_after_lake_id?: string;
}

export interface YuqueResourceUpdateData extends YuqueResourceGetData {
  text?: string;
  dsl?: YuqueBoardDsl;
}

export interface YuqueResourceResult {
  doc_id: number;
  title: string;
  url: string;
  updated_at: string;
  board: {
    page_ref: {
      src: string;
    };
    resource: {
      id: string | null;
      kind: string;
    };
    dsl: YuqueBoardDsl;
    summary: {
      cell_count: number;
      type_counts: Record<string, number>;
      shape_counts: Record<string, number>;
      has_viewport: boolean;
      has_search: boolean;
    };
  };
}

export interface YuqueTocItem {
  title: string;
  uuid: string;
  url: string;
  prev_uuid: string;
  sibling_uuid: string;
  child_uuid: string;
  parent_uuid: string;
  doc_id: number;
  level: number;
  id: number;
  open_window: number;
  visible: number;
}

export interface YuqueSearchBookRef {
  id: number;
  name: string;
  namespace: string;
}

export interface YuqueSearchTarget {
  id?: number;
  slug?: string;
  name?: string;
  namespace?: string;
  book_id?: number;
  book?: YuqueSearchBookRef;
  created_at?: string;
  updated_at?: string;
}

export interface YuqueSearchHit {
  id: number;
  type: string;
  title: string;
  summary?: string;
  body?: string;
  url: string;
  info?: string;
  book?: YuqueSearchBookRef;
  target?: YuqueSearchTarget;
  created_at?: string;
  updated_at?: string;
}

export interface YuqueSearchResult {
  items: YuqueSearchHit[];
  total: number;
}

export interface YuqueSearchApiResponse {
  meta?: {
    total?: number;
    pageNo?: number;
    pageSize?: number;
  };
  data?: YuqueSearchHit[] | YuqueSearchResult;
}

export interface YuqueApiResponse<T> {
  data: T;
}

export interface YuqueApiError {
  message: string;
  status?: number;
}

/** Data for creating a repo/book. */
export interface CreateRepoData {
  name: string;
  slug: string;
  description?: string;
  public?: number;
  type?: string;
}

/** Data for updating a repo/book. */
export interface UpdateRepoData {
  name?: string;
  slug?: string;
  description?: string;
  public?: number;
}

/** Data for creating a document. */
export interface CreateDocData {
  title: string;
  slug?: string;
  body?: string;
  format?: string;
  public?: number;
}

/** Data for updating a document. */
export interface UpdateDocData {
  title?: string;
  slug?: string;
  body?: string;
  format?: string;
  public?: number;
}

export interface YuqueNoteContent {
  updated_at: string;
  abstract: string;
  format?: string;
  source?: string;
  html?: string;
  draft_version?: number;
  doc_dynamic_data?: unknown[];
}

export interface YuqueNote {
  id: number;
  slug: string;
  doclet_id: number;
  user_id: number;
  content: YuqueNoteContent;
  published_at: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  pinned_at: string | null;
  status: number;
  save_from: string | null;
  public: number;
  likes_count: number;
  comments_count: number;
  has_image: boolean;
  has_attachment: boolean;
  has_bookmark: boolean;
  word_count: number;
  tags: string[];
  share_expired_time: string | null;
}

export interface YuqueNotesResponse {
  pin_notes: YuqueNote[];
  notes: YuqueNote[];
  has_more: boolean;
}

export interface CreateNoteData {
  body: string;
}

export interface CreateNoteResponse {
  id: number;
  slug: string;
  note_url: string;
}

export interface UpdateNoteData {
  source: string;
  html: string;
  abstract: string;
  /**
   * 0 keeps the note in the inbox, 9 archives it. The API also accepts the strings
   * 'unarchived' / 'archived' in its validation but then silently ignores them, so only the
   * numeric values actually change the state.
   */
  status?: 0 | 9;
}

export interface YuqueDocVersion {
  id: number;
  doc_id: number;
  slug: string;
  title: string;
  user_id: number;
  created_at: string;
  updated_at: string;
  user?: YuqueUser;
}

export interface YuqueDocVersionDetail extends YuqueDocVersion {
  format: string;
  body: string;
  body_html: string;
  body_md: string;
  body_asl: string;
  diff: string;
}
