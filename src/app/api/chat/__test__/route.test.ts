import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { setupServer } from 'msw/node';
import { NextRequest } from 'next/server';
import { GET, POST } from '../route';
import { chunk, fixtures, groqError, groqStreamOk, type SentCompletion } from '@/lib/chat/__test__/fixtures/groq';
import { seeded } from '@/lib/__test__/fuzz';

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
  it('[AC-5.38] 자격증명 유무를 available로 알린다', { tags: ['smoke', 'regression', 'nightly'] }, async () => {
    withoutKey();
    expect(await (await GET()).json()).toEqual({ available: false });
    withKey();
    expect(await (await GET()).json()).toEqual({ available: true });
  });
});

describe('POST /api/chat — 입력', () => {
  it('[AC-5.39] 자격증명이 없으면 본문을 읽기 전에 503을 돌려준다', { tags: ['regression', 'nightly'] }, async () => {
    withoutKey();
    const valid = await post({ message: '안녕' });
    expect(valid.status).toBe(503);
    expect(await valid.json()).toEqual({ available: false });

    // 본문이 JSON이 아니어도 503 — 축소 모드 판정이 파싱보다 먼저다(ADR 0005)
    expect((await post('not json')).status).toBe(503);
  });

  it('[AC-5.40] 메시지가 없거나 공백·문자열이 아니면, 또는 history가 20개를 넘으면 400이다', { tags: ['regression', 'nightly'] }, async () => {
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
  it('[AC-5.41] 상류 텍스트를 text/plain 스트림으로 흘리고 캐시·MIME 스니핑을 막는다', { tags: ['smoke', 'regression', 'nightly'] }, async () => {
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

  it('[AC-5.42] 같은 IP는 1분에 10회까지 받고 11번째는 429, 다른 IP는 따로 세고 1분 뒤 다시 받는다', { tags: ['regression', 'nightly'] }, async () => {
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

  it('[AC-5.43] 상류 쿼터·429 오류는 429로, 그 밖의 상류 오류는 500으로 돌려준다', { tags: ['regression', 'nightly'] }, async () => {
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

/**
 * nightly 전용 — 인수조건 밖 테스트(AC-ID 없음). 사유: [AC-5.40]의 무효 입력 공간을 무작위로 탐색해 매 실행 입력이 바뀐다.
 * 오라클은 [AC-5.40]의 기대 그대로다 — 무효 본문은 400이고 상류(Groq)를 부르지 않는다.
 * 범위: JSON으로 파싱되는 본문만. JSON이 아닌 본문의 기대는 인수조건에 없다(현재 500 — 확인 필요로 보고).
 *
 * API 경계: ① MSW — 위 server로 Groq를 가로채 호출 수를 센다(무효 입력이 새면 200이 나고 호출 수가 0이 아니게 돼 실패한다).
 *   fixture: ③ 스키마 유도 [실측 캡처 아님] — src/lib/chat/__test__/fixtures/README.md.
 * 셀렉터: 해당 없음(비-DOM). 레이트리밋(ADR 0004)에 걸리지 않게 요청마다 IP를 바꾼다 — 고정 사례(10.0.0.x)와 대역을 나눈다.
 */
describe('POST /api/chat 무효 입력 (fuzz)', () => {
  const ITERATIONS = 300;
  /** String.prototype.trim이 지우는 공백·줄끝 문자 — 이것만으로 된 메시지는 "공백 메시지"다 */
  const TRIMMED = [' ', '\t', '\n', '\r', '\v', '\f', '\u00a0', '\u1680', '\u2003', '\u2028', '\u3000', '\ufeff'];

  it('fuzz — 무효 message나 20개를 넘는 history는 항상 400이고 상류를 부르지 않는다', { tags: ['nightly'] }, async () => {
    // 503(미구성) 분기를 지나 검증 분기에 닿게 한다
    withKey();
    let upstream = 0;
    server.use(groqStreamOk(() => upstream++));
    const rng = seeded('chat-route-invalid');

    const badMessage = () =>
      rng.pick<() => unknown>([
        () => undefined,
        () => null,
        () => rng.int(1000),
        () => rng.next() < 0.5,
        () => ({}),
        () => ['안녕'],
        // 빈 문자열·유니코드 공백만
        () => rng.string(TRIMMED, 0, 12),
      ])();
    const turn = () => ({
      role: rng.pick(['user', 'assistant', 'system']),
      content: rng.string(['a', '가', ' '], 0, 20),
    });
    const validMessage = () => rng.string(['안', '녕', 'a', ' '], 1, 30).replace(/^\s*$/, '안녕');

    for (let i = 0; i < ITERATIONS; i++) {
      // 무효 message(history 길이 무관) 또는 유효 message + 21~50개 history
      const body: Record<string, unknown> =
        rng.next() < 0.6
          ? { message: badMessage(), history: Array.from({ length: rng.int(40) }, turn) }
          : { message: validMessage(), history: Array.from({ length: 21 + rng.int(30) }, turn) };
      if (rng.next() < 0.5) body.locale = rng.pick<unknown>(['ko', 'en', 'fr', 42]);
      const detail = `body=${JSON.stringify(body).slice(0, 300)}`;

      const response = await post(body, `10.1.${i >> 8}.${i & 255}`);
      expect(response.status, rng.note(detail)).toBe(400);
    }

    expect(upstream).toBe(0);
  });
});
