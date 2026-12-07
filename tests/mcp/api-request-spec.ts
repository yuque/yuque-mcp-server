import yuqueOpenApi from '../../scripts/yuque-openapi.json';
import yuqueOpenApiExtensions from '../../scripts/yuque-openapi-extensions.json';

/**
 * Checks the HTTP requests YuqueClient actually sends against the Yuque API specs:
 * scripts/yuque-openapi.json plus scripts/yuque-openapi-extensions.json
 * (supplementary endpoints not yet included in the main OpenAPI snapshot). Unknown fields,
 * missing required fields, wrong types and values outside an enum all fail, so a payload
 * the server would drop or reject cannot pass just because a hand-written test expectation
 * repeats the same mistake.
 */

type Schema = {
  $ref?: string;
  type?: string;
  enum?: unknown[];
  minimum?: number;
  maximum?: number;
  maxLength?: number;
  items?: Schema;
  properties?: Record<string, Schema>;
  required?: string[];
};

type Parameter = { name: string; in: string; required?: boolean; schema?: Schema };

type Operation = {
  operationId: string;
  parameters?: Parameter[];
  requestBody?: { $ref?: string; content?: Record<string, { schema: Schema }> };
};

type Spec = {
  components?: Record<string, Record<string, unknown>>;
  paths: Record<string, unknown>;
};

type HttpMethod = 'get' | 'post' | 'put' | 'delete';

export type SentRequest = {
  method: HttpMethod;
  url: string;
  query?: Record<string, unknown>;
  body?: unknown;
};

type CompiledOperation = {
  spec: Spec;
  method: HttpMethod;
  template: string;
  pattern: RegExp;
  pathParamNames: string[];
  literalSegments: number;
  operation: Operation;
};

const API_PREFIX = '/api/v2';
const specs = [yuqueOpenApi as unknown as Spec, yuqueOpenApiExtensions as unknown as Spec];

function resolveRef<T>(spec: Spec, value: T & { $ref?: string }): T {
  if (!value?.$ref) return value;
  const [, , section, name] = value.$ref.split('/');
  const resolved = spec.components?.[section]?.[name];
  if (!resolved) throw new Error(`Unresolvable $ref ${value.$ref}`);
  return resolveRef(spec, resolved as T & { $ref?: string });
}

function compile(): CompiledOperation[] {
  const compiled: CompiledOperation[] = [];
  for (const spec of specs) {
    for (const [template, methods] of Object.entries(spec.paths)) {
      const pathParamNames: string[] = [];
      const source = template
        .split('/')
        .map((segment) => {
          const match = /^\{(\w+)\}$/.exec(segment);
          if (!match) return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          pathParamNames.push(match[1]);
          return '([^/]+)';
        })
        .join('/');
      for (const [method, operation] of Object.entries(methods as Record<string, Operation>)) {
        compiled.push({
          spec,
          method: method as HttpMethod,
          template,
          pattern: new RegExp(`^${source}$`),
          pathParamNames,
          literalSegments: template.split('/').filter((s) => s && !s.startsWith('{')).length,
          operation,
        });
      }
    }
  }
  return compiled;
}

const operations = compile();

function checkValue(spec: Spec, rawSchema: Schema, value: unknown, at: string): string[] {
  const schema = resolveRef(spec, rawSchema);
  const errors: string[] = [];
  if (schema.enum && !schema.enum.includes(value)) {
    errors.push(`${at}: ${JSON.stringify(value)} is not one of ${JSON.stringify(schema.enum)}`);
  }
  switch (schema.type) {
    case 'integer':
      if (!Number.isInteger(value)) errors.push(`${at}: expected integer, got ${typeof value}`);
      break;
    case 'string':
      if (typeof value !== 'string') errors.push(`${at}: expected string, got ${typeof value}`);
      else if (schema.maxLength !== undefined && value.length > schema.maxLength) {
        errors.push(`${at}: longer than ${schema.maxLength}`);
      }
      break;
    case 'boolean':
      if (typeof value !== 'boolean') errors.push(`${at}: expected boolean, got ${typeof value}`);
      break;
    case 'array':
      if (!Array.isArray(value)) errors.push(`${at}: expected array`);
      else {
        const items = schema.items;
        if (items) {
          value.forEach((item, i) => errors.push(...checkValue(spec, items, item, `${at}[${i}]`)));
        }
      }
      break;
    case 'object':
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        errors.push(`${at}: expected object`);
      } else if (schema.properties) {
        errors.push(...checkFields(spec, schema, value as Record<string, unknown>, at));
      }
      break;
  }
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum)
      errors.push(`${at}: below ${schema.minimum}`);
    if (schema.maximum !== undefined && value > schema.maximum)
      errors.push(`${at}: above ${schema.maximum}`);
  }
  return errors;
}

function checkFields(
  spec: Spec,
  schema: Schema,
  value: Record<string, unknown>,
  at: string
): string[] {
  const errors: string[] = [];
  const properties = schema.properties ?? {};
  for (const name of schema.required ?? []) {
    if (value[name] === undefined) errors.push(`${at}.${name}: required but missing`);
  }
  for (const [name, fieldValue] of Object.entries(value)) {
    if (fieldValue === undefined) continue;
    const fieldSchema = properties[name];
    if (!fieldSchema) {
      errors.push(
        `${at}.${name}: not accepted by the API (allowed: ${Object.keys(properties).join(', ')})`
      );
      continue;
    }
    errors.push(...checkValue(spec, fieldSchema, fieldValue, `${at}.${name}`));
  }
  return errors;
}

function checkOperation(
  candidate: CompiledOperation,
  request: SentRequest,
  path: string
): string[] {
  const { spec, operation } = candidate;
  const errors: string[] = [];
  const parameters = operation.parameters ?? [];
  const pathValues = candidate.pattern.exec(path)?.slice(1) ?? [];

  candidate.pathParamNames.forEach((name, index) => {
    const parameter = parameters.find((p) => p.in === 'path' && p.name === name);
    if (parameter?.schema && resolveRef(spec, parameter.schema).type === 'integer') {
      if (!/^\d+$/.test(decodeURIComponent(pathValues[index]))) {
        errors.push(`path.${name}: expected integer, got "${pathValues[index]}"`);
      }
    }
  });

  const queryParameters = parameters.filter((p) => p.in === 'query');
  errors.push(
    ...checkFields(
      spec,
      {
        properties: Object.fromEntries(queryParameters.map((p) => [p.name, p.schema ?? {}])),
        required: queryParameters.filter((p) => p.required).map((p) => p.name),
      },
      request.query ?? {},
      'query'
    )
  );

  if (request.body !== undefined) {
    const requestBody = operation.requestBody && resolveRef(spec, operation.requestBody);
    const schema = requestBody?.content?.['application/json']?.schema;
    if (!schema) {
      errors.push('body: the operation does not accept a request body');
    } else {
      const body = typeof request.body === 'string' ? JSON.parse(request.body) : request.body;
      errors.push(...checkValue(spec, schema, body, 'body'));
    }
  }
  return errors;
}

/** Returns contract violations for one request; an empty array means the request matches the spec. */
export function checkRequestAgainstApiSpec(request: SentRequest): string[] {
  const path = `${API_PREFIX}${request.url.split('?')[0]}`;
  const candidates = operations
    .filter((op) => op.method === request.method && op.pattern.test(path))
    .sort((a, b) => b.literalSegments - a.literalSegments);
  const label = `${request.method.toUpperCase()} ${path}`;

  if (candidates.length === 0) {
    return [`${label}: no matching operation in scripts/yuque-openapi*.json`];
  }

  // Templates such as /repos/{book_id}/docs and /repos/{group_login}/{book_slug}/docs can both
  // match; the request is valid when any of them accepts it.
  const results = candidates.map((candidate) => ({
    candidate,
    errors: checkOperation(candidate, request, path),
  }));
  if (results.some((result) => result.errors.length === 0)) return [];
  const best = results[0];
  return best.errors.map((error) => `${label} (${best.candidate.operation.operationId}) ${error}`);
}

type MockFn = { mock: { calls: unknown[][] } };

/** Collects every request a mocked axios instance received, in YuqueClient call order per method. */
export function sentRequests(http: Record<HttpMethod, MockFn>): SentRequest[] {
  const requests: SentRequest[] = [];
  for (const method of ['get', 'delete'] as const) {
    for (const [url, config] of http[method].mock.calls as [string, { params?: object }?][]) {
      requests.push({ method, url, query: config?.params as Record<string, unknown> });
    }
  }
  for (const method of ['post', 'put'] as const) {
    for (const [url, body, config] of http[method].mock.calls as [
      string,
      unknown,
      { params?: object }?,
    ][]) {
      requests.push({ method, url, body, query: config?.params as Record<string, unknown> });
    }
  }
  return requests;
}
