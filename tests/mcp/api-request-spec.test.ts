import { describe, expect, it } from 'vitest';
import { checkRequestAgainstApiSpec } from './api-request-spec.js';

describe('API request spec checker', () => {
  it('should accept a request that matches the generated OpenAPI document', () => {
    expect(
      checkRequestAgainstApiSpec({
        method: 'get',
        url: '/search',
        query: { q: 'roadmap', type: 'doc', page: 1 },
      })
    ).toEqual([]);
  });

  it('should match namespace paths as well as numeric ids', () => {
    expect(checkRequestAgainstApiSpec({ method: 'get', url: '/repos/team/handbook/docs' })).toEqual(
      []
    );
    expect(checkRequestAgainstApiSpec({ method: 'get', url: '/repos/42/docs' })).toEqual([]);
  });

  it('should reject an endpoint that neither spec declares', () => {
    expect(checkRequestAgainstApiSpec({ method: 'get', url: '/notes/9/comments' })).toEqual([
      'GET /api/v2/notes/9/comments: no matching operation in scripts/yuque-openapi*.json',
    ]);
  });

  // Each case below reproduces a payload that once shipped and was silently dropped or rejected.
  it('should reject the board src field that replaced resource_id (2846306)', () => {
    const errors = checkRequestAgainstApiSpec({
      method: 'get',
      url: '/yfm/boards',
      query: { doc_id: 2, src: 'board-1' },
    });
    expect(errors.join('\n')).toContain('query.src: not accepted by the API');
  });

  it('should reject the note status strings the API ignores (68d2650)', () => {
    const errors = checkRequestAgainstApiSpec({
      method: 'put',
      url: '/notes/9',
      body: { source: 'Draft', html: '<p>Draft</p>', abstract: 'Draft', status: 'archived' },
    });
    expect(errors.join('\n')).toContain('body.status: "archived" is not one of [0,9]');
  });

  it('should reject page on the offset-paginated note list', () => {
    const errors = checkRequestAgainstApiSpec({
      method: 'get',
      url: '/notes',
      query: { page: 2, limit: 20 },
    });
    expect(errors.join('\n')).toContain('query.page: not accepted by the API');
  });

  it('should reject missing required body fields and out-of-range values', () => {
    const errors = checkRequestAgainstApiSpec({
      method: 'put',
      url: '/notes/9',
      body: { source: 'Draft' },
    });
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('body.html: required but missing'),
        expect.stringContaining('body.abstract: required but missing'),
      ])
    );
    expect(
      checkRequestAgainstApiSpec({ method: 'get', url: '/notes', query: { limit: 100 } }).join('\n')
    ).toContain('query.limit: above 50');
  });
});
