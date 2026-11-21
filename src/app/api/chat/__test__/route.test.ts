import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { setupServer } from 'msw/node';
import { NextRequest } from 'next/server';
import { GET, POST } from '../route';
import { chunk, fixtures, groqError, groqStreamOk, type SentCompletion } from '@/lib/chat/__test__/fixtures/groq';

/**
 * API 경계: ① 네트워크 인터셉터(MSW)로 Groq를 가로챈다 — 라우트 → groq.ts → SDK → (MSW)까지 실제 코드가 돈다.
 * fixture: ③ 스키마 유도 [실측 캡처 아님] — src/lib/chat/__test__/fixtures/README.md. 셀렉터: 해당 없음(비-DOM).
 *
 * 레이트리밋은 모듈 메모리에 있다(ADR 0004). 테스트끼리 카운터를 공유하지 않도록 케이스마다 다른 IP를 쓴다.
 */
const server = setupServer();
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => {
  server.resetHandlers();
  vi.unstubAllEnvs();
  vi.useRealTimers();
  vi.restoreAllMocks();
});
afterAll(() => server.close());

let ipSeq = 0;
const nextIp = () => `10.0.0.${++ipSeq}`;

function post(body: unknown, ip = nextIp()) {
  return POST(
    new NextRequest('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
  );
}

const withKey = () => vi.stubEnv('GROQ_API_KEY', 'test-key');
const withoutKey = () => vi.stubEnv('GROQ_API_KEY', '');
const silenceErrors = () => vi.spyOn(console, 'error').mockImplementation(() => {});

describe('GET /api/chat', () => {
  it('[AC-5.38] 자격증명 유무를 available로 알린다', { tags: ['smoke', 'regression'] }, async () => {
    withoutKey();
    expect(await (await GET()).json()).toEqual({ available: false });
    withKey();
    expect(await (await GET()).json()).toEqual({ available: true });
  });
});

describe('POST /api/chat — 입력', () => {
  it('[AC-5.39] 자격증명이 없으면 본문을 읽기 전에 503을 돌려준다', { tags: ['regression'] }, async () => {
    withoutKey();
    const valid = await post({ message: '안녕' });
    expect(valid.status).toBe(503);
    expect(await valid.json()).toEqual({ available: false });

    // 본문이 JSON이 아니어도 503 — 축소 모드 판정이 파싱보다 먼저다(ADR 0005)
    expect((await post('not json')).status).toBe(503);
  });

  it('[AC-5.40] 메시지가 없거나 공백·문자열이 아니면, 또는 history가 20개를 넘으면 400이다', { tags: ['regression'] }, async () => {
    withKey();
    server.use(groqStreamOk());

    for (const body of [{}, { message: '   ' }, { message: 123 }]) {
      expect((await post(body)).status, JSON.stringify(body)).toBe(400);
    }

    const turn = { role: 'user', content: '이전' };
    expect((await post({ message: '안녕', history: Array(21).fill(turn) })).status).toBe(400);
    // 경계: 정확히 20개는 받는다
    expect((await post({ message: '안녕', history: Array(20).fill(turn) })).status).toBe(200);
  });
});

describe('POST /api/chat — 응답', () => {
  it('[AC-5.41] 상류 텍스트를 text/plain 스트림으로 흘리고 캐시·MIME 스니핑을 막는다', { tags: ['smoke', 'regression'] }, async () => {
    withKey();
    const sent: SentCompletion[] = [];
    server.use(groqStreamOk((body) => sent.push(body), [chunk('응답 '), chunk('본문')]));

    const res = await post({ message: '  와디즈 경력  ', history: [], locale: 'en' });

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(res.headers.get('cache-control')).toBe('no-cache');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(await res.text()).toBe('응답 본문');

    // 상류에는 다듬은 메시지와 요청 로케일의 시스템 프롬프트가 간다
    expect(sent[0].messages.at(-1)).toEqual({ role: 'user', content: '와디즈 경력' });
    expect(sent[0].messages[0].content).toContain("Respond in the same language as the user's question");

    // 로케일이 문자열이 아니면 ko로 본다
    await (await post({ message: '안녕', locale: 42 })).text();
    expect(sent[1].messages[0].content).toContain('한국어로 질문하면 한국어로');
  });

  it('[AC-5.42] 같은 IP는 1분에 10회까지 받고 11번째는 429, 다른 IP는 따로 세고 1분 뒤 다시 받는다', { tags: ['regression'] }, async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-07T10:00:00Z'));
    // 자격증명을 비워 상류 호출 없이 레이트리밋만 본다(레이트리밋 판정이 구성 판정보다 먼저다)
    withoutKey();
    const ip = nextIp();

    for (let i = 0; i < 10; i++) expect((await post({ message: 'hi' }, ip)).status, `#${i + 1}`).toBe(503);
    const limited = await post({ message: 'hi' }, ip);
    expect(limited.status).toBe(429);
    expect(await limited.json()).toHaveProperty('error');

    expect((await post({ message: 'hi' }, nextIp())).status).toBe(503);

    vi.setSystemTime(new Date('2026-11-07T10:01:01Z'));
    expect((await post({ message: 'hi' }, ip)).status).toBe(503);
  });

  it('[AC-5.43] 상류 쿼터·429 오류는 429로, 그 밖의 상류 오류는 500으로 돌려준다', { tags: ['regression'] }, async () => {
    withKey();
    silenceErrors();

    server.use(groqError(429, fixtures.rateLimited429));
    const quota = await post({ message: '안녕' });
    expect(quota.status).toBe(429);
    expect(await quota.json()).toEqual({ error: expect.stringMatching(/quota/i) });

    server.use(groqError(500, fixtures.serverError500));
    const failed = await post({ message: '안녕' });
    expect(failed.status).toBe(500);
    expect(await failed.json()).toEqual({ error: 'Failed to get response' });
  });
});
