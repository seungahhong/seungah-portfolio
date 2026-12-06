import { describe, it, expect } from 'vitest';
import { GET } from '../route';
import { buildLlmsTxt } from '@/lib/seo/llms';

/** API 경계: 해당 없음 — 정적 데이터만 쓴다. 본문 내용 검증은 lib/seo/__test__/llms.test.ts. 셀렉터: 해당 없음(비-DOM). */
describe('GET /llms.txt', () => {
  it('[AC-13.5] text/plain과 캐시 헤더로 llms 본문을 돌려준다', { tags: ['smoke', 'regression', 'nightly'] }, async () => {
    const res = GET();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(res.headers.get('cache-control')).toBe('public, max-age=3600, s-maxage=86400');
    expect(await res.text()).toBe(buildLlmsTxt());
  });
});
