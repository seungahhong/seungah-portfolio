import { describe, it, expect } from 'vitest';
import sitemap from '../sitemap';
import { careerSlugs } from '@/helpers';
import { SITE_URL } from '@/lib/seo/config';

/** API 경계: 해당 없음. 셀렉터: 해당 없음(비-DOM). */
const entries = sitemap();
const neutralPaths = ['/', ...careerSlugs.map((slug) => `/career/${slug}`)];
const abs = (path: string) => `${SITE_URL}${path}`;
const enPath = (path: string) => (path === '/' ? '/en' : `/en${path}`);

describe('sitemap.xml', () => {
  it('[AC-14.1] 홈과 모든 경력을 ko·en 두 URL로 싣고, 항목마다 ko-KR·en-US·x-default 대체 링크를 단다', { tags: ['smoke', 'regression', 'nightly'] }, () => {
    const expectedUrls = neutralPaths.flatMap((path) => [abs(path), abs(enPath(path))]);
    expect(entries.map((entry) => entry.url).sort()).toEqual([...expectedUrls].sort());

    for (const path of neutralPaths) {
      const languages = { 'ko-KR': abs(path), 'en-US': abs(enPath(path)), 'x-default': abs(path) };
      for (const url of [abs(path), abs(enPath(path))]) {
        const entry = entries.find((candidate) => candidate.url === url)!;
        // 언어 쌍은 서로를 가리켜야 한다 — 한쪽만 있으면 hreflang 신호가 성립하지 않는다
        expect(entry.alternates?.languages, url).toEqual(languages);
      }
    }
  });

  it('[AC-14.2] 홈은 priority 1·weekly, 경력은 0.8·monthly이고 /contact·/api는 싣지 않는다', { tags: ['regression', 'nightly'] }, () => {
    for (const entry of entries) {
      const isHome = entry.url === abs('/') || entry.url === abs('/en');
      expect(entry.priority, entry.url).toBe(isHome ? 1 : 0.8);
      expect(entry.changeFrequency, entry.url).toBe(isHome ? 'weekly' : 'monthly');
      // /contact는 noindex 레거시 폼이다(contact/layout.tsx)
      expect(entry.url).not.toMatch(/\/contact|\/api\//);
    }
  });
});
