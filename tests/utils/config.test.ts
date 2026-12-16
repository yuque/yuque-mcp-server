import { describe, expect, it } from 'vitest';
import {
  findRemovedSettingWarnings,
  normalizeYuqueBaseURL,
  resolveYuqueBaseURL,
  resolveYuqueMdEngine,
  resolveYuqueToken,
} from '../../src/config.js';

describe('Yuque runtime config', () => {
  it('should resolve token from YUQUE_TOKEN first, then --token', () => {
    expect(
      resolveYuqueToken(['node', 'cli.js', '--token=arg-token'], { YUQUE_TOKEN: 'env-token' })
    ).toBe('env-token');

    expect(resolveYuqueToken(['node', 'cli.js', '--token=arg=token'], {})).toBe('arg=token');
  });

  it('should no longer read the removed YUQUE_PERSONAL_TOKEN', () => {
    expect(
      resolveYuqueToken(['node', 'cli.js'], { YUQUE_PERSONAL_TOKEN: 'legacy-token' })
    ).toBeUndefined();
  });

  it('should normalize host values into Yuque API base URLs', () => {
    expect(normalizeYuqueBaseURL(undefined)).toBeUndefined();
    expect(normalizeYuqueBaseURL('https://space.yuque.com')).toBe('https://space.yuque.com/api/v2');
    expect(normalizeYuqueBaseURL('https://space.yuque.com/')).toBe(
      'https://space.yuque.com/api/v2'
    );
    expect(normalizeYuqueBaseURL('https://space.yuque.com/api/v2')).toBe(
      'https://space.yuque.com/api/v2'
    );
  });

  it('should resolve host from YUQUE_HOST first, then --host', () => {
    expect(
      resolveYuqueBaseURL(['node', 'cli.js', '--host=https://arg.yuque.com'], {
        YUQUE_HOST: 'https://env.yuque.com',
      })
    ).toBe('https://env.yuque.com/api/v2');

    expect(resolveYuqueBaseURL(['node', 'cli.js', '--host=https://arg.yuque.com'], {})).toBe(
      'https://arg.yuque.com/api/v2'
    );
  });

  it('should no longer read the removed YUQUE_BASE_URL or --base-url', () => {
    expect(
      resolveYuqueBaseURL(['node', 'cli.js', '--base-url=https://legacy.example/api/v2'], {
        YUQUE_BASE_URL: 'https://legacy.example/api/v2',
      })
    ).toBeUndefined();
  });

  it('should warn about each removed setting that is still configured', () => {
    expect(findRemovedSettingWarnings(['node', 'cli.js'], { YUQUE_TOKEN: 'tok' })).toEqual([]);

    expect(
      findRemovedSettingWarnings(['node', 'cli.js', '--base-url=https://legacy.example/api/v2'], {
        YUQUE_PERSONAL_TOKEN: 'legacy-token',
        YUQUE_BASE_URL: 'https://legacy.example/api/v2',
      })
    ).toEqual([
      'Warning: YUQUE_PERSONAL_TOKEN is no longer supported and is ignored; use YUQUE_TOKEN instead.',
      'Warning: YUQUE_BASE_URL is no longer supported and is ignored; use YUQUE_HOST instead.',
      'Warning: --base-url is no longer supported and is ignored; use --host instead.',
    ]);
  });

  it('should resolve MD engine with env before flag and default to ymd', () => {
    expect(resolveYuqueMdEngine(['node', 'cli.js'], {})).toBe('ymd');
    expect(
      resolveYuqueMdEngine(['node', 'cli.js', '--md-engine=ymd'], { YUQUE_MD_ENGINE: 'legacy' })
    ).toBe('legacy');
    expect(resolveYuqueMdEngine(['node', 'cli.js', '--md-engine=LEGACY'], {})).toBe('legacy');
    expect(
      resolveYuqueMdEngine(['node', 'cli.js', '--md-engine=legacy'], { YUQUE_MD_ENGINE: '   ' })
    ).toBe('legacy');
    expect(resolveYuqueMdEngine(['node', 'cli.js'], { YUQUE_MD_ENGINE: ' YMD ' })).toBe('ymd');
    expect(() => resolveYuqueMdEngine(['node', 'cli.js'], { YUQUE_MD_ENGINE: 'invalid' })).toThrow(
      /Invalid YUQUE_MD_ENGINE/
    );
  });
});
