import { describe, it, expect } from 'vitest';
import robots from '../robots';
import { SITE_URL } from '@/lib/seo/config';

/** API 경계: 해당 없음. 셀렉터: 해당 없음(비-DOM). */
type Rule = { userAgent?: string | string[]; allow?: string | string[]; disallow?: string | string[] };

describe('robots.txt', () => {
  it('[AC-14.3] 전체 봇과 주요 AI 크롤러를 명시 허용하고 /api/만 막으며 사이트맵을 알린다', { tags: ['smoke', 'regression', 'nightly'] }, () => {
    const result = robots();
    const rules = ([] as Rule[]).concat(result.rules as Rule | Rule[]);
    const agents = (rule: Rule) => ([] as string[]).concat(rule.userAgent ?? []);

    expect(rules.some((rule) => agents(rule).includes('*'))).toBe(true);
    // 인용되려면 먼저 크롤링이 허용돼야 한다(references/seo-geo.md)
    const named = rules.flatMap(agents);
    for (const bot of ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended', 'CCBot']) {
      expect(named, bot).toContain(bot);
    }

    for (const rule of rules) {
      expect(rule.allow).toBe('/');
      expect(rule.disallow).toEqual(['/api/']);
    }
    // /contact를 막으면 noindex 메타를 읽지 못해 오히려 색인에서 빠지지 않는다
    expect(JSON.stringify(rules)).not.toContain('/contact');

    expect(result.sitemap).toBe(`${SITE_URL}/sitemap.xml`);
    expect(result.host).toBe(SITE_URL);
  });
});
