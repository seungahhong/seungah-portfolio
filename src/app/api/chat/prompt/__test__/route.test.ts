import { describe, it, expect, afterEach, vi } from 'vitest';
import { GET } from '../route';

/**
 * API 경계: 해당 없음 — LLM 어댑터를 뗀 프롬프트 조립 결과만 노출하는 개발용 라우트다. 셀렉터: 해당 없음(비-DOM).
 * NODE_ENV는 요청 시점에 읽히므로 모듈을 다시 읽을 필요가 없다.
 */
const get = (query = '') => GET(new Request(`http://localhost/api/chat/prompt${query}`));

afterEach(() => vi.unstubAllEnvs());

describe('GET /api/chat/prompt', () => {
  it('[AC-5.44] production에서는 404이고 본문이 없다', { tags: ['regression', 'nightly'] }, async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const res = await get('?locale=en&q=msw');
    expect(res.status).toBe(404);
    expect(await res.text()).toBe('');
  });

  it('[AC-5.45] 개발에서는 locale·q로 조립한 프롬프트를 text/plain으로 돌려준다', { tags: ['regression', 'nightly'] }, async () => {
    vi.stubEnv('NODE_ENV', 'development');

    const withQuery = await get('?locale=en&q=MSW');
    expect(withQuery.status).toBe(200);
    expect(withQuery.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    const enPrompt = await withQuery.text();
    expect(enPrompt).toContain("Respond in the same language as the user's question");
    expect(enPrompt).toContain('anchor: /en/career/wadiz#msw');

    // q가 없으면 core만 나온다, locale이 없으면 ko다
    const core = await (await get()).text();
    expect(core).not.toContain('# Details');
    expect(core).toContain('한국어로 질문하면 한국어로');
  });
});
