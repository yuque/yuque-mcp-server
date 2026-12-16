export const MISSING_TOKEN_MESSAGE =
  'Error: YUQUE_TOKEN environment variable or --token argument is required';

/** Settings removed in 2.0, mapped to their replacement. */
const REMOVED_SETTINGS: ReadonlyArray<{ name: string; flag?: boolean; replacement: string }> = [
  { name: 'YUQUE_PERSONAL_TOKEN', replacement: 'YUQUE_TOKEN' },
  { name: 'YUQUE_BASE_URL', replacement: 'YUQUE_HOST' },
  { name: 'base-url', flag: true, replacement: '--host' },
];

export type YuqueMdEngine = 'ymd' | 'legacy';

function readArg(argv: string[], name: string): string | undefined {
  return argv
    .find((arg) => arg.startsWith(`--${name}=`))
    ?.split('=')
    .slice(1)
    .join('=');
}

export function resolveYuqueMdEngine(
  argv: string[] = process.argv,
  env: NodeJS.ProcessEnv = process.env
): YuqueMdEngine {
  const raw = (
    env.YUQUE_MD_ENGINE?.trim() ||
    readArg(argv, 'md-engine')?.trim() ||
    ''
  ).toLowerCase();
  if (!raw || raw === 'ymd') return 'ymd';
  if (raw === 'legacy') return 'legacy';
  throw new Error(
    `Invalid YUQUE_MD_ENGINE / --md-engine value "${raw}". Expected "ymd" or "legacy".`
  );
}

export function normalizeYuqueBaseURL(value: string | undefined): string | undefined {
  const raw = value?.trim();
  if (!raw) return undefined;

  const withoutTrailingSlash = raw.replace(/\/+$/, '');

  try {
    const url = new URL(withoutTrailingSlash);
    const pathname = url.pathname.replace(/\/+$/, '');
    if (!pathname || pathname === '/') {
      url.pathname = '/api/v2';
      return url.toString().replace(/\/+$/, '');
    }
    return withoutTrailingSlash;
  } catch {
    return withoutTrailingSlash;
  }
}

export function resolveYuqueToken(
  argv: string[] = process.argv,
  env: NodeJS.ProcessEnv = process.env
): string | undefined {
  return env.YUQUE_TOKEN || readArg(argv, 'token');
}

export function resolveYuqueBaseURL(
  argv: string[] = process.argv,
  env: NodeJS.ProcessEnv = process.env
): string | undefined {
  return normalizeYuqueBaseURL(env.YUQUE_HOST || readArg(argv, 'host'));
}

/**
 * Warnings for settings that are no longer read, so users upgrading from 1.x
 * learn what to rename instead of silently losing their configuration.
 */
export function findRemovedSettingWarnings(
  argv: string[] = process.argv,
  env: NodeJS.ProcessEnv = process.env
): string[] {
  return REMOVED_SETTINGS.filter(({ name, flag }) =>
    flag ? readArg(argv, name) !== undefined : Boolean(env[name])
  ).map(
    ({ name, flag, replacement }) =>
      `Warning: ${flag ? `--${name}` : name} is no longer supported and is ignored; use ${replacement} instead.`
  );
}
