import { describe, it, expect, afterEach, vi } from 'vitest';
import { blogStats, experienceYears, profileData } from '@/helpers';

/**
 * API 경계: 해당 없음. 셀렉터: 해당 없음(비-DOM).
 * SITE_URL·SITE_VERIFICATION은 모듈 로드 시점에 환경변수를 읽으므로 env를 바꾼 뒤 모듈을 새로 읽는다.
 * `example.test`는 예약 도메인이며 기대값일 뿐 호출하지 않는다.
 */
type Env = Record<string, string | undefined>;

async function loadConfig(env: Env = {}) {
  vi.resetModules();
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  return import('../config');
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('사이트 주소', () => {
  it('[AC-11.1] 환경변수가 있으면 끝 슬래시를 떼어 쓰고, 없으면 이력서의 공개 주소를 쓴다', { tags: ['regression', 'nightly'] }, async () => {
    const preview = await loadConfig({ NEXT_PUBLIC_SITE_URL: 'https://preview.example.test/' });
    expect(preview.SITE_URL).toBe('https://preview.example.test');

    const fallback = await loadConfig({ NEXT_PUBLIC_SITE_URL: undefined });
    expect(fallback.SITE_URL).toBe(profileData.portfolio.replace(/\/$/, ''));
  });

  it('[AC-11.2] absoluteUrl·localizedUrl은 선행 슬래시를 보정하고 로케일 접두사를 붙인다', { tags: ['regression', 'nightly'] }, async () => {
    const { absoluteUrl, localizedUrl } = await loadConfig({ NEXT_PUBLIC_SITE_URL: 'https://site.example.test' });
    expect(absoluteUrl()).toBe('https://site.example.test/');
    expect(absoluteUrl('career/wadiz')).toBe('https://site.example.test/career/wadiz');
    expect(localizedUrl('ko', '/career/wadiz')).toBe('https://site.example.test/career/wadiz');
    expect(localizedUrl('en', '/career/wadiz')).toBe('https://site.example.test/en/career/wadiz');
    expect(localizedUrl('en')).toBe('https://site.example.test/en');
  });

  it('[AC-11.3] alternatesFor는 canonical을 그 로케일로, languages를 ko-KR·en-US·x-default(=ko)로 만든다', { tags: ['regression', 'nightly'] }, async () => {
    const { alternatesFor } = await loadConfig();
    const languages = { 'ko-KR': '/career/wadiz', 'en-US': '/en/career/wadiz', 'x-default': '/career/wadiz' };
    expect(alternatesFor('ko', '/career/wadiz')).toEqual({ canonical: '/career/wadiz', languages });
    expect(alternatesFor('en', '/career/wadiz')).toEqual({ canonical: '/en/career/wadiz', languages });
    expect(alternatesFor('en').canonical).toBe('/en');
  });
});

describe('검색 콘솔 토큰 · 메타 설명', () => {
  it('[AC-11.4] google 토큰은 쉼표로 나눠 다듬고 빈 값을 버리며, 미설정이면 기본 토큰을, naver는 env를 우선한다', { tags: ['regression', 'nightly'] }, async () => {
    const custom = await loadConfig({
      NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION: ' token-a , ,token-b ',
      NEXT_PUBLIC_NAVER_SITE_VERIFICATION: 'naver-x',
    });
    expect(custom.SITE_VERIFICATION).toEqual({ google: ['token-a', 'token-b'], naver: 'naver-x' });

    const defaults = await loadConfig({
      NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION: undefined,
      NEXT_PUBLIC_NAVER_SITE_VERIFICATION: undefined,
    });
    // 토큰을 빼면 그 속성의 소유권 확인이 풀린다(config.ts) — 기본값이 비어 있으면 안 된다
    expect(defaults.SITE_VERIFICATION.google.length).toBeGreaterThan(0);
    expect(defaults.SITE_VERIFICATION.google.every((token) => token.length > 0)).toBe(true);
    expect(defaults.SITE_VERIFICATION.naver.length).toBeGreaterThan(0);

    // 빈 문자열은 "태그 생략"의 의도 표현이다 — 기본값으로 되돌리지 않는다
    const cleared = await loadConfig({ NEXT_PUBLIC_NAVER_SITE_VERIFICATION: '' });
    expect(cleared.SITE_VERIFICATION.naver).toBe('');
  });

  it('[AC-11.5] 메타 설명은 데이터에서 계산한 연차와 아티클 수를 담는다', { tags: ['regression', 'nightly'] }, async () => {
    const { SITE_DESCRIPTION } = await loadConfig();
    expect(SITE_DESCRIPTION.ko).toContain(`${experienceYears}년차`);
    expect(SITE_DESCRIPTION.ko).toContain(`${blogStats.articles}편`);
    expect(SITE_DESCRIPTION.en).toContain(`${experienceYears} years`);
    expect(SITE_DESCRIPTION.en).toContain(`${blogStats.articles} published`);
  });
});
